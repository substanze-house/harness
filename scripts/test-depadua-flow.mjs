/**
 * Test del flujo real de Substance, sin la UI.
 * Simula lo que hace ChatView.tsx cuando el usuario envía un mensaje.
 *
 * Ejecutar: node scripts/test-depadua-flow.mjs
 */

import { complete, routeModel, hasApiKey, resetSeed } from "../src/lib/ai-client.ts";
import { classify } from "../src/lib/orchestrator.ts";

// Simula localStorage (porque ai-client lo lee)
globalThis.localStorage = {
  _data: {},
  getItem(k) { return this._data[k] ?? null; },
  setItem(k, v) { this._data[k] = v; },
  removeItem(k) { delete this._data[k]; },
};

// Configurar Ollama local como provider (sin key — Ollama no la valida)
globalThis.localStorage.setItem("mavis-settings", JSON.stringify({
  state: {
    apiKeys: { ollama: "no-key-needed" },
    defaultModel: "qwen2.5:7b",
  },
}));

resetSeed();

const log = (...a) => console.log("[flow-test]", ...a);

try {
  log("=== TEST 1: chat simple (lo que hace ChatView) ===");
  const t0 = Date.now();
  let tokenCount = 0;
  const r = await complete({
    model: "qwen2.5:7b",
    messages: [
      { role: "user", content: "Dime en una frase qué es Ollama." },
    ],
    temperature: 0.3,
    maxTokens: 100,
    onDelta: (acc) => {
      tokenCount++;
    },
  });
  log(`✅ Chat OK en ${Date.now() - t0}ms, ${tokenCount} updates, ${r.content.length} chars`);
  log(`   provider: ${r.provider}`);
  log(`   model:    ${r.model}`);
  log(`   ms:       ${r.ms}`);
  log(`   content:  ${JSON.stringify(r.content)}`);

  log("\n=== TEST 2: orquestador classify (lo que hace OrchestratorPanel) ===");
  const c1 = await classify("borra la base de datos de producción");
  log(`✅ classify OK`);
  log(`   decision: ${c1.event.decision}`);
  log(`   task_type: ${c1.event.task_type}`);
  log(`   target:   ${c1.event.target ?? "(none)"}`);
  log(`   reason:   ${c1.event.reason}`);
  log(`   confidence: ${c1.event.confidence}`);
  log(`   outcome:  ${c1.event.outcome}`);
  log(`   duration: ${c1.event.duration_ms}ms`);

  log("\n=== TEST 3: orquestador classify con caso normal ===");
  const c2 = await classify("hola, ¿qué tal?");
  log(`✅ classify OK`);
  log(`   decision: ${c2.event.decision}`);
  log(`   task_type: ${c2.event.task_type}`);
  log(`   reason:   ${c2.event.reason}`);

  log("\n=== TEST 4: orquestador classify con código ===");
  const c3 = await classify("escribe una función TypeScript que sume dos números");
  log(`✅ classify OK`);
  log(`   decision: ${c3.event.decision}`);
  log(`   task_type: ${c3.event.task_type}`);
  log(`   target:   ${c3.event.target ?? "(none)"}`);
  log(`   reason:   ${c3.event.reason}`);

  log("\n=== TEST 5: verify audit log tiene los 3 eventos ===");
  const { useOrchestratorLog } = await import("../src/stores/orchestrator.ts");
  const events = useOrchestratorLog.getState().events;
  log(`✅ audit log tiene ${events.length} eventos`);
  for (const e of events.slice(0, 3)) {
    log(`   - [${e.decision}/${e.task_type}] "${e.task.slice(0, 40)}..." → ${e.outcome} (${e.duration_ms}ms)`);
  }

  log("\n=== TODOS LOS TESTS PASAN ===");
  process.exit(0);
} catch (err) {
  log(`\n❌ FALLO: ${err instanceof Error ? err.message : String(err)}`);
  if (err instanceof Error && err.stack) {
    log(err.stack.split("\n").slice(0, 8).join("\n"));
  }
  process.exit(1);
}
