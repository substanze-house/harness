/**
 * ReAct Loop — El Despacho
 *
 * El orquestador como conductor PERMANENTE. Hoy el flujo es lineal
 * (debate → ejecuta → entrega). Con el ReAct loop, el orquestador
 * razona → actúa (convoca subagentes) → observa (verifica) → y si
 * falla, razona de nuevo con el feedback y reincide.
 *
 *   Agent = Model + Harness
 *   El harness es este loop + los quality gates + el feedback.
 *
 * El orquestador (phi4) NO sale del despacho. Los modelos que convoca
 * (DeepSeek, Claude, Kimi) son SUBAGENTES — hacen lo que él les encarga.
 * Él observa, decide, y conduce hasta que el resultado pasa los gates.
 */

import { completeLocalOrchestrator as complete, LOCAL_ORCHESTRATOR } from '@/lib/local-orchestrator';
import { ejecutarPlan, type ResultadoOrquestacion, type EventoProgreso } from "@/lib/orchestrator-executor";
import type { PlanOrquestacion } from "@/lib/orchestration-protocol";
import { PROMPT_RAZONAMIENTO_REACT } from "@/lib/orchestrator-prompts";
import { ORCHESTRATOR_MODEL } from "@/lib/model-catalog";
import { runSkill, type SkillId, type SkillResult } from "@/lib/skills";
import type { WebsiteProject } from "@/stores/website-projects";

/* ------------------------------------------------------------------ */
/* Tipos                                                               */
/* ------------------------------------------------------------------ */

/** Una iteración completa del loop ReAct. */
export interface ReActIteracion {
  n: number; // 1-indexed
  razonamiento: string; // lo que piensa el orquestador antes/después de actuar
  resultado: ResultadoOrquestacion; // lo que produjeron los subagentes
  veredictoGate: {
    pasa: boolean;
    checkpointPasa: boolean;
    razon: string;
    skills?: SkillResult[]; // si hay quality gates
  };
}

/** Todo lo que produce un ReAct loop. */
export interface ReActResultado {
  iteraciones: ReActIteracion[];
  entregableFinal: string;
  pasaronGates: boolean;
  iteracionesUsadas: number;
  totalMs: number;
  abortado: boolean;
}

/** Eventos de progreso para la UI. */
export type EventoProgresoReAct =
  | { fase: "iteracion"; n: number; max: number }
  | { fase: "razonando"; n: number }
  | { fase: "actuando"; n: number } // delega en ejecutarPlan
  | { fase: "observando"; n: number }
  | { fase: "gate"; n: number; pasa: boolean; issues: string[] }
  | { fase: "corrigiendo"; n: number; plan: string } // feedback para la próxima ronda
  | { fase: "fin"; pasaronGates: boolean; iteraciones: number };

