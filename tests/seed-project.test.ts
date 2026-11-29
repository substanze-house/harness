/**
 * Tests de SEED Project — que "entender un proyecto" sea verificable.
 * Ejecutar:  npx tsx --test tests/seed-project.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  chunkText,
  cosine,
  isIgnored,
  isTextFile,
  mapProject,
  projectCard,
  nodeFileSource,
  ProjectMemory,
  type Embedder,
  type FileEntry,
  type FileSource,
} from "../src/lib/seed-project.ts";

/* ------------------------------------------------------------------ */
/* Fixture: un proyecto en memoria                                     */
/* ------------------------------------------------------------------ */

function memorySource(files: Record<string, string>): FileSource {
  return {
    list: async (): Promise<FileEntry[]> =>
      Object.keys(files).map((path) => ({ path, size: files[path].length })),
    read: async (path: string) => {
      if (!(path in files)) throw new Error(`no existe: ${path}`);
      return files[path];
    },
  };
}

const FIXTURE = {
  "package.json": JSON.stringify({
    name: "demo-house",
    dependencies: { react: "^18.0.0", zustand: "^5.0.0" },
    devDependencies: { vite: "^6.0.0", tailwindcss: "^3.4.0", "@tauri-apps/cli": "^2.0.0" },
  }),
  "README.md": "# demo-house\nUna casa de prueba.",
  "src/App.tsx": "export const App = () => <div>hola</div>;",
  "src/lib/ollama.ts": "// cliente ollama: detecta el servidor local en el puerto 11434",
  "src/lib/pagos.ts": "// facturación: calcula el IVA y el total de la factura del cliente",
  "src-tauri/tauri.conf.json": "{}",
  "node_modules/react/index.js": "module.exports = {};", // debe ignorarse
  "pnpm-lock.yaml": "lockfileVersion: 9", // debe ignorarse
  "screenshots/01.png": "\x89PNG…", // binario: no es texto
};

/* ------------------------------------------------------------------ */
/* Filtros                                                             */
/* ------------------------------------------------------------------ */

test("isIgnored: node_modules y locks fuera; código dentro", () => {
  assert.equal(isIgnored("node_modules/react/index.js"), true);
  assert.equal(isIgnored("pnpm-lock.yaml"), true);
  assert.equal(isIgnored("src/App.tsx"), false);
});

test("isTextFile: distingue código de binarios", () => {
  assert.equal(isTextFile("src/App.tsx"), true);
  assert.equal(isTextFile("screenshots/01.png"), false);
});

/* ------------------------------------------------------------------ */
/* Mapeo                                                               */
/* ------------------------------------------------------------------ */

test("mapProject: cuenta, detecta stack y archivos clave, ignora ruido", async () => {
  const map = await mapProject(memorySource(FIXTURE));
  assert.equal(map.name, "demo-house");
  // 9 ficheros del fixture - node_modules - lockfile = 7 visibles
  assert.equal(map.fileCount, 7);
  assert.ok(map.stack.includes("react"));
  assert.ok(map.stack.includes("tauri"));
  assert.ok(map.stack.includes("tailwind"));
  assert.ok(map.keyFiles.includes("package.json"));
  assert.ok(map.keyFiles.includes("src-tauri/tauri.conf.json"));
  assert.ok(map.tree.includes("src/"));
  assert.ok(!map.tree.includes("node_modules"));
});

test("projectCard: la tarjeta lleva nombre, stack y estructura", async () => {
  const card = projectCard(await mapProject(memorySource(FIXTURE)));
  assert.match(card, /PROYECTO: demo-house/);
  assert.match(card, /Stack: .*react/);
  assert.match(card, /Estructura:/);
});

/* ------------------------------------------------------------------ */
/* Chunking                                                            */
/* ------------------------------------------------------------------ */

test("chunkText: trocea con solape y nunca pierde el final", () => {
  const text = Array.from({ length: 60 }, (_, i) => `línea ${i} con contenido de relleno`).join("\n");
  const chunks = chunkText(text, { size: 300, overlap: 60 });
  assert.ok(chunks.length > 2);
  assert.ok(chunks.every((c) => c.length <= 300 + 80)); // margen por línea completa
  assert.ok(chunks[chunks.length - 1].includes("línea 59"));
  // Solape: el final del trozo anterior reaparece al inicio del siguiente.
  const tail = chunks[0].split("\n").at(-1)!;
  const idx = chunks[1].indexOf(tail);
  assert.ok(idx >= 0 && idx < 120, `el solape debería estar al inicio (idx=${idx})`);
});

