/**
 * Claves de localStorage de SubstanzeHouse.
 * Las keys `mavis-*` se copian una vez a `substanze-*` y se borran.
 */

export const STORAGE_KEYS = {
  settings: "substanze-settings",
  chat: "substanze-chat",
  projects: "substanze-projects",
  house: "substanze-house",
  orchestratorLog: "substanze-orchestrator-log",
  despachoWorkspace: "substanze-despacho-workspace",
  media: "substanze-media",
  agents: "substanze-agents",
  sessionLog: "substanze-session-log",
  ollamaBase: "substanze-ollama-base",
} as const;

const LEGACY_KEYS: Record<keyof typeof STORAGE_KEYS, string> = {
  settings: "mavis-settings",
  chat: "mavis-chat",
  projects: "mavis-projects",
  house: "mavis-house",
  orchestratorLog: "mavis-orchestrator-log",
  despachoWorkspace: "mavis-despacho-workspace",
  media: "mavis-media",
  agents: "mavis-agents",
  sessionLog: "mavis-session-log",
  ollamaBase: "mavis-ollama-base",
};

function canUseStorage(): boolean {
  return typeof localStorage !== "undefined";
}

/** Copia mavis-* → substanze-* si la key nueva aún no existe; luego borra las viejas. */
export function migrateLegacyStorage(): void {
  if (!canUseStorage()) return;
  for (const field of Object.keys(STORAGE_KEYS) as (keyof typeof STORAGE_KEYS)[]) {
    const next = STORAGE_KEYS[field];
    const prev = LEGACY_KEYS[field];
    try {
      const existing = localStorage.getItem(next);
      const legacy = localStorage.getItem(prev);
      if (existing == null && legacy != null) {
        localStorage.setItem(next, legacy);
      }
      if (legacy != null) localStorage.removeItem(prev);
    } catch {
      /* quota / modo privado */
    }
  }
}

export function readPersistedSettingsJson(): string | null {
  migrateLegacyStorage();
  if (!canUseStorage()) return null;
  try {
    return localStorage.getItem(STORAGE_KEYS.settings);
  } catch {
    return null;
  }
}

export function readPersistedSettingsState(): {
  apiKeys?: Record<string, string>;
  apiBaseUrls?: Record<string, string>;
  theme?: string;
  [k: string]: unknown;
} {
  const stored = readPersistedSettingsJson();
  if (!stored) return {};
  try {
    return JSON.parse(stored)?.state ?? {};
  } catch {
    return {};
  }
}

export function exportWorkspaceBlob(): Record<string, unknown> {
  migrateLegacyStorage();
  return {
    settings: localStorage.getItem(STORAGE_KEYS.settings),
    chat: localStorage.getItem(STORAGE_KEYS.chat),
    projects: localStorage.getItem(STORAGE_KEYS.projects),
    house: localStorage.getItem(STORAGE_KEYS.house),
    orchestratorLog: localStorage.getItem(STORAGE_KEYS.orchestratorLog),
    despachoWorkspace: localStorage.getItem(STORAGE_KEYS.despachoWorkspace),
    media: localStorage.getItem(STORAGE_KEYS.media),
    exportedAt: new Date().toISOString(),
  };
}

export function importWorkspaceBlob(data: Record<string, unknown>): void {
  const map: Record<string, string> = {
    settings: STORAGE_KEYS.settings,
    chat: STORAGE_KEYS.chat,
    projects: STORAGE_KEYS.projects,
    house: STORAGE_KEYS.house,
    orchestratorLog: STORAGE_KEYS.orchestratorLog,
    despachoWorkspace: STORAGE_KEYS.despachoWorkspace,
    media: STORAGE_KEYS.media,
  };
  for (const [field, key] of Object.entries(map)) {
    const v = data[field];
    if (typeof v === "string" && v) localStorage.setItem(key, v);
  }
}

export function clearAllAppStorage(): void {
  if (!canUseStorage()) return;
  for (const key of Object.values(STORAGE_KEYS)) localStorage.removeItem(key);
  for (const key of Object.values(LEGACY_KEYS)) localStorage.removeItem(key);
}

migrateLegacyStorage();
