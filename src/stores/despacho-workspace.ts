/**
 * Despacho Workspace — el espacio de trabajo del orquestador.
 *
 * No es un WebsiteProject — es más genérico. Aquí viven los archivos que
 * los especialistas producen de verdad (vía tools) durante una sesión del
 * Despacho. Cualquier tipo de trabajo: webs, APIs, scripts, configs.
 *
 * Persistencia dual (desde 2026-08-12):
 *   1. localStorage (rápido, síncrono) — para UI instantánea.
 *   2. Disco vía @tauri-apps/plugin-fs — para persistencia real entre
 *      sesiones, sin límite de cuota.
 *
 * Esto arregla el bug "los archivos se pierden al refrescar": antes el
 * localStorage llenaba su cuota (~5-10MB) y silenciosamente perdía
 * escrituras. Ahora el disco es la fuente de verdad durable; al iniciar
 * la app, si la memoria está vacía, se hidrata desde disco.
 */

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { toast } from "sonner";
import type { WebsiteFile, WebsiteProject } from "./website-projects";
import {
  writeProjectFile,
  deleteProjectFile,
  removeProjectDir,
  readProjectFilesMap,
  isTauriFsAvailable,
} from "@/lib/tauri-file-source";
import { STORAGE_KEYS } from "@/lib/persist";

const pendingWrites: Promise<unknown>[] = [];
export async function flushDespachoDiskWrites(): Promise<void> {
 const results = await Promise.all(pendingWrites.splice(0));
 const failed = results.find((result: any) => result?.error) as { error: unknown } | undefined;
 if (failed) throw failed.error;
}

/** Nombre del "proyecto" en disco para el workspace del Despacho. */
const DISK_PROJECT = "despacho";

export interface WorkspaceFile {
  path: string;
  content: string;
  /** Especialista que lo escribió (ej: "backend", "frontend"). */
  author: string;
  /** Cuándo se escribió/actualizó. */
  updatedAt: number;
}

export interface DespachoWorkspaceState {
  files: Record<string, WorkspaceFile>;
  /** Título de la sesión (para cuando se guarde como proyecto). */
  title: string;
  writeFile: (path: string, content: string, author: string) => void;
  readFile: (path: string) => WorkspaceFile | null;
  listFiles: () => WorkspaceFile[];
  deleteFile: (path: string) => void;
  clear: () => void;
  setTitle: (title: string) => void;
  /** Convierte el workspace a un WebsiteProject (para guardar en el store). */
  toProject: () => WebsiteProject;
}

function reportDiskError(op: string, err: unknown): void {
  const msg = err instanceof Error ? err.message : String(err);
  console.error(`[despacho-workspace] disco ${op} falló:`, err);
  toast.error(`Disco: no se pudo ${op}`, {
    description: msg,
    duration: 6000,
  });
}

export const useDespachoWorkspace = create<DespachoWorkspaceState>()(
  persist(
    (set, get) => ({
      files: {},
      title: "Despacho output",

      writeFile: (path, content, author) => {
        set((s) => ({
          files: {
            ...s.files,
            [path]: { path, content, author, updatedAt: Date.now() },
          },
        }));
        // side-effect disco (fire-and-forget): la fuente durable.
        pendingWrites.push(writeProjectFile(DISK_PROJECT, path, content).then(() => null, error => { reportDiskError(`guardar "${path}"`, error); return { error }; }));
      },

      readFile: (path) => get().files[path] ?? null,

      listFiles: () => Object.values(get().files).sort((a, b) => a.path.localeCompare(b.path)),

      deleteFile: (path) => {
        set((s) => {
          const next = { ...s.files };
          delete next[path];
          return { files: next };
        });
        void deleteProjectFile(DISK_PROJECT, path).catch((e) =>
          reportDiskError(`borrar "${path}"`, e)
        );
      },

      clear: () => {
        set({ files: {} });
        // borrar el dir entero del despacho en disco
        void removeProjectDir(DISK_PROJECT).catch((e) =>
          reportDiskError("limpiar workspace", e)
        );
      },

      setTitle: (title) => set({ title }),

      toProject: () => {
        const { files, title } = get();
        const websiteFiles: WebsiteFile[] = Object.values(files).map((f) => ({
          path: f.path,
          content: f.content,
          language: langFromPath(f.path),
        }));
        const now = Date.now();
        return {
          id: `despacho-${now}`,
          name: title,
          description: `Generado por El Despacho — ${Object.keys(files).length} archivos`,
          type: "landing" as WebsiteProject["type"],
          style: "modern" as WebsiteProject["style"],
          status: "draft" as WebsiteProject["status"],
          brief: "",
          files: websiteFiles,
          createdAt: now,
          updatedAt: now,
          deployments: [],
          tags: ["despacho"],
        };
      },
    }),
    {
      name: STORAGE_KEYS.despachoWorkspace,
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        // Diferir hasta que el store esté definido (evita reference circular).
        setTimeout(() => hydrateWorkspaceFromDisk(), 0);
      },
    }
  )
);

/**
 * Hidrata el store desde disco si la memoria está vacía al arrancar.
 * Llamado por onRehydrateStorage; seguro llamar manualmente también.
 */
export async function hydrateWorkspaceFromDisk(): Promise<void> {
  if (!isTauriFsAvailable()) return;
  const current = useDespachoWorkspace.getState();
  if (Object.keys(current.files).length > 0) return;
  try {
    const map = await readProjectFilesMap(DISK_PROJECT);
    const entries = Object.entries(map);
    if (entries.length === 0) return;
    const now = Date.now();
    const files: Record<string, WorkspaceFile> = {};
    for (const [path, content] of entries) {
      files[path] = {
        path,
        content,
        author: "recovered-from-disk",
        updatedAt: now,
      };
    }
    useDespachoWorkspace.setState({ files });
    toast.success(`Recuperados ${entries.length} archivos desde disco`, {
      duration: 4000,
    });
  } catch (e) {
    reportDiskError("recuperar workspace al iniciar", e);
  }
}

/** Detecta el lenguaje de un archivo por su extensión (para el syntax highlight). */
function langFromPath(path: string): string | undefined {
  const ext = path.split(".").pop()?.toLowerCase();
  const map: Record<string, string> = {
    js: "javascript",
    jsx: "javascript",
    ts: "typescript",
    tsx: "typescript",
    html: "html",
    htm: "html",
    css: "css",
    scss: "scss",
    json: "json",
    md: "markdown",
    py: "python",
    rb: "ruby",
    go: "go",
    rs: "rust",
    java: "java",
    sh: "bash",
    yml: "yaml",
    yaml: "yaml",
    xml: "xml",
    sql: "sql",
    dockerfile: "dockerfile",
    env: "ini",
  };
  return ext ? map[ext] : undefined;
}
