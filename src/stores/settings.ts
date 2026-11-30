import { setUiLanguage } from '@/lib/ui-locale';
import { platform } from '@/lib/platform';
import { ORCHESTRATOR_MODEL } from "@/lib/model-catalog";
import { validateConnection, type ProviderConnection } from "@/lib/provider-connections";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { ProviderId } from "@/lib/model-catalog";
import { STORAGE_KEYS } from "@/lib/persist";

export type Theme = "dark" | "light" | "system";
export type Lang = "es" | "en";

/**
 * Keys por provider. Los ids coinciden con ProviderId del catálogo
 * (model-catalog.ts) vía `keyField`. Mismo campo puede servir a varios
 * providers locales (ollama + engine + lmstudio reaprovechan `ollama`).
 * `custom` = cualquier endpoint OpenAI-compatible que aporte el usuario.
 */
export interface ApiKeys {
  MiniMax?: string; // legacy (lo leía ai-client viejo) — minimax real
  minimax?: string;
  deepseek?: string;
  kimi?: string;
  openai?: string;
  anthropic?: string;
  google?: string;
  groq?: string;
  xai?: string;
  mistral?: string;
  openrouter?: string;
  together?: string;
  qwen?: string;
  glm?: string;
  fireworks?: string;
  deepinfra?: string;
  cerebras?: string;
  nebius?: string;
  scaleway?: string;
  substanze?: string;
  contexto?: string;
  custom?: string;
  ollama?: string;
  elevenlabs?: string;
  stability?: string;
  replicate?: string;
}

/** Base URL por provider — sobreescribible por el usuario. */
export type ApiBaseUrls = Partial<Record<ProviderId, string>>;

export interface SettingsState {
  apiKeys: ApiKeys;
  /** Base URLs por provider (overrides). Si no hay, se usa la default del catálogo. */
  apiBaseUrls: ApiBaseUrls;
  /** Modelos custom añadidos por el usuario al catálogo. */
  customModels: import("@/lib/model-catalog").ModelEntry[];
  apiBaseUrl: string; // legacy — se conserva para no romper localStorage viejo
  theme: Theme;
  lang: Lang;
  defaultModel: string;
  orchestratorModel: string;
  connections: ProviderConnection[];
  setOrchestratorModel: (model: string) => void;
  saveConnection: (connection: ProviderConnection) => void;
  removeConnection: (id: string) => void;
  /** Persona del chat: prompts predefinidos (normal / código). */
  chatPersona: "default" | "codeMode";
  autoSave: boolean;
  sendOnEnter: boolean;
  showTimestamps: boolean;
  streamingEnabled: boolean;
  /** Arrancar el motor local (llama-server) al abrir la app. */
  autoStartEngine: boolean;
  /** Densidad y ancho del chat (adaptable por el usuario). */
  chatDensity: "compact" | "comfortable" | "spacious";
  chatWidth: "narrow" | "standard" | "wide" | "full";
  /** Crear y autorizar la carpeta workflow por defecto al abrir la app. */
  defaultWorkflowFolder: boolean;
  /** Clave de búsqueda web (Tavily). Vacía = sin búsqueda. */
  searchApiKey: string;
  setApiKey: (provider: keyof ApiKeys, value: string) => void;
  removeApiKey: (provider: keyof ApiKeys) => void;
  setApiBaseUrl: (url: string) => void;
  setProviderBaseUrl: (provider: ProviderId, url: string) => void;
  addCustomModel: (model: import("@/lib/model-catalog").ModelEntry) => void;
  removeCustomModel: (id: string) => void;
  setTheme: (theme: Theme) => void;
  setLang: (lang: Lang) => void;
  setDefaultModel: (model: string) => void;
  setChatPersona: (p: "default" | "codeMode") => void;
  setAutoSave: (v: boolean) => void;
  setSendOnEnter: (v: boolean) => void;
  setShowTimestamps: (v: boolean) => void;
  setStreamingEnabled: (v: boolean) => void;
  setAutoStartEngine: (v: boolean) => void;
  setChatDensity: (v: SettingsState["chatDensity"]) => void;
  setChatWidth: (v: SettingsState["chatWidth"]) => void;
  setDefaultWorkflowFolder: (v: boolean) => void;
  setSearchApiKey: (v: string) => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      apiKeys: {},
      connections: [],
      orchestratorModel: "",
      setOrchestratorModel: (orchestratorModel) => set({ orchestratorModel }),
      saveConnection: (connection) => {
        const error = validateConnection(connection);
        if (error) throw new Error(error);
        set(s => ({
          connections: [...s.connections.filter(c => c.id !== connection.id), connection],
          customModels: [...s.customModels.filter(m => !m.id.startsWith(`connection-${connection.id}/`)), ...connection.models],
        }));
      },
      removeConnection: (id) => set(s => ({
        connections: s.connections.filter(c => c.id !== id),
        customModels: s.customModels.filter(m => !m.id.startsWith(`connection-${id}/`)),
      })),
      apiBaseUrls: {},
      customModels: [],
      apiBaseUrl: "https://api.MiniMax.com/v1",
      theme: "dark",
      lang: "es",
      defaultModel: "",
      chatPersona: "default",
      autoSave: true,
      sendOnEnter: true,
      showTimestamps: true,
      streamingEnabled: true,
      autoStartEngine: false,
      chatDensity: "comfortable",
      chatWidth: "standard",
      defaultWorkflowFolder: true,
      setChatDensity: (chatDensity) => set({ chatDensity }),
      setChatWidth: (chatWidth) => set({ chatWidth }),
      setDefaultWorkflowFolder: (defaultWorkflowFolder) => {
        set({ defaultWorkflowFolder });
        void platform.setDefaultWorkflow(defaultWorkflowFolder);
      },
      searchApiKey: "",
      setSearchApiKey: (searchApiKey) => set({ searchApiKey }),
      setApiKey: (provider, value) =>
        set((s) => ({ apiKeys: { ...s.apiKeys, [provider]: value } })),
      removeApiKey: (provider) =>
        set((s) => {
          const next = { ...s.apiKeys };
          delete next[provider];
          return { apiKeys: next };
        }),
      setApiBaseUrl: (apiBaseUrl) => set({ apiBaseUrl }),
      setProviderBaseUrl: (provider, url) =>
        set((s) => ({ apiBaseUrls: { ...s.apiBaseUrls, [provider]: url } })),
      addCustomModel: (model) =>
        set((s) => ({
          customModels: [...s.customModels.filter((m) => m.id !== model.id), model],
        })),
      removeCustomModel: (id) =>
        set((s) => ({ customModels: s.customModels.filter((m) => m.id !== id) })),
      setTheme: (theme) => set({ theme }),
      setLang: (lang) => { setUiLanguage(lang); set({ lang }); },
      setDefaultModel: (model) => set({ defaultModel: model }),
      setChatPersona: (chatPersona) => set({ chatPersona }),
      setAutoSave: (autoSave) => set({ autoSave }),
      setSendOnEnter: (sendOnEnter) => set({ sendOnEnter }),
      setShowTimestamps: (showTimestamps) => set({ showTimestamps }),
      setStreamingEnabled: (streamingEnabled) => set({ streamingEnabled }),
      setAutoStartEngine: (autoStartEngine) => set({ autoStartEngine }),
    }),
    { name: STORAGE_KEYS.settings },
  )
);
