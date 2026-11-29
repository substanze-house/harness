/**
 * diagnose-reasoning.ts — ¿dónde está el cuello de razonamiento de phi4-mini?
 *
 * Ejecuta El Despacho de verdad (mismas funciones de producción: destilar →
 * razonar → ejecutarPlan) y vuelca el RAW de cada intervención del debate y del
 * ejecutor. Luego analiza señales para distinguir:
 *
 *   - CAPA ESTRUCTURA (arregla fine-tune de razonador): el modelo no organiza su
 *     razonamiento como un orquestador — divaga, no sigue el rol, mezcla, etc.
 *   - CAPA FONDO (no arregla fine-tune): el modelo entiende la estructura pero
 *     se queda corto de capacidad — ideas genéricas, sin profundidad, errores.
 *
 * Esto es lo que decide si un fine-tune de phi4-mini vale la pena. No asumas:
 * míralo. (HANDBOOK §1: diagnostica la capa antes de actuar.)
 *
 *   npx tsx scripts/diagnose-reasoning.ts
 */
globalThis.localStorage = {
  _data: {} as Record<string, string>,
  getItem(k: string) { return (this as any)._data[k] ?? null; },
  setItem(k: string, v: string) { (this as any)._data[k] = v; },
  removeItem(k: string) { delete (this as any)._data[k]; },
} as any;

import { complete } from "@/lib/ai-client";
import { destilar } from "@/lib/destilador";
import { razonar } from "@/lib/orquestador-razonar";
import { planDesdePropuesta } from "@/lib/orchestration-protocol";
import { ejecutarPlan } from "@/lib/orchestrator-executor";
import { ORCHESTRATOR_MODEL } from "@/lib/model-catalog";

function separador(t: string) {
  console.log("\n" + "═".repeat(70));
  console.log(t.toUpperCase());
  console.log("═".repeat(70));
}

/** Señales automáticas para no dejar el diagnóstico a ojo (falso verde). */
function analizarIntervencion(contenido: string, rol: string) {
  const t = contenido.trim();
  const señales: string[] = [];
  if (t.length < 120) señales.push("⚠ muy corta — ¿respondió lo justo?");
  const marcadoresEstructura = [
    /\bcomo (arquitecto|frontend|backend|desarrollo|especialista|experto)\b/i,
    /\bmi (rol|parte|encargo|trabajo)\b/i,
    /\bdesde mi (perspectiva|especialidad|punto de vista)\b/i,
  ];
  const tieneEstructura = marcadoresEstructura.some((re) => re.test(t));
  if (!tieneEstructura) señales.push("⚠ no enmarca su rol (¿no asumió el papel?)");
  // Profundidad de fondo: ¿nombra cosas concretas (componentes,权衡, tradeoffs)?
  const concreto = /\b(component|estado|fetch|endpoint|css|grid|flex|estado de carga|vacío|error|a11y|contraste|jerarqu[ií]a)\b/i.test(t);
  if (!concreto) señales.push("⚠ nada técnico concreto — ¿solo prosa genérica?");
  // Genéricas de relleno que delatan falta de fondo:
  const relleno = /\b(es importante|hay que tener en cuenta|en conclusión|en resumen|lo ideal)\b/i.test(t);
  if (relleno) señales.push("· lenguaje de relleno (¿poco fondo?)");
  return {
    longitud: t.length,
    asume_rol: tieneEstructura,
    tiene_concrecion_tecnica: concreto,
    señales,
  };
}

