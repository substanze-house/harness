/**
 * Tests de SEED — la estación de inspección de la cadena de montaje.
 * Ejecutar:  npx tsx --test tests/seed.test.ts
 * Sin red, sin modelos reales: todo con fetch simulado. Rápido y determinista.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  Seed,
  discover,
  pick,
  validate,
  extractJSON,
  sizeFromSpecs,
  type Provider,
  type Schema,
} from "../src/lib/seed.ts";

/* ------------------------------------------------------------------ */
/* Utilidades de simulación                                            */
/* ------------------------------------------------------------------ */

/** Construye un cuerpo SSE de streaming a partir de trozos de texto. */
function sseBody(deltas: string[], chunkSplit = 7): ReadableStream<Uint8Array> {
  const lines =
    deltas
      .map((d) => `data: ${JSON.stringify({ choices: [{ delta: { content: d } }] })}`)
      .join("\n") + "\ndata: [DONE]\n";
  // Partimos el texto en trozos "feos" (a mitad de línea) para probar el buffer.
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  for (let i = 0; i < lines.length; i += chunkSplit) {
    chunks.push(enc.encode(lines.slice(i, i + chunkSplit)));
  }
  return new ReadableStream({
    start(controller) {
      for (const c of chunks) controller.enqueue(c);
      controller.close();
    },
  });
}

function okStream(deltas: string[]): Response {
  return { ok: true, status: 200, body: sseBody(deltas) } as unknown as Response;
}

/** fetch simulado que consume una cola de respuestas (o lanza si el item es Error). */
function fetchQueue(queue: Array<Response | Error>, calls?: Array<{ url: string; body?: any }>) {
  return (async (url: any, init?: any) => {
    calls?.push({ url: String(url), body: init?.body ? JSON.parse(init.body) : undefined });
    const next = queue.shift();
    if (!next) throw new Error("fetchQueue: cola vacía");
    if (next instanceof Error) throw next;
    return next;
  }) as typeof fetch;
}

const LOCAL: Provider = {
  id: "ollama",
  baseUrl: "http://localhost:11434/v1",
  kind: "local",
  models: ["llama3.2:3b"],
};

/* ------------------------------------------------------------------ */
/* 1. Contratos: validate()                                            */
/* ------------------------------------------------------------------ */

test("validate: acepta un objeto que cumple el esquema anidado", () => {
  const schema: Schema = {
    type: "object",
    required: ["name", "files"],
    properties: {
      name: { type: "string" },
      files: {
        type: "array",
        minItems: 1,
        items: {
          type: "object",
          required: ["path", "content"],
          properties: { path: { type: "string" }, content: { type: "string" } },
        },
      },
    },
  };
  const value = { name: "web", files: [{ path: "index.html", content: "<html>" }] };
  assert.deepEqual(validate(value, schema), []);
});

test("validate: lista todos los problemas con su ruta", () => {
  const schema: Schema = {
    type: "object",
    required: ["score", "status"],
    properties: {
      score: { type: "number" },
      status: { type: "string", enum: ["pass", "fail"] },
    },
  };
  const problems = validate({ score: "alto", status: "meh" }, schema);
  assert.equal(problems.length, 2);
  assert.match(problems[0], /\$\.score/);
  assert.match(problems[1], /no está en/);
});

/* ------------------------------------------------------------------ */
/* 2. extractJSON: tolerancia a la realidad de los modelos             */
/* ------------------------------------------------------------------ */

test("extractJSON: JSON con vallas de código y prosa alrededor", () => {
  const out = extractJSON('Claro, aquí tienes:\n```json\n{"a": 1}\n```\n¡Espero que sirva!');
  assert.deepEqual(out, { a: 1 });
});

test("extractJSON: JSON embebido en prosa sin vallas", () => {
  const out = extractJSON('El resultado es {"ok": true, "n": 3} según lo pedido.');
  assert.deepEqual(out, { ok: true, n: 3 });
});

