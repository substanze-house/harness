/**
 * Protocolo de Orquestación — Substance
 *
 * Esto NO es un lenguaje de programación. Es un lenguaje para TRANSMITIR
 * lo propuesto a los modelos: un formato que el orquestador emite y el
 * ejecutor recorre, fase por fase. No compila, no se funde con la GPU.
 * Coordina — le da una forma común a la intención para que varios modelos
 * la entiendan igual.
 *
 * La columna:   llamada → debate → resolución → ejecución
 * El vocabulario es el tuyo:   nodo · funcion · conexion · acople · subrutina
 *
 * Reparto de roles (decidido en diseño):
 *   - orquestador  → coordina y emite este plan. NO debate, NO sintetiza.
 *                    Se mantiene ligero (ya va justo).
 *   - debatientes  → N subrutinas (modelos) que discuten. Se leen entre rondas.
 *                    Cada uno ataca SU parte (tarea_asignada), no opinan de todo.
 *   - destilador   → un modelo dedicado, el mejor destilando. Sintetiza.
 *                    (No el orquestador — cargarle la síntesis lo revienta.)
 *
 * Semilla en el código: el `OrchestratorDecision` de src/lib/orchestrator.ts
 * es la versión pobre de esto (una sola decisión). Esto es su forma completa.
 */

/**
 * Dónde corre un paso. Es la política de SEED, aplicada por paso.
 *   private → tu GPU, no sale de la máquina (default)
 *   fast    → donde sea más rápido (puede ser nube)
 *   any     → el orquestador elige según carga/coste
 */
export type Acople = "private" | "fast" | "any";

export type Modalidad = "texto" | "imagen" | "audio" | "video";

/**
 * FASE 1 — LLAMADA.
 * `nodo`: la tarea entra (multimodal) y busca a quién conectar.
 */
export interface Nodo {
  entrada: string;
  modalidad: Modalidad[];
}

/**
 * Un debatiente = una `subrutina` (un agente = subrutina del modelo).
 * Cada especialista ataca SU parte concreta (tarea_asignada), no debate
 * de todo. El rol identifica al especialista (arquitecto, backend, ...).
 */
export interface Subrutina {
  modelo: string; // id del catálogo ("deepseek/deepseek-chat")
  rol: string; // especialista ("arquitecto" | "backend" | ...) — ver specialists.ts
  acople: Acople; // dónde corre este debatiente
  /**
   * La parte concreta del problema que ataca este experto.
   * Antes todos debatían sobre la misma `funcion` genérica — ahora cada
   * uno tiene su encargo, como en una mesa real.
   */
  tarea_asignada: string;
}

/**
 * FASE 2 — DEBATE.
 * `funcion` define qué se resuelve y con qué reglas; las `subrutinas` debaten.
 */
export interface Debate {
  funcion: string; // qué se resuelve en el debate
  subrutinas: Subrutina[]; // los debatientes
  rondas: number; // arranque en 4 para Substance (RONDAS_DEBATE); subir si aguanta
  se_leen: boolean; // true: cada ronda recibe el máximo contexto previo
}

/**
 * Un checkpoint: la `conexion` verifica que algo cuadra antes de seguir.
 */
export interface Conexion {
  checkpoint: string; // criterio de validación
}

/**
 * FASE 3 — RESOLUCIÓN.
 * El `destilador` (NO el orquestador) sintetiza el desacuerdo en una respuesta.
 */
export interface Resolucion {
  destilador: string; // el mejor modelo destilando, dedicado

  /**
   * DECIDIDO: por defecto `false`. El destilador sintetiza UNA sola vez, al
   * final del plan — no tras cada ronda. Destilar cada vuelta lo haría eterno
   * (debate → destila → debate → destila…, sin fin) y con 4 rondas el contexto
   * no crece lo bastante como para necesitarlo.
   *
   * Se deja como flag por si en el futuro subes las rondas y la ventana aprieta:
   * entonces `true` comprime entre rondas para no reventar el contexto.
   */
  destila_entre_rondas: boolean;

  conexion: Conexion; // checkpoint: ¿la síntesis vale?
}

/**
 * FASE 4 — EJECUCIÓN.
 * El `acople`: dónde corre y quién entrega el resultado.
 */
export interface Ejecucion {
  acople: Acople;
  subrutina: string; // qué agente entrega el resultado
  conexion: Conexion; // checkpoint: validación del output final
}

/**
 * El plan completo que el orquestador emite y el ejecutor recorre.
 */
export interface PlanOrquestacion {
  nodo: Nodo; // llamada
  debate: Debate; // debate
  resolucion: Resolucion; // resolución
  ejecucion: Ejecucion; // ejecución
}

