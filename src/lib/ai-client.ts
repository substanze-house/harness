import { describeSelection } from './model-selection';
import { recordSelectionHealth } from '@/stores/connection-health';
import { ProviderRequestError, friendlyProviderError } from './provider-error';
import { readPersistedSettingsState } from "./persist";
import type { ProviderConnection } from "./provider-connections";
/**
 * Wren AI Client — Substance
 *
 * Fachada pública para toda inferencia. Habla con cualquier provider del
 * catálogo (model-catalog.ts): DeepSeek, Kimi, MiniMax, OpenAI, Anthropic
 * y los locales (Ollama, Depadua Engine).
 *
 * Arquitectura en dos capas:
 *  - Esta fachada RESUELVE el provider (provider-router.ts), construye la
 *    instancia de runtime adecuada y streama. Es el único sitio que sabe
 *    enrutar a varios clouds a la vez.
 *  - SEED (seed.ts) sigue siendo el runtime para OpenAI-compatible: lo
 *    instanciamos por-invocación con el provider resuelto. Para Anthropic
 *    (wire protocol distinto) hay un adapter nativo.
 *
 * Si no hay nada configurado y no hay motor local, lanza NoProviderError —
 * la UI lo presenta como tarjeta de configuración. Nunca se finge output.
 */

import type { ChatMessage, Conversation } from "@/stores/chat";
import type { ApiKeys, ApiBaseUrls } from "@/stores/settings";
import { Seed, deviceProfile, type Provider as SeedProvider, type ContentPart } from "./seed";
import {
  resolveProvider,
  modelNeedsKey,
  isLocalUrl,
  type ResolvedProvider,
} from "./provider-router";
import { parseModelId, findModel, ORCHESTRATOR_MODEL, isAutomaticModel } from "./model-catalog";
import { getEngineEndpoint } from "./descriptor";
import { envKeysConStore } from "./env-keys";

export interface CompletionRequest {
  model: string;
  messages: Array<{ role: ChatMessage["role"]; content: string }>;
  systemPrompt?: string;
  temperature?: number;
  maxTokens?: number;
  reasoningEffort?: string;
  reasoningParameter?: "reasoning" | "reasoning_effort";
  stream?: boolean;
  /**
   * Imágenes (dataURL) adjuntas al ÚLTIMO mensaje del usuario. Solo se
   * envían como partes vision si el modelo soporta visión (flag del
   * catálogo; los modelos custom se asumen compatibles).
   */
  images?: string[];
  onDelta?: (delta: string) => void;
  signal?: AbortSignal;
}

export interface CompletionResult {
  content: string;
  model: string;
  provider: string;
  ms: number;
  usage?: { prompt: number; completion: number; total: number };
}

/* ------------------------------------------------------------------ */
/* Lectura de settings (del store persistido)                          */
/* ------------------------------------------------------------------ */

interface SettingsSnapshot {
  apiKeys: ApiKeys;
  apiBaseUrls: ApiBaseUrls;
  connections: ProviderConnection[];
  defaultModel: string;
  customModels: import("./model-catalog").ModelEntry[];
}

function readSettings(): SettingsSnapshot {
  const state = readPersistedSettingsState();
  const fallback: SettingsSnapshot = {
    // Sin store: aún así cargamos las keys del keys-file/env (merge).
    apiKeys: envKeysConStore({}),
    apiBaseUrls: {},
    connections: [],
    defaultModel: ORCHESTRATOR_MODEL,
    customModels: [],
  };
  return {
    ...fallback,
    apiKeys: envKeysConStore((state.apiKeys ?? {}) as ApiKeys),
    apiBaseUrls: (state.apiBaseUrls ?? {}) as ApiBaseUrls,
    defaultModel: typeof state.defaultModel === 'string' ? state.defaultModel : ORCHESTRATOR_MODEL,
    customModels: Array.isArray(state.customModels) ? state.customModels : [],
    connections: Array.isArray(state.connections) ? state.connections : [],
  };
}

