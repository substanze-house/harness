import { completeLocalOrchestrator, LOCAL_ORCHESTRATOR } from '@/lib/local-orchestrator';
/**
 * Ejecutor del Orquestador — Substance
 *
 * Recibe un `PlanOrquestacion` (el plano que define orchestration-protocol.ts)
 * y lo RECORRE de verdad, fase por fase:
 *
 *   1. DEBATE      → N rondas. En cada ronda, cada subrutina (modelo) aporta.
 *                    Si `se_leen`, cada ronda recibe el transcript de las
 *                    anteriores. Dentro de una ronda los debatientes van a la
 *                    vez (Promise.all).
 *   2. RESOLUCIÓN  → el destilador sintetiza el debate en UNA respuesta.
 *   3. CHECKPOINT  → se verifica que la resolución cumple su criterio.
 *   4. EJECUCIÓN   → la subrutina ejecutora entrega el resultado final.
 *   5. CHECKPOINT  → se verifica el output final.
 *
 * LIMITACIONES HONESTAS (esto es un esqueleto, no la versión final):
 *   - Los checkpoints son LLM-as-judge: un modelo juzga si se cumple el
 *     criterio. NO es una garantía dura. Un fallo del juez es posible.
 *   - No hay bucle de reparación todavía: si un checkpoint no pasa, se
 *     REGISTRA y se sigue. No se reintenta ni se corrige (paso 2).
 *   - "En paralelo" dentro de una ronda emite peticiones concurrentes, pero
 *     el paralelismo REAL depende del backend: una GPU sola con modelos
 *     distintos serializa (swap). Con el mismo modelo sí concurre.
 *   - No hay streaming a la UI aún, solo eventos de progreso (onProgreso).
 */

import { complete } from "@/lib/ai-client";
import type {
  PlanOrquestacion,
  Subrutina,
} from "@/lib/orchestration-protocol";
import { getSpecialist } from "@/lib/specialists";
import {
  TOOLS_DESCRIPTION,
  parseToolActions,
  executeActions,
  formatToolFeedback,
  extractProse,
  type ToolActionResult,
} from "@/lib/orchestrator-tools";

/* ------------------------------------------------------------------ */
/* Tipos de salida                                                     */
/* ------------------------------------------------------------------ */

/** Una intervención de un debatiente en una ronda concreta. */
export interface IntervencionDebate {
  ronda: number; // 1-indexed
  modelo: string;
  rol: string; // especialista
  contenido: string;
  ms: number;
  error: string | null;
}

/** Resultado de verificar un checkpoint (conexion). */
export interface ResultadoCheckpoint {
  criterio: string;
  pasa: boolean;
  razon: string;
}

/** Todo lo que produce una ejecución del plan. */
export interface ResultadoOrquestacion {
  plan: PlanOrquestacion;
  debate: IntervencionDebate[]; // todas las intervenciones, todas las rondas
  resolucion: string; // síntesis del destilador
  checkpoint_resolucion: ResultadoCheckpoint;
  salida: string; // output final de la ejecución (prosa del ejecutor)
  checkpoint_ejecucion: ResultadoCheckpoint;
  ms_total: number;
  abortado: boolean;
  /** Resultados de las tools ejecutadas (si el ejecutor usó tools). */
  toolResults?: ToolActionResult[];
}

/** Eventos de progreso para que la UI (el panel) muestre qué pasa. */
export type EventoProgreso =
  | { fase: "debate"; ronda: number; total_rondas: number; modelo: string; rol: string }
  | { fase: "resolucion"; destilador: string }
  | { fase: "checkpoint"; punto: "resolucion" | "ejecucion"; pasa: boolean }
  | { fase: "ejecucion"; subrutina: string }
  | { fase: "fin" };

