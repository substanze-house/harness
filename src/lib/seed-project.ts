/**
 * SEED Project — compartir carpetas: que la IA entienda los proyectos.
 * --------------------------------------------------------------------
 * La estación de comprensión. Recibe una carpeta a través de un contrato
 * mínimo (FileSource) y hace dos cosas:
 *
 *  1. MAPEAR (gratis, sin modelo): árbol compacto, lenguajes, archivos
 *     clave, stack detectado. El resultado (projectCard) se inyecta en el
 *     system prompt y la IA "sabe" dónde está antes de la primera pregunta.
 *
 *  2. MEMORIZAR (RAG): trocea los archivos de texto, los convierte en
 *     vectores con Seed.embed() (p. ej. nomic-embed-text en Ollama, local
 *     y gratis) y permite recall(pregunta) → los fragmentos relevantes,
 *     listos para el contexto del prompt.
 *
 * FileSource es inyectable a propósito: el mismo módulo funciona con
 * Tauri (plugin-fs), con Node (nodeFileSource incluido), o con archivos
 * subidos en un navegador. SEED no sabe de sistemas de archivos: sabe de
 * contratos. Cualquier dispositivo, cualquier tamaño.
 */

/* ================================================================== */
/* Contratos                                                           */
/* ================================================================== */

/** Lo mínimo que SEED necesita saber de "una carpeta". */
export interface FileEntry {
  /** Ruta relativa al raíz del proyecto, con "/" como separador. */
  path: string;
  size?: number;
}

export interface FileSource {
  list(): Promise<FileEntry[]>;
  read(path: string): Promise<string>;
}

/** Quien sabe convertir texto en vectores. Seed (seed.ts) cumple este contrato. */
export interface Embedder {
  embed(texts: string[], model?: string): Promise<number[][]>;
}

/* ================================================================== */
/* Filtros — qué es ruido y qué es señal                               */
/* ================================================================== */

/** Carpetas que son residuo no fértil: se ignoran enteras. */
export const DEFAULT_IGNORE_DIRS = [
  "node_modules",
  ".git",
  "dist",
  "build",
  "out",
  "target",
  ".next",
  ".turbo",
  ".cache",
  "coverage",
  ".idea",
  ".vscode",
];

/** Archivos que no aportan comprensión (locks, minificados, artefactos). */
export const DEFAULT_IGNORE_FILES =
  /(^|\/)(pnpm-lock\.yaml|package-lock\.json|yarn\.lock|bun\.lockb?)$|\.min\.(js|css)$|\.tsbuildinfo$|\.map$/;

/** Extensiones que tratamos como texto legible. */
export const TEXT_EXTS = new Set([
  "ts", "tsx", "js", "jsx", "mjs", "cjs", "json", "jsonc",
  "md", "mdx", "txt", "html", "css", "scss", "less",
  "rs", "py", "rb", "go", "java", "kt", "swift", "c", "h", "cpp", "hpp", "cs",
  "toml", "yaml", "yml", "xml", "svg", "sql", "sh", "bat", "ps1", "env", "csv",
]);

export function extOf(path: string): string {
  const base = path.split("/").pop() ?? "";
  const dot = base.lastIndexOf(".");
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : "";
}

export function isIgnored(path: string, ignoreDirs: string[] = DEFAULT_IGNORE_DIRS): boolean {
  const segments = path.split("/");
  if (segments.some((s) => ignoreDirs.includes(s))) return true;
  return DEFAULT_IGNORE_FILES.test(path);
}

export function isTextFile(path: string): boolean {
  return TEXT_EXTS.has(extOf(path));
}

/* ================================================================== */
/* 1. Mapear — entender la forma del proyecto sin gastar un token       */
/* ================================================================== */

export interface ProjectMap {
  name?: string;
  fileCount: number;
  textFileCount: number;
  languages: Record<string, number>;
  keyFiles: string[];
  stack: string[];
  tree: string;
}