/* ------------------------------------------------------------------ */
/* API pública: routing y estado                                       */
/* ------------------------------------------------------------------ */

/**
 * Resolve el routing para un modelo. Mantiene la firma legacy para no
 * romper callers existentes. Devuelve URL + key del provider resuelto.
 */
export function routeModel(model: string): { url: string; key: string } | null {
  const { apiKeys, apiBaseUrls, connections, customModels } = readSettings();
  const r = resolveProvider(model, apiKeys, apiBaseUrls, connections, customModels);
  if (!r) return null;
  return { url: r.baseUrl, key: r.apiKey ?? "" };
}

/** ¿Hay ALGÚN provider con key configurada (UI o .env)? (estado para la UI). */
export function hasApiKey(): boolean {
  // Lee del merge (UI + .env) para que el .env cuente.
  const { apiKeys } = readSettings();
  const values = Object.values(apiKeys).filter(Boolean);
  return values.length > 0;
}

/** ¿Este modelo concreto está listo (tiene key si la necesita)? */
export function isModelReady(model: string): boolean {
  const { apiKeys, apiBaseUrls, connections, customModels } = readSettings();
  if (isAutomaticModel(findModel(model, customModels))) return false;
  const r = resolveProvider(model, apiKeys, apiBaseUrls, connections, customModels);
  if (!r) {
    // modelo sin "/" → probablemente local detectado por discovery.
    return !model.includes("/");
  }
  if (!modelNeedsKey(model)) return true;
  if (r.apiKey) return true;
  // Regla harness: endpoint local sin key (vLLM, LM Studio, Contexto Sc…).
  return isLocalUrl(r.baseUrl);
}

/* ------------------------------------------------------------------ */
/* Sin provider configurado                                            */
/* ------------------------------------------------------------------ */

/**
 * No hay ningún proveedor de IA disponible (ni key remota ni motor local).
 * La UI lo detecta vía `isNoProviderError` y ofrece configuración.
 */
export class NoProviderError extends Error {
  readonly code = "NO_PROVIDER";
  constructor(message = "No hay ningún proveedor de IA configurado.") {
    super(message);
    this.name = "NoProviderError";
  }
}

const NO_PROVIDER_RE =
  /ningún proveedor|no tiene ninguna encendida|policy|necesita una API key|falta la API key/i;

/** ¿Este error significa "no hay proveedor disponible" (vs. un fallo de red)? */
export function isNoProviderError(err: unknown): boolean {
  if (err instanceof NoProviderError) return true;
  const e = err as { code?: string; message?: string } | null;
  if (e?.code === "NO_PROVIDER") return true;
  return NO_PROVIDER_RE.test(String(e?.message ?? err));
}

/* ------------------------------------------------------------------ */
/* Visión — imágenes solo a modelos que las entienden                  */
/* ------------------------------------------------------------------ */

/**
 * Convierte el último mensaje del usuario en partes multimodales si trae
 * imágenes y el modelo soporta visión (flag del catálogo; los custom se
 * asumen compatibles — el usuario adjuntó a propósito). Los modelos sin
 * visión reciben solo el texto (el contenido de archivos ya va inline).
 */
export function applyVision(
  messages: Array<{ role: ChatMessage["role"]; content: string }>,
  model: string,
  images: string[] | undefined,
  customModels: import("./model-catalog").ModelEntry[] = []
): Array<{ role: ChatMessage["role"]; content: string | ContentPart[] }> {
  if (!images || images.length === 0) return messages;
  const entry = findModel(model, customModels);
  if (entry && entry.vision !== true) return messages;

  let lastUser = -1;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === "user") {
      lastUser = i;
      break;
    }
  }
  if (lastUser === -1) return messages;

  const parts: ContentPart[] = [{ type: "text", text: messages[lastUser].content }];
  for (const url of images.slice(0, 4)) parts.push({ type: "image_url", image_url: { url } });
  const out: Array<{ role: ChatMessage["role"]; content: string | ContentPart[] }> = [
    ...messages,
  ];
  out[lastUser] = { role: "user", content: parts };
  return out;
}

