import { create } from "zustand";

/**
 * Estado del motor local (sidecar llama-server). Lo escribe el cableado de
 * arranque en App.tsx y lo lee el StatusBar — un solo lugar, sin eventos.
 */
export type EngineStatus = "off" | "starting" | "running" | "unavailable";

interface EngineState {
  status: EngineStatus;
  setStatus: (s: EngineStatus) => void;
}

export const useEngine = create<EngineState>((set) => ({
  status: "off",
  setStatus: (status) => set({ status }),
}));
