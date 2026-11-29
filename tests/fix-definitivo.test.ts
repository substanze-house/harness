/**
 * Tests del "fix definitivo" — lo que antes era decorativo, ahora real:
 *   1. Adjuntos de chat: lectura, composición, límites.
 *   2. Visión: applyVision solo a modelos con visión.
 *   3. Log de actividad: derivado de stores reales.
 *   4. Memoria de proyecto: card estructural desde el store.
 * Ejecutar:  npx tsx --test tests/fix-definitivo.test.ts
 */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

/* ---------------- Stubs ---------------- */

function stubLocalStorage(data: Record<string, string> = {}) {
  const store = { ...data };
  (globalThis as any).localStorage = {
    getItem: (k: string) => (k in store ? store[k] : null),
    setItem: (k: string, v: string) => {
      store[k] = v;
    },
    removeItem: (k: string) => {
      delete store[k];
    },
  };
}

stubLocalStorage();
const { readAttachment, composeMessageContent, imageDataUrls, isTextFile } = await import(
  "../src/lib/chat-attachments.ts"
);
const { applyVision } = await import("../src/lib/ai-client.ts");
const { recentActivity } = await import("../src/lib/activity-log.ts");
const { buildProjectContext, storeProjectSource } = await import("../src/lib/project-context.ts");
const { useChat } = await import("../src/stores/chat.ts");
const { useOrchestratorLog } = await import("../src/stores/orchestrator.ts");
const { useProjects } = await import("../src/stores/website-projects.ts");
const { useDespachoWorkspace } = await import("../src/stores/despacho-workspace.ts");

/** Resetea el estado en memoria de los stores (sin depender de persist). */
function resetStores() {
  useChat.setState({ conversations: [], activeId: null });
  useOrchestratorLog.setState({ events: [] });
  useProjects.setState({ projects: [], activeId: null });
  useDespachoWorkspace.setState({ files: {} });
}

beforeEach(() => {
  stubLocalStorage();
  resetStores();
});

/* ---------------- 1. Adjuntos ---------------- */

test("readAttachment lee texto y lo trunca al límite", async () => {
  const big = "x".repeat(50_000);
  const f = new File([big], "notas.txt", { type: "text/plain" });
  const p = await readAttachment(f);
  assert.equal(p.status, "ok");
  assert.equal(p.kind, "text");
  assert.equal(p.truncated, true);
  assert.equal((p.text ?? "").length, 24_000);
});

test("readAttachment rechaza tipos no soportados con error claro", async () => {
  const f = new File([new Uint8Array([1, 2, 3])], "app.zip", { type: "application/zip" });
  const p = await readAttachment(f);
  assert.equal(p.status, "error");
  assert.match(p.error ?? "", /tipo no soportado/i);
});

test("isTextFile reconoce código y markdown", () => {
  assert.equal(isTextFile(new File([], "main.ts", { type: "" })), true);
  assert.equal(isTextFile(new File([], "README.md", { type: "" })), true);
  assert.equal(isTextFile(new File([], "foto.png", { type: "image/png" })), false);
});

test("composeMessageContent inyecta los archivos como bloques cercados", () => {
  const out = composeMessageContent("revienta esto", [
    { name: "a.ts", text: "const a = 1;" },
  ]);
  assert.ok(out.startsWith("revienta esto"));
  assert.ok(out.includes("**Archivo adjunto: a.ts**"));
  assert.ok(out.includes("const a = 1;"));
  // sin archivos → el texto queda igual
  assert.equal(composeMessageContent("hola", []), "hola");
});

test("imageDataUrls solo devuelve imágenes ok (máx 4)", () => {
  const mk = (kind: "image" | "text", status: "ok" | "error" | "reading", url?: string) =>
    ({
      id: Math.random().toString(36).slice(2),
      file: new File([], "f"),
      kind,
      status,
      dataUrl: url,
    }) as any;
  const out = imageDataUrls([
    mk("image", "ok", "data:image/png;base64,AAA"),
    mk("image", "error"),
    mk("text", "ok", "texto"),
    ...Array.from({ length: 5 }, () => mk("image", "ok", "data:image/png;base64,BBB")),
  ]);
  assert.equal(out.length, 4); // cap a 4
  assert.ok(out.every((u: string) => u.startsWith("data:image")));
});

