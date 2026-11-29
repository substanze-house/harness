import { create } from "zustand";
import { persist } from "zustand/middleware";
import { STORAGE_KEYS } from "@/lib/persist";
import { DEFAULT_HOUSE } from "@/lib/house";

/** Un agente es un rol con instrucciones propias. No fija modelo: el chat elige libre. */
export interface AgentPreset {
  id: string;
  name: string;
  role: string;
  instructions: string;
  builtin?: boolean;
}

interface AgentsState {
  agents: AgentPreset[];
  activeId: string | null;
  createAgent: (partial?: Partial<Omit<AgentPreset, "id">>) => string;
  updateAgent: (id: string, patch: Partial<Omit<AgentPreset, "id">>) => void;
  removeAgent: (id: string) => void;
  setActive: (id: string) => void;
}

function seed(): AgentPreset[] {
  return [
    {
      id: "wren",
      name: DEFAULT_HOUSE.agent.name,
      role: DEFAULT_HOUSE.agent.role,
      instructions: DEFAULT_HOUSE.agent.bio ?? "",
      builtin: true,
    },
  ];
}

export const useAgents = create<AgentsState>()(
  persist(
    (set) => ({
      agents: seed(),
      activeId: "wren",
      createAgent: (partial) => {
        const id = `agent-${crypto.randomUUID()}`;
        const agent: AgentPreset = { id, name: "Nuevo agente", role: "Asistente", instructions: "", ...partial };
        set((s) => ({ agents: [...s.agents, agent], activeId: s.activeId ?? id }));
        return id;
      },
      updateAgent: (id, patch) =>
        set((s) => ({ agents: s.agents.map((a) => (a.id === id ? { ...a, ...patch } : a)) })),
      removeAgent: (id) =>
        set((s) => {
          const agents = s.agents.filter((a) => a.id !== id);
          return { agents, activeId: s.activeId === id ? (agents[0]?.id ?? null) : s.activeId };
        }),
      setActive: (id) => set({ activeId: id }),
    }),
    {
      name: STORAGE_KEYS.agents,
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        if (!state.agents?.length) state.agents = seed();
        if (!state.activeId) state.activeId = state.agents[0]?.id ?? null;
        // Migración: la bio del agente de la casa pasa a ser el primer preset.
        const wren = state.agents.find((a) => a.id === "wren");
        if (wren && !wren.instructions) {
          try {
            const raw = localStorage.getItem(STORAGE_KEYS.house);
            const house = raw ? JSON.parse(raw).state?.house : null;
            if (house?.agent?.bio) wren.instructions = house.agent.bio;
            if (house?.agent?.name) wren.name = house.agent.name;
          } catch {
            /* sin casa persistida */
          }
        }
      },
    }
  )
);
