/**
 * Catálogo de Modelos — SUBSTANZE
 *
 * Fuente única de verdad para: providers, modelos, tiers y perfiles de
 * competencia. Hasta ahora había 5 listas dispersas y desincronizadas
 * (TopBar, orchestrator, ollama, defaults sueltos). Todo nace de aquí.
 *
 * El orquestador usa los `profile` para asignar cada especialista al
 * modelo que mejor encaja DENTRO del tier que el usuario eligió.
 * No es suma cero — varios modelos pueden ser buenos en lo mismo.
 *
 * BYOK: cada usuario trae su propia key y usa su plan. Los providers
 * "custom" (cualquier endpoint OpenAI-compatible) cubren todo lo que no
 * esté listado: Novita, Fireworks, Cerebras, DeepInfra, vLLM, proxies…
 */

import type { ApiKeys } from "@/stores/settings";

/** Identificador de provider. Establece el routing y el wire protocol. */
export type ProviderId =
  | "deepseek"
  | "kimi"
  | "minimax"
  | "openai"
  | "anthropic"
  | "google"
  | "groq"
  | "xai"
  | "mistral"
  | "openrouter"
  | "together"
  | "qwen"
  | "glm"
  | "fireworks"
  | "deepinfra"
  | "cerebras"
  | "nebius"
  | "scaleway"
  | "substanze"
  | "contexto"
  | "lmstudio"
  | "ollama"
  | "engine"
  | "custom";

/** Cómo habla el endpoint. Anthropic NO es OpenAI-compatible. */
export type WireProtocol = "openai" | "anthropic";

/** Tier de coste/calidad. "local" = gratis en tu máquina. */
export type Tier = "barato" | "caro" | "local";

/** Configuración de un provider (endpoint + cómo hablarle). */
export interface ProviderConfig {
  id: ProviderId;
  label: string;
  baseUrl: string;
  wireProtocol: WireProtocol;
  /** Campo de ApiKeys donde vive la key de este provider. */
  keyField: keyof ApiKeys;
}

/** Perfil de competencia por dimensiones independientes (1-5, nada de suma cero). */
export interface ModelProfile {
  razonamiento: number; // análisis profundo, planificación, tradeoffs
  codigo: number; // escribir/revisar/debuggear código
  escritura: number; // prosa, copy, docs
  velocidad: number; // latencia/token
  coste: number; // 5 = muy barato, 1 = caro
}

/** Un modelo seleccionable por el usuario o el orquestador. */
export interface ModelEntry {
  /** Id completo "provider/modelId" — lo que se guarda en defaultModel. */
  id: string;
  label: string;
  tier: Tier;
  provider: ProviderId;
  /** Lo que la API espera en el campo `model`. */
  modelId: string;
  profile: ModelProfile;
  contextWindow?: number;
  maxOutputTokens?: number;
  reasoning?: { parameter: "reasoning" | "reasoning_effort"; supportedEfforts: string[] };

  /** Si es true, el usuario lo puede editar/borrar (no viene de fábrica). */
  custom?: boolean;
  /** Acepta imágenes (vision). Los custom se asumen compatibles. */
  vision?: boolean;
}

/* ------------------------------------------------------------------ */
/* Providers                                                           */
/* ------------------------------------------------------------------ */

