/**
 * Tests del harness — las tres reglas de la plataforma:
 *   1. Substanze y Contexto como providers nativos (cloud + local).
 *   2. Endpoints LOCALES sin key (vLLM, LM Studio, Contexto Sc…).
 *   3. Detección de modelos vía GET /models.
 * Ejecutar:  npx tsx --test tests/harness.test.ts
 */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

/* ---------------- Stubs de entorno ---------------- */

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

const calls: Array<{ url: string; init: any }> = [];
(globalThis as any).fetch = async (url: any, init: any = {}) => {
  calls.push({ url: String(url), init });
  if (String(url).endsWith("/models")) {
    return new Response(
      JSON.stringify({ data: [{ id: "modelo-b" }, { id: "modelo-a" }, { id: "modelo-a" }] }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  }
  throw new Error(`fetch inesperado: ${url}`);
};

const KEY_ENV_VARS = [
  "DEEPSEEK_API_KEY", "KIMI_API_KEY", "MINIMAX_API_KEY", "ANTHROPIC_API_KEY",
  "OPENAI_API_KEY", "ELEVENLABS_API_KEY", "STABILITY_API_KEY", "REPLICATE_API_KEY",
  "SUBSTANZE_API_KEY", "CONTEXTO_API_KEY",
];

function clearEnv() {
  for (const v of KEY_ENV_VARS) delete (process.env as any)[v];
}

stubLocalStorage();
clearEnv();
const { PROVIDERS } = await import("../src/lib/model-catalog.ts");
const { resolveProvider, modelNeedsKey, isLocalUrl, isModelReady } = await import(
  "../src/lib/provider-router.ts"
);
const { probeProvider } = await import("../src/lib/probe-provider.ts");
const { listProviderModels } = await import("../src/lib/model-discovery.ts");
const { isModelReady: isModelReadyAi } = await import("../src/lib/ai-client.ts");

beforeEach(() => {
  calls.length = 0;
  clearEnv();
  stubLocalStorage();
});

/* ---------------- 1. Substanze y Contexto nativos ---------------- */

test("Substanze AI: routing al gateway con key sk-sub-", () => {
  const r = resolveProvider("substanze/substanze-v1", { substanze: "sk-sub-123" }, {});
  assert.ok(r);
  assert.equal(r.baseUrl, "https://api.substanze.ai/v1");
  assert.equal(r.apiKey, "sk-sub-123");
  assert.equal(r.modelId, "substanze-v1");
  assert.equal(r.wireProtocol, "openai");
});

test("Substanze en dev local: override de Base URL a localhost:8000", () => {
  const r = resolveProvider(
    "substanze/substanze-v1",
    { substanze: "sk-sub-123" },
    { substanze: "http://localhost:8000/v1" }
  );
  assert.ok(r);
  assert.equal(r.baseUrl, "http://localhost:8000/v1");
});

test("Contexto: runtime local por defecto (127.0.0.1:8765), sin key", () => {
  const r = resolveProvider("contexto/s-coder", {}, {});
  assert.ok(r);
  assert.equal(r.baseUrl, "http://127.0.0.1:8765/v1");
  assert.equal(modelNeedsKey("contexto/s-coder"), false);
});

test("Contexto en cloud: override al gateway del VPS con key sk-es-", () => {
  const r = resolveProvider(
    "contexto/s-coder",
    { contexto: "sk-es-456" },
    { contexto: "https://mi-vps.ejemplo:9000/v1" }
  );
  assert.ok(r);
  assert.equal(r.baseUrl, "https://mi-vps.ejemplo:9000/v1");
  assert.equal(r.apiKey, "sk-es-456");
});

/* ---------------- 2. Regla: local no necesita key ---------------- */

test("isLocalUrl distingue local de remoto", () => {
  assert.equal(isLocalUrl("http://127.0.0.1:8765/v1"), true);
  assert.equal(isLocalUrl("http://localhost:1234/v1"), true);
  assert.equal(isLocalUrl("http://localhost:8000"), true);
  assert.equal(isLocalUrl("https://api.substanze.ai/v1"), false);
  assert.equal(isLocalUrl(""), false);
});

test("un modelo custom apuntando a un servidor local vLLM está listo sin key", () => {
  stubLocalStorage({
    "mavis-settings": JSON.stringify({
      state: { apiKeys: {}, apiBaseUrls: { custom: "http://localhost:9999/v1" } },
    }),
  });
  assert.equal(modelNeedsKey("custom/mi-modelo"), true); // custom en general pide key…
  assert.equal(isModelReadyAi("custom/mi-modelo"), true); // …pero endpoint local = listo
});

test("probe: endpoint local sin key se puede probar (sin Authorization)", async () => {
  const r = await probeProvider("contexto", "", undefined);
  assert.equal(r.ok, true);
  assert.match(r.detail, /local/);
  const call = calls.find((c) => c.url.includes("8765"));
  assert.ok(call, "debe llamar a /models del runtime local");
  assert.equal(call.init.headers?.Authorization, undefined);
});

test("probe: remoto sin key no se prueba", async () => {
  const r = await probeProvider("substanze", "", undefined);
  assert.equal(r.ok, false);
  assert.equal(r.detail, "sin clave");
  assert.equal(calls.length, 0);
});

/* ---------------- 3. Detección de modelos ---------------- */

test("listProviderModels: GET /models con key, ids únicos y ordenados", async () => {
  stubLocalStorage({
    "mavis-settings": JSON.stringify({
      state: { apiKeys: { substanze: "sk-sub-x" }, apiBaseUrls: { substanze: "http://localhost:8000/v1" } },
    }),
  });
  const ids = await listProviderModels("substanze");
  assert.deepEqual(ids, ["modelo-a", "modelo-b"]);
  const call = calls.find((c) => c.url === "http://localhost:8000/v1/models");
  assert.ok(call);
  assert.equal(call.init.headers.Authorization, "Bearer sk-sub-x");
});

test("listProviderModels: Anthropic explica que no lista — error accionable", async () => {
  await assert.rejects(listProviderModels("anthropic"), /Modelos propios/);
});

test("listProviderModels: custom sin Base URL → error claro", async () => {
  await assert.rejects(listProviderModels("custom"), /Base URL/);
});

test("REGRESIÓN: Detectar usa la key del keys-file cuando la UI está vacía", async () => {
  // El bug: listProviderModels solo leía las keys del store (UI) — con las
  // keys viviendo en keys.env, "Detectar modelos" iba sin Authorization.
  process.env.OPENAI_API_KEY = "sk-file-key";
  stubLocalStorage({
    "mavis-settings": JSON.stringify({
      state: { apiKeys: {}, apiBaseUrls: { substanze: "http://localhost:8000/v1" } },
    }),
  });
  process.env.SUBSTANZE_API_KEY = "sk-sub-file";
  const ids = await listProviderModels("substanze");
  assert.deepEqual(ids, ["modelo-a", "modelo-b"]);
  const call = calls.find((c) => c.url === "http://localhost:8000/v1/models");
  assert.ok(call, "debe llamar al endpoint con override");
  assert.equal(
    call.init.headers.Authorization,
    "Bearer sk-sub-file",
    "la key del archivo debe viajar en el header"
  );
});
