/**
 * Contrato de plataforma — SUBSTANZE House Harness.
 *
 * El mismo frontend corre en dos entornos:
 *  - desktop: Tauri 2 (comandos Rust, plugin-fs, plugin-shell, plugin-dialog)
 *  - web:     navegador + API HTTP (substanze.ai)
 *
 * Ningún componente debe importar `@tauri-apps/*` directamente. Todo pasa
 * por este contrato, y el adaptador concreto vive en `desktop.ts` o `web.ts`.
 */

export type ChatPermission = "read-only" | "workspace-write" | "full";

export interface ChatFolder {
  id: string;
  name: string;
  path: string;
}

export type FileAction =
  | { type: "list" }
  | { type: "read"; path: string }
  | { type: "write"; path: string; content: string }
  | { type: "delete"; path: string };

export interface PickFileOptions {
  title?: string;
  filters?: { name: string; extensions: string[] }[];
}

export interface Platform {
  readonly kind: "desktop" | "web";

  /** Claves de entorno leídas en runtime (desktop) o del servidor (web). */
  loadEnvKeys(): Promise<Record<string, string>>;

  /** Descarga el texto de una URL publica desde el host (evita CORS). */
  fetchText(url: string): Promise<string>;

  /** Ejecuta un comando de shell en el host (solo desktop; requiere permiso). */
  runShell(command: string, cwd?: string): Promise<string>;

  /** Búsqueda web con proveedor (Tavily). */
  searchWeb(query: string, apiKey: string): Promise<string>;

  /** Búsqueda de repositorios en GitHub (sin clave). */
  searchGithub(query: string): Promise<string>;

  /** Carpeta de trabajo por defecto (workflow) si el host la ofrece. */
  defaultChatFolder(): Promise<ChatFolder | null>;

  /** Activa/desactiva la carpeta workflow por defecto en el host. */
  setDefaultWorkflow(enabled: boolean): Promise<void>;

  /** Motor local reservado (solo desktop; en web lo gestiona el servidor). */
  startLocalOrchestrator(): Promise<void>;
  stopLocalOrchestrator(): Promise<void>;

  /** Carpetas autorizadas del chat (desktop) o workspace remoto (web). */
  chooseChatFolders(permission: ChatPermission): Promise<ChatFolder[]>;
  setChatFolderPermissions(ids: string[], permission: ChatPermission): Promise<void>;
  revokeChatFolder(id: string): Promise<void>;
  chatFolderAction(id: string, action: FileAction): Promise<string>;

  /** Selector de archivo nativo (desktop) o input del navegador (web). */
  pickFile(options: PickFileOptions): Promise<string | null>;
}
