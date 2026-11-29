/**
 * Env Keys — Depadua House
 *
 * Fuentes de API keys, en orden de prioridad (mayor primero):
 *   1. UI Settings (localStorage)
 *   2. keys.env / .env leído EN RUNTIME (keys-file.ts — ver ahí el porqué)
 *   3. process.env — SOLO para scripts de Node y tests (el webview no lo tiene)
 *
 * Nunca import.meta.env: Vite hornea las VITE_* dentro del bundle JS.
 *
 * Prioridad en el runtime: UI Settings (localStorage) > archivo > process.env.
 * El caller (envKeysConStore) hace el merge.
 */

import type { ApiKeys } from "@/stores/settings";
import { keysFromFile } from "./keys-file";

/** Mapeo de var de entorno → campo del ApiKeys (nombres sin VITE_). */
const ENV_TO_KEY: Record<string, keyof ApiKeys> = {
  DEEPSEEK_API_KEY: "deepseek",
  VITE_DEEPSEEK_API_KEY: "deepseek",
  KIMI_API_KEY: "kimi",
  VITE_KIMI_API_KEY: "kimi",
  MINIMAX_API_KEY: "minimax",
  VITE_MINIMAX_API_KEY: "minimax",
  ANTHROPIC_API_KEY: "anthropic",
  VITE_ANTHROPIC_API_KEY: "anthropic",
  OPENAI_API_KEY: "openai",
  VITE_OPENAI_API_KEY: "openai",
  GEMINI_API_KEY: "google",
  VITE_GEMINI_API_KEY: "google",
  GOOGLE_API_KEY: "google",
  VITE_GOOGLE_API_KEY: "google",
  GROQ_API_KEY: "groq",
  VITE_GROQ_API_KEY: "groq",
  XAI_API_KEY: "xai",
  VITE_XAI_API_KEY: "xai",
  MISTRAL_API_KEY: "mistral",
  VITE_MISTRAL_API_KEY: "mistral",
  OPENROUTER_API_KEY: "openrouter",
  VITE_OPENROUTER_API_KEY: "openrouter",
  TOGETHER_API_KEY: "together",
  VITE_TOGETHER_API_KEY: "together",
  QWEN_API_KEY: "qwen",
  VITE_QWEN_API_KEY: "qwen",
  DASHSCOPE_API_KEY: "qwen",
  VITE_DASHSCOPE_API_KEY: "qwen",
  GLM_API_KEY: "glm",
  VITE_GLM_API_KEY: "glm",
  ZAI_API_KEY: "glm",
  VITE_ZAI_API_KEY: "glm",
  SUBSTANZE_API_KEY: "substanze",
  VITE_SUBSTANZE_API_KEY: "substanze",
  CONTEXTO_API_KEY: "contexto",
  VITE_CONTEXTO_API_KEY: "contexto",
  CUSTOM_API_KEY: "custom",
  VITE_CUSTOM_API_KEY: "custom",
  ELEVENLABS_API_KEY: "elevenlabs",
  VITE_ELEVENLABS_API_KEY: "elevenlabs",
  STABILITY_API_KEY: "stability",
  VITE_STABILITY_API_KEY: "stability",
  REPLICATE_API_KEY: "replicate",
  VITE_REPLICATE_API_KEY: "replicate",
};

/**
 * Devuelve las keys presentes en el archivo runtime + process.env
 * (scripts/tests). En el webview process.env no existe — el guard lo maneja.
 */
export function envKeys(): Partial<ApiKeys> {
  const procEnv = (typeof process !== "undefined" && process.env) || {};
  const out: Partial<ApiKeys> = { ...keysFromFile() };
  for (const [envName, keyField] of Object.entries(ENV_TO_KEY)) {
    const v = procEnv[envName];
    if (v && typeof v === "string" && v.trim().length > 0) {
      out[keyField] = v.trim();
    }
  }
  // Back-compat: el campo legacy "MiniMax" (capital) — si hay key de minimax,
  // también la exponemos bajo MiniMax para el router viejo.
  if (out.minimax) out.MiniMax = out.minimax;
  return out;
}

/**
 * Merge: las keys de UI ganan al archivo/env. Si una key está en ambos, se
 * queda la de UI (el usuario la sobreescribió explícitamente).
 */
export function envKeysConStore(storeKeys: ApiKeys): ApiKeys {
  return { ...envKeys(), ...storeKeys };
}

/** ¿Hay ALGUNA key (archivo o process.env)? */
export function tieneAlgunaKey(): boolean {
  return Object.values(envKeys()).some(Boolean);
}

/**
 * Devuelve la lista de providers que TIENEN key vía archivo/env (para
 * mostrarlo en la UI de Settings: "cargada desde keys.env").
 */
export function providersDesdeEnv(): string[] {
  return Object.keys(envKeys());
}
