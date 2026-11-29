/**
 * Chat Attachments — Depadua House
 *
 * Hace REAL el clip del chat: lee el contenido de los archivos al adjuntar.
 *  - Texto (txt/md/csv/json/código…) → se inyecta en el contenido del
 *    mensaje (persiste y funciona con TODOS los proveedores).
 *  - Imágenes (png/jpg/webp/gif ≤4 MB) → dataURL efímero que se envía como
 *    parte vision SOLO a modelos con visión (ver applyVision en ai-client).
 *    No se persiste el base64 en localStorage (reventaría la cuota).
 *  - Cualquier otra cosa → error claro; nada se finge.
 */

import type { ChatAttachment } from "@/stores/chat";
import { uid } from "@/lib/utils";

const TEXT_EXTENSIONS = new Set([
  "txt", "md", "markdown", "csv", "tsv", "json", "yaml", "yml", "toml", "ini",
  "env", "log", "ts", "tsx", "js", "jsx", "mjs", "cjs", "py", "rs", "go",
  "java", "kt", "c", "h", "cpp", "hpp", "cs", "rb", "php", "sql", "sh", "bat",
  "ps1", "html", "css", "scss", "less", "xml", "vue", "svelte", "dart", "swift",
]);

const IMAGE_MIME = /^image\/(png|jpe?g|webp|gif)$/i;

const MAX_TEXT_CHARS_PER_FILE = 24_000;
const MAX_TEXT_TOTAL_CHARS = 60_000;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
/** Máximo de imágenes por mensaje (las APIs vision se ahogan con más). */
export const MAX_IMAGES_PER_MESSAGE = 4;

export type PendingKind = "text" | "image";

export interface PendingAttachment {
  id: string;
  file: File;
  kind: PendingKind;
  status: "reading" | "ok" | "error";
  /** Contenido textual (texto) o dataURL (imagen), según kind. */
  text?: string;
  dataUrl?: string;
  truncated?: boolean;
  error?: string;
}

function extOf(name: string): string {
  const i = name.lastIndexOf(".");
  return i === -1 ? "" : name.slice(i + 1).toLowerCase();
}

export function isTextFile(file: File): boolean {
  return file.type.startsWith("text/") || TEXT_EXTENSIONS.has(extOf(file.name));
}

export function isImageFile(file: File): boolean {
  return IMAGE_MIME.test(file.type) || /\.(png|jpe?g|webp|gif)$/i.test(file.name);
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(`no se pudo leer "${file.name}"`));
    reader.readAsDataURL(file);
  });
}

/** Lee un archivo adjunto y lo clasifica. Nunca lanza: el error va en status. */
export async function readAttachment(file: File): Promise<PendingAttachment> {
  const base: PendingAttachment = {
    id: uid(),
    file,
    kind: isImageFile(file) ? "image" : "text",
    status: "reading",
  };

  try {
    if (isImageFile(file)) {
      if (file.size > MAX_IMAGE_BYTES) {
        return { ...base, status: "error", error: `imagen demasiado grande (máx 4 MB)` };
      }
      const dataUrl = await fileToDataUrl(file);
      return { ...base, status: "ok", dataUrl };
    }
    if (isTextFile(file)) {
      const raw = await file.text();
      const truncated = raw.length > MAX_TEXT_CHARS_PER_FILE;
      return {
        ...base,
        status: "ok",
        truncated,
        text: truncated ? raw.slice(0, MAX_TEXT_CHARS_PER_FILE) : raw,
      };
    }
    return {
      ...base,
      status: "error",
      error: "tipo no soportado — solo texto e imágenes (png/jpg/webp/gif)",
    };
  } catch (e: any) {
    return { ...base, status: "error", error: String(e?.message ?? e) };
  }
}

/**
 * Compone el contenido final del mensaje: el texto del usuario + los
 * archivos de texto como bloques cercados (respetando el presupuesto total).
 */
export function composeMessageContent(
  text: string,
  textFiles: Array<{ name: string; text?: string; truncated?: boolean }>
): string {
  const ok = textFiles.filter((f) => typeof f.text === "string");
  if (ok.length === 0) return text;
  let budget = MAX_TEXT_TOTAL_CHARS;
  const blocks: string[] = [];
  for (const f of ok) {
    const content = (f.text ?? "").slice(0, budget);
    budget -= content.length;
    blocks.push(
      `**Archivo adjunto: ${f.name}${f.truncated ? " (truncado)" : ""}**\n\`\`\`\n${content}\n\`\`\``
    );
    if (budget <= 0) break;
  }
  return `${text}\n\n${blocks.join("\n\n")}`;
}

/** Metadatos (sin bytes) que persisten en el mensaje para los chips. */
export function toMessageAttachments(pendings: PendingAttachment[]): ChatAttachment[] {
  return pendings.map((p) => ({
    id: p.id,
    name: p.file.name,
    type: p.file.type || (p.kind === "image" ? "image/*" : `text/${extOf(p.file.name) || "plain"}`),
    size: p.file.size,
  }));
}

/** dataURLs de las imágenes listas (para el request vision). */
export function imageDataUrls(pendings: PendingAttachment[]): string[] {
  return pendings
    .filter((p) => p.kind === "image" && p.status === "ok" && p.dataUrl)
    .slice(0, MAX_IMAGES_PER_MESSAGE)
    .map((p) => p.dataUrl!);
}
