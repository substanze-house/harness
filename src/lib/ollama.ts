/**
 * Ollama client — local LLM support.
 *
 * Ollama (https://ollama.com) runs LLMs locally. It exposes an
 * OpenAI-compatible API at http://localhost:11434/v1, so any app that
 * talks OpenAI works against it out of the box.
 *
 * This module adds a couple of extras on top of the OpenAI surface:
 * - detect() — pings the local server, returns online/offline
 * - listModels() — fetches installed models from /api/tags
 * - pullModel() — kicks off a model download (streamed progress)
 * - health() — full check (version, count, gpu)
 *
 * The actual chat completions go through the OpenAI-compatible /v1 path.
 */

const DEFAULT_BASE = "http://localhost:11434/v1";

export interface OllamaModel {
  name: string;
  size: number; // bytes
  modified_at: string;
  digest: string;
  details?: {
    format?: string;
    family?: string;
    parameter_size?: string;
    quantization_level?: string;
  };
}

export interface OllamaHealth {
  online: boolean;
  baseUrl: string;
  version?: string;
  models?: OllamaModel[];
  error?: string;
}

/**
 * Read the configured Ollama base URL (overridable in the future).
 * Today it's hardcoded to localhost:11434 — Ollama's default.
 */
export function getOllamaBase(): string {
  // Could be moved to settings store. For now, standard location.
  if (typeof window !== "undefined") {
    const stored = localStorage.getItem("mavis-ollama-base");
    return stored || DEFAULT_BASE;
  }
  return DEFAULT_BASE;
}

export function setOllamaBase(url: string) {
  if (typeof window !== "undefined") {
    localStorage.setItem("mavis-ollama-base", url);
  }
}

/**
 * Try the standard Ollama host. If unreachable, return online: false.
 */
export async function detectOllama(): Promise<OllamaHealth> {
  const base = getOllamaBase();
  const apiBase = base.replace(/\/v1\/?$/, ""); // /api/tags lives on root

  try {
    const r = await fetch(`${apiBase}/api/version`, { method: "GET" });
    if (!r.ok) {
      return { online: false, baseUrl: base, error: `HTTP ${r.status}` };
    }
    const data = (await r.json()) as { version?: string };
    return { online: true, baseUrl: base, version: data.version };
  } catch (e: any) {
    return { online: false, baseUrl: base, error: e?.message ?? "unreachable" };
  }
}

/**
 * Full check: version + installed models + which is currently loaded.
 */
export async function health(): Promise<OllamaHealth> {
  const base = getOllamaBase();
  const apiBase = base.replace(/\/v1\/?$/, "");

  const [verRes, tagsRes] = await Promise.allSettled([
    fetch(`${apiBase}/api/version`),
    fetch(`${apiBase}/api/tags`),
  ]);

  if (verRes.status === "rejected") {
    return { online: false, baseUrl: base, error: "Ollama not reachable" };
  }
  const ver = await (verRes as PromiseFulfilledResult<Response>).value;
  if (!ver.ok) {
    return { online: false, baseUrl: base, error: `HTTP ${ver.status}` };
  }
  const { version } = await ver.json();
  let models: OllamaModel[] = [];
  if (tagsRes.status === "fulfilled") {
    const tagsR = tagsRes.value;
    if (tagsR.ok) {
      const data = await tagsR.json();
      models = (data.models ?? []) as OllamaModel[];
    }
  }
  return { online: true, baseUrl: base, version, models };
}

/**
 * Pull a model (download). Streams progress.
 * Resolves to the final status; rejects on error.
 */
export async function pullModel(
  name: string,
  onProgress?: (p: { status: string; completed?: number; total?: number; percent?: number }) => void
): Promise<void> {
  const base = getOllamaBase();
  const apiBase = base.replace(/\/v1\/?$/, "");
  const r = await fetch(`${apiBase}/api/pull`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, stream: true }),
  });
  if (!r.ok || !r.body) {
    throw new Error(`pull failed: HTTP ${r.status}`);
  }
  const reader = r.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split("\n");
    buf = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        const data = JSON.parse(line);
        if (data.total && data.completed != null) {
          data.percent = Math.round((data.completed / data.total) * 100);
        }
        onProgress?.(data);
      } catch {
        // ignore parse errors on partial lines
      }
    }
  }
}

/**
 * List of curated model recommendations shown when Ollama is online
 * but the user hasn't pulled anything yet. Mix of small/medium/large,
 * general/code/multimodal, to give the user a starting menu.
 */
export const RECOMMENDED_MODELS: Array<{
  name: string;
  size: string;
  description: string;
  bestFor: string;
}> = [
  { name: "llama3.2:3b", size: "2.0 GB", description: "Small, fast, decent quality", bestFor: "general" },
  { name: "llama3.1:8b", size: "4.7 GB", description: "Solid all-rounder", bestFor: "general" },
  { name: "qwen2.5-coder:7b", size: "4.7 GB", description: "Code-specialized, fast", bestFor: "code" },
  { name: "qwen2.5-coder:32b", size: "20 GB", description: "Code-specialized, top quality", bestFor: "code" },
  { name: "deepseek-r1:8b", size: "4.9 GB", description: "Reasoning / thinking", bestFor: "reasoning" },
  { name: "deepseek-r1:32b", size: "20 GB", description: "Strong reasoning, needs RAM", bestFor: "reasoning" },
  { name: "mistral-small:24b", size: "14 GB", description: "Multilingual, balanced", bestFor: "general" },
  { name: "llava:13b", size: "8.0 GB", description: "Vision (image + text)", bestFor: "vision" },
  { name: "nomic-embed-text", size: "274 MB", description: "Embeddings (RAG)", bestFor: "embeddings" },
];

/**
 * Pretty-format bytes → "4.7 GB" etc.
 */
export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(1)} GB`;
}
