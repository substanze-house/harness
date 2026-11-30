/**
 * Adaptador desktop (Tauri 2). Es el comportamiento actual de la app.
 * Solo se carga cuando `platform/index.ts` detecta el runtime Tauri.
 */
import { invoke } from "@tauri-apps/api/core";
import type { ChatFolder, ChatPermission, FileAction, PickFileOptions, Platform } from "./types";

export const desktopPlatform: Platform = {
  kind: "desktop",

  loadEnvKeys: () => invoke<Record<string, string>>("load_env_keys"),

  fetchText: (url: string) => invoke<string>("fetch_text", { url }),

  runShell: (command: string, cwd?: string) => invoke<string>("run_shell", { command, cwd }),

  searchWeb: (query: string, apiKey: string) => invoke<string>("search_web", { query, apiKey }),

  searchGithub: (query: string) => invoke<string>("search_github", { query }),

  defaultChatFolder: () => invoke<ChatFolder | null>("default_chat_folder"),

  setDefaultWorkflow: (enabled: boolean) => invoke<void>("set_default_workflow", { enabled }),

  startLocalOrchestrator: () => invoke<void>("start_local_orchestrator"),
  stopLocalOrchestrator: () => invoke<void>("stop_local_orchestrator"),

  chooseChatFolders: (permission: ChatPermission) =>
    invoke<ChatFolder[]>("choose_chat_folders", { permission }),

  setChatFolderPermissions: (ids: string[], permission: ChatPermission) =>
    invoke<void>("set_chat_folder_permissions", { ids, permission }),

  revokeChatFolder: (id: string) => invoke<void>("revoke_chat_folder", { id }),

  chatFolderAction: (id: string, action: FileAction) =>
    invoke<string>("chat_folder_action", { id, action }),

  pickFile: async (options: PickFileOptions) => {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const picked = await open({
      multiple: false,
      directory: false,
      title: options.title,
      filters: options.filters,
    });
    return typeof picked === "string" ? picked : null;
  },
};
