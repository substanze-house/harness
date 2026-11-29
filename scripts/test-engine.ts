/**
 * Verificación throwaway del motor propio.
 *
 * Pregunta: ¿el runtime real de Substance (SEED) puede hablar con el motor
 * propio (llama.cpp en :8080) SIN Ollama de por medio?
 *
 * Ejecutar (con Ollama APAGADO y llama-server en :8080):
 *   npx tsx scripts/test-engine.ts
 */
import { Seed } from "../src/lib/seed";

async function main() {
  // política "private": exige IA local. Si solo está el motor propio, lo elige.
  const seed = await Seed.auto({ policy: "private" });
  const p = seed.providerInfo;
  console.log(`Proveedor elegido: ${p.id}  ->  ${p.baseUrl}`);
  console.log(`Modelos que reporta: ${p.models?.join(", ") || "(ninguno listado)"}`);

  const model = p.models?.[0] ?? "phi4-mini";
  const r = await seed.complete({
    model,
    messages: [{ role: "user", content: "En una sola frase: ¿qué es un orquestador de modelos de IA?" }],
    maxTokens: 60,
    temperature: 0.3,
  });

  console.log(`\n[provider=${r.provider} · model=${r.model} · ${r.ms}ms]`);
  console.log(r.content);
}

main().catch((e) => {
  console.error("FALLO:", e?.message ?? e);
  process.exit(1);
});