export const PROVIDERS: Record<ProviderId, ProviderConfig> = {
  deepseek: {
    id: "deepseek",
    label: "DeepSeek",
    baseUrl: "https://api.deepseek.com/v1",
    wireProtocol: "openai",
    keyField: "deepseek",
  },
  kimi: {
    id: "kimi",
    label: "Kimi (Moonshot)",
    baseUrl: "https://api.moonshot.cn/v1",
    wireProtocol: "openai",
    keyField: "kimi",
  },
  minimax: {
    id: "minimax",
    label: "MiniMax",
    baseUrl: "https://api.minimax.chat/v1",
    wireProtocol: "openai",
    keyField: "MiniMax",
  },
  openai: {
    id: "openai",
    label: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    wireProtocol: "openai",
    keyField: "openai",
  },
  anthropic: {
    id: "anthropic",
    label: "Anthropic",
    baseUrl: "https://api.anthropic.com",
    wireProtocol: "anthropic",
    keyField: "anthropic",
  },
  ollama: {
    id: "ollama",
    label: "Ollama (local)",
    baseUrl: "http://localhost:11434/v1",
    wireProtocol: "openai",
    keyField: "ollama",
  },
  engine: {
    id: "engine",
    label: "SUBSTANZE (local)",
    baseUrl: "http://localhost:8080/v1",
    wireProtocol: "openai",
    keyField: "ollama", // el motor local no pide key; reaprovechamos el flag
  },
  lmstudio: {
    id: "lmstudio",
    label: "LM Studio (local)",
    baseUrl: "http://localhost:1234/v1",
    wireProtocol: "openai",
    keyField: "ollama", // local — no pide key
  },
  google: {
    id: "google",
    label: "Google Gemini",
    // Endpoint OpenAI-compatible de Gemini (chat/completions estándar).
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    wireProtocol: "openai",
    keyField: "google",
  },
  groq: {
    id: "groq",
    label: "Groq",
    baseUrl: "https://api.groq.com/openai/v1",
    wireProtocol: "openai",
    keyField: "groq",
  },
  xai: {
    id: "xai",
    label: "xAI (Grok)",
    baseUrl: "https://api.x.ai/v1",
    wireProtocol: "openai",
    keyField: "xai",
  },
  mistral: {
    id: "mistral",
    label: "Mistral AI",
    baseUrl: "https://api.mistral.ai/v1",
    wireProtocol: "openai",
    keyField: "mistral",
  },
  openrouter: {
    id: "openrouter",
    label: "OpenRouter",
    // Una key → cientos de modelos de todos los vendors.
    baseUrl: "https://openrouter.ai/api/v1",
    wireProtocol: "openai",
    keyField: "openrouter",
  },
  together: {
    id: "together",
    label: "Together AI",
    baseUrl: "https://api.together.xyz/v1",
    wireProtocol: "openai",
    keyField: "together",
  },
  qwen: {
    id: "qwen",
    label: "Qwen (Alibaba)",
    // DashScope internacional, modo compatible con OpenAI.
    baseUrl: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
    wireProtocol: "openai",
    keyField: "qwen",
  },
  glm: {
    id: "glm",
    label: "GLM (Z.ai)",
    baseUrl: "https://api.z.ai/api/paas/v4",
    wireProtocol: "openai",
    keyField: "glm",
  },
  fireworks: {
    id: "fireworks",
    label: "Fireworks AI",
    baseUrl: "https://api.fireworks.ai/inference/v1",
    wireProtocol: "openai",
    keyField: "fireworks",
  },
  deepinfra: {
    id: "deepinfra",
    label: "DeepInfra",
    baseUrl: "https://api.deepinfra.com/v1/openai",
    wireProtocol: "openai",
    keyField: "deepinfra",
  },
  cerebras: {
    id: "cerebras",
    label: "Cerebras",
    baseUrl: "https://api.cerebras.ai/v1",
    wireProtocol: "openai",
    keyField: "cerebras",
  },
  nebius: {
    id: "nebius",
    label: "Nebius AI Studio",
    baseUrl: "https://api.studio.nebius.com/v1",
    wireProtocol: "openai",
    keyField: "nebius",
  },
  scaleway: {
    id: "scaleway",
    label: "Scaleway (UE)",
    baseUrl: "https://api.scaleway.ai/v1",
    wireProtocol: "openai",
    keyField: "scaleway",
  },
  substanze: {
    id: "substanze",
    label: "Substanze AI (plataforma propia)",
    // Gateway con billing: créditos sk-sub-… y modelos propios (substanze-v1).
    // Para desarrollo local: Base URL → http://localhost:8000/v1
    baseUrl: "https://api.substanze.ai/v1",
    wireProtocol: "openai",
    keyField: "substanze",
  },
  contexto: {
    id: "contexto",
    label: "Contexto (SubstanzeContex)",
    // Runtime local "Sc" con los fine-tunes s-coder/s-media/s-research.
    // Sin key en local; para el gateway cloud (VPS :9000) usa sk-es-… vía
    // Base URL + key.
    baseUrl: "http://127.0.0.1:8765/v1",
    wireProtocol: "openai",
    keyField: "contexto",
  },
  custom: {
    id: "custom",
    label: "Custom (OpenAI-compatible)",
    // El usuario pone SU endpoint en Settings (Base URL). Cubre cualquier
    // proveedor no listado: Novita, Fireworks, Cerebras, DeepInfra, vLLM…
    baseUrl: "",
    wireProtocol: "openai",
    keyField: "custom",
  },
};

