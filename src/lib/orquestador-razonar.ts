/**
 * Orquestador Razonar — El Despacho
 *
 * El paso donde el orquestador "le da vueltas" al problema. Recibe el
 * prompt destilado, razona con el PROMPT_PLANIFICADOR, y devuelve una
 * propuesta estructurada (PlanPropuesta): análisis, tier recomendado y
 * especialistas con sus tareas asignadas.
 *
 * El usuario ve el razonamiento en streaming. Luego decide el tier
 * definitivo (el orquestador solo recomienda) y pasa a la Mesa.
 */

import { completeLocalOrchestrator as complete, LOCAL_ORCHESTRATOR } from '@/lib/local-orchestrator';
import { PROMPT_PLANIFICADOR } from "@/lib/orchestrator-prompts";
import { ORCHESTRATOR_MODEL, type Tier } from "@/lib/model-catalog";
import { getSpecialist, type SpecialistId } from "@/lib/specialists";

/** Tier ampliado: "mix" = combina baratos y caros. */
export type TierEleccion = Tier | "mix";

export interface EspecialistaPropuesto {
  especialista: string;
  tarea_asignada: string;
}

export interface PlanPropuesta {
  analisis: string;
  tier_recomendado: TierEleccion;
  razon_tier: string;
  especialistas: EspecialistaPropuesto[];
  /** La respuesta cruda del modelo, para debug. */
  raw: string;
}

export interface RazonarOptions {
  model?: string;
  signal?: AbortSignal;
  onDelta?: (acumulado: string) => void;
}

/**
 * Intenta parsear la respuesta del planificador como PlanPropuesta.
 * Permite prosa antes/después del JSON (busca primera { y última }).
 * Filtra especialistas que no existan en el catálogo — honestidad: si el
 * modelo inventó un rol, se descarta.
 */
function parsePropuesta(raw: string): PlanPropuesta | null {
  const first = raw.indexOf("{");
  const last = raw.lastIndexOf("}");
  if (first === -1 || last <= first) return null;
  try {
    const p = JSON.parse(raw.slice(first, last + 1));
    if (typeof p.analisis !== "string") return null;
    if (typeof p.tier_recomendado !== "string") return null;
    if (!Array.isArray(p.especialistas)) return null;

    const tierValido: TierEleccion[] = ["barato", "mix", "caro"];
    const tier = tierValido.includes(p.tier_recomendado) ? p.tier_recomendado : "mix";

    // Solo nos quedamos especialistas que existan en el catálogo.
    const especialistas = p.especialistas
      .filter(
        (e: any) =>
          typeof e?.especialista === "string" &&
          typeof e?.tarea_asignada === "string" &&
          getSpecialist(e.especialista) !== undefined
      )
      .slice(0, 4) // la mesa no sienta más de 4
      .map((e: any) => ({
        especialista: e.especialista as string,
        tarea_asignada: e.tarea_asignada as string,
      }));

    return {
      analisis: p.analisis,
      tier_recomendado: tier,
      razon_tier: typeof p.razon_tier === "string" ? p.razon_tier : "",
      especialistas,
      raw,
    };
  } catch {
    return null;
  }
}

/**
 * Razona sobre el prompt destilado y propone un plan.
 * Streamea el razonamiento a la UI (el usuario ve cómo piensa el
 * orquestador). Si el modelo no produce JSON válido, lanza un error
 * honesto — no inventamos una propuesta.
 */
export async function razonar(
  promptDestilado: string,
  opts: RazonarOptions = {}
): Promise<PlanPropuesta> {
  const model = LOCAL_ORCHESTRATOR;
  const result = await complete({
    model,
    systemPrompt: PROMPT_PLANIFICADOR,
    messages: [{ role: "user", content: promptDestilado }],
    temperature: 0.5, // un pelín más alto que classify — queremos razonamiento
    maxTokens: 1000,
    onDelta: opts.onDelta,
    signal: opts.signal,
  });

  const propuesta = parsePropuesta(result.content);
  if (!propuesta) {
    throw new Error(
      "El orquestador no devolvió un plan válido (JSON malformado o sin especialistas conocidos). " +
        "Prueba a destilar de nuevo o a reformular la idea."
    );
  }
  if (propuesta.especialistas.length === 0) {
    throw new Error(
      "El orquestador no identificó especialistas aplicables. " +
        "Prueba a dar más contexto en la idea."
    );
  }
  return propuesta;
}

/** Lista de SpecialistId propuestos, para validación en UI. */
export function especialistasDePropuesta(p: PlanPropuesta): SpecialistId[] {
  return p.especialistas.map((e) => e.especialista as SpecialistId);
}
