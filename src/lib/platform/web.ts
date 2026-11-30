/**
 * Adaptador web (substanze.ai). Aún no hay API: cada método declara el
 * endpoint que necesitará el backend y falla con un mensaje accionable.
 *
 * Contrato previsto (FastAPI del Harness):
 *   POST /api/env-keys                 → claves del usuario (nunca al cliente)
 *   POST /api/orchestrator/start|stop  → motor del servidor
 *   GET  /api/folders                  → workspaces autorizados
 *   POST /api/folders/{id}/action      → list/read/write/delete
 *   POST /api/files/pick               → metadatos de archivo subido
 */
import type { Platform } from "./types";

function pending(feature: string): Promise<never> {
  return Promise.reject(
    new Error(`[web] ${feature} todavía no tiene endpoint en la API de substanze.ai.`)
  );
}

export const webPlatform: Platform = {
  kind: "web",

  // En web las claves viven en el servidor; el cliente no las recibe.
  loadEnvKeys: async () => ({}),

  fetchText: async (url: string) => {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.text();
  },

  runShell: () => pending("La ejecución de comandos"),
  searchWeb: () => pending("La búsqueda web"),
  searchGithub: () => pending("La búsqueda en GitHub"),
  defaultChatFolder: async () => null,
  setDefaultWorkflow: async () => {},

  startLocalOrchestrator: () => pending("El motor local"),
  stopLocalOrchestrator: () => pending("El motor local"),

  chooseChatFolders: () => pending("La selección de carpetas"),
  setChatFolderPermissions: () => pending("Los permisos de carpeta"),
  revokeChatFolder: () => pending("La revocación de carpetas"),
  chatFolderAction: () => pending("Las acciones de archivos"),

  // El navegador no puede devolver rutas del sistema; el input de archivo
  // se resolverá en la UI con File API.
  pickFile: async () => null,
};