/* ------------------------------------------------------------------ */
/* Catálogo de modelos de fábrica                                      */
/* ------------------------------------------------------------------ */

export const CATALOG_MODELS: ModelEntry[] = [
  /* ---- 🟢 BARATOS ---- */
  {
    id: "deepseek/deepseek-chat",
    label: "DeepSeek Chat",
    tier: "barato",
    provider: "deepseek",
    modelId: "deepseek-chat",
    profile: { razonamiento: 4, codigo: 5, escritura: 3, velocidad: 4, coste: 5 },
    contextWindow: 64_000,
  },
  {
    id: "deepseek/deepseek-reasoner",
    label: "DeepSeek Reasoner",
    tier: "barato",
    provider: "deepseek",
    modelId: "deepseek-reasoner",
    profile: { razonamiento: 5, codigo: 5, escritura: 3, velocidad: 2, coste: 4 },
    contextWindow: 64_000,
  },
  {
    id: "kimi/moonshot-v1-32k",
    label: "Kimi K2",
    tier: "barato",
    provider: "kimi",
    modelId: "moonshot-v1-32k",
    profile: { razonamiento: 4, codigo: 4, escritura: 4, velocidad: 3, coste: 4 },
    contextWindow: 32_000,
  },
  {
    id: "minimax/MiniMax-M1",
    label: "MiniMax M1",
    tier: "barato",
    provider: "minimax",
    modelId: "MiniMax-M1",
    profile: { razonamiento: 3, codigo: 3, escritura: 4, velocidad: 5, coste: 4 },
    contextWindow: 1_000_000,
  },

  /* ---- 🔴 CAROS ---- */
  {
    id: "anthropic/claude-sonnet-4-5",
    label: "Claude Sonnet 4.5",
    tier: "caro",
    provider: "anthropic",
    modelId: "claude-sonnet-4-5",
    profile: { razonamiento: 5, codigo: 5, escritura: 5, velocidad: 3, coste: 1 },
    contextWindow: 200_000,
    vision: true,
  },
  {
    id: "anthropic/claude-opus-4-1",
    label: "Claude Opus 4.1",
    tier: "caro",
    provider: "anthropic",
    modelId: "claude-opus-4-1",
    profile: { razonamiento: 5, codigo: 5, escritura: 5, velocidad: 2, coste: 1 },
    contextWindow: 200_000,
    vision: true,
  },
  {
    id: "openai/gpt-4o",
    label: "GPT-4o",
    tier: "caro",
    provider: "openai",
    modelId: "gpt-4o",
    profile: { razonamiento: 4, codigo: 4, escritura: 4, velocidad: 4, coste: 2 },
    contextWindow: 128_000,
    vision: true,
  },

  /* ---- 🟢🟒 BYOK: el resto del mundo (el usuario trae su plan) ---- */
  {
    id: "google/gemini-2.5-flash",
    label: "Gemini 2.5 Flash",
    tier: "barato",
    provider: "google",
    modelId: "gemini-2.5-flash",
    profile: { razonamiento: 4, codigo: 4, escritura: 4, velocidad: 5, coste: 4 },
    contextWindow: 1_000_000,
    vision: true,
  },
  {
    id: "google/gemini-2.5-pro",
    label: "Gemini 2.5 Pro",
    tier: "caro",
    provider: "google",
    modelId: "gemini-2.5-pro",
    profile: { razonamiento: 5, codigo: 5, escritura: 4, velocidad: 2, coste: 2 },
    contextWindow: 1_000_000,
    vision: true,
  },
  {
    id: "groq/llama-3.3-70b-versatile",
    label: "Llama 3.3 70B (Groq)",
    tier: "barato",
    provider: "groq",
    modelId: "llama-3.3-70b-versatile",
    profile: { razonamiento: 3, codigo: 4, escritura: 3, velocidad: 5, coste: 5 },
    contextWindow: 128_000,
  },
  {
    id: "xai/grok-4",
    label: "Grok 4",
    tier: "caro",
    provider: "xai",
    modelId: "grok-4",
    profile: { razonamiento: 5, codigo: 5, escritura: 4, velocidad: 3, coste: 1 },
    contextWindow: 256_000,
    vision: true,
  },
  {
    id: "mistral/mistral-large-latest",
    label: "Mistral Large",
    tier: "caro",
    provider: "mistral",
    modelId: "mistral-large-latest",
    profile: { razonamiento: 4, codigo: 4, escritura: 4, velocidad: 4, coste: 2 },
    contextWindow: 128_000,
  },
  {
    id: "mistral/mistral-small-latest",
    label: "Mistral Small",
    tier: "barato",
    provider: "mistral",
    modelId: "mistral-small-latest",
    profile: { razonamiento: 3, codigo: 3, escritura: 4, velocidad: 5, coste: 5 },
    contextWindow: 128_000,
  },
  {
    id: "openrouter/openrouter/auto",
    label: "OpenRouter Auto",
    tier: "caro",
    provider: "openrouter",
    modelId: "openrouter/auto",
    profile: { razonamiento: 4, codigo: 4, escritura: 4, velocidad: 4, coste: 2 },
    // Auto enruta cada prompt al mejor modelo disponible con tu key.
    contextWindow: 200_000,
    vision: true,
  },
  {
    id: "together/meta-llama/Llama-3.3-70B-Instruct-Turbo",
    label: "Llama 3.3 70B Turbo (Together)",
    tier: "barato",
    provider: "together",
    modelId: "meta-llama/Llama-3.3-70B-Instruct-Turbo",
    profile: { razonamiento: 3, codigo: 4, escritura: 3, velocidad: 5, coste: 4 },
    contextWindow: 128_000,
  },
  {
    id: "qwen/qwen3-max",
    label: "Qwen3 Max",
    tier: "caro",
    provider: "qwen",
    modelId: "qwen3-max",
    profile: { razonamiento: 5, codigo: 4, escritura: 4, velocidad: 3, coste: 2 },
    contextWindow: 131_072,
  },
  {
    id: "qwen/qwen-plus",
    label: "Qwen Plus",
    tier: "barato",
    provider: "qwen",
    modelId: "qwen-plus",
    profile: { razonamiento: 4, codigo: 4, escritura: 4, velocidad: 4, coste: 4 },
    contextWindow: 131_072,
  },
  {
    id: "glm/glm-4.6",
    label: "GLM 4.6",
    tier: "barato",
    provider: "glm",
    modelId: "glm-4.6",
    profile: { razonamiento: 5, codigo: 5, escritura: 4, velocidad: 4, coste: 4 },
    contextWindow: 200_000,
  },

  /* ---- 🏠 Plataformas propias: Substanze AI + Contexto ---- */
  {
    id: "substanze/substanze-v1",
    label: "Substanze v1 (Qwen3)",
    tier: "barato",
    provider: "substanze",
    modelId: "substanze-v1",
    profile: { razonamiento: 4, codigo: 4, escritura: 4, velocidad: 4, coste: 5 },
    contextWindow: 131_072,
  },
  {
    id: "substanze/substanze-v1-pro",
    label: "Substanze v1 Pro",
    tier: "caro",
    provider: "substanze",
    modelId: "substanze-v1-pro",
    profile: { razonamiento: 5, codigo: 5, escritura: 5, velocidad: 3, coste: 3 },
    contextWindow: 131_072,
  },
  {
    id: "contexto/s-coder",
    label: "S-Coder (Qwen3 español)",
    tier: "local",
    provider: "contexto",
    modelId: "s-coder",
    profile: { razonamiento: 4, codigo: 5, escritura: 4, velocidad: 4, coste: 5 },
    contextWindow: 32_768,
  },
  {
    id: "contexto/s-media",
    label: "S-Media (audiovisual/web)",
    tier: "local",
    provider: "contexto",
    modelId: "s-media",
    profile: { razonamiento: 3, codigo: 4, escritura: 5, velocidad: 4, coste: 5 },
    contextWindow: 32_768,
  },
  {
    id: "contexto/s-research",
    label: "S-Research (I+D)",
    tier: "local",
    provider: "contexto",
    modelId: "s-research",
    profile: { razonamiento: 5, codigo: 3, escritura: 4, velocidad: 3, coste: 5 },
    contextWindow: 32_768,
  },
];

