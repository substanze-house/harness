/**
 * diagnose-razonar.ts — captura el RAW de phi4-mini ante el prompt del planificador.
 *
 * No aserta nada. Solo llama y vuelca lo que el modelo devuelve + un diagnóstico
 * del parseo, para saber si el fallo de razonar() es:
 *   - capa-prompt (inventa nombres de especialistas),
 *   - capa-briefing (envuelve JSON en markdown / trunca),
 *   - o capa-modelo (incoherencia real → ahí sí un modelo más grande ayuda).
 *
 *   npx tsx scripts/diagnose-razonar.ts
 */
globalThis.localStorage = {
  _data: {} as Record<string, string>,
  getItem(k: string) { return (this as any)._data[k] ?? null; },
  setItem(k: string, v: string) { (this as any)._data[k] = v; },
  removeItem(k: string) { delete (this as any)._data[k]; },
} as any;

import { complete } from "@/lib/ai-client";
import { PROMPT_PLANIFICADOR } from "@/lib/orchestrator-prompts";
import { ORCHESTRATOR_MODEL } from "@/lib/model-catalog";
import { getSpecialist } from "@/lib/specialists";

async function main() {
  const idea =
    "Escribe una landing page de una sola sección para una cafetería local, con hero, horario y un botón de reserva.";

  const r = await complete({
    model: ORCHESTRATOR_MODEL,
    systemPrompt: PROMPT_PLANIFICADOR,
    messages: [{ role: "user", content: idea }],
    temperature: 0.5,
    maxTokens: 1000,
  });

  console.log("=== provider:", r.provider, " ms:", r.ms, "===");
  console.log("=== RAW del modelo (entre cercas) ===");
  console.log("```");
  console.log(r.content);
  console.log("```");
  console.log("");

  // Diagnóstico del parseo (réplica de parsePropuesta, explicando rechazos).
  const raw = r.content;
  const first = raw.indexOf("{");
  const last = raw.lastIndexOf("}");
  const noJson = first === -1 || last <= first;
  console.log("=== diagnóstico del parseo ===");

  if (noJson) {
    console.log("JSON no encontrado. Pistas:");
    console.log("  -", raw.includes("{") ? "hay '{' pero no cierra un objeto válido" : "no hay '{' en la respuesta");
    console.log("  -", raw.includes("```") ? "la respuesta tiene cercas markdown (```)" : "sin cercas markdown");
    console.log("  -", raw.length > 80 ? "la respuesta es prosa, no JSON" : "respuesta muy corta");
    console.log("\n→ HIPÓTESIS: capa briefing (el modelo no aisló el JSON). No requiere modelo más grande.");
    return;
  }

  let parsed: any;
  try {
    parsed = JSON.parse(raw.slice(first, last + 1));
  } catch (e: any) {
    console.log("JSON presente pero inválido:", e.message);
    console.log("  fragmento:", raw.slice(first, last + 1).slice(0, 250));
    console.log("\n→ HIPÓTESIS: el modelo truncó o mezcló JSON. Probar maxTokens más alto o prompt más corto.");
    return;
  }

  const VALID_TIER = ["barato", "mix", "caro"];
  const tier = VALID_TIER.includes(parsed.tier_recomendado)
    ? parsed.tier_recomendado
    : "(inválido: " + parsed.tier_recomendado + ")";
  const espCrudo: any[] = Array.isArray(parsed.especialistas) ? parsed.especialistas : [];

  console.log("JSON válido. tier:", tier, " análisis presente:", typeof parsed.analisis === "string");
  console.log("Especialistas crudos:", espCrudo.length);
  for (const [i, e] of espCrudo.entries()) {
    const nombre = e?.especialista;
    let veredicto: string;
    if (typeof nombre !== "string") veredicto = "❌ 'especialista' no es string";
    else if (typeof e?.tarea_asignada !== "string") veredicto = "❌ falta 'tarea_asignada'";
    else if (getSpecialist(nombre) !== undefined) veredicto = "✅ aceptado";
    else
      veredicto = `❌ "${nombre}" no está en el catálogo (válidos: arquitecto, frontend, backend, datos, diseno, qa, seguridad, devops)`;
    console.log(`  [${i}] nombre="${nombre}"  tarea="${String(e?.tarea_asignada ?? "").slice(0, 50)}"  → ${veredicto}`);
  }

  const aceptados = espCrudo.filter(
    (e) => typeof e?.especialista === "string" && typeof e?.tarea_asignada === "string" && getSpecialist(e.especialista) !== undefined
  ).length;
  console.log(
    `\n→ ${aceptados > 0 ? "PARSEARÍA BIEN (razonar no lanzaría)" : "LANZARÍA 'sin especialistas conocidos'"}`
  );
  if (aceptados === 0 && espCrudo.length > 0) {
    console.log("→ HIPÓTESIS: capa prompt — el modelo inventó ids. Arreglar = normalizar nombres, no modelo más grande.");
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
