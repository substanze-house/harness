/**
 * tauri-file-source — adapter de disco para Substance.
 * ----------------------------------------------------------------
 * Escribe los archivos generados por el Despacho y los WebsiteProjects
 * a disco (vía @tauri-apps/plugin-fs) en $APPLOCALDATA/substance/.
 *
 * Por qué existe:
 *   El localStorage tiene cuota ~5-10MB y silenciosamente pierde
 *   escrituras (QuotaExceededError) cuando se llena — los archivos
 *   "se creaban" en memoria pero desaparecían al refrescar. El disco
 *   no tiene ese límite y persiste entre sesiones.
 *
 * Contrato:
 *   - Si no estamos en Tauri (dev en navegador, vitest, SSR), todas
 *     las funciones son noop o devuelven vacío — no rompen la UI.
 *   - Los paths se sanitizan (sin "..", sin "\\" win) por seguridad.
 *   - Estructura en disco:
 *       $APPLOCALDATA/substance/<project>/<relpath>
 *     donde <project> es "despacho" para el workspace del orquestador
 *     o el project.id para los WebsiteProjects.
 *
 * Errores: writeProjectFile y removeProjectDir lanzan si algo va mal
 * en Tauri (el caller debe catch y reportar al usuario). Las
 * operaciones idempotentes (delete, read, list) no lanzan si el
 * archivo no existe.
 */

import { isTauri } from "@tauri-apps/api/core";
import type * as FsModule from "@tauri-apps/plugin-fs";

/** Root bajo el que viven todos los archivos de Substance. */
const ROOT_DIR = "substance";

// --- carga perezosa del plugin-fs -----------------------------------
// Lazy import para que Vite no incluya el plugin en bundles donde no
// hace falta (preview, tests). Cacheado tras la primera carga.
let fsPromise: Promise<typeof FsModule> | null = null;

async function getFs(): Promise<typeof FsModule> {
  if (!fsPromise) {
    fsPromise = import("@tauri-apps/plugin-fs");
  }
  return fsPromise;
}

/** ¿Estamos corriendo dentro del webview de Tauri? */
export function isTauriFsAvailable(): boolean {
  return isTauri();
}

// --- sanitización de paths ------------------------------------------

/** Convierte un path relativo en algo seguro para el adapter. */
function sanitize(relPath: string): string {
  return relPath
    .replace(/\\/g, "/") // windows → posix
    .replace(/^\.?\/+/, "") // quita "./" o "/" inicial
    .replace(/\.\.+\//g, "") // sin path traversal "../"
    .trim();
}

/** Path completo relativo a AppLocalData: substance/<project>/<rel>. */
function fullRelPath(project: string, relPath: string): string {
  const cleanProject = sanitize(project);
  const cleanRel = sanitize(relPath);
  return `${ROOT_DIR}/${cleanProject}/${cleanRel}`;
}

// --- operaciones ----------------------------------------------------

/** Crea el directorio padre de fullRel (recursivo). Silencioso. */
async function ensureParents(fullRel: string): Promise<void> {
  const fs = await getFs();
  const base = fs.BaseDirectory.AppLocalData;
  const parts = fullRel.split("/").slice(0, -1); // sin el nombre del archivo
  let acc = "";
  for (const part of parts) {
    acc = acc ? `${acc}/${part}` : part;
    try {
      await fs.mkdir(acc, { baseDir: base, recursive: true });
    } catch {
      // ya existe o no se pudo crear — continuamos
    }
  }
}

/** Asegura que el dir del proyecto exista. No falla si ya existe. */
export async function ensureProjectDir(project: string): Promise<void> {
  if (!isTauriFsAvailable()) return;
  const fs = await getFs();
  const base = fs.BaseDirectory.AppLocalData;
  try {
    await fs.mkdir(`${ROOT_DIR}/${sanitize(project)}`, { baseDir: base, recursive: true });
  } catch {
    // ya existe
  }
}

/**
 * Escribe un archivo a disco. Lanza si algo va mal en Tauri
 * (el caller debe catch y reportar).
 */
export async function writeProjectFile(
  project: string,
  relPath: string,
  content: string
): Promise<void> {
  if (!isTauriFsAvailable()) return;
  const fs = await getFs();
  const base = fs.BaseDirectory.AppLocalData;
  const full = fullRelPath(project, relPath);
  await ensureParents(full);
  await fs.writeTextFile(full, content, { baseDir: base });
}

/** Lee un archivo. Devuelve null si no existe o falla. */
export async function readProjectFile(
  project: string,
  relPath: string
): Promise<string | null> {
  if (!isTauriFsAvailable()) return null;
  const fs = await getFs();
  const base = fs.BaseDirectory.AppLocalData;
  try {
    return await fs.readTextFile(fullRelPath(project, relPath), { baseDir: base });
  } catch {
    return null;
  }
}

/** Borra un archivo. No falla si no existe. */
export async function deleteProjectFile(
  project: string,
  relPath: string
): Promise<void> {
  if (!isTauriFsAvailable()) return;
  const fs = await getFs();
  const base = fs.BaseDirectory.AppLocalData;
  try {
    await fs.remove(fullRelPath(project, relPath), { baseDir: base });
  } catch {
    // probablemente no existe
  }
}

/**
 * Lista todos los archivos de un proyecto (paths relativos al proyecto,
 * sin el prefijo). Devuelve [] si no está en Tauri o el dir no existe.
 */
export async function listProjectFiles(project: string): Promise<string[]> {
  if (!isTauriFsAvailable()) return [];
  const fs = await getFs();
  const base = fs.BaseDirectory.AppLocalData;
  const projectDir = `${ROOT_DIR}/${sanitize(project)}`;
  const out: string[] = [];

  let exists = false;
  try {
    exists = await fs.exists(projectDir, { baseDir: base });
  } catch {
    return out;
  }
  if (!exists) return out;

  const walk = async (dirRel: string): Promise<void> => {
    let entries: { name: string; isDirectory: boolean }[] = [];
    try {
      entries = await fs.readDir(dirRel, { baseDir: base });
    } catch {
      return;
    }
    for (const e of entries) {
      const childRel = `${dirRel}/${e.name}`;
      if (e.isDirectory) {
        await walk(childRel);
      } else {
        const relToProject = childRel.slice(projectDir.length + 1);
        out.push(relToProject);
      }
    }
  };

  await walk(projectDir);
  return out.sort();
}

/**
 * Lee todos los archivos de un proyecto y devuelve un mapa
 * path → contenido. Útil para hidratar el store desde disco al iniciar.
 */
export async function readProjectFilesMap(
  project: string
): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const paths = await listProjectFiles(project);
  await Promise.all(
    paths.map(async (p) => {
      const content = await readProjectFile(project, p);
      if (content !== null) out[p] = content;
    })
  );
  return out;
}

