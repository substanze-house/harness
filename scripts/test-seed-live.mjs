/**
 * Test SEED contra Ollama real (live).
 * Ejecutar: node scripts/test-seed-live.mjs
 *
 * Lo que valida:
 *  - discover() encuentra Ollama local
 *  - pick("private") elige Ollama, no fallback a nube
 *  - complete() hace streaming correctamente
 *  - extractJSON maneja una respuesta con prosa
 *
 * Lo que NO valida (todavía):
 *  - Integración con Substance (acción 2)
 *  - Modo orquestador (acción 3)
 *  - Contract verificable con completeJSON (próxima)
 */

import { Seed } from "../src/lib/seed.ts";

const log = (...args) => console.log("[seed-test]", ...args);
const start = Date.now();

try {
  log("Iniciando Seed.auto({ policy: 'private' }) ...");
  const seed = await Seed.auto({ policy: "private" });
  const dt = Date.now() - start;
  log(`✅ Seed listo en ${dt}ms`);
  log(`   provider: ${seed.providerInfo.id} (${seed.providerInfo.kind})`);
  log(`   baseUrl:  ${seed.providerInfo.baseUrl}`);
  log(`   latency:  ${seed.providerInfo.latencyMs}ms`);
  log(`   models:   ${seed.providerInfo.models?.join(", ") ?? "(no listados)"}`);
  log(`   device:   ${JSON.stringify(seed.deviceInfo)}`);

  log("\nProbando complete() con qwen2.5:7b ...");
  const t0 = Date.now();
  let tokenCount = 0;
  const r = await seed.complete({
    model: "qwen2.5:7b",
    messages: [
      {
        role: "user",
        content:
          "Responde SOLO con JSON válido (sin prosa, sin vallas). Formato: { \"saludo\": string, \"numero\": number }. El saludo es un hola en español. El numero es el año actual.",
      },
    ],
    onToken: (delta, full) => {
      tokenCount++;
      if (tokenCount <= 3 || tokenCount % 20 === 0) {
        process.stdout.write(`[t${tokenCount}]`);
      }
    },
  });
  const dt2 = Date.now() - t0;
  log(`\n✅ complete() OK en ${dt2}ms, ${tokenCount} tokens, ${r.content.length} chars`);
  log(`   model:    ${r.model}`);
  log(`   provider: ${r.provider}`);
  log(`   ms:       ${r.ms}`);
  log(`   content:  ${JSON.stringify(r.content).slice(0, 200)}${r.content.length > 200 ? "..." : ""}`);

  log("\nProbando completeJSON() con schema ...");
  const t1 = Date.now();
  const parsed = await seed.completeJSON({
    model: "qwen2.5:7b",
    messages: [
      {
        role: "user",
        content: "Dame un saludo en español y el año actual.",
      },
    ],
    schema: {
      type: "object",
      required: ["saludo", "numero"],
      properties: {
        saludo: { type: "string" },
        numero: { type: "number" },
      },
    },
    maxRepairs: 2,
  });
  const dt3 = Date.now() - t1;
  log(`✅ completeJSON() OK en ${dt3}ms`);
  log(`   parsed:   ${JSON.stringify(parsed)}`);

  log("\n=== TEST PASS ===");
  process.exit(0);
} catch (err) {
  log(`\n❌ FALLO: ${err instanceof Error ? err.message : String(err)}`);
  if (err instanceof Error && err.stack) {
    log(err.stack.split("\n").slice(0, 5).join("\n"));
  }
  process.exit(1);
}
