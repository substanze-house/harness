/**
 * Tests BYOK — "cada cual usa quien quiera": routing de los providers
 * nuevos (Gemini, Groq, xAI, Mistral, OpenRouter, Together, Qwen, GLM,
 * LM Studio) y del provider Custom (cualquier endpoint OpenAI-compatible).
 * Ejecutar:  npx tsx --test tests/byok-providers.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";

function stubLocalStorage(data: Record<string, string> = {}) {
  const store = { ...data };
  (globalThis as any).localStorage = {
    getItem: (k: string) => (k in store ? store[k] : null),
    setItem: (k: string, v: string) => {
      store[k] = v;
    },
    removeItem: (k: string) => {
      delete store[k];
    },
  };
}

stubLocalStorage();
const { PROVIDERS, CATALOG_MODELS, parseModelId, isValidProvider } = await import(
  "../src/lib/model-catalog.ts"
);
const { resolveProvider, modelNeedsKey, isModelReady, providerHasKey } = await import(
  "../src/lib/provider-router.ts"
);
const { probeProvider } = await import("../src/lib/probe-provider.ts");

/* ------------------------------------------------------------------ */
/* Catálogo                                                            */
/* ------------------------------------------------------------------ */

test("el catálogo incluye los providers BYOK", () => {
  for (const id of [
    "google", "groq", "xai", "mistral", "openrouter", "together", "qwen", "glm",
    "lmstudio", "custom",
  ]) {
    assert.ok(isValidProvider(id), `falta el provider ${id}`);
    assert.ok(PROVIDERS[id].baseUrl !== undefined || id === "custom", `${id} sin baseUrl`);
  }
});

test("cada modelo de fábrica apunta a un provider válido y id/modelId casan", () => {
  for (const m of CATALOG_MODELS) {
    assert.ok(isValidProvider(m.provider), `provider inválido: ${m.provider}`);
    assert.ok(m.id.startsWith(`${m.provider}/`), `id ${m.id} no casa con provider ${m.provider}`);
  }
});

/* ------------------------------------------------------------------ */
/* Router                                                              */
/* ------------------------------------------------------------------ */

test("resolveProvider enruta Groq con su baseUrl y key", () => {
  const r = resolveProvider("groq/llama-3.3-70b-versatile", { groq: "gsk_x" }, {});
  assert.ok(r);
  assert.equal(r.providerId, "groq");
  assert.equal(r.baseUrl, "https://api.groq.com/openai/v1");
  assert.equal(r.apiKey, "gsk_x");
  assert.equal(r.modelId, "llama-3.3-70b-versatile");
});

test("resolveProvider enruta Gemini vía su endpoint OpenAI-compatible", () => {
  const r = resolveProvider("google/gemini-2.5-flash", { google: "AIza_x" }, {});
  assert.ok(r);
  assert.equal(r.baseUrl, "https://generativelanguage.googleapis.com/v1beta/openai");
  assert.equal(r.wireProtocol, "openai");
});

test("modelIds con slash (Together) se parsean completos", () => {
  const parsed = parseModelId("together/meta-llama/Llama-3.3-70B-Instruct-Turbo");
  assert.ok(parsed);
  assert.equal(parsed.provider, "together");
  assert.equal(parsed.modelId, "meta-llama/Llama-3.3-70B-Instruct-Turbo");
});

test("custom sin override usa baseUrl vacía; con override usa la del usuario", () => {
  const sin = resolveProvider("custom/mi-modelo", { custom: "k" }, {});
  assert.ok(sin);
  assert.equal(sin.baseUrl, "");
  const con = resolveProvider("custom/mi-modelo", { custom: "k" }, { custom: "https://mi.host/v1" });
  assert.ok(con);
  assert.equal(con.baseUrl, "https://mi.host/v1");
});

test("un override de baseUrl VACÍO se ignora (cae al default del provider)", () => {
  const r = resolveProvider("deepseek/deepseek-chat", { deepseek: "sk" }, { deepseek: "   " });
  assert.ok(r);
  assert.equal(r.baseUrl, "https://api.deepseek.com/v1");
});

test("LM Studio es local: no necesita key y está ready sin nada", () => {
  assert.equal(modelNeedsKey("lmstudio/mi-modelo"), false);
  assert.equal(isModelReady("lmstudio/mi-modelo", {}), true);
  assert.equal(modelNeedsKey("openai/gpt-4o"), true);
});

test("providerHasKey detecta las keys nuevas", () => {
  assert.equal(providerHasKey("openrouter", { openrouter: "sk-or-x" }), true);
  assert.equal(providerHasKey("qwen", {}), false);
});

/* ------------------------------------------------------------------ */
/* Probe                                                              */
/* ------------------------------------------------------------------ */

test("probe de custom sin baseUrl: error claro, sin fetch", async () => {
  const r = await probeProvider("custom", "sk-x", "");
  assert.equal(r.ok, false);
  assert.match(r.detail, /Base URL/);
});
