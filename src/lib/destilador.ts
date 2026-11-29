/**
 * Destilador — El Despacho
 *
 * Convierte una idea cruda del usuario en un PROMPT CON PROPÓSITO.
 * Es el primer paso opcional del flujo: idea → [destilar] → prompt →
 * [razonar] → plan → [elegir tier] → mesa.
 *
 * Usa el modelo orquestador (phi4-mini local) con el PROMPT_DESTILADOR.
 * Streamea el resultado para que el usuario vea cómo se forma el prompt.
 */

import { completeLocalOrchestrator as complete, LOCAL_ORCHESTRATOR } from '@/lib/local-orchestrator';
import { PROMPT_DESTILADOR } from "@/lib/orchestrator-prompts";
import { ORCHESTRATOR_MODEL } from "@/lib/model-catalog";

export interface DestilarOptions {
  /** Modelo que destila. Default: el orquestador residente. */
  model?: string;
  signal?: AbortSignal;
  /** Recibe el texto acumulado a medida que se genera. */
  onDelta?: (acumulado: string) => void;
  /**
   * Número de pasada (1, 2, 3). En pasadas 2+, el destilador recibe el
   * resultado anterior y lo afina más en vez de empezar de cero.
   */
  pasada?: number;
}

/**
 * Destila una idea cruda → prompt con propósito.
 * Devuelve el prompt destilado (string). Si la idea ya era buena, el
 * destilador la respeta — no la reescribe por reescribir.
 *
 * En pasadas 2+ (destilación iterativa), el destilador recibe su output
 * anterior y lo afina: lo hace más específico, concreto y accionable.
 */
export async function destilar(
  idea: string,
  opts: DestilarOptions = {}
): Promise<string> {
  const model = LOCAL_ORCHESTRATOR;
  const pasada = opts.pasada ?? 1;

  // En la primera pasada, el input es la idea cruda.
  // En pasadas siguientes, el input es el prompt ya destilado + instrucción
  // de afilar más.
  const userMessage = pasada === 1
    ? idea
    : `Este es el prompt destilado de la pasada anterior. Afínalo más: hazlo más específico, concreto y accionable. Elimina ambigüedad. Añade criterios de éxito si faltan.\n\n---\n${idea}`;

  const systemPrompt = pasada === 1
    ? PROMPT_DESTILADOR
    : `${PROMPT_DESTILADOR}\n\n## Pasada ${pasada} de destilación\nEstás redestilando. El usuario ya tiene un prompt con propósito de la pasada anterior. Tu trabajo es AFILARLO más, no reescribirlo desde cero. Conserva lo bueno, concreta lo vago, elimina lo redundante.`;

  const result = await complete({
    model,
    systemPrompt,
    messages: [{ role: "user", content: userMessage }],
    temperature: pasada === 1 ? 0.4 : 0.3, // más conservador al afilar
    maxTokens: 600,
    onDelta: opts.onDelta,
    signal: opts.signal,
  });
  return result.content.trim();
}