/**
 * Borra el directorio de un proyecto entero. Lanza si algo va mal
 * en Tauri (caller debe catch).
 */
export async function removeProjectDir(project: string): Promise<void> {
  if (!isTauriFsAvailable()) return;
  const fs = await getFs();
  const base = fs.BaseDirectory.AppLocalData;
  await fs.remove(`${ROOT_DIR}/${sanitize(project)}`, {
    baseDir: base,
    recursive: true,
  });
}

// --- librería de medios (binarios) ------------------------------------
// Imágenes/videos/audios generados y subidos por el usuario. Los BYTES
// viven en disco (substance/media/) y el ÍNDICE en el store media.ts —
// localStorage no puede con binarios sin reventar la cuota.

const MEDIA_DIR = "media";

/** Escribe un binario de la librería de medios. Lanza en Tauri si falla. */
export async function writeMediaFile(relPath: string, bytes: Uint8Array): Promise<void> {
  if (!isTauriFsAvailable()) return;
  const fs = await getFs();
  const base = fs.BaseDirectory.AppLocalData;
  const full = `${ROOT_DIR}/${MEDIA_DIR}/${sanitize(relPath)}`;
  await ensureParents(full);
  await fs.writeFile(full, bytes, { baseDir: base });
}

/** Lee un binario de la librería. Null si no existe (o fuera de Tauri). */
export async function readMediaFile(relPath: string): Promise<Uint8Array | null> {
  if (!isTauriFsAvailable()) return null;
  try {
    const fs = await getFs();
    const base = fs.BaseDirectory.AppLocalData;
    return await fs.readFile(`${ROOT_DIR}/${MEDIA_DIR}/${sanitize(relPath)}`, {
      baseDir: base,
    });
  } catch {
    return null;
  }
}

/** Borra un binario de la librería. No lanza si no existe. */
export async function deleteMediaFile(relPath: string): Promise<void> {
  if (!isTauriFsAvailable()) return;
  try {
    const fs = await getFs();
    const base = fs.BaseDirectory.AppLocalData;
    await fs.remove(`${ROOT_DIR}/${MEDIA_DIR}/${sanitize(relPath)}`, { baseDir: base });
  } catch {
    // no existía
  }
}
