/**
 * test-despacho-e2e.ts — El Despacho de punta a punta, con aserciones reales.
 *
 * A diferencia de los scripts `test-*-live` viejos (que solo logueaban ✅),
 * este ASSERTA cosas concretas y falla ruidosamente si no se cumplen. Es el
 * test que la bitácora §8 pedía como pendiente #5.
 *
 * Pre-requisito: el motor local arrancado (auto-tune o llama-server en :8090).
 *   node scripts/auto-tune.ts
 * Correr:
 *   npx tsx scripts/test-despacho-e2e.ts
 *
 * Aserciones, en orden de utilidad:
 *   1. provider !== "demo"  — el detector del falso verde. Si cae aquí, el
 *      cableo del descriptor (Bloque A) no funcionó.
 *   2. razonar() devuelve una PlanPropuesta con ≥1 especialista válido.
 *   3. ejecutarPlan() devuelve debate con intervenciones y salida no vacía.
 *
 * FALLA con exit 1 y mensaje si cualquiera no se cumple. No hay verde falso.
 */

// --- Stubs de entorno (antes de cualquier import que los use) ---
// ai-client lee settings de localStorage (como en el navegador). En Node no existe:
// stub mínimo. Sin settings, complete() caería a demo y falsearíamos el test que
// precisamente detecta eso.
globalThis.localStorage = {
  _data: {} as Record<string, string>,
  getItem(k: string) {
    return (this as any)._data[k] ?? null;
  },
  setItem(k: string, v: string) {
    (this as any)._data[k] = v;
  },
  removeItem(k: string) {
    delete (this as any)._data[k];
  },
} as any;

// env-keys.ts ahora cae a process.env cuando import.meta.env no existe (Node),
// así que no hace falta shim de env. En Node puro process.env no trae VITE_*
// salvo que se cargue .env, lo que aísla al motor local como única fuente.

import { complete } from "@/lib/ai-client";
import { destilar } from "@/lib/destilador";
import { razonar } from "@/lib/orquestador-razonar";
import { planDesdePropuesta } from "@/lib/orchestration-protocol";
import { ejecutarPlan } from "@/lib/orchestrator-executor";
import { ORCHESTRATOR_MODEL } from "@/lib/model-catalog";

const fail = (msg: string): never => {
  console.error("\n✖ FALLÓ:", msg);
  process.exit(1);
};
const log = (...a: unknown[]) => console.log("[despacho-e2e]", ...a);

async function main() {
  const t0 = Date.now();
  const idea =
    "Escribe una landing page de una sola sección para una cafetería local, con hero, horario y un botón de reserva.";

  /* ---- Aserto 0/3: el motor responde, y NO en modo demo ---- */
  log("Sondeando el motor (detector del falso verde)…");
  const probe = await complete({
    model: ORCHESTRATOR_MODEL,
    messages: [{ role: "user", content: "Responde 'ok' si me oyes." }],
    maxTokens: 20,
  });
  log(`  provider=${probe.provider}  ms=${probe.ms}`);
  if (probe.provider === "demo") {
    fail(
      "el motor respondió en modo DEMO. El cableo del descriptor (Bloque A) no " +
        "encontró el motor. ¿Está arrancado? (node scripts/auto-tune.ts). El " +
        "orquestador 'funcionaría' pero sería humo — igual que el falso verde."
    );
  }

  /* ---- Etapa 1: destilar ---- */
  log("\n→ DESTILAR…");
  const promptDestilado = await destilar(idea);
  log(`  prompt destilado (${promptDestilado.length} chars): "${promptDestilado.slice(0, 80)}…"`);

  /* ---- Etapa 2: razonar ---- */
  log("\n→ RAZONAR…");
  const propuesta = await razonar(promptDestilado).catch((e: Error) =>
    fail(
      `razonar() lanzó: ${e.message}\n` +
        `  → Esto NO es un fallo de cableo (el provider ${probe.provider} responde ` +
        `bien). Es un fallo de CALIDAD del modelo: no produjo JSON válido para el ` +
        `planificador. phi4-mini (3.8B) a veces no acierta este formato. Reintenta, ` +
        `destila de nuevo, o usa un modelo más capaz en el tier.`
    )
  );
  log(`  tier=${propuesta.tier_recomendado}  especialistas=${propuesta.especialistas.length}`);
  /* ---- Aserto 1/3: propuesta con especialistas válidos ---- */
  if (propuesta.especialistas.length === 0) {
    fail("razonar() devolvió una propuesta sin especialistas válidos.");
  }
  for (const e of propuesta.especialistas) {
    log(`  - ${e.especialista}: ${e.tarea_asignada.slice(0, 60)}`);
  }

  /* ---- Etapa 3: construir plan y convocar la mesa ---- */
  log("\n→ CONVOCAR LA MESA (ejecutarPlan)…");
  const asignaciones = propuesta.especialistas.map((e) => ({
    especialista: e.especialista,
    modelo: ORCHESTRATOR_MODEL, // phi4-mini hace todos los roles (regla de la casa §2)
    tarea_asignada: e.tarea_asignada,
  }));
  // Una sola ronda para que el e2e sea rápido (no es un test de calidad, es de cableo).
  const plan = planDesdePropuesta(
    promptDestilado,
    asignaciones,
    ORCHESTRATOR_MODEL,
    ORCHESTRATOR_MODEL
  );
  plan.debate.rondas = 1; // acorta el debate en el e2e

  const resultado = await ejecutarPlan(plan, {
    onProgreso: (ev: any) =>
      log(`  [progreso] ${ev.fase}${"punto" in ev ? ` (${ev.punto})` : ""}`),
  }).catch((e: Error) => fail(`ejecutarPlan() lanzó: ${e.message}`));

  log(`\n→ RESULTADO:`);
  log(`  debate: ${resultado.debate.length} intervenciones`);
  log(`  resolucion: ${resultado.resolucion.length} chars`);
  log(`  salida: ${resultado.salida.length} chars`);
  log(`  checkpoint_resolucion.pasa=${resultado.checkpoint_resolucion.pasa}`);
  log(`  checkpoint_ejecucion.pasa=${resultado.checkpoint_ejecucion.pasa}`);
  log(`  ms_total=${resultado.ms_total}`);

  /* ---- Aserto 2/3: el debate tuvo intervenciones reales ---- */
  const intervencionesValidas = resultado.debate.filter(
    (i) => i.contenido.trim().length > 0 && !i.error
  );
  if (intervencionesValidas.length === 0) {
    fail("el debate no produjo ninguna intervención con contenido (todas vacías o con error).");
  }
  log(`  intervenciones válidas: ${intervencionesValidas.length}/${resultado.debate.length}`);

  /* ---- Aserto 3/3: la salida final no está vacía ---- */
  if (resultado.salida.trim().length === 0) {
    fail("la salida final del ejecutor está vacía.");
  }

  const dt = Date.now() - t0;
  console.log(`\n✓ El Despacho completó e2e en ${dt}ms con provider real (${probe.provider}).`);
  console.log("  Verde real: el circuito descriptor → ai-client → orquestador funciona de punta a punta.");
}

main().catch((e) => fail(e?.message ?? String(e)));
