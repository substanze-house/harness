/**
 * Keys File — Depadua House
 *
 * Carga las API keys EN RUNTIME desde un archivo local del usuario:
 *   1. %LOCALAPPDATA%\<identifier>\keys.env   (app instalada)
 *   2. ./.env del repo                        (desarrollo, `tauri dev`)
 * La lectura la hace el comando Rust `load_env_keys` (lib.rs): el plugin-fs
 * no puede alcanzar el cwd del repo en dev por el scope de capacidades.
 *
 * Esto reemplaza las variables VITE_*: Vite las hornea dentro del bundle JS
 * distribuible, así que cualquiera con el .exe podría extraerlas. Con este
 * módulo, las keys NUNCA viajan en el binario.
 */

import { platform } from "@/lib/platform";
import type { ApiKeys } from "@/stores/settings";

/** Mapeo var-de-entorno → campo del ApiKeys. Acepta nombres con y sin VITE_. */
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

let fileKeys: Partial<ApiKeys> = {};
let initialized = false;

/**
 * Carga (una sola vez, al arrancar) las keys del archivo. No lanza:
 * fuera de Tauri (navegador puro, vitest) queda sin archivo.
 */
export async function initKeysFile(): Promise<void> {
  if (initialized) return;
  initialized = true;
  try {
    const raw = await platform.loadEnvKeys();
    for (const [envName, value] of Object.entries(raw ?? {})) {
      const field = ENV_TO_KEY[envName];
      if (field && value && value.trim()) fileKeys[field] = value.trim();
    }
    const n = Object.keys(fileKeys).length;
    if (n > 0) console.log(`[keys-file] ${n} keys cargadas desde archivo local`);
  } catch (e) {
    console.warn("[keys-file] no disponible en este entorno:", e);
  }
}

/** Keys cargadas del archivo (síncrono; vacío hasta que corra initKeysFile). */
export function keysFromFile(): Partial<ApiKeys> {
  return fileKeys;
}

/** ¿Ya se intentó la carga? (para tests y diagnósticos) */
export function keysFileInitialized(): boolean {
  return initialized;
}
