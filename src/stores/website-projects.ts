import { create } from "zustand";
import { persist } from "zustand/middleware";
import { toast } from "sonner";
import { uid } from "@/lib/utils";
import { STORAGE_KEYS } from "@/lib/persist";
import type { SkillId, SkillResult } from "@/lib/skills";
import { useSettings } from "@/stores/settings";
import {
  writeProjectFile,
  deleteProjectFile,
  removeProjectDir,
  ensureProjectDir,
  listProjectFiles,
  readProjectFile,
  isTauriFsAvailable,
} from "@/lib/tauri-file-source";

/** Reporta errores de disco al usuario (toast). No lanza. */
function reportProjectDiskError(op: string, projectId: string, err: unknown): void {
  const msg = err instanceof Error ? err.message : String(err);
  console.error(`[website-projects] disco ${op} (project=${projectId}) falló:`, err);
  toast.error(`Disco: no se pudo ${op}`, {
    description: msg,
    duration: 6000,
  });
}

export type ProjectStatus = "draft" | "demo" | "in-progress" | "live" | "archived";
export type ProjectStyle = "modern" | "minimal" | "bold" | "editorial" | "playful" | "corporate" | "luxury";
export type ProjectType =
  | "landing"
  | "portfolio"
  | "saas"
  | "ecommerce"
  | "blog"
  | "agency"
  | "restaurant"
  | "event"
  | "personal";

export interface WebsiteFile {
  path: string;
  content: string;
  language?: string;
}

export interface WebsiteDeployment {
  id: string;
  url: string;
  status: "pending" | "building" | "ready" | "live" | "failed";
  createdAt: number;
  message?: string;
}

export interface WebsiteProject {
  id: string;
  name: string;
  description: string;
  type: ProjectType;
  style: ProjectStyle;
  status: ProjectStatus;
  brief: string;
  files: WebsiteFile[];
  thumbnail?: string;
  createdAt: number;
  updatedAt: number;
  deployments: WebsiteDeployment[];
  tags: string[];
  client?: string;
  starred?: boolean;
  skills?: Partial<Record<SkillId, SkillResult>>;
  lastSkillRun?: number;
}

interface ProjectsState {
  projects: WebsiteProject[];
  activeId: string | null;
  createProject: (data: Partial<WebsiteProject>) => string;
  updateProject: (id: string, patch: Partial<WebsiteProject>) => void;
  deleteProject: (id: string) => void;
  setActive: (id: string | null) => void;
  addFile: (projectId: string, file: WebsiteFile) => void;
  updateFile: (projectId: string, path: string, content: string) => void;
  removeFile: (projectId: string, path: string) => void;
  addDeployment: (projectId: string, deployment: Omit<WebsiteDeployment, "id" | "createdAt">) => string;
  toggleStar: (id: string) => void;
  setSkillResult: (projectId: string, skillId: SkillId, result: SkillResult) => void;
}