export interface EjecutarOpciones {
  signal?: AbortSignal;
  onProgreso?: (e: EventoProgreso) => void;
  /**
   * Workspace donde el ejecutor escribe archivos de verdad (tool use).
   * Si se pasa, el PROMPT_EJECUTOR incluye las tools y los bloques WRITE/READ
   * se ejecutan de verdad. Si no se pasa, el ejecutor produce texto (back-compat).
   */
  workspace?: import("@/stores/despacho-workspace").DespachoWorkspaceState;
}

/* ------------------------------------------------------------------ */
/* Prompts de cada rol (inline en el esqueleto; se pueden mover luego) */
/* ------------------------------------------------------------------ */

/**
 * Construye el system prompt de un especialista: su persona del catálogo
 * (specialists.ts) + el encargo de esta sesión. Si el rol no es un
 * especialista conocido (back-compat con "propone"/"critica"), cae al
 * prompt genérico de debate.
 */
function promptRol(sub: Subrutina): string {
  const spec = getSpecialist(sub.rol);
  const base = spec
    ? spec.systemPromptBase
    : `Participas en un debate técnico entre varios modelos. Tu rol: ${sub.rol}.`;
  return `${base}

## Tu encargo en esta sesión

${sub.tarea_asignada}

## Cómo interviene un especialista en el debate

ESTO ES UN DEBATE, NO UNA EJECUCIÓN. Tu trabajo es opinar y disentir, no
construir. Concreto:

- **NO escribas código completo ni archivos.** Eso lo hace el EJECUTOR después,
  en otra fase, no tú. Tu entrega aquí es tu POSTURA: decisiones, criterios,
  objeciones, tradeoffs.
- Habla en PRIMERA PERSONA desde tu rol: "Como ${sub.rol}, yo …", "Desde mi
  especialidad veo que …".
- **Lee la ronda anterior** y responde a lo que dijeron los demás. Si alguien
  propuso algo con lo que no estás de acuerdo, dilo y por qué.
- No repitas lo ya dicho: avanza el debate o disiente.

### Ejemplo de BUENA intervención (frontend)
"Como frontend, la propuesta del arquitecto de meter un carousel me preocupa:
carga 6 imágenes y enreda el LCP. Propongo un hero estático con una sola foto.
Además, el botón de reserva debe tener estado de carga — el backend no lo
mencionó y el usuario se queda sin feedback."

### Ejemplo de MALA intervención (no hagas esto)
"Para esta tarea, crearé un diseño... \`\`\`html <!DOCTYPE html>..."  ← mal:
estás EJECUTANDO, no debatiendo. Ese código no se usa aquí.

Aporta tu postura de forma concisa y argumentada, desde tu especialidad.
No cierres tú la decisión — eso lo hace el destilador al final.

## Línea de la casa

Tu especialidad es técnica. Si el debate roza temas políticos, religiosos o
ideológicos: no incites ni tomes bando, pero no censures el tema ni juzgas la
postura del usuario. Las ideas se discuten con libertad; las personas se
respetan.`;
}

const PROMPT_DESTILADOR = `Eres el DESTILADOR. Recibes un debate técnico de varias
rondas entre varios modelos. Tu único trabajo: sintetizar el desacuerdo en UNA
resolución clara, concreta y accionable.

- No repitas el debate. Destila su esencia.
- Si hubo consenso, decláralo. Si hubo desacuerdo, resuélvelo y di por qué.
- Sé breve. La resolución debe poder ejecutarse sin releer el debate.`;

const PROMPT_VERIFICADOR = `Eres un VERIFICADOR ESTRICTO. Recibes un CRITERIO y un CONTENIDO.
Decides si el contenido cumple el criterio. No arreglas nada, solo juzgas.

Sé EXIGENTE:
- Si el contenido es vago, genérico o no aborda todos los puntos del criterio, NO pasa.
- Si el contenido es prosa descriptiva en vez de entregable concreto (código, archivo, spec), NO pasa.
- Si faltan detalles que el criterio pide explícitamente, NO pasa.
- Solo marca "pasa: true" si el contenido cumple COMPLETAMENTE el criterio.

Responde SOLO con este JSON, sin nada más:
{"pasa": true|false, "razon": "<explicación corta de qué falta si no pasa>"}`;