const KEY_FILES = [
  "package.json",
  "README.md",
  "tsconfig.json",
  "vite.config.ts",
  "vite.config.js",
  "tailwind.config.js",
  "tailwind.config.ts",
  "src-tauri/tauri.conf.json",
  "Cargo.toml",
  "pyproject.toml",
  "requirements.txt",
  "Dockerfile",
  "docker-compose.yml",
  ".env.example",
];

/** dependencia → etiqueta de stack legible */
const DEP_STACK: Record<string, string> = {
  react: "react",
  vue: "vue",
  svelte: "svelte",
  vite: "vite",
  tailwindcss: "tailwind",
  zustand: "zustand",
  "@tauri-apps/api": "tauri",
  "@tauri-apps/cli": "tauri",
  electron: "electron",
  express: "express",
  fastify: "fastify",
  next: "next.js",
  typescript: "typescript",
};

function renderTree(paths: string[], maxLines: number): string {
  type Node = { children: Map<string, Node>; isFile: boolean };
  const root: Node = { children: new Map(), isFile: false };
  for (const p of paths) {
    let cur = root;
    const segs = p.split("/");
    segs.forEach((seg, i) => {
      if (!cur.children.has(seg)) cur.children.set(seg, { children: new Map(), isFile: false });
      cur = cur.children.get(seg)!;
      if (i === segs.length - 1) cur.isFile = true;
    });
  }
  const lines: string[] = [];
  let truncated = 0;
  const walk = (node: Node, prefix: string) => {
    const entries = [...node.children.entries()].sort(([a], [b]) => a.localeCompare(b));
    for (const [name, child] of entries) {
      if (lines.length >= maxLines) {
        truncated++;
        continue;
      }
      lines.push(`${prefix}${name}${child.isFile ? "" : "/"}`);
      walk(child, prefix + "  ");
    }
  };
  walk(root, "");
  if (truncated) lines.push(`… (+${truncated} más)`);
  return lines.join("\n");
}

export interface MapOptions {
  ignoreDirs?: string[];
  maxTreeLines?: number;
}

/**
 * Mapea el proyecto: cuenta, clasifica, detecta stack y dibuja el árbol.
 * Solo lee package.json (si existe) — el resto es pura forma. Barato.
 */
export async function mapProject(src: FileSource, opts: MapOptions = {}): Promise<ProjectMap> {
  const ignoreDirs = opts.ignoreDirs ?? DEFAULT_IGNORE_DIRS;
  const all = (await src.list()).filter((e) => !isIgnored(e.path, ignoreDirs));

  const languages: Record<string, number> = {};
  let textFileCount = 0;
  for (const e of all) {
    const ext = extOf(e.path) || "(sin ext)";
    languages[ext] = (languages[ext] ?? 0) + 1;
    if (isTextFile(e.path)) textFileCount++;
  }

  const present = new Set(all.map((e) => e.path));
  const keyFiles = KEY_FILES.filter((k) => present.has(k));

  const stack = new Set<string>();
  let name: string | undefined;
  if (present.has("package.json")) {
    try {
      const pkg: any = JSON.parse(await src.read("package.json"));
      if (typeof pkg?.name === "string") name = pkg.name;
      const deps = { ...(pkg?.dependencies ?? {}), ...(pkg?.devDependencies ?? {}) };
      for (const dep of Object.keys(deps)) {
        if (DEP_STACK[dep]) stack.add(DEP_STACK[dep]);
      }
    } catch {
      /* package.json roto: seguimos sin stack de deps */
    }
  }
  if (all.some((e) => e.path.startsWith("src-tauri/"))) stack.add("tauri");
  if (all.some((e) => extOf(e.path) === "rs")) stack.add("rust");
  if (all.some((e) => extOf(e.path) === "py")) stack.add("python");

  return {
    name,
    fileCount: all.length,
    textFileCount,
    languages,
    keyFiles,
    stack: [...stack].sort(),
    tree: renderTree(
      all.map((e) => e.path),
      opts.maxTreeLines ?? 200
    ),
  };
}