/** Convierte un dataURL/URL a la `source` que espera Anthropic para imágenes. */
function imageToAnthropicSource(
  url: string
): { type: "base64"; media_type: string; data: string } | { type: "url"; url: string } | null {
  const m = /^data:(image\/(?:png|jpe?g|gif|webp));base64,(.+)$/i.exec(url);
  if (m) {
    const mediaType = m[1].toLowerCase() === "image/jpg" ? "image/jpeg" : m[1].toLowerCase();
    return { type: "base64", media_type: mediaType, data: m[2] };
  }
  if (/^https:\/\//.test(url)) return { type: "url", url };
  return null;
}

/* ------------------------------------------------------------------ */
/* Runtime: OpenAI-compatible vía SEED (DeepSeek, Kimi, MiniMax, Ollama)*/
/* ------------------------------------------------------------------ */

const _seedCache = new Map<string, Promise<Seed>>();

/**
 * Construye (o reutiliza) una instancia SEED para un provider concreto.
 * SEED es single-cloud por diseño: aquí le pasamos SOLO el cloud que
 * corresponde al modelo, y dejamos que discovery siga encontrando locales.
 */
function getSeedForProvider(r: ResolvedProvider): Promise<Seed> {
  const cacheKey = JSON.stringify([r.providerId, r.baseUrl, r.apiKey, r.wireProtocol]);
  const cached = _seedCache.get(cacheKey);
  if (cached) return cached;

  const promise = (async () => {
    // CUSTOM: sin Base URL no hay nada que llamar — error accionable.
    if (!r.baseUrl) {
      throw new Error(
        "custom: falta la Base URL. Configúrala en Settings › API keys › Custom (OpenAI-compatible) y añade tus modelos en «Modelos propios»."
      );
    }

    // REMOTOS: construimos el Seed directamente con el provider ya resuelto.
    // NO hacemos discovery: antes pasábamos policy "any", que prefiere local
    // → si Ollama estaba arriba, el request iba allí y devolvía
    // "model 'deepseek-chat' not found" (404 del local, no de la nube).
    // El router ya decidió a qué cloud ir; SEED es single-cloud por invocación.
    // Regla harness: un endpoint LOCAL (vLLM, LM Studio, Contexto Sc…) no
    // exige key — solo la piden los remotos.
    if (!r.apiKey && !isLocalUrl(r.baseUrl)) {
      throw new Error(
        `ningún proveedor: el modelo necesita una API key para "${r.providerId}" (configúrala en Settings)`
      );
    }
    const cloud: SeedProvider = {
      id: r.providerId,
      baseUrl: r.baseUrl,
      kind: isLocalUrl(r.baseUrl) ? "local" : "remote",
      apiKey: r.apiKey,
      defaultModel: r.modelId,
    };
    const profile = await deviceProfile();
    return new Seed(cloud, {}, profile);
  })();

  void promise.catch(() => { if (_seedCache.get(cacheKey) === promise) _seedCache.delete(cacheKey); });
  _seedCache.set(cacheKey, promise);
  return promise;
}

async function callSeedApi(
  req: CompletionRequest,
  r: ResolvedProvider,
  onDelta: (d: string) => void,
  signal?: AbortSignal,
  msgs: Array<{ role: ChatMessage["role"]; content: string | ContentPart[] }> = req.messages
): Promise<{ content: string; model: string; provider: string; ms: number }> {
  const seed = await getSeedForProvider(r);

  const messages: Array<{
    role: "system" | "user" | "assistant";
    content: string | ContentPart[];
  }> = [];
  if (req.systemPrompt) messages.push({ role: "system", content: req.systemPrompt });
  for (const m of msgs) messages.push({ role: m.role, content: m.content });

  const res = await seed.complete({
    model: r.modelId,
    messages,
    temperature: req.temperature,
    maxTokens: req.maxTokens,
    ...(req.reasoningParameter === "reasoning" && req.reasoningEffort ? { reasoning: { effort: req.reasoningEffort } } : {}),
    ...(req.reasoningParameter === "reasoning_effort" && req.reasoningEffort ? { reasoningEffort: req.reasoningEffort } : {}),
    signal,
    onToken: (_delta, full) => onDelta(full),
  });

  return { content: res.content, model: res.model, provider: res.provider, ms: res.ms };
}

/* ------------------------------------------------------------------ */
/* Runtime: Anthropic (wire protocol nativo — NO OpenAI-compatible)    */
/* ------------------------------------------------------------------ */

const ANTHROPIC_VERSION = "2023-06-01";

async function callAnthropic(
  req: CompletionRequest,
  r: ResolvedProvider,
  onDelta: (d: string) => void,
  signal?: AbortSignal,
  msgs: Array<{ role: ChatMessage["role"]; content: string | ContentPart[] }> = req.messages
): Promise<{ content: string; model: string; provider: string; ms: number }> {
  if (!r.apiKey) {
    throw new Error("anthropic: falta la API key (configúrala en Settings)");
  }
  const t0 = performance.now();

  // Anthropic: el system va FUERA de messages, como top-level. Las partes
  // multimodales se convierten a bloques Anthropic ({type:"text"|"image"}).
  const system = req.systemPrompt;
  const messages = msgs.map((m) => {
    if (typeof m.content === "string") return { role: m.role, content: m.content };
    const blocks: Array<Record<string, unknown>> = [];
    for (const p of m.content) {
      if (p.type === "text" && p.text) blocks.push({ type: "text", text: p.text });
      else if (p.type === "image_url" && p.image_url?.url) {
        const source = imageToAnthropicSource(p.image_url.url);
        if (source) blocks.push({ type: "image", source });
      }
    }
    return { role: m.role, content: blocks.length > 0 ? blocks : "" };
  });

  const res = await fetch(`${r.baseUrl.replace(/\/+$/, "").replace(/\/v1$/, "")}/v1/messages`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": r.apiKey,
      "anthropic-version": ANTHROPIC_VERSION,
      // Anthropic bloquea por CORS las llamadas directas desde navegador
      // salvo que mandes este header oficial. Sin él → "Failed to fetch".
      "anthropic-dangerous-direct-browser-access": "true",
    },
    body: JSON.stringify({
      model: r.modelId,
      max_tokens: req.maxTokens ?? 2048,
      temperature: req.temperature ?? 0.7,
      ...(system ? { system } : {}),
      messages,
      stream: true,
    }),
    signal,
  });

  if (!res.ok) {
    throw new ProviderRequestError(res.status);
  }
  if (!res.body) throw new Error("anthropic: respuesta sin cuerpo");

  const reader = (res.body as ReadableStream<Uint8Array>).getReader();
  const decoder = new TextDecoder();
  let full = "";
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (signal?.aborted) {
      await reader.cancel().catch(() => {});
      break;
    }
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const data = trimmed.slice(5).trim();
      if (!data || data === "[DONE]") continue;
      try {
        const json: any = JSON.parse(data);
        // Anthropic SSE: content_block_delta con delta.text
        if (json.type === "content_block_delta" && json.delta?.text) {
          full += json.delta.text;
          onDelta(full);
        }
      } catch {
        /* trozo parcial — el buffer lo recompone */
      }
    }
  }

  return {
    content: full,
    model: r.modelId,
    provider: "anthropic",
    ms: Math.round(performance.now() - t0),
  };
}