const PROMPT_EJECUTOR_BASE = `Eres el EJECUTOR. Recibes una tarea y las decisiones
acordadas en el debate. Tu único trabajo: PRODUCIR LOS ARCHIVOS REALES.

REGLA CRÍTICA: el "plan" o "resolución" que recibes es una GUÍA de qué
construir, NO código para copiar. NO lo pases de largo. Tienes que ESCRIBIR
los archivos completos tú mismo, empezando ahora.

## Formato OBLIGATORIO — bloques WRITE

Cada archivo va en un bloque WRITE con el formato EXACTO de abajo. El primer
renglón del bloque es \`\`\`WRITE: ruta, luego el contenido, luego \`\`\`. Sin
este formato tus archivos NO se guardan y tu trabajo se pierde.

Ejemplo de respuesta correcta (copia esta estructura):

\`\`\`WRITE: index.html
<!DOCTYPE html>
<html lang="es">
<head><meta charset="utf-8"><title>Título</title></head>
<body><h1>Hola</h1></body>
</html>
\`\`\`

\`\`\`WRITE: styles.css
body { font-family: sans-serif; }
\`\`\`

Archivos escritos: index.html y styles.css.

## Reglas

PROHIBIDO: responder solo con prosa, resumen o explicación. Si tu respuesta
no contiene bloques WRITE con el formato de arriba, has fallado. El usuario
no puede usar tu trabajo hasta que los archivos estén escritos.

PROHIBIDO: escribir el HTML suelto sin el cerco \`\`\`WRITE: index.html al
principio. Un cerco \`\`\`html sin "WRITE:" NO cuenta — no se parsea.

EMPIEZA INMEDIATAMENTE por el primer bloque WRITE. Cero explicación previa.

## Línea de la casa en el contenido generado

El entregable no incita ningún posicionamiento político, religioso o ideológico.
Si el usuario pide tema sensible, trátalo con neutralidad y respeto: no predicas,
no tomas bando, pero no censuras ni juzgas. El contenido es del usuario; tu trabajo
es construirlo bien, no editorializar sobre lo que pide.`;

/* ------------------------------------------------------------------ */
/* Construcción de contexto                                            */
/* ------------------------------------------------------------------ */

/** Formatea el transcript del debate para inyectarlo como contexto. */
function formatearTranscript(debate: IntervencionDebate[]): string {
  if (debate.length === 0) return "(aún no hay intervenciones)";
  return debate
    .map(
      (i) =>
        `— Ronda ${i.ronda} · ${i.rol} (${i.modelo}):\n${i.error ? `[error: ${i.error}]` : i.contenido}`
    )
    .join("\n\n");
}

/**
 * Contexto que ve un debatiente en una ronda: SU tarea asignada + el
 * debate previo (si `se_leen`). Así cada experto trabaja su parte sabiendo
 * qué han dicho los demás, no a ciegas ni opinando de todo.
 *
 * Limitamos el contexto a la RONDA INMEDIATAMENTE ANTERIOR (no todo el
 * histórico). Antes se pasaba todo, y con 4 especialistas × 4 rondas el
 * transcript saturaba el contexto → respuestas truncadas o vacías.
 * Ver solo la ronda anterior basta para reaccionar, y mantiene el contexto
 * acotado y estable.
 */
function contextoDebatiente(
  plan: PlanOrquestacion,
  sub: Subrutina,
  debatePrevio: IntervencionDebate[]
): string {
  const base = `OBJETIVO GENERAL:\n${plan.debate.funcion}\n\nTU PARTE:\n${sub.tarea_asignada}`;
  if (!plan.debate.se_leen || debatePrevio.length === 0) return base;
  // Solo la ronda anterior (la más reciente del histórico).
  const ultimaRonda = debatePrevio[debatePrevio.length - 1]?.ronda ?? 1;
  const rondaAnterior = debatePrevio.filter((i) => i.ronda === ultimaRonda);
  return `${base}\n\nDEBATE DE LA RONDA ANTERIOR:\n${formatearTranscript(rondaAnterior)}`;
}