/* ------------------------------------------------------------------ */
/* Modelos locales recomendados (vía Ollama / engine)                  */
/* ------------------------------------------------------------------ */

export const LOCAL_MODELS: ModelEntry[] = [
  {
    id: "engine/deepseek-r1:latest",
    label: "DeepSeek R1 7B (orquestador)",
    tier: "local",
    provider: "engine",
    // El alias que llama al server. `llama-server --alias deepseek-r1` (auto-tuner)
    // sirve el modelo como "deepseek-r1", sin ":latest". El descriptor es la fuente
    // de verdad del id; ver src/lib/descriptor.ts.
    // 2026-08-13: cambiado desde phi4-mini (alucinaba "Godot") a deepseek-r1:7b
    // (razonador distilled de R1, pasa el test de coherencia, cabe en la 4060).
    modelId: "deepseek-r1",
    profile: { razonamiento: 5, codigo: 4, escritura: 4, velocidad: 3, coste: 5 },
  },
  {
    id: "ollama/llama3.2:3b",
    label: "Llama 3.2 3B",
    tier: "local",
    provider: "ollama",
    modelId: "llama3.2:3b",
    profile: { razonamiento: 2, codigo: 3, escritura: 3, velocidad: 5, coste: 5 },
  },
  {
    id: "ollama/qwen2.5-coder:7b",
    label: "Qwen 2.5 Coder 7B",
    tier: "local",
    provider: "ollama",
    modelId: "qwen2.5-coder:7b",
    profile: { razonamiento: 3, codigo: 5, escritura: 3, velocidad: 4, coste: 5 },
  },
];

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

