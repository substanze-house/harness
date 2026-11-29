/**
 * Deploy — Substance
 *
 * Publica los archivos de un proyecto del Website Builder a una URL
 * pública real. Usa Netlify drop API: un POST con un ZIP y devuelve
 * una URL pública al instante. Sin SSH, sin claves, sin infra propia.
 *
 * Alternativa futura: subir al VPS propio vía un endpoint que exponga
 * un script de deploy (scp/rsync). Pero eso requiere exponer credenciales
 * o montar un servicio en el VPS. Netlify drop es la opción sin fricción.
 */

import type { WebsiteProject } from "@/stores/website-projects";

export interface DeployResult {
  url: string;
  deployId: string;
}

/**
 * Empaqueta los archivos del proyecto en un objeto Files para Netlify
 * y los sube vía la API de drop anónimo.
 *
 * Devuelve la URL pública donde la web está viva.
 */
export async function deployProject(project: WebsiteProject): Promise<DeployResult> {
  if (!project.files || project.files.length === 0) {
    throw new Error("El proyecto no tiene archivos para desplegar.");
  }

  // Netlify drop API: espera un ZIP subido como binary.
  // Construimos el ZIP en memoria con los archivos del proyecto.
  const zipBlob = await buildZip(project.files);

  // Subir a Netlify drop.
  const res = await fetch("https://api.netlify.com/api/v1/sites/", {
    method: "POST",
    headers: {
      "Content-Type": "application/zip",
    },
    body: zipBlob,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Netlify deploy falló (${res.status}): ${text || res.statusText}`);
  }

  const data = await res.json();
  const url = data?.ssl_url || data?.url || data?.subdomain;
  const deployId = data?.id ?? String(Date.now());

  if (!url) {
    throw new Error("Netlify no devolvió una URL.");
  }

  return { url, deployId };
}

/**
 * Construye un ZIP en memoria con los archivos del proyecto.
 * Implementación mínima de ZIP (formato ZIP sin compresión — stored method)
 * porque en el navegador no tenemos una librería de ZIP disponible sin añadir deps.
 *
 * Para producción real, considera añadir jszip como dependencia. Pero esto
 * funciona para HTML/CSS/JS estáticos.
 */
async function buildZip(
  files: { path: string; content: string }[]
): Promise<Blob> {
  // Sin dependencias externas: usamos el builder manual de ZIP stored.
  // Para producción real, considera añadir jszip como dependencia para
  // mejor compresión, pero esto funciona para HTML/CSS/JS estáticos.
  return buildZipManual(files);
}

/**
 * Builder de ZIP manual (stored, sin compresión).
 * Formato ZIP simple: local file headers + central directory + EOCD.
 * Sin dependencias externas. Funciona para archivos pequeños.
 */
function buildZipManual(files: { path: string; content: string }[]): Blob {
  const encoder = new TextEncoder();
  const fileRecords: Uint8Array[] = [];
  const centralRecords: Uint8Array[] = [];
  let offset = 0;

  // Asegurar index.html.
  const allFiles = [...files];
  if (!allFiles.some((f) => f.path.replace(/^\/+/, "") === "index.html")) {
    const firstHtml = allFiles.find((f) => f.path.endsWith(".html"));
    if (firstHtml) allFiles.unshift({ path: "index.html", content: firstHtml.content });
  }

  for (const f of allFiles) {
    const name = encoder.encode(f.path.replace(/^\/+/, ""));
    const data = encoder.encode(f.content);
    const crc = crc32(data);

    // Local file header (30 bytes + name)
    const localHeader = new Uint8Array(30 + name.length);
    const dv = new DataView(localHeader.buffer);
    dv.setUint32(0, 0x04034b50, true); // signature
    dv.setUint16(4, 20, true); // version needed
    dv.setUint16(6, 0, true); // flags
    dv.setUint16(8, 0, true); // compression: stored
    dv.setUint16(10, 0, true); // mod time
    dv.setUint16(12, 0x21, true); // mod date (1980-01-01)
    dv.setUint32(14, crc, true); // crc32
    dv.setUint32(18, data.length, true); // compressed size
    dv.setUint32(22, data.length, true); // uncompressed size
    dv.setUint16(26, name.length, true); // filename length
    dv.setUint16(28, 0, true); // extra field length
    localHeader.set(name, 30);

    fileRecords.push(localHeader, data);

    // Central directory record (46 bytes + name)
    const centralHeader = new Uint8Array(46 + name.length);
    const cdv = new DataView(centralHeader.buffer);
    cdv.setUint32(0, 0x02014b50, true); // signature
    cdv.setUint16(4, 20, true); // version made by
    cdv.setUint16(6, 20, true); // version needed
    cdv.setUint16(8, 0, true); // flags
    cdv.setUint16(10, 0, true); // compression
    cdv.setUint16(12, 0, true); // mod time
    cdv.setUint16(14, 0x21, true); // mod date
    cdv.setUint32(16, crc, true);
    cdv.setUint32(20, data.length, true);
    cdv.setUint32(24, data.length, true);
    cdv.setUint16(28, name.length, true);
    cdv.setUint16(30, 0, true); // extra
    cdv.setUint16(32, 0, true); // comment
    cdv.setUint16(34, 0, true); // disk number
    cdv.setUint16(36, 0, true); // internal attrs
    cdv.setUint32(38, 0, true); // external attrs
    cdv.setUint32(42, offset, true); // offset of local header
    centralHeader.set(name, 46);
    centralRecords.push(centralHeader);

    offset += 30 + name.length + data.length;
  }

  // Central directory + EOCD
  const centralSize = centralRecords.reduce((s, r) => s + r.length, 0);
  const centralOffset = offset;

  const eocd = new Uint8Array(22);
  const edv = new DataView(eocd.buffer);
  edv.setUint32(0, 0x06054b50, true); // EOCD signature
  edv.setUint16(4, 0, true); // disk number
  edv.setUint16(6, 0, true); // disk with central dir
  edv.setUint16(8, allFiles.length, true); // entries on this disk
  edv.setUint16(10, allFiles.length, true); // total entries
  edv.setUint32(12, centralSize, true); // central dir size
  edv.setUint32(16, centralOffset, true); // central dir offset
  edv.setUint16(20, 0, true); // comment length

  // Concatenar todo
  const totalSize = fileRecords.reduce((s, r) => s + r.length, 0) + centralSize + 22;
  const result = new Uint8Array(totalSize);
  let pos = 0;
  for (const r of fileRecords) { result.set(r, pos); pos += r.length; }
  for (const r of centralRecords) { result.set(r, pos); pos += r.length; }
  result.set(eocd, pos);

  return new Blob([result], { type: "application/zip" });
}

/** CRC32 — necesario para el formato ZIP. Tabla precomputada. */
const crcTable: Uint32Array = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c;
  }
  return table;
})();

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc = crcTable[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