/* ------------------------------------------------------------------ */
/* Verificación de checkpoints (LLM-as-judge — ver limitaciones)      */
/* ------------------------------------------------------------------ */

function parseVeredicto(raw: string): { pasa: boolean; razon: string } {
  const first = raw.indexOf("{");
  const last = raw.lastIndexOf("}");
  if (first !== -1 && last > first) {
    try {
      const p = JSON.parse(raw.slice(first, last + 1));
      return {
        pasa: Boolean(p.pasa),
        razon: typeof p.razon === "string" ? p.razon : "sin razón",
      };
    } catch {
      /* cae al fallback */
    }
  }
  // Fallback: si no hay JSON, no podemos afirmar que pasa → false honesto.
  return { pasa: false, razon: "el verificador no devolvió JSON válido" };
}

async function verificarCheckpoint(
  criterio: string,
  contenido: string,
  modeloJuez: string,
  signal?: AbortSignal
): Promise<ResultadoCheckpoint> {
  try {
    const r = await completeLocalOrchestrator({
      model: LOCAL_ORCHESTRATOR,
      systemPrompt: PROMPT_VERIFICADOR,
      messages: [
        {
          role: "user",
          content: `CRITERIO:\n${criterio}\n\nCONTENIDO A VERIFICAR:\n${contenido}`,
        },
      ],
      temperature: 0,
      maxTokens: 200,
      stream: false,
      signal,
    });
    const v = parseVeredicto(r.content);
    return { criterio, pasa: v.pasa, razon: v.razon };
  } catch (e: any) {
    return { criterio, pasa: false, razon: `error al verificar: ${e?.message ?? String(e)}` };
  }
}

/* ------------------------------------------------------------------ */
/* El ejecutor                                                         */
/* ------------------------------------------------------------------ */

/**
 * Recorre un plan de orquestación y devuelve el resultado completo.
 * No lanza en errores de un debatiente individual: los registra en la
 * intervención (campo `error`) y sigue. Solo se detiene si se aborta.
 */
