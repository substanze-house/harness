/**
 * Probe Provider — Substance
 *
 * Ping real a un provider para confirmar que la API key funciona ANTES de
 * guardarla. Lo usa el botón "Probar key" de Settings.
 *
 * Estrategia barata: GET /models (OpenAI-compatible) o /v1/messages con un
 * body mínimo (Anthropic). Nunca consume tokens de chat — solo verifica que
 * el servidor nos acepta.
 *
 * Devuelve { ok, detail } para que la UI muestre ✓ o ✗ con el mensaje.
 */

import { PROVIDERS, type ProviderId } from "./model-catalog";
import { isLocalUrl } from "./provider-router";
import type { ApiKeys } from "@/stores/settings";

export interface ProbeResult {
  ok: boolean;
  detail: string;
}

const ANTHROPIC_VERSION = "2023-06-01";
const DEFAULT_TIMEOUT_MS = 12_000;

function timeoutSignal(ms: number): AbortSignal {
  const c = new AbortController();
  setTimeout(() => c.abort(), ms);
  return c.signal;
}

/**
 * Prueba una key contra el provider indicado.
 *
 * @param providerId  el provider del catálogo (deepseek, kimi, anthropic…)
 * @param key         la key a probar (lo que el usuario acaba de escribir)
 * @param baseUrlOverride  si el usuario cambió la base URL, úsala aquí
 */
export async function probeProvider(
  providerId: ProviderId,
  key: string,
  baseUrlOverride?: string
): Promise<ProbeResult> {
  const cfg = PROVIDERS[providerId];
  if (!cfg) {
    return { ok: false, detail: `provider desconocido: ${providerId}` };
  }
  const baseUrl = baseUrlOverride?.trim() || cfg.baseUrl;
  if (!baseUrl) {
    // "custom" sin Base URL configurada — nada que probar todavía.
    return { ok: false, detail: "falta la Base URL (ábrela abajo y pon tu endpoint)" };
  }
  const keyTrim = key?.trim() ?? "";
  // Regla harness: un endpoint local (vLLM, LM Studio, Contexto Sc…) se puede
  // probar SIN key. Los remotos y Anthropic no.
  if (!keyTrim && !(isLocalUrl(baseUrl) && cfg.wireProtocol === "openai")) {
    return { ok: false, detail: "sin clave" };
  }

  try {
    if (cfg.wireProtocol === "anthropic") {
      return await probeAnthropic(baseUrl, keyTrim);
    }
    return await probeOpenAI(baseUrl, keyTrim);
  } catch (e: any) {
    // Errores de red (CORS, offline, DNS) llegan como TypeError en fetch.
    if (e?.name === "AbortError") {
      return { ok: false, detail: "tiempo agotado" };
    }
    return { ok: false, detail: e?.message ?? String(e) };
  }
}

/** OpenAI-compatible: GET {baseUrl}/models con Authorization (si hay key). */
async function probeOpenAI(baseUrl: string, key: string): Promise<ProbeResult> {
  const headers: Record<string, string> = {};
  if (key) headers.Authorization = `Bearer ${key}`;
  const res = await fetch(`${baseUrl}/models`, {
    method: "GET",
    headers,
    signal: timeoutSignal(DEFAULT_TIMEOUT_MS),
  });
  if (res.ok) return { ok: true, detail: key ? "clave válida" : "endpoint local accesible" };
  return { ok: false, detail: await detailFromResponse(res) };
}

/**
 * Anthropic: no lista modelos con GET /models de forma pública. Hacemos un
 * POST /v1/messages con max_tokens=1 y un mensaje mínimo. Si la key es buena,
 * responde 200 (o un error de billing/modelo que NO sea de auth) → ok.
 */
async function probeAnthropic(baseUrl: string, key: string): Promise<ProbeResult> {
  const res = await fetch(`${baseUrl}/v1/messages`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": key,
      "anthropic-version": ANTHROPIC_VERSION,
      "anthropic-dangerous-direct-browser-access": "true",
    },
    body: JSON.stringify({
      model: "claude-3-5-haiku-latest",
      max_tokens: 1,
      messages: [{ role: "user", content: "hi" }],
    }),
    signal: timeoutSignal(DEFAULT_TIMEOUT_MS),
  });
  // 200, o un error que NO sea de auth (400/404 de modelo, 400 de input)
  // → la key es válida; el servidor nos reconoció.
  if (res.ok) return { ok: true, detail: "clave válida" };
  if (res.status === 401 || res.status === 403) {
    return { ok: false, detail: await detailFromResponse(res) };
  }
  // Otro error (model not found, bad request…) → la auth pasó.
  return { ok: true, detail: "clave válida" };
}

/** Extrae un mensaje corto del cuerpo de error de la API. */
async function detailFromResponse(res: Response): Promise<string> {
  const text = await res.text().catch(() => "");
  if (!text) return `HTTP ${res.status}`;
  try {
    const data = JSON.parse(text);
    // Formato OpenAI/Anthropic: { error: { message } }
    const msg = data?.error?.message ?? data?.message ?? data?.error;
    if (typeof msg === "string" && msg.trim()) {
      return msg.trim().slice(0, 120);
    }
  } catch {
    /* no era JSON */
  }
  return text.slice(0, 120) || `HTTP ${res.status}`;
}

/**
 * Versión orientada a la UI de Settings: recibe la ApiKeys completa y el
 * providerId, y prueba la key que corresponda (útil para un "test all").
 */
export async function probeProviderFromKeys(
  providerId: ProviderId,
  keys: ApiKeys,
  baseUrlOverride?: string
): Promise<ProbeResult> {
  const cfg = PROVIDERS[providerId];
  const key = (keys as Record<string, string | undefined>)[cfg.keyField as string] ?? "";
  return probeProvider(providerId, key, baseUrlOverride);
}