export interface ReActOpciones {
  maxIteraciones?: number; // default 3
  model?: string; // orquestador (default phi4-mini)
  signal?: AbortSignal;
  onProgreso?: (e: EventoProgresoReAct) => void;
  /** Skills a correr como quality gates tras cada iteración. */
  qualityGates?: SkillId[];
  /** Necesario si hay qualityGates (las skills leen los archivos del proyecto). */
  project?: WebsiteProject;
  /** Workspace donde el ejecutor escribe archivos de verdad (tool use). */
  workspace?: import("@/stores/despacho-workspace").DespachoWorkspaceState;
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const DEFAULT_MAX_ITERACIONES = 3;

/**
 * Corre el checkpoint de ejecución + las skills (si hay gates).
 * Devuelve si pasa globalmente + los issues para feedback.
 */
async function observar(
  resultado: ResultadoOrquestacion,
  opts: { qualityGates?: SkillId[]; project?: WebsiteProject; model: string; signal?: AbortSignal }
): Promise<{ pasa: boolean; checkpointPasa: boolean; razon: string; skills?: SkillResult[]; issues: string[] }> {
  const checkpointPasa = resultado.checkpoint_ejecucion.pasa;
  let razon = resultado.checkpoint_ejecucion.razon;
  const issues: string[] = [];

  if (!checkpointPasa) {
    issues.push(`Checkpoint: ${razon}`);
  }

  // Quality gates (skills)
  let skills: SkillResult[] | undefined;
  if (opts.qualityGates && opts.qualityGates.length > 0 && opts.project) {
    skills = [];
    for (const skillId of opts.qualityGates) {
      try {
        const skillResult = await runSkill(skillId, opts.project);
        skills.push(skillResult);
        if (skillResult.status === "fail" || skillResult.status === "warn") {
          for (const issue of skillResult.issues.slice(0, 5)) {
            issues.push(`[${skillResult.shortName}] ${issue.message}`);
          }
        }
      } catch {
        // skill falla silenciosamente — no bloquea el loop
      }
    }
  }

  // Pasa global: checkpoint + ninguna skill en estado "fail"
  const skillsFailed = skills?.some((s) => s.status === "fail") ?? false;
  const pasa = checkpointPasa && !skillsFailed;

  return { pasa, checkpointPasa, razon, skills, issues };
}

/**
 * El orquestador razona sobre el feedback del gate y produce un plan
 * de corrección que se inyecta en la siguiente iteración.
 */
async function razonarCorreccion(
  promptDestilado: string,
  entregableAnterior: string,
  feedback: string,
  model: string,
  signal?: AbortSignal
): Promise<string> {
  const userMessage = `OBJETIVO ORIGINAL:
${promptDestilado}

ENTREGABLE ANTERIOR:
${entregableAnterior.slice(0, 2000)}

FEEDBACK DEL VERIFICADOR:
${feedback}

¿Qué corriges en la siguiente ronda?`;

  const result = await complete({
    model,
    systemPrompt: PROMPT_RAZONAMIENTO_REACT,
    messages: [{ role: "user", content: userMessage }],
    temperature: 0.4,
    maxTokens: 800,
    stream: false,
    signal,
  });
  return result.content.trim();
}

/* ------------------------------------------------------------------ */
/* El loop                                                             */
/* ------------------------------------------------------------------ */

/**
 * Ejecuta el ReAct loop del orquestador.
 *
 * Iteración 1: razona sobre el prompt destilado → actúa (ejecutarPlan) →
 *              observa → si pasa, fin. Si no,_feedback.
 * Iteración 2+: razona sobre el feedback → actúa con contexto corregido →
 *               observa → si pasa, fin.
 *
 * Si agota maxIteraciones, devuelve el mejor entregable con pasaronGates=false.
 */
export async function ejecutarReAct(
  promptDestilado: string,
  planBase: PlanOrquestacion,
  opts: ReActOpciones = {}
): Promise<ReActResultado> {
  const inicio = Date.now();
  const maxIter = opts.maxIteraciones ?? DEFAULT_MAX_ITERACIONES;
  const model = LOCAL_ORCHESTRATOR;
  const { signal, onProgreso } = opts;

  const iteraciones: ReActIteracion[] = [];
  let feedbackAnterior: string | null = null;
  let abortado = false;

  for (let n = 1; n <= maxIter; n++) {
    if (signal?.aborted) {
      abortado = true;
      break;
    }

    onProgreso?.({ fase: "iteracion", n, max: maxIter });

    /* ---- 1. RAZONAR (solo en iteraciones 2+, la 1 va directa a actuar) ---- */
    let razonamiento = "";
    if (feedbackAnterior) {
      onProgreso?.({ fase: "razonando", n });
      try {
        const ultimoEntregable = iteraciones[iteraciones.length - 1]?.resultado.salida ?? "";
        razonamiento = await razonarCorreccion(
          promptDestilado,
          ultimoEntregable,
          feedbackAnterior,
          model,
          signal
        );
        onProgreso?.({ fase: "corrigiendo", n, plan: razonamiento.slice(0, 200) });
      } catch (e: any) {
        if (e?.name === "AbortError") {
          abortado = true;
          break;
        }
        // si el razonamiento falla, seguimos con el plan base
        razonamiento = `[error razonando: ${e?.message ?? String(e)}]`;
      }
    }

    /* ---- 2. ACTUAR — convocar subagentes (ejecutarPlan) ---- */
    onProgreso?.({ fase: "actuando", n });

    // Si hay feedback, lo inyectamos como contexto adicional en el plan.
    // Modificamos el nodo.entrada para que los subagentes vean la corrección.
    const planIteracion: PlanOrquestacion = feedbackAnterior
      ? {
          ...planBase,
          nodo: {
            ...planBase.nodo,
            entrada: `${planBase.nodo.entrada}\n\n---\nCORRECCIÓN DEL ORQUESTADOR (iteración ${n}):\n${razonamiento}`,
          },
        }
      : planBase;

    const resultado: ResultadoOrquestacion = await ejecutarPlan(planIteracion, {
      signal,
      onProgreso: (e: EventoProgreso) => onProgreso?.({ fase: "actuando", n }),
      workspace: opts.workspace,
    });

    /* ---- 3. OBSERVAR — checkpoint + skills ---- */
    onProgreso?.({ fase: "observando", n });
    const observacion = await observar(resultado, {
      qualityGates: opts.qualityGates,
      project: opts.project,
      model,
      signal,
    });

    onProgreso?.({
      fase: "gate",
      n,
      pasa: observacion.pasa,
      issues: observacion.issues,
    });

    iteraciones.push({
      n,
      razonamiento,
      resultado,
      veredictoGate: {
        pasa: observacion.pasa,
        checkpointPasa: observacion.checkpointPasa,
        razon: observacion.razon,
        skills: observacion.skills,
      },
    });

    /* ---- 4. ¿Pasa? ---- */
    if (observacion.pasa) {
      onProgreso?.({ fase: "fin", pasaronGates: true, iteraciones: n });
      return {
        iteraciones,
        entregableFinal: resultado.salida,
        pasaronGates: true,
        iteracionesUsadas: n,
        totalMs: Date.now() - inicio,
        abortado: false,
      };
    }

    // Construir feedback para la siguiente iteración
    feedbackAnterior = observacion.issues.length > 0
      ? observacion.issues.join("\n")
      : `El checkpoint de ejecución no pasó: ${observacion.razon}`;
  }

  /* ---- Agotó iteraciones sin pasar ---- */
  onProgreso?.({ fase: "fin", pasaronGates: false, iteraciones: iteraciones.length });
  const ultimoEntregable = iteraciones[iteraciones.length - 1]?.resultado.salida ?? "";
  return {
    iteraciones,
    entregableFinal: ultimoEntregable,
    pasaronGates: false,
    iteracionesUsadas: iteraciones.length,
    totalMs: Date.now() - inicio,
    abortado,
  };
}