/* ------------------------------------------------------------------ */
/* Punto de entrada público                                            */
/* ------------------------------------------------------------------ */

/** Limpia todos los caches de runtime (tras cambiar settings). */
export function resetSeed(): void {
  _seedCache.clear();
}

/**
 * La función que todo el mundo llama. Resuelve el provider, elige runtime
 * (SEED para OpenAI-compatible, adapter nativo para Anthropic) y streama.
 * Conserva el proveedor y modelo explícitos durante toda la petición.
 */
export async function complete(req: CompletionRequest): Promise<CompletionResult> {
  const { apiKeys, apiBaseUrls, defaultModel, customModels, connections } = readSettings();
  const model = req.model;
  const selection = describeSelection(model);
  if (model && !findModel(model, customModels)) throw new NoProviderError("La conexión o el modelo seleccionado ya no existe. Elige tú otro proveedor y modelo.");
  if (!selection.concrete) throw new NoProviderError("Elige tú el proveedor y un modelo concreto. No se permite la selección automática.");

  // ¿Es un model-string del catálogo ("provider/modelId")?
  const resolved = resolveProvider(model, apiKeys, apiBaseUrls, connections, customModels);

  // Mensajes con las imágenes convertidas a partes vision (si procede).
  if (!resolved && model.includes('/')) throw new NoProviderError('La conexión o el modelo seleccionado ya no existe. Elige otro modelo en el selector.');
  const entry = findModel(model, customModels);
  if(req.reasoningEffort && req.reasoningEffort!=='default') {
    if(resolved?.wireProtocol!=='openai' || !entry?.reasoning?.supportedEfforts.includes(req.reasoningEffort)) throw new Error('Este modelo no admite el esfuerzo elegido. Selecciona Predeterminado o un nivel compatible.');
    req={...req,reasoningParameter:entry.reasoning.parameter};
  } else req={...req,reasoningEffort:undefined};
  if (req.images?.length && entry?.vision !== true) throw new Error('Este modelo no tiene entrada de imágenes habilitada. Elige un modelo con visión.');
  req = { ...req, maxTokens: entry?.maxOutputTokens ? Math.min(req.maxTokens ?? 2048, entry.maxOutputTokens) : req.maxTokens };
  const msgs = applyVision(req.messages, model, req.images, customModels);

  let content: string;
  let provider: string;
  let ms: number;

  try {
    if (resolved) {
      // Anthropic lleva su propio camino.
      if (resolved.wireProtocol === "anthropic") {
        const r = await callAnthropic(req, resolved, req.onDelta ?? (() => {}), req.signal, msgs);
        content = r.content;
        provider = r.provider;
        ms = r.ms;
      } else {
        const r = await callSeedApi(req, resolved, req.onDelta ?? (() => {}), req.signal, msgs);
        content = r.content;
        provider = r.provider;
        ms = r.ms;
      }
    } else {
      throw new NoProviderError("Elige una conexión y un modelo concreto en el selector.");
    }
    if (req.signal?.aborted) throw new DOMException("Petición cancelada", "AbortError");
    if (!content.trim()) throw new ProviderRequestError(502);
  } catch (err: any) {
    recordSelectionHealth(selection.healthKey, err);
    if (err?.name === "AbortError") throw err;
    if (isNoProviderError(err)) {
      resetSeed();
      throw new NoProviderError(
        "No hay IA conectada: añade una API key en Settings (OpenAI, Anthropic, Gemini, DeepSeek, Groq, OpenRouter, Mistral y más — o un endpoint custom) o levanta Ollama local con `ollama serve`."
      );
    }
    throw friendlyProviderError(err);
  }

  recordSelectionHealth(selection.healthKey);
  return { content, model, provider, ms };
}

/* ------------------------------------------------------------------ */
/* Convenience: build messages array from a conversation               */
/* ------------------------------------------------------------------ */

export function buildPromptHistory(
  conversation: Conversation,
  opts: { systemPrompt?: string; maxMessages?: number } = {}
): Array<{ role: ChatMessage["role"]; content: string }> {
  const { systemPrompt, maxMessages = 40 } = opts;
  const recent = conversation.messages.slice(-maxMessages);
  const mapped = recent
    .filter((m) => m.status === "complete" && (m.role !== "system" || m.content === systemPrompt))
    .map((m) => ({ role: m.role, content: m.content }));
  // Un modelo pequeño se confunde si el historial arranca con un turno
  // 'assistant' (el saludo sembrado). Quitamos los iniciales que no sean user.
  while (mapped.length && mapped[0].role !== "user") mapped.shift();
  return mapped;
}

/* Re-export para que callers puedan referenciar el parser si lo necesitan. */
export { parseModelId };