function analizarEjecutor(salida: string) {
  const t = salida.trim();
  // Formato estricto: ```WRITE: ruta (lo que pide el prompt).
  const writeEstricto = (t.match(/```[a-z]*\s*\n?WRITE:/gi) || t.match(/```WRITE:/gi) || []).length;
  // WRITE suelto (el modelo sabe el protocolo pero quizás sin cerco perfecto).
  const writeSuelto = (t.match(/```[a-z]*\s*\n?WRITE/gi) || []).length;
  // ¿Hay código real (HTML/etiquetas) aunque sin WRITE? (detector del falso rojo)
  const tieneCodigoReal = /<\/?[a-z][\s\S]*>/i.test(t) || /^\s*(function|const|import)\s/m.test(t);
  const tieneWrite = /WRITE/i.test(t);
  let verdict: string;
  if (writeEstricto > 0) verdict = "✅ produjo WRITE blocks estrictos (entregable parseable)";
  else if (writeSuelto > 0) verdict = "⚠ hay WRITE pero el formato no es el estricto (estructura)";
  else if (tieneCodigoReal) verdict = "⚠ NO usó WRITE pero escribió código real (casi: falta el cerco)";
  else verdict = "❌ solo prosa, sin código ni WRITE (fondo: no supo construir)";
  return {
    longitud: t.length,
    tiene_directiva_WRITE: tieneWrite,
    write_estricto: writeEstricto,
    write_suelto: writeSuelto,
    tiene_codigo_real: tieneCodigoReal,
    verdict,
  };
}

async function main() {
  const idea =
    "Escribe una landing page de una sola sección para una cafetería local, con hero, horario y un botón de reserva.";

  separador("1. DESTILAR");
  const promptDestilado = await destilar(idea);
  console.log(promptDestilado.slice(0, 200) + "…");

  separador("2. RAZONAR");
  const propuesta = await razonar(promptDestilado).catch((e: Error) => {
    console.log("razonar falló (ejecuta diagnose-razonar.ts para detalle):", e.message);
    process.exit(1);
  });
  console.log(`tier=${propuesta.tier_recomendado}  especialistas: ${propuesta.especialistas.map((e) => e.especialista).join(", ")}`);

  separador("3. MESA (1 ronda, para ir rápido) — capturando RAW");
  const asignaciones = propuesta.especialistas.map((e) => ({
    especialista: e.especialista,
    modelo: ORCHESTRATOR_MODEL,
    tarea_asignada: e.tarea_asignada,
  }));
  const plan = planDesdePropuesta(promptDestilado, asignaciones, ORCHESTRATOR_MODEL, ORCHESTRATOR_MODEL);
  plan.debate.rondas = 1;

  const resultado = await ejecutarPlan(plan).catch((e: Error) => {
    console.log("ejecutarPlan falló:", e.message);
    process.exit(1);
  });

  // === DEBATE: volcar cada intervención + análisis ===
  separador("4a. RAW DEL DEBATE (intervenciones)");
  for (const [i, inter] of resultado.debate.entries()) {
    console.log(`\n--- Intervención ${i} · ${inter.rol} · ronda ${inter.ronda} · ${inter.ms}ms ---`);
    if (inter.error) {
      console.log(`[ERROR: ${inter.error}]`);
      continue;
    }
    console.log(contenido_cercado(inter.contenido));
    const a = analizarIntervencion(inter.contenido, inter.rol);
    console.log(`  → análisis: ${JSON.stringify(a, null, 0)}`);
  }

  // === RESOLUCIÓN ===
  separador("4b. RAW DE LA RESOLUCIÓN (destilador)");
  console.log(contenido_cercado(resultado.resolucion));

  // === EJECUTOR ===
  separador("4c. RAW DEL EJECUTOR (entregable)");
  console.log(contenido_cercado(resultado.salida));
  console.log(`  → análisis: ${JSON.stringify(analizarEjecutor(resultado.salida), null, 0)}`);

  separador("5. VEREDICTO DE CAPA");
  const intervencionesOk = resultado.debate.filter((d) => d.contenido.trim().length > 120 && !d.error);
  const pctRol = resultado.debate.length
    ? Math.round((resultado.debate.filter((d) => analizarIntervencion(d.contenido, d.rol).asume_rol).length / resultado.debate.length) * 100)
    : 0;
  console.log(`Intervenciones con sustancia (>120 chars): ${intervencionesOk.length}/${resultado.debate.length}`);
  console.log(`Intervenciones que enmarcan su rol: ${pctRol}%`);
  const ej = analizarEjecutor(resultado.salida);
  console.log(`Ejecutor WRITE estricto: ${ej.write_estricto}  código real: ${ej.tiene_codigo_real}`);
  console.log(`Checkpoint resolución: pasa=${resultado.checkpoint_resolucion.pasa}`);
  console.log(`Checkpoint ejecución:  pasa=${resultado.checkpoint_ejecucion.pasa}`);
  console.log("\nLee el RAW de arriba y juzga: ¿el problema es CÓMO estructura (fine-tune ayuda) o QUÉ dice (no ayuda)?");
}

function contenido_cercado(s: string) {
  return "```\n" + (s.length > 1500 ? s.slice(0, 1500) + "\n…[truncado en diagnóstico]…" : s) + "\n```";
}

main().catch((e) => { console.error(e); process.exit(1); });
