/**
 * Media Library — fachada de la librería de medios.
 *
 * Guarda bytes en disco (substance/media/) + el índice en el store.
 * Los studios llaman a saveToLibrary al generar; FilesView lista y borra.
 * Fuera de Tauri, el disco es noop — el índice guarda la sourceUrl remota
 * como fallback para que la librería no mienta.
 */

import {
  writeMediaFile,
  readMediaFile,
  deleteMediaFile,
} from "./tauri-file-source";
import { useMedia, type MediaItem, type MediaKind } from "@/stores/media";
import { uid } from "@/lib/utils";

export type { MediaItem, MediaKind };

/** Guarda bytes en la librería (disco + índice). Devuelve el item creado. */
export async function saveToLibrary(input: {
  kind: MediaKind;
  title: string;
  bytes: Blob | Uint8Array;
  ext: string;
  prompt?: string;
  mime?: string;
  sourceUrl?: string;
}): Promise<MediaItem> {
  const blob =
    input.bytes instanceof Blob ? input.bytes : new Blob([input.bytes as BlobPart]);
  const path = `${Date.now()}-${uid()}.${input.ext.replace(/^\./, "")}`;

  let saved = false;
  try {
    await writeMediaFile(path, new Uint8Array(await blob.arrayBuffer()));
    saved = true;
  } catch (e) {
    console.warn("[media-library] no se pudo escribir en disco:", e);
  }

  return useMedia.getState().addItem({
    kind: input.kind,
    path,
    title: input.title,
    prompt: input.prompt,
    mime: input.mime ?? blob.type,
    size: blob.size,
    // Si el disco falló (no-Tauri), la URL remota es la única copia.
    sourceUrl: input.sourceUrl,
  });
}

/** Object URL del archivo en disco; fallback a la URL remota. */
export async function mediaObjectUrl(item: MediaItem): Promise<string> {
  const bytes = await readMediaFile(item.path);
  if (bytes) return URL.createObjectURL(new Blob([bytes as BlobPart], { type: item.mime }));
  if (item.sourceUrl) return item.sourceUrl;
  throw new Error(`"${item.title}" no está disponible (ni en disco ni remoto)`);
}

/** Borra del disco y del índice. No lanza. */
export async function removeFromLibrary(item: MediaItem): Promise<void> {
  try {
    await deleteMediaFile(item.path);
  } catch {
    /* best-effort */
  }
  useMedia.getState().removeItem(item.id);
}

/** Descarga un item de la librería al equipo del usuario. */
export async function downloadMediaItem(item: MediaItem): Promise<void> {
  const url = await mediaObjectUrl(item);
  if (url.startsWith("blob:") || url.startsWith("data:")) {
    const a = document.createElement("a");
    a.href = url;
    a.download = `${item.title.replace(/[^\w\- áéíóúñÁÉÍÓÚÑ]/g, "").trim().slice(0, 40) || "media"}.${item.path.split(".").pop() ?? "bin"}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  } else {
    window.open(url, "_blank", "noopener");
  }
}