test("extractJSON: sin JSON lanza error", () => {
  assert.throws(() => extractJSON("no hay nada estructurado aquí"));
});

/* ------------------------------------------------------------------ */
/* 3. Perfil del dispositivo                                           */
/* ------------------------------------------------------------------ */

test("sizeFromSpecs: clasifica tamaños razonablemente", () => {
  assert.equal(sizeFromSpecs(2, 4), "tiny");
  assert.equal(sizeFromSpecs(4, 8), "small");
  assert.equal(sizeFromSpecs(16, 8), "medium");
  assert.equal(sizeFromSpecs(64, 24), "large");
  assert.equal(sizeFromSpecs(undefined, undefined), "unknown");
});

/* ------------------------------------------------------------------ */
/* 4. Descubrimiento                                                   */
/* ------------------------------------------------------------------ */

test("discover: encuentra el runtime encendido e ignora el apagado", async () => {
  const f = (async (url: any) => {
    if (String(url).includes("11434")) {
      return {
        ok: true,
        json: async () => ({ data: [{ id: "llama3.2:3b" }, { id: "qwen2.5-coder:7b" }] }),
      } as unknown as Response;
    }
    throw new Error("ECONNREFUSED"); // LM Studio apagado
  }) as typeof fetch;

  const providers = await discover({ fetchImpl: f });
  assert.equal(providers.length, 1);
  assert.equal(providers[0].id, "ollama");
  assert.equal(providers[0].kind, "local");
  assert.deepEqual(providers[0].models, ["llama3.2:3b", "qwen2.5-coder:7b"]);
});

test("discover: añade la nube solo si hay clave, y ordena local primero", async () => {
  const f = (async (url: any) => {
    if (String(url).includes("11434")) {
      return { ok: true, json: async () => ({ data: [] }) } as unknown as Response;
    }
    throw new Error("offline");
  }) as typeof fetch;

  const providers = await discover({
    fetchImpl: f,
    cloud: { baseUrl: "https://api.example.com/v1", apiKey: "k", defaultModel: "big-model" },
  });
  assert.equal(providers.length, 2);
  assert.equal(providers[0].kind, "local");
  assert.equal(providers[1].kind, "remote");
});

/* ------------------------------------------------------------------ */
/* 5. Políticas                                                        */
/* ------------------------------------------------------------------ */

test("pick: 'private' sin locales devuelve null (la nube no cuela)", () => {
  const cloud: Provider = { id: "c", baseUrl: "https://x/v1", kind: "remote", apiKey: "k" };
  assert.equal(pick([cloud], "private"), null);
  assert.equal(pick([cloud], "any")?.id, "c");
  assert.equal(pick([LOCAL, cloud], "private")?.id, "ollama");
});

/* ------------------------------------------------------------------ */
/* 6. Streaming                                                        */
/* ------------------------------------------------------------------ */

test("complete: reconstruye el stream SSE aunque llegue troceado", async () => {
  const f = fetchQueue([okStream(["Hola", " mundo", " SEED"])]);
  const seed = new Seed(LOCAL, { fetchImpl: f });
  const deltas: string[] = [];
  let lastFull = "";
  const r = await seed.complete({
    messages: [{ role: "user", content: "saluda" }],
    model: "llama3.2:3b",
    onToken: (d, full) => {
      deltas.push(d);
      lastFull = full;
    },
  });
  assert.equal(r.content, "Hola mundo SEED");
  assert.equal(lastFull, "Hola mundo SEED");
  assert.deepEqual(deltas, ["Hola", " mundo", " SEED"]);
  assert.equal(r.provider, "ollama");
});

/* ------------------------------------------------------------------ */
/* 7. Reintentos                                                       */
/* ------------------------------------------------------------------ */