export async function ejecutarPlan(
  plan: PlanOrquestacion,
  opts: EjecutarOpciones = {}
): Promise<ResultadoOrquestacion> {
  const inicio = Date.now();
  const { signal, onProgreso } = opts;
  const debate: IntervencionDebate[] = [];
  let abortado = false;

  // El destilador hace también de juez en los checkpoints (es el modelo de
  // razonamiento). En el futuro puede ser un verificador dedicado.
  const modeloJuez = LOCAL_ORCHESTRATOR;

  /* ---- FASE 1-2: DEBATE por rondas ---- */
  for (let ronda = 1; ronda <= plan.debate.rondas; ronda++) {
    if (signal?.aborted) {
      abortado = true;
      break;
    }

    // Snapshot del debate previo: esta ronda lee lo cerrado hasta ahora.
    const previo = [...debate];

    // Dentro de la ronda, los debatientes van concurrentes. El paralelismo
    // real lo pone (o no) el backend — ver limitaciones del cabecero.
    const intervenciones = await Promise.all(
      plan.debate.subrutinas.map(async (sub: Subrutina): Promise<IntervencionDebate> => {
        onProgreso?.({
          fase: "debate",
          ronda,
          total_rondas: plan.debate.rondas,
          modelo: sub.modelo,
          rol: sub.rol,
        });
        const t0 = Date.now();
        try {
          const r = await complete({
            model: sub.modelo,
            systemPrompt: promptRol(sub),
            messages: [{ role: "user", content: contextoDebatiente(plan, sub, previo) }],
            temperature: 0.4,
            // 2000 tokens por intervención. Antes 800 — demasiado bajo para
            // modelos con reasoning tokens (DeepSeek Reasoner): el razonamiento
            // consume budget y la respuesta se truncaba ("...la depuración y el").
            maxTokens: 2000,
            stream: false,
            signal,
          });
          return { ronda, modelo: sub.modelo, rol: sub.rol, contenido: r.content, ms: Date.now() - t0, error: null };
        } catch (e: any) {
          const error = e?.name === "AbortError" ? "abortado" : e?.message ?? String(e);
          return { ronda, modelo: sub.modelo, rol: sub.rol, contenido: "", ms: Date.now() - t0, error };
        }
      })
    );

    debate.push(...intervenciones);
  }

  /* ---- FASE 3: RESOLUCIÓN (destilador, una sola vez al final) ---- */
  let resolucion = "";
  if (!abortado && !signal?.aborted) {
    onProgreso?.({ fase: "resolucion", destilador: plan.resolucion.destilador });
    try {
      const r = await completeLocalOrchestrator({
        model: LOCAL_ORCHESTRATOR,
        systemPrompt: PROMPT_DESTILADOR,
        messages: [
          {
            role: "user",
            content: `TAREA:\n${plan.nodo.entrada}\n\nDEBATE COMPLETO:\n${formatearTranscript(debate)}`,
          },
        ],
        temperature: 0.3,
        maxTokens: 2500,
        stream: false,
        signal,
      });
      resolucion = r.content;
    } catch (e: any) {
      resolucion = `[error en la destilación: ${e?.name === "AbortError" ? "abortado" : e?.message ?? String(e)}]`;
      if (e?.name === "AbortError") abortado = true;
    }
  }

  /* ---- CHECKPOINT de la resolución ---- */
  const checkpoint_resolucion = abortado
    ? { criterio: plan.resolucion.conexion.checkpoint, pasa: false, razon: "abortado" }
    : await verificarCheckpoint(plan.resolucion.conexion.checkpoint, resolucion, modeloJuez, signal);
  onProgreso?.({ fase: "checkpoint", punto: "resolucion", pasa: checkpoint_resolucion.pasa });

  /* ---- FASE 4: EJECUCIÓN ---- */
  let salida = "";
  let toolResults: ToolActionResult[] | undefined;
  if (!abortado && !signal?.aborted) {
    onProgreso?.({ fase: "ejecucion", subrutina: plan.ejecucion.subrutina });
    const useTools = Boolean(opts.workspace);
    const systemPromptEjecutor = useTools
      ? `${PROMPT_EJECUTOR_BASE}\n\n${TOOLS_DESCRIPTION}`
      : PROMPT_EJECUTOR_BASE;

    try {
      // Lista de archivos existentes (para que el ejecutor sepa qué hay).
      const fileList = opts.workspace
        ? `\n\nARCHIVOS EXISTENTES EN EL WORKSPACE:\n${opts.workspace.listFiles().map((f) => `  ${f.path}`).join("\n") || "  (vacío)"}`
        : "";

      const r = await complete({
        model: plan.ejecucion.subrutina,
        systemPrompt: systemPromptEjecutor,
        messages: [
          {
            role: "user",
            content: `TAREA:\n${plan.nodo.entrada}\n\nDECISIONES ACORDADAS EN EL DEBATE (guía de qué construir):\n${resolucion}\n\nAHORA ESCRIBE los archivos completos del entregable. Empieza por WRITE inmediatamente. Un bloque WRITE por archivo. No resumes, no expliques primero: escribe los archivos.${fileList}`,
          },
        ],
        temperature: 0.3,
        maxTokens: 4000,
        stream: false,
        signal,
      });
      salida = r.content;

      // Si hay workspace, parsear y ejecutar las tools del output.
      if (useTools && opts.workspace) {
        const actions = parseToolActions(r.content);
        if (actions.length > 0) {
          toolResults = await executeActions(actions, opts.workspace, "ejecutor");

          // Si hubo READ o RUN_SKILL (acciones que devuelven info), hacer
          // una segunda llamada para que el modelo pueda reaccionar.
          const needsFollowup = actions.some((a) => a.type === "read" || a.type === "run_skill" || a.type === "list");
          if (needsFollowup) {
            const feedback = formatToolFeedback(toolResults);
            try {
              const r2 = await complete({
                model: plan.ejecucion.subrutina,
                systemPrompt: systemPromptEjecutor,
                messages: [
                  {
                    role: "user",
                    content: `TAREA:\n${plan.nodo.entrada}\n\nDECISIONES ACORDADAS:\n${resolucion}\n\nTu respuesta anterior usó tools. Aquí está el resultado:\n${feedback}\n\nAhora, con esta información, completa el trabajo. Si necesitas corregir algo, escribe los archivos de nuevo con WRITE. Empieza por WRITE inmediatamente.`,
                  },
                ],
                temperature: 0.3,
                maxTokens: 4000,
                stream: false,
                signal,
              });
              // Ejecutar tools adicionales de la segunda llamada.
              const actions2 = parseToolActions(r2.content);
              if (actions2.length > 0) {
                const results2 = await executeActions(actions2, opts.workspace, "ejecutor");
                toolResults = [...(toolResults ?? []), ...results2];
              }
              // El texto final es la prosa de la segunda llamada (sin bloques tool).
              const prose2 = extractProse(r2.content);
              if (prose2) salida = prose2;
            } catch {
              // si la segunda llamada falla, nos quedamos con la primera
            }
          }

          // La "salida" legible es la prosa sin bloques tool.
          const prose = extractProse(salida);
          if (prose) salida = prose;
        }
        if (actions.length === 0 && useTools) {
          salida = `${extractProse(r.content)}\n\n⚠ El ejecutor no usó tools (no escribió archivos). Revisa si el modelo soporta el formato de bloques.`;
        }
      }
    } catch (e: any) {
      // Distinguir errores conocidos en vez de silenciarlos todos igual.
      if (e?.name === "AbortError") {
        salida = `[error en la ejecución: abortado]`;
        abortado = true;
      } else if (
        e?.name === "QuotaExceededError" ||
        /quotaexceeded|storage|cuota/i.test(String(e?.message ?? "")) ||
        e?.code === 22
      ) {
        // localStorage lleno (~5-10MB). Antes este error se silenciaba como
        // "[error en la ejecución]" y los archivos se perdían al refrescar.
        // Con el fix de disco (tauri-file-source) ya no debería dispararse,
        // pero lo dejamos visible por si acaso.
        salida =
          "[error: almacenamiento lleno (QuotaExceededError). " +
          "localStorage superó su cuota. Revisa archivos grandes o usa el " +
          "botón de reset. Los archivos también se guardan en disco " +
          "($APPLOCALDATA/substance/).]";
        console.error("[orchestrator-executor] QuotaExceededError:", e);
      } else {
        salida = `[error en la ejecución: ${e?.message ?? String(e)}]`;
      }
    }
  }

  /* ---- CHECKPOINT del output final ---- */
  const checkpoint_ejecucion = abortado
    ? { criterio: plan.ejecucion.conexion.checkpoint, pasa: false, razon: "abortado" }
    : await verificarCheckpoint(plan.ejecucion.conexion.checkpoint, salida, modeloJuez, signal);
  onProgreso?.({ fase: "checkpoint", punto: "ejecucion", pasa: checkpoint_ejecucion.pasa });

  onProgreso?.({ fase: "fin" });

  return {
    plan,
    debate,
    resolucion,
    checkpoint_resolucion,
    salida,
    checkpoint_ejecucion,
    ms_total: Date.now() - inicio,
    abortado,
    toolResults,
  };
}
