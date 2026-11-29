/**
 * Wren Orquestador — contrato de eventos de auditoría.
 *
 * El clasificador legacy classify() era código muerto (no lo llamaba nada)
 * y se eliminó. El orquestador VIVO es El Despacho (OrchestratorView) y sus
 * fases registran eventos reales aquí vía appendPhaseEvent(); el
 * OrchestratorPanel del sidebar los lista (dejó de estar vacío).
 *
 * Política de privacidad por defecto: la tarea se guarda solo en sus
 * primeros 80 caracteres.
 */

import { useOrchestratorLog } from "@/stores/orchestrator";

export type TaskType =
  | "texto_general"
  | "codigo"
  | "razonamiento_largo"
  | "vision"
  | "skill_externa"
  | "escalada_humana"
  | "abstencion";

export type Decision =
  | "delegate_to_model"
  | "delegate_to_skill"
  | "do_myself"
  | "escalate_to_human"
  | "abstain";

export type Outcome = "success" | "error" | "abstain" | "escalated";

export interface OrchestratorDecision {
  decision: Decision;
  task_type: TaskType;
  target: string | null;
  reason: string;
  confidence: number;
  requires_human_approval: boolean;
  risks: string[];
}

export interface OrchestratorEvent {
  id: string;
  ts: number;
  task: string; // sanitizado (primeros 80 chars + hash si más largo)
  task_hash: string; // sha-256 hex de la tarea completa, para auditoría sin PII
  decision: Decision;
  task_type: TaskType;
  target: string | null;
  reason: string;
  confidence: number;
  duration_ms: number;
  outcome: Outcome;
  raw_response: string; // lo que devolvió el modelo, para debugging
  parse_error: string | null;
}

const MAX_REASON_LENGTH = 100;
const MAX_TASK_DISPLAY = 80;

function uid(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

/**
 * Registra una fase REAL del Despacho (destilar/razonar/mesa/ejecutar)
 * en el log de auditoría persistido. No lanza.
 */
export function appendPhaseEvent(input: {
  task: string;
  decision: Decision;
  task_type: TaskType;
  target?: string | null;
  reason: string;
  confidence?: number;
  duration_ms?: number;
  outcome?: Outcome;
}): void {
  try {
    useOrchestratorLog.getState().append({
      id: uid(),
      ts: Date.now(),
      task: input.task.slice(0, MAX_TASK_DISPLAY),
      task_hash: "",
      decision: input.decision,
      task_type: input.task_type,
      target: input.target ?? null,
      reason: input.reason.slice(0, MAX_REASON_LENGTH),
      confidence: input.confidence ?? 1,
      duration_ms: input.duration_ms ?? 0,
      outcome: input.outcome ?? "success",
      raw_response: "",
      parse_error: null,
    });
  } catch {
    /* el log nunca debe romper la ejecución */
  }
}