export const useProjects = create<ProjectsState>()(
  persist(
    (set, get) => ({
      projects: [],
      activeId: null,
      createProject: (data) => {
        const now = Date.now();
        const project: WebsiteProject = {
          id: uid(),
          name: data.name ?? "Untitled project",
          description: data.description ?? "",
          type: data.type ?? "landing",
          style: data.style ?? "modern",
          status: data.status ?? "draft",
          brief: data.brief ?? "",
          files: data.files ?? [],
          thumbnail: data.thumbnail,
          createdAt: now,
          updatedAt: now,
          deployments: [],
          tags: data.tags ?? [],
          client: data.client,
          starred: data.starred,
        };
        set((s) => ({ projects: [project, ...s.projects], activeId: project.id }));
        // crear el dir del proyecto en disco (fuente durable)
        void ensureProjectDir(project.id).catch((e) =>
          reportProjectDiskError("crear carpeta del proyecto", project.id, e)
        );
        return project.id;
      },
      updateProject: (id, patch) =>
        set((s) => ({
          projects: s.projects.map((p) =>
            p.id === id ? { ...p, ...patch, updatedAt: Date.now() } : p
          ),
        })),
      deleteProject: (id) => {
        set((s) => ({
          projects: s.projects.filter((p) => p.id !== id),
          activeId: s.activeId === id ? null : s.activeId,
        }));
        // borrar el dir del proyecto en disco
        void removeProjectDir(id).catch((e) =>
          reportProjectDiskError("borrar proyecto", id, e)
        );
      },
      setActive: (id) => set({ activeId: id }),
      addFile: (projectId, file) => {
        set((s) => ({
          projects: s.projects.map((p) =>
            p.id === projectId
              ? {
                  ...p,
                  files: [...p.files.filter((f) => f.path !== file.path), file],
                  updatedAt: Date.now(),
                }
              : p
          ),
        }));
        // side-effect disco — honra el toggle "autoSave" de Settings
        if (useSettings.getState().autoSave) {
          void writeProjectFile(projectId, file.path, file.content).catch((e) =>
            reportProjectDiskError(`guardar "${file.path}"`, projectId, e)
          );
        }
      },
      updateFile: (projectId, path, content) => {
        set((s) => ({
          projects: s.projects.map((p) =>
            p.id === projectId
              ? {
                  ...p,
                  files: p.files.map((f) => (f.path === path ? { ...f, content } : f)),
                  updatedAt: Date.now(),
                }
              : p
          ),
        }));
        // side-effect disco (overwrite) — honra el toggle "autoSave"
        if (useSettings.getState().autoSave) {
          void writeProjectFile(projectId, path, content).catch((e) =>
            reportProjectDiskError(`actualizar "${path}"`, projectId, e)
          );
        }
      },
      removeFile: (projectId, path) => {
        set((s) => ({
          projects: s.projects.map((p) =>
            p.id === projectId
              ? { ...p, files: p.files.filter((f) => f.path !== path), updatedAt: Date.now() }
              : p
          ),
        }));
        // side-effect disco
        void deleteProjectFile(projectId, path).catch((e) =>
          reportProjectDiskError(`borrar "${path}"`, projectId, e)
        );
      },
      addDeployment: (projectId, deployment) => {
        const id = uid();
        set((s) => ({
          projects: s.projects.map((p) =>
            p.id === projectId
              ? {
                  ...p,
                  deployments: [
                    { ...deployment, id, createdAt: Date.now() },
                    ...p.deployments,
                  ],
                  status: deployment.status === "live" ? "live" : p.status,
                  updatedAt: Date.now(),
                }
              : p
          ),
        }));
        return id;
      },
      toggleStar: (id) =>
        set((s) => ({
          projects: s.projects.map((p) => (p.id === id ? { ...p, starred: !p.starred } : p)),
        })),
      setSkillResult: (projectId, skillId, result) =>
        set((s) => ({
          projects: s.projects.map((p) =>
            p.id === projectId
              ? {
                  ...p,
                  skills: { ...(p.skills ?? {}), [skillId]: result },
                  lastSkillRun: Date.now(),
                  updatedAt: Date.now(),
                }
              : p
          ),
        })),
    }),
    {
      name: STORAGE_KEYS.projects,
      onRehydrateStorage: () => (state) => {
        // Tras rehidratar desde localStorage, intentar cargar archivos
        // desde disco para cualquier proyecto que los tenga vacíos.
        setTimeout(() => hydrateProjectsFromDisk(), 0);
      },
    }
  )
);

/**
 * Hidrata los proyectos desde disco al arrancar.
 *
 * Para cada proyecto en memoria con files.length === 0, comprueba si hay
 * archivos en disco (carpeta $APPLOCALDATA/substance/<projectId>/) y, si los
 * hay, los carga. No toca proyectos que ya tienen files en localStorage.
 *
 * Esto cubre el caso en que localStorage perdió los archivos por cuota
 * pero el disco los conserva. Best-effort: no lanza si falla.
 */
export async function hydrateProjectsFromDisk(): Promise<void> {
  if (!isTauriFsAvailable()) return;
  const state = useProjects.getState();
  let recovered = 0;
  await Promise.all(
    state.projects.map(async (p) => {
      if (p.files.length > 0) return; // ya tiene files en memoria
      try {
        const paths = await listProjectFiles(p.id);
        if (paths.length === 0) return;
        const files: WebsiteFile[] = [];
        await Promise.all(
          paths.map(async (path) => {
            const content = await readProjectFile(p.id, path);
            if (content !== null) {
              files.push({ path, content, language: langFromPathExt(path) });
            }
          })
        );
        if (files.length === 0) return;
        // set directo evita disparar de nuevo el side-effect de disco
        useProjects.setState((s) => ({
          projects: s.projects.map((proj) =>
            proj.id === p.id ? { ...proj, files, updatedAt: Date.now() } : proj
          ),
        }));
        recovered += files.length;
      } catch (e) {
        reportProjectDiskError("recuperar al iniciar", p.id, e);
      }
    })
  );
  if (recovered > 0) {
    toast.success(`Recuperados ${recovered} archivos de proyecto desde disco`, {
      duration: 4000,
    });
  }
}

/** Helper: language para syntax highlight desde la extensión del path. */
function langFromPathExt(path: string): string | undefined {
  const ext = path.split(".").pop()?.toLowerCase();
  const map: Record<string, string> = {
    js: "javascript", jsx: "javascript", ts: "typescript", tsx: "typescript",
    html: "html", htm: "html", css: "css", scss: "scss", json: "json",
    md: "markdown", py: "python", rb: "ruby", go: "go", rs: "rust",
    java: "java", sh: "bash", yml: "yaml", yaml: "yaml", xml: "xml",
    sql: "sql", dockerfile: "dockerfile", env: "ini",
  };
  return ext ? map[ext] : undefined;
}