/** Rondas de debate para Substance. Arranque conservador: 4. Subir si aguanta. */
export const RONDAS_DEBATE = 4;

/**
 * Construye un plan por defecto a partir de una tarea del usuario.
 * Back-compat: el modo rápido (sin razonar) usa esto. Tarea genérica con
 * dos roles (propone/critica) sobre el mismo modelo.
 */
export function planDesdeTarea(tarea: string, modelo: string): PlanOrquestacion {
  return {
    nodo: { entrada: tarea, modalidad: ["texto"] },
    debate: {
      funcion: `Resolver con rigor: ${tarea}`,
      subrutinas: [
        { modelo, rol: "propone", acople: "private", tarea_asignada: tarea },
        { modelo, rol: "critica", acople: "private", tarea_asignada: `Criticar y reforzar la propuesta sobre: ${tarea}` },
      ],
      rondas: RONDAS_DEBATE,
      se_leen: true,
    },
    resolucion: {
      destilador: modelo,
      destila_entre_rondas: false,
      conexion: { checkpoint: "La resolución responde a la tarea, coherente y sin contradicciones" },
    },
    ejecucion: {
      acople: "private",
      subrutina: modelo,
      conexion: { checkpoint: "La salida final cumple lo que pide la tarea" },
    },
  };
}

/**
 * Asignación de un especialista a un modelo, producida por el orquestador
 * al razonar (orquestador-razonar.ts) o elegida por el usuario.
 */
export interface AsignacionEspecialista {
  especialista: string; // SpecialistId
  modelo: string; // id del catálogo
  tarea_asignada: string; // la parte concreta que ataca
}

/**
 * Construye el plan desde la propuesta del orquestador (ya razonada) y las
 * asignaciones validadas (especialista → modelo → tarea). Es el camino
 * principal del Despacho: idea → destilar → razonar → asignar → plan.
 *
 * El destilador y el ejecutor son modelos del mismo tier que los
 * debatientes — los elige el caller según el tier que el usuario marcó.
 */
export function planDesdePropuesta(
  promptDestilado: string,
  asignaciones: AsignacionEspecialista[],
  modeloDestilador: string,
  modeloEjecutor: string,
  acople: Acople = "any"
): PlanOrquestacion {
  return {
    nodo: { entrada: promptDestilado, modalidad: ["texto"] },
    debate: {
      funcion: `Cada especialista ataca su parte del problema y debate la solución`,
      subrutinas: asignaciones.map((a) => ({
        modelo: a.modelo,
        rol: a.especialista,
        acople,
        tarea_asignada: a.tarea_asignada,
      })),
      rondas: RONDAS_DEBATE,
      se_leen: true,
    },
    resolucion: {
      destilador: modeloDestilador,
      destila_entre_rondas: false,
      conexion: {
        checkpoint:
          "La resolución integra las aportaciones de cada especialista, resuelve conflictos y es ejecutable",
      },
    },
    ejecucion: {
      acople,
      subrutina: modeloEjecutor,
      conexion: { checkpoint: "El entregable final cumple lo que pide el prompt destilado" },
    },
  };
}

/**
 * Ejemplo concreto — el protocolo dejado de ser sensación, hecho objeto.
 */
export const EJEMPLO_PLAN: PlanOrquestacion = {
  nodo: {
    entrada: "Diseña un endpoint REST para subir imágenes con validación",
    modalidad: ["texto"],
  },
  debate: {
    funcion: "Acordar la mejor forma del endpoint: ruta, validación, límites",
    subrutinas: [
      { modelo: "engine/phi4-mini:latest", rol: "arquitecto", acople: "private", tarea_asignada: "Diseñar la forma del endpoint: ruta, método, contratos de entrada/salida" },
      { modelo: "engine/phi4-mini:latest", rol: "backend", acople: "private", tarea_asignada: "Implementar la lógica de validación y límites del endpoint" },
    ],
    rondas: RONDAS_DEBATE,
    se_leen: true,
  },
  resolucion: {
    destilador: "engine/phi4-mini:latest", // destila en local (mismo modelo, sin swap); NO el orquestador
    destila_entre_rondas: false, // destila solo al final; cada ronda sería eterno
    conexion: {
      checkpoint: "La síntesis cubre ruta + validación + límites sin contradicción",
    },
  },
  ejecucion: {
    acople: "private",
    subrutina: "engine/phi4-mini:latest",
    conexion: {
      checkpoint: "El código compila y valida el content-type de la imagen",
    },
  },
};
