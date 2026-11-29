import { create } from "zustand";
import { persist } from "zustand/middleware";
import { STORAGE_KEYS } from "@/lib/persist";

/** Registro append-only de turnos para dar memoria entre conversaciones. */
export interface SessionLogEntry {
  id: string;
  conversationId: string;
  title: string;
  user: string;
  assistant: string;
  at: number;
}

interface SessionLogState {
  entries: SessionLogEntry[];
  append: (entry: Omit<SessionLogEntry, "id" | "at">) => void;
  clear: () => void;
  recent: (excludeConversationId?: string, limit?: number) => SessionLogEntry[];
}

const MAX_ENTRIES = 200;

export const useSessionLog = create<SessionLogState>()(
  persist(
    (set, get) => ({
      entries: [],
      append: (entry) =>
        set((s) => ({
          entries: [...s.entries, { ...entry, id: `log-${crypto.randomUUID()}`, at: Date.now() }].slice(-MAX_ENTRIES),
        })),
      clear: () => set({ entries: [] }),
      recent: (excludeConversationId, limit = 5) => {
        const list = get().entries.filter((e) => e.conversationId !== excludeConversationId);
        return list.slice(-limit);
      },
    }),
    { name: STORAGE_KEYS.sessionLog }
  )
);