/**
 * La tarjeta del proyecto: texto compacto para inyectar en el system prompt.
 * Con esto, la IA sabe dónde está antes de la primera pregunta.
 */
export function projectCard(map: ProjectMap): string {
  const langs = Object.entries(map.languages)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 8)
    .map(([ext, n]) => `${ext}:${n}`)
    .join(" ");
  return [
    `PROYECTO${map.name ? `: ${map.name}` : ""}`,
    map.stack.length ? `Stack: ${map.stack.join(", ")}` : null,
    `Archivos: ${map.fileCount} (${map.textFileCount} de texto) — ${langs}`,
    map.keyFiles.length ? `Clave: ${map.keyFiles.join(", ")}` : null,
    `Estructura:\n${map.tree}`,
  ]
    .filter(Boolean)
    .join("\n");
}

/* ================================================================== */
/* 2. Memorizar — RAG: trocear, vectorizar, recordar                    */
/* ================================================================== */

export interface ChunkOptions {
  /** Tamaño objetivo del trozo en caracteres. */
  size?: number;
  /** Solape entre trozos consecutivos, en caracteres (por líneas). */
  overlap?: number;
}

/** Trocea texto por líneas en fragmentos ~size con solape. Determinista. */
export function chunkText(text: string, opts: ChunkOptions = {}): string[] {
  const size = opts.size ?? 1000;
  const overlap = opts.overlap ?? 200;
  // Las líneas kilométricas (minificados que se colaron) se parten en duro:
  const lines = text
    .split("\n")
    .flatMap((l) => (l.length <= size ? [l] : (l.match(new RegExp(`.{1,${size}}`, "g")) ?? [])));

  const chunks: string[] = [];
  let current: string[] = [];
  let currentLen = 0;
  for (const line of lines) {
    current.push(line);
    currentLen += line.length + 1;
    if (currentLen >= size) {
      chunks.push(current.join("\n"));
      // Solape: arrastramos las últimas líneas hasta ~overlap caracteres.
      const tail: string[] = [];
      let tailLen = 0;
      for (let i = current.length - 1; i >= 0 && tailLen < overlap; i--) {
        tail.unshift(current[i]);
        tailLen += current[i].length + 1;
      }
      current = tail;
      currentLen = tailLen;
    }
  }
  const rest = current.join("\n").trim();
  if (rest && (chunks.length === 0 || rest !== chunks[chunks.length - 1].trim())) {
    chunks.push(current.join("\n"));
  }
  return chunks.filter((c) => c.trim().length > 0);
}