test("chunkText: parte en duro las líneas kilométricas", () => {
  const chunks = chunkText("x".repeat(2500), { size: 1000, overlap: 0 });
  assert.ok(chunks.length >= 2);
});

/* ------------------------------------------------------------------ */
/* Coseno                                                              */
/* ------------------------------------------------------------------ */

test("cosine: idénticos 1, ortogonales 0, nulos 0", () => {
  assert.ok(Math.abs(cosine([1, 2, 3], [1, 2, 3]) - 1) < 1e-9);
  assert.equal(cosine([1, 0], [0, 1]), 0);
  assert.equal(cosine([0, 0], [1, 1]), 0);
});

/* ------------------------------------------------------------------ */
/* Memoria RAG con un Embedder determinista                            */
/* ------------------------------------------------------------------ */

/**
 * Embedder de juguete pero honesto: vectoriza contando palabras clave.
 * Determinista → el test comprueba el MECANISMO (indexar, recordar,
 * ordenar por afinidad), no la calidad del modelo.
 */
const KEYWORDS = ["ollama", "factura", "react", "casa"];
const toyEmbedder: Embedder = {
  embed: async (texts) =>
    texts.map((t) => {
      const low = t.toLowerCase();
      return KEYWORDS.map((k) => (low.split(k).length - 1) * 1.0);
    }),
};

test("ProjectMemory: indexa el proyecto y recuerda el fragmento correcto", async () => {
  const memory = new ProjectMemory(toyEmbedder);
  const stats = await memory.index(memorySource(FIXTURE), { size: 500 });
  assert.ok(stats.chunks > 0);
  assert.ok(memory.size > 0);

  const hits = await memory.recall("¿dónde se calcula la factura?", 2);
  assert.equal(hits[0].path, "src/lib/pagos.ts");
  assert.ok(hits[0].score > 0);

  const hits2 = await memory.recall("conexión con ollama local", 2);
  assert.equal(hits2[0].path, "src/lib/ollama.ts");
});

test("ProjectMemory: contextBlock respeta el límite y cita rutas", async () => {
  const memory = new ProjectMemory(toyEmbedder);
  await memory.index(memorySource(FIXTURE));
  const hits = await memory.recall("factura", 3);
  const block = ProjectMemory.contextBlock(hits, 2000);
  assert.match(block, /CONTEXTO DEL PROYECTO/);
  assert.match(block, /src\/lib\/pagos\.ts/);
  assert.ok(block.length <= 2000);
});

test("ProjectMemory: sobrevive al viaje toJSON → fromJSON", async () => {
  const memory = new ProjectMemory(toyEmbedder);
  await memory.index(memorySource(FIXTURE));
  const revived = ProjectMemory.fromJSON(toyEmbedder, JSON.parse(JSON.stringify(memory.toJSON())));
  assert.equal(revived.size, memory.size);
  const hits = await revived.recall("factura", 1);
  assert.equal(hits[0].path, "src/lib/pagos.ts");
});

/* ------------------------------------------------------------------ */
/* Adaptador Node contra el disco de verdad                            */
/* ------------------------------------------------------------------ */

test("nodeFileSource: lista y lee una carpeta real (temporal)", async () => {
  const fs = await import("node:fs/promises");
  const os = await import("node:os");
  const path = await import("node:path");
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "seed-"));
  await fs.mkdir(path.join(root, "src"), { recursive: true });
  await fs.mkdir(path.join(root, "node_modules", "x"), { recursive: true });
  await fs.writeFile(path.join(root, "src", "a.ts"), "export const a = 1;");
  await fs.writeFile(path.join(root, "node_modules", "x", "i.js"), "ruido");

  const src = await nodeFileSource(root);
  const entries = await src.list();
  assert.deepEqual(entries.map((e) => e.path), ["src/a.ts"]); // node_modules ni se pisa
  assert.equal(await src.read("src/a.ts"), "export const a = 1;");

  await fs.rm(root, { recursive: true, force: true });
});