test("complete: reintenta ante fallo de red si aún no llegó ningún token", async () => {
  const calls: Array<{ url: string }> = [];
  const f = fetchQueue([new Error("red caída"), okStream(["ok"])], calls);
  const seed = new Seed(LOCAL, { fetchImpl: f, retryBaseMs: 1 });
  const r = await seed.complete({
    messages: [{ role: "user", content: "hola" }],
    model: "llama3.2:3b",
  });
  assert.equal(r.content, "ok");
  assert.equal(calls.length, 2);
});

/* ------------------------------------------------------------------ */
/* 8. El contrato JSON con auto-reparación                             */
/* ------------------------------------------------------------------ */

test("completeJSON: si el modelo falla el contrato, recibe los errores y se repara", async () => {
  const schema: Schema = {
    type: "object",
    required: ["title", "score"],
    properties: { title: { type: "string" }, score: { type: "number" } },
  };
  const calls: Array<{ url: string; body?: any }> = [];
  const f = fetchQueue(
    [
      okStream(['{"title": "demo"}']), // 1º intento: falta "score"
      okStream(['{"title": "demo", "score": 87}']), // 2º: reparado
    ],
    calls
  );
  const seed = new Seed(LOCAL, { fetchImpl: f, retryBaseMs: 1 });
  const out = await seed.completeJSON<{ title: string; score: number }>({
    messages: [{ role: "user", content: "evalúa la web" }],
    model: "llama3.2:3b",
    schema,
  });
  assert.deepEqual(out, { title: "demo", score: 87 });
  assert.equal(calls.length, 2);
  // El segundo request debe llevar el feedback del error al modelo:
  const secondMessages = calls[1].body.messages as Array<{ role: string; content: string }>;
  const feedback = secondMessages[secondMessages.length - 1];
  assert.equal(feedback.role, "user");
  assert.match(feedback.content, /score/);
  assert.match(feedback.content, /required/);
});

/* ------------------------------------------------------------------ */
/* 9. Embeddings — la puerta de la memoria                             */
/* ------------------------------------------------------------------ */

test("embed: resuelve el modelo de embeddings instalado y respeta el orden", async () => {
  const provider: Provider = {
    ...LOCAL,
    models: ["llama3.2:3b", "nomic-embed-text"],
  };
  const calls: Array<{ url: string; body?: any }> = [];
  const f = (async (url: any, init?: any) => {
    calls.push({ url: String(url), body: init?.body ? JSON.parse(init.body) : undefined });
    return {
      ok: true,
      // Desordenado a propósito: embed() debe reordenar por index.
      json: async () => ({
        data: [
          { index: 1, embedding: [0, 1] },
          { index: 0, embedding: [1, 0] },
        ],
      }),
    } as unknown as Response;
  }) as typeof fetch;

  const seed = new Seed(provider, { fetchImpl: f });
  const out = await seed.embed(["a", "b"]);
  assert.deepEqual(out, [[1, 0], [0, 1]]);
  assert.match(calls[0].url, /\/embeddings$/);
  assert.equal(calls[0].body.model, "nomic-embed-text");
});

test("embed: sin modelo de embeddings, error con pista clara", async () => {
  const seed = new Seed(LOCAL, { fetchImpl: fetchQueue([]) }); // solo llama3.2:3b
  await assert.rejects(() => seed.embed(["hola"]), /nomic-embed-text/);
});

test("completeJSON: agota reparaciones y lanza con los problemas", async () => {
  const schema: Schema = {
    type: "object",
    required: ["n"],
    properties: { n: { type: "number" } },
  };
  const f = fetchQueue([
    okStream(["sin json"]),
    okStream(["sigo sin json"]),
    okStream(["nada de json"]),
  ]);
  const seed = new Seed(LOCAL, { fetchImpl: f, retryBaseMs: 1 });
  await assert.rejects(
    () =>
      seed.completeJSON({
        messages: [{ role: "user", content: "dame n" }],
        model: "llama3.2:3b",
        schema,
        maxRepairs: 2,
      }),
    /no cumplió el contrato tras 3 intentos/
  );
});