/** El orquestador residente: siempre el modelo local (deepseek-r1:7b). Es el conductor. */
// 2026-08-13: cambiado desde phi4-mini (alucinaba "Godot" en probes de coherencia)
// a deepseek-r1:7b (razonador distilled de R1, valida correctamente).
export const ORCHESTRATOR_MODEL = "engine/deepseek-r1:latest";

/** Modelo por defecto para el chat de Work (un solo modelo, foco). */
export const DEFAULT_WORK_MODEL = "deepseek/deepseek-chat";

/** Máximo de modelos que el usuario puede seleccionar en una sesión de la Mesa. */
export const MAX_MODELS_PER_SESSION = 4;

/** Une catálogo de fábrica + locales + custom del store. */
export function allModels(custom: ModelEntry[] = []): ModelEntry[] {
  return [...new Map([...CATALOG_MODELS, ...LOCAL_MODELS, ...custom].map(m => [m.id, m])).values()];
}

/** Busca un modelo por id en catálogo + locales + custom. */
export function findModel(id: string, custom: ModelEntry[] = []): ModelEntry | undefined {
  return allModels(custom).find((m) => m.id === id);
}

/** Filtra modelos por tier (para los dropdowns de selección). */
export function modelsByTier(tier: Tier, custom: ModelEntry[] = []): ModelEntry[] {
  return allModels(custom).filter((m) => m.tier === tier && !isAutomaticModel(m));
}

/** Parsea "provider/modelId" → { provider, modelId }. Acepta ids con slashes en modelId. */
export function parseModelId(id: string): { provider: ProviderId; modelId: string } | null {
  const slash = id.indexOf("/");
  if (slash === -1) return null;
  const prov = id.slice(0, slash);
  const modelId = id.slice(slash + 1);
  if (!isValidProvider(prov)) return null;
  return { provider: prov as ProviderId, modelId };
}

export function isValidProvider(id: string): id is ProviderId {
  return id in PROVIDERS;
}

/** Score ponderado de un modelo para un rol — lo usa el orquestador al asignar. */
export function scoreForRole(
  model: ModelEntry,
  weights: Partial<ModelProfile>
): number {
  let score = 0;
  let total = 0;
  for (const key of Object.keys(weights) as (keyof ModelProfile)[]) {
    const w = weights[key];
    if (w == null) continue;
    score += (model.profile[key] ?? 0) * w;
    total += w;
  }
  return total > 0 ? score / total : 0;
}

export const TIER_META: Record<Tier, { label: string; emoji: string; color: string }> = {
  barato: { label: "Baratos", emoji: "🟢", color: "text-mint-400" },
  caro: { label: "Caros", emoji: "🔴", color: "text-rose-400" },
  local: { label: "Locales", emoji: "🔵", color: "text-brand-400" },
};

/** Router aliases do not name a concrete model selected by the user. */
export function isAutomaticModel(model: Pick<ModelEntry, 'provider' | 'modelId'> | undefined): boolean {
  return !!model && (['auto', 'openrouter/auto', 'openrouter/free'].includes(model.modelId.toLowerCase()) || /^.*\/auto$/.test(model.modelId.toLowerCase()));
}

