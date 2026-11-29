/**
 * Project Context — memoria de proyecto para el chat del Website Builder.
 *
 * Dos niveles, de barato a caro:
 *   1. projectCard: resumen ESTRUCTURAL (mapProject) — sin red, siempre.
 *   2. recall semántico: ProjectMemory (embeddings) si hay un embedder
 *      disponible (Ollama nomic-embed se detecta solo; OpenAI con key).
 *      Se indexa una vez por versión del proyecto (caché por updatedAt).
 *
 * El módulo estaba completo y testeado (seed-project.ts) pero nadie lo
 * llamaba — esto lo cablea al producto.
 */

import { useProjects } from "@/stores/website-projects";
import { Seed } from "./seed";
import {
  mapProject,
  projectCard,
  ProjectMemory,
  type FileSource,
} from "./seed-project";

/** FileSource sobre los archivos del proyecto EN el store (sin tocar disco). */
export function storeProjectSource(projectId: string): FileSource {
  return {
    list: async () => {
      const p = useProjects.getState().projects.find((x) => x.id === projectId);
      return (p?.files ?? []).map((f) => ({ path: f.path, size: f.content.length }));
    },
    read: async (path) => {
      const p = useProjects.getState().projects.find((x) => x.id === projectId);
      const f = p?.files.find((x) => x.path === path);
      if (!f) throw new Error(`no existe: ${path}`);
      return f.content;
    },
  };
}

/** Caché del índice embeddings: una vez por versión del proyecto. */
let memoryCache: {
  projectId: string;
  updatedAt: number;
  memory: ProjectMemory | null;
} | null = null;

async function getMemory(
  projectId: string,
  updatedAt: number,
  src: FileSource
): Promise<ProjectMemory | null> {
  if (memoryCache?.projectId === projectId && memoryCache.updatedAt === updatedAt) {
    return memoryCache.memory;
  }
  try {
    const seed = await Seed.auto({ policy: "any" });
    const memory = new ProjectMemory(seed);
    const indexed = await memory.index(src);
    if (indexed.chunks === 0) {
      memoryCache = { projectId, updatedAt, memory: null };
      return null;
    }
    memoryCache = { projectId, updatedAt, memory };
    return memory;
  } catch {
    // Sin embedder disponible (no hay Ollama con nomic-embed ni key) —
    // solo se usa el card estructural.
    memoryCache = { projectId, updatedAt, memory: null };
    return null;
  }
}

/**
 * Construye el bloque de contexto del proyecto para el system prompt.
 * Vacío si no hay proyecto o no tiene archivos. Nunca lanza.
 */
export async function buildProjectContext(
  projectId: string,
  query?: string,
  maxChars = 6000
): Promise<string> {
  try {
    const project = useProjects.getState().projects.find((p) => p.id === projectId);
    if (!project || project.files.length === 0) return "";

    const src = storeProjectSource(projectId);
    const parts: string[] = [];

    // Nivel 1: card estructural (siempre, gratis).
    try {
      parts.push(projectCard(await mapProject(src)));
    } catch {
      /* sin card seguimos */
    }

    // Nivel 2: recall semántico con la pregunta del usuario como query.
    if (query && query.trim().length > 3) {
      const mem = await getMemory(projectId, project.updatedAt, src);
      if (mem) {
        try {
          const hits = await mem.recall(query, 5);
          const block = ProjectMemory.contextBlock(hits, maxChars);
          if (block.trim()) parts.push(block);
        } catch {
          /* recall falló — el card basta */
        }
      }
    }

    return parts.filter(Boolean).join("\n\n").slice(0, maxChars + 2000);
  } catch {
    return "";
  }
}