/** Similitud coseno. Vectores nulos → 0 (no rompemos por un embedding vacío). */
export function cosine(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < n; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

export interface MemoryChunk {
  path: string;
  text: string;
  vector: number[];
}

export interface RecallHit {
  path: string;
  text: string;
  score: number;
}

export interface IndexOptions extends ChunkOptions {
  ignoreDirs?: string[];
  /** Archivos de texto mayores que esto (bytes aprox por chars) se saltan. */
  maxFileChars?: number;
  /** Tamaño de lote para embed() — los locales agradecen lotes cortos. */
  batchSize?: number;
  /** Progreso opcional: (archivosProcesados, archivosTotales). */
  onProgress?: (done: number, total: number) => void;
}

/**
 * La memoria del proyecto. Se construye con cualquier Embedder (Seed cumple).
 * Índice en memoria + serializable: el host decide dónde persistirlo.
 */
export class ProjectMemory {
  private chunks: MemoryChunk[] = [];

  constructor(
    private embedder: Embedder,
    private opts: { embedModel?: string } = {}
  ) {}

  get size(): number {
    return this.chunks.length;
  }

  /** Lee, trocea y vectoriza los archivos de texto del proyecto. */
  async index(src: FileSource, opts: IndexOptions = {}): Promise<{ files: number; chunks: number; skipped: number }> {
    const maxFileChars = opts.maxFileChars ?? 200_000;
    const batchSize = opts.batchSize ?? 16;
    const entries = (await src.list()).filter(
      (e) => !isIgnored(e.path, opts.ignoreDirs ?? DEFAULT_IGNORE_DIRS) && isTextFile(e.path)
    );

    const pending: Array<{ path: string; text: string }> = [];
    let skipped = 0;
    let done = 0;
    for (const e of entries) {
      const content = await src.read(e.path).catch(() => null);
      done++;
      opts.onProgress?.(done, entries.length);
      if (content == null) {
        skipped++;
        continue;
      }
      if (content.length > maxFileChars) {
        skipped++; // demasiado grande: mejor ni indexarlo que sesgar la memoria
        continue;
      }
      for (const text of chunkText(content, opts)) {
        pending.push({ path: e.path, text });
      }
    }

    for (let i = 0; i < pending.length; i += batchSize) {
      const batch = pending.slice(i, i + batchSize);
      const vectors = await this.embedder.embed(
        batch.map((b) => b.text),
        this.opts.embedModel
      );
      batch.forEach((b, j) => this.chunks.push({ ...b, vector: vectors[j] }));
    }

    return { files: entries.length - skipped, chunks: this.chunks.length, skipped };
  }

  /** Recuerda: los k fragmentos más afines a la pregunta. */
  async recall(query: string, k = 5): Promise<RecallHit[]> {
    if (!this.chunks.length) return [];
    const [qv] = await this.embedder.embed([query], this.opts.embedModel);
    return this.chunks
      .map((c) => ({ path: c.path, text: c.text, score: cosine(qv, c.vector) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, k);
  }

  /** Bloque de contexto listo para colgar del prompt. */
  static contextBlock(hits: RecallHit[], maxChars = 6000): string {
    const parts: string[] = ["CONTEXTO DEL PROYECTO (fragmentos recuperados):"];
    let used = parts[0].length;
    for (const h of hits) {
      const block = `\n--- ${h.path} (afinidad ${h.score.toFixed(2)}) ---\n${h.text}`;
      if (used + block.length > maxChars) break;
      parts.push(block);
      used += block.length;
    }
    return parts.join("");
  }

  /** Persistencia: el host guarda esto donde quiera (archivo, store, IndexedDB). */
  toJSON(): { version: number; chunks: MemoryChunk[] } {
    return { version: 1, chunks: this.chunks };
  }

  static fromJSON(
    embedder: Embedder,
    data: { version: number; chunks: MemoryChunk[] },
    opts: { embedModel?: string } = {}
  ): ProjectMemory {
    const m = new ProjectMemory(embedder, opts);
    m.chunks = data?.chunks ?? [];
    return m;
  }
}

/* ================================================================== */
/* Adaptadores                                                         */
/* ================================================================== */

/**
 * FileSource sobre Node (para scripts, tests y servidores).
 * Import dinámico compuesto: los bundlers de navegador no lo tocan.
 */
export async function nodeFileSource(root: string): Promise<FileSource> {
  const fs: any = await import(/* @vite-ignore */ "node:" + "fs/promises");
  const pathMod: any = await import(/* @vite-ignore */ "node:" + "path");

  const list = async (): Promise<FileEntry[]> => {
    const out: FileEntry[] = [];
    const walk = async (dir: string, rel: string) => {
      const entries = await fs.readdir(dir, { withFileTypes: true });
      for (const e of entries) {
        const relPath = rel ? `${rel}/${e.name}` : e.name;
        if (e.isDirectory()) {
          if (!DEFAULT_IGNORE_DIRS.includes(e.name)) await walk(pathMod.join(dir, e.name), relPath);
        } else if (e.isFile()) {
          out.push({ path: relPath });
        }
      }
    };
    await walk(root, "");
    return out;
  };

  return {
    list,
    read: (p: string) => fs.readFile(pathMod.join(root, p), "utf8"),
  };
}

export const SEED_PROJECT_VERSION = "0.1.0";