/* ---------------- 2. Visión ---------------- */

test("applyVision: partes multimodales SOLO si el modelo tiene visión", () => {
  const msgs = [
    { role: "user" as const, content: "¿qué ves?" },
  ];
  const imgs = ["data:image/png;base64,AAA"];

  // gpt-4o tiene vision:true en el catálogo → partes
  const conVision = applyVision(msgs, "openai/gpt-4o", imgs, []);
  assert.ok(Array.isArray(conVision[0].content));

  // deepseek-chat NO tiene visión → texto plano
  const sinVision = applyVision(msgs, "deepseek/deepseek-chat", imgs, []);
  assert.equal(sinVision[0].content, "¿qué ves?");

  // modelo custom (desconocido) → se asume visión
  const custom = applyVision(msgs, "custom/mi-vlm", imgs, []);
  assert.ok(Array.isArray(custom[0].content));

  // sin imágenes → intacto
  assert.equal(applyVision(msgs, "openai/gpt-4o", undefined, [])[0].content, "¿qué ves?");
});

/* ---------------- 3. Actividad real ---------------- */

test("recentActivity deriva eventos de los stores (chat, deploy, orquestador)", () => {
  useChat.setState({
    conversations: [
      {
        id: "c1",
        title: "Prueba",
        model: "deepseek/deepseek-chat",
        createdAt: 1,
        updatedAt: 3,
        messages: [
          { id: "m1", role: "assistant", content: "hola", status: "complete", createdAt: 2 },
        ],
      } as any,
    ],
  });
  useOrchestratorLog.setState({
    events: [
      {
        id: "e1",
        ts: 5,
        task: "tarea",
        task_hash: "",
        decision: "do_myself",
        task_type: "texto_general",
        target: null,
        reason: "destilación pasada 1 completada",
        confidence: 1,
        duration_ms: 120,
        outcome: "success",
        raw_response: "",
        parse_error: null,
      } as any,
    ],
  });

  const items = recentActivity(10);
  assert.ok(items.length >= 2);
  // el evento más reciente (ts 5, orquestador) va primero
  assert.equal(items[0].kind, "orchestrator");
  assert.match(items[0].label, /destilaci/);
  assert.ok(items.some((i) => i.kind === "chat" && i.detail === "Prueba"));
});

test("recentActivity sin stores → lista vacía (nada inventado)", () => {
  assert.equal(recentActivity(5).length, 0);
});

/* ---------------- 4. Memoria de proyecto ---------------- */

const demoProject = {
  id: "p1",
  name: "Demo",
  description: "",
  type: "landing",
  style: "modern",
  status: "draft",
  brief: "",
  files: [{ path: "index.html", content: "<h1>hi</h1>" }],
  createdAt: 1,
  updatedAt: 2,
  deployments: [],
  tags: [],
} as any;

test("storeProjectSource lista y lee los archivos del store", async () => {
  useProjects.setState({ projects: [demoProject], activeId: "p1" } as any);

  const src = storeProjectSource("p1");
  const entries = await src.list();
  assert.equal(entries.length, 1);
  assert.equal(entries[0].path, "index.html");
  assert.equal(await src.read("index.html"), "<h1>hi</h1>");
});

test("buildProjectContext: card estructural sin red; vacío sin proyecto", async () => {
  useProjects.setState({
    projects: [{ ...demoProject, files: [{ path: "index.html", content: "<h1>proyecto de prueba</h1>" }] }],
    activeId: "p1",
  } as any);

  const ctx = await buildProjectContext("p1");
  assert.ok(ctx.length > 0, "debe producir un card");
  assert.ok(ctx.toLowerCase().includes("index.html"), "menciona el archivo");

  // sin proyecto → vacío, sin lanzar
  assert.equal(await buildProjectContext("inexistente"), "");
});
