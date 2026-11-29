import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { OrchestratorEvent } from "@/lib/orchestrator";
import { STORAGE_KEYS } from "@/lib/persist";

/**
 * Store Zustand para el audit log del orquestador.
 *
 * Cada decisión del orquestador se registra aquí, con timestamp, tarea
 * (sanitizada), decisión, target, razón, confianza, duración, outcome.
 *
 * Persistido en localStorage bajo STORAGE_KEYS.orchestratorLog.
 * exportar a JSONL para re-entrenar o para auditar.
 *
 * Política de privacidad: la tarea se guarda solo en sus primeros 80
 * caracteres. El hash SHA-256 se guarda aparte para auditoría sin PII.
 */

const MAX_EVENTS = 500; // rotamos para no saturar localStorage

interface OrchestratorState {
  events: OrchestratorEvent[];
  append: (e: OrchestratorEvent) => void;
  clear: () => void;
  exportJsonl: () => string;
}

export const useOrchestratorLog = create<OrchestratorState>()(
  persist(
    (set, get) => ({
      events: [],
      append: (e) =>
        set((s) => {
          const events = [e, ...s.events].slice(0, MAX_EVENTS);
          return { events };
        }),
      clear: () => set({ events: [] }),
      exportJsonl: () => {
        return get()
          .events.map((e) => JSON.stringify(e))
          .join("\n");
      },
    }),
    {
      name: STORAGE_KEYS.orchestratorLog,
    }
  )
);
