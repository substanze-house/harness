import { create } from "zustand";
import { persist } from "zustand/middleware";
import { applyHouse, DEFAULT_HOUSE, withUmbralIdentity, type HouseConfig } from "@/lib/house";
import { STORAGE_KEYS } from "@/lib/persist";

interface HouseState {
  house: HouseConfig;
  houseVersion: number;
  setHouse: (h: HouseConfig) => void;
  patchHouse: (patch: DeepPartial<HouseConfig>) => void;
  resetHouse: () => void;
  loadHouseFromJson: (json: string) => boolean;
  exportHouseJson: () => string;
}

/** Sube cuando cambia el tema por defecto: fuerza el nuevo diseño. */
const HOUSE_VERSION = 3;

type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K];
};

function deepMerge<T>(base: T, override: DeepPartial<T>): T {
  if (typeof base !== "object" || base === null) return base as T;
  const out: any = Array.isArray(base) ? [...base] : { ...base };
  for (const k of Object.keys(override)) {
    const v = (override as any)[k];
    if (v !== undefined) {
      out[k] =
        typeof v === "object" && v !== null && !Array.isArray(v) && typeof out[k] === "object"
          ? deepMerge(out[k], v)
          : v;
    }
  }
  return out as T;
}

export const useHouse = create<HouseState>()(
  persist(
    (set, get) => ({
      house: DEFAULT_HOUSE,
      houseVersion: HOUSE_VERSION,
      setHouse: (h) => {
        set({ house: h });
        applyHouse(h);
      },
      patchHouse: (patch) => {
        const next = deepMerge(get().house, patch);
        set({ house: next });
        applyHouse(next);
      },
      resetHouse: () => {
        set({ house: DEFAULT_HOUSE });
        applyHouse(DEFAULT_HOUSE);
      },
      loadHouseFromJson: (json) => {
        try {
          const data = JSON.parse(json);
          const next = deepMerge(get().house, data);
          set({ house: next });
          applyHouse(next);
          return true;
        } catch {
          return false;
        }
      },
      exportHouseJson: () => JSON.stringify(get().house, null, 2),
    }),
    {
      name: STORAGE_KEYS.house,
      onRehydrateStorage: () => (state) => {
        if (state) {
          if ((state.houseVersion ?? 1) < HOUSE_VERSION) {
            state.house = withUmbralIdentity(state.house);
            state.houseVersion = HOUSE_VERSION;
          }
          if (/^(substance|substanze|depadua house|substanzehouse)$/i.test(state.house.house.name.trim())) {
            state.house = { ...state.house, house: { ...state.house.house, name: DEFAULT_HOUSE.house.name, shortName: 'substanze', ...state.house.house.tagline === 'An open-source AI studio. Make it your own.' ? { tagline: DEFAULT_HOUSE.house.tagline } : {} }, copy: { ...state.house.copy, .../^(substance\.?|depadua house|substanzehouse)$/i.test(state.house.copy.welcomeHighlight) ? { welcomeHighlight: 'SUBSTANZE' } : {} } };
          }
          applyHouse(state.house);
        }
      },
    }
  )
);
