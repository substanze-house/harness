/**
 * Tests del camino "sin provider" — la regla de producción:
 * sin keys y sin motor local, el chat LANZA NoProviderError.
 * Nunca devuelve una respuesta demo fingida.
 * Ejecutar:  npx tsx --test tests/no-provider.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";

/* ------------------------------------------------------------------ */
/* Stubs de entorno (el webview tiene localStorage; Node no)           */
/* ------------------------------------------------------------------ */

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

const KEY_ENV_VARS = [
  "DEEPSEEK_API_KEY", "VITE_DEEPSEEK_API_KEY",
  "KIMI_API_KEY", "VITE_KIMI_API_KEY",
  "MINIMAX_API_KEY", "VITE_MINIMAX_API_KEY",
  "ANTHROPIC_API_KEY", "VITE_ANTHROPIC_API_KEY",
  "OPENAI_API_KEY", "VITE_OPENAI_API_KEY",
  "ELEVENLABS_API_KEY", "VITE_ELEVENLABS_API_KEY",
  "STABILITY_API_KEY", "VITE_STABILITY_API_KEY",
  "REPLICATE_API_KEY", "VITE_REPLICATE_API_KEY",
];

function clearAllKeys() {
  for (const v of KEY_ENV_VARS) delete (process.env as any)[v];
  stubLocalStorage(); // sin settings persistidos → sin keys de UI
}

/* Importar DESPUÉS de stubear (los módulos leen localStorage en runtime). */
clearAllKeys();
const { complete, isNoProviderError, NoProviderError } = await import("../src/lib/ai-client.ts");

/* ------------------------------------------------------------------ */

test("isNoProviderError reconoce los mensajes históricos de 'sin provider'", () => {
  assert.equal(isNoProviderError(new Error('ningún proveedor: el modelo necesita una API key para "deepseek"')), true);
  assert.equal(isNoProviderError(new Error("policy: no local provider")), true);
  assert.equal(isNoProviderError(new Error("anthropic: falta la API key (configúrala en Settings)")), true);
  assert.equal(isNoProviderError(new Error("network timeout")), false);
  assert.equal(isNoProviderError(null), false);
});

test("NoProviderError lleva el código NO_PROVIDER para la UI", () => {
  const e = new NoProviderError();
  assert.equal(e.code, "NO_PROVIDER");
  assert.equal(e.name, "NoProviderError");
  assert.equal(isNoProviderError(e), true);
});

test("complete() sin ninguna key LANZA NoProviderError — no respuesta demo", async () => {
  clearAllKeys();
  await assert.rejects(
    complete({
      model: "deepseek/deepseek-chat",
      messages: [{ role: "user", content: "hola" }],
    }),
    (err: any) => err instanceof NoProviderError && err.code === "NO_PROVIDER"
  );
});

test("complete() sin key de Anthropic también es NoProviderError (no demo)", async () => {
  clearAllKeys();
  await assert.rejects(
    complete({
      model: "anthropic/claude-sonnet-4-5",
      messages: [{ role: "user", content: "hola" }],
    }),
    (err: any) => isNoProviderError(err)
  );
});
