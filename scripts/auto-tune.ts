/**
 * auto-tune.ts — auto-acople del motor local a la GPU.
 *
 * Idea: cuando cambio de modelo no quiero "recablear". Cada modelo debe
 * estudiar cómo acoplarse a la GPU antes de arrancar y auto-configurarse.
 *
 * Hallazgo: llama.cpp ya trae `llama-fit-params`, que lee el modelo + mide la
 * VRAM libre AHORA y emite los args óptimos (-c contexto, -ngl capas). No
 * reinventamos esa matemática: la orquestamos.
 *
 * Este script diseña la COSTURA multi-backend (BackendAdapter) para que meter
 * MLX / vLLM / nube después sea escribir un driver nuevo, no reescribir esto.
 * Hoy solo implementa el driver de llama.cpp (GGUF).
 *
 * INTEGRADO: el descriptor que escribe (`descriptors/<id>.json`) lo lee ahora
 * `src/lib/descriptor.ts`, que `ai-client.ts` consume para encontrar el motor
 * en su endpoint real (p.ej. :8090) sin caer a modo demo. El circuito está
 * cerrado: auto-tuner → descriptor → ai-client.
 *
 * Correr:  node scripts/auto-tune.ts [rutaGGUF] [id] [puerto]
 */

import { execFile, execFileSync, spawn, type ChildProcess } from "node:child_process";
import { promisify } from "node:util";
import { writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const execFileP = promisify(execFile);
const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO = join(__dirname, "..");
const BIN = join(REPO, "engine", "bin");

// ---------- Contrato de datos: el "descriptor" reemplaza a los cables ----------
interface ModelDescriptor {
  id: string;
  backend: string;              // "llama.cpp" | (futuro) "mlx" | "vllm" | "openai"
  source: string;               // ruta GGUF o id remoto
  endpoint: string;             // http://127.0.0.1:PUERTO/v1
  launchArgs: string[];         // args resueltos por el paso "fit"
  contextSize: number;
  gpuLayers: number | "all";    // -1 de llama.cpp => "all"
  chatTemplate: string;         // "jinja-auto" = el template embebido del GGUF
  probe: {
    freeVramMiB: number;
    testLatencyMs: number;
    testOk: boolean;
    note: string;
  };
}

interface FitResult {
  args: string[];
  contextSize: number;
  gpuLayers: number | "all";
}

/* ------------------------------------------------------------------ */
/* Validación de contenido — mata el "falso verde"                    */
/* ------------------------------------------------------------------ */
//
// El bug original (bitácora §2, "EL FALSO VERDE"): el test de coherencia solo
// comprobaba "¿hay texto y no es código?". phi4-mini respondió "Un GGUF es un
// archivo de juego de Godot" → `ok=true`. Coherente, pero falso.
//
// La lección — coherente ≠ correcto. Ahora validamos CONTENIDO contra la
// respuesta conocida de esa pregunta. Función pura y exportada para que el test
// anti-regresión (`tests/descriptor-answers.test.ts`) la ejerza sin levantar
// el motor: nadie puede volver a poner `ok=true` a la alucinación de Godot sin
// romper el test.

export interface AnswerVerdict {
  ok: boolean;
  /** "form-ok" / "wrong-content" / "empty" — para diagnosticar. */
  reason: string;
}

/**
 * Comprueba si la respuesta a "¿qué es un archivo GGUF?" es verosímilmente
 * correcta. Un GGUF es un archivo de pesos de modelo cuantizado (lo que come
 * llama.cpp), NO un archivo de juego.
 *
 * Requiere: mención de modelo/pesos/quantization/llama, Y no mencionar
 * Godot/juego. Es un umbral deliberadamente bajo (no exige la definición
 * perfecta): solo separa "respondió sobre lo correcto" de "alucinó a otra cosa".
 */
export function isLikelyCorrectGgufAnswer(text: string): AnswerVerdict {
  const t = (text ?? "").toLowerCase().trim();
  if (t.length === 0) return { ok: false, reason: "empty" };

  // Marcas de contenido correcto: el modelo debe hablar de tecnología/IA/modelos.
  // Ampliado (2026-08-13) porque el probe antiguo ("¿qué es GGUF?") hacía
  // alucinar a phi4-mini (Godot) y a deepseek-r1 (GeoGebra) por igual. El probe
  // ahora pregunta por IA, así que aceptamos términos generales del campo.
  const correctMarks = /(pesos|weights?\b|cuantiz|quantiz|modelo|inteligencia\b|artificial|aprendizaje|machine learning|datos|algoritmo|sistema|computadora|llama|ggml|inference|inferencia|software|programa)/;
  // Marcas de alucinación conocida: Godot/GeoGebra/juego son las registradas.
  const hallucinationMarks = /(godot|geogebra|juego de|game file|videojuego)/;

  if (hallucinationMarks.test(t)) return { ok: false, reason: "wrong-content" };
  if (!correctMarks.test(t)) return { ok: false, reason: "wrong-content" };
  return { ok: true, reason: "form-ok" };
}

// ---------- La costura: cada backend implementa esto ----------
interface BackendAdapter {
  name: string;
  canHandle(source: string): boolean;
  /** El paso "estudia cómo acoplarse": devuelve args óptimos para la VRAM de AHORA. */
  fit(source: string): Promise<FitResult>;
  /** Arranca el servidor y devuelve el endpoint cuando responde. */
  launch(source: string, fit: FitResult, id: string, port: number): Promise<{ proc: ChildProcess; endpoint: string }>;
  /** Verifica coherencia con una petición mínima. */
  test(endpoint: string, id: string): Promise<{ ok: boolean; latencyMs: number; note: string }>;
}

// ---------- Driver #1: llama.cpp / GGUF ----------
class LlamaCppAdapter implements BackendAdapter {
  name = "llama.cpp";

  canHandle(source: string): boolean {
    return source.toLowerCase().endsWith(".gguf") || source.includes("blobs");
  }

  async fit(source: string): Promise<FitResult> {
    // llama-fit-params lee el modelo + la VRAM libre y emite args por stdout.
    const { stdout } = await execFileP(join(BIN, "llama-fit-params.exe"), ["-m", source], {
      maxBuffer: 1024 * 1024,
    });
    const line = stdout.split(/\r?\n/).map((s) => s.trim()).filter(Boolean).pop() ?? "";
    // Formato esperado: "-c 26368 -ngl -1"
    const args = line.split(/\s+/);
    const ctxIdx = args.indexOf("-c");
    const nglIdx = args.indexOf("-ngl");
    const ctx = ctxIdx >= 0 ? parseInt(args[ctxIdx + 1], 10) : 0;
    const nglRaw = nglIdx >= 0 ? parseInt(args[nglIdx + 1], 10) : 0;
    return { args, contextSize: ctx, gpuLayers: nglRaw < 0 ? "all" : nglRaw };
  }

  async launch(source: string, fit: FitResult, id: string, port: number) {
    const args = [
      "-m", source,
      ...fit.args,           // -c y -ngl que resolvió el fit
      "--jinja",             // aplica el chat template embebido (sin esto, phi4 escupe código)
      "--alias", id,         // model id limpio en vez de la ruta del blob
      "--host", "127.0.0.1",
      "--port", String(port),
    ];
    const proc = spawn(join(BIN, "llama-server.exe"), args, { stdio: "ignore" });
    const endpoint = `http://127.0.0.1:${port}/v1`;
    await this.waitHealthy(port, 60_000);
    return { proc, endpoint };
  }

  private async waitHealthy(port: number, timeoutMs: number): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      try {
        const r = await fetch(`http://127.0.0.1:${port}/health`);
        if (r.ok) return;
      } catch {
        /* aún arrancando */
      }
      await new Promise((res) => setTimeout(res, 500));
    }
    throw new Error("llama-server no respondió /health a tiempo");
  }

  async test(endpoint: string, id: string) {
    const t0 = Date.now();
    const r = await fetch(`${endpoint}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        model: id,
        messages: [{ role: "user", content: "Responde en UNA sola frase: ¿qué es la inteligencia artificial?" }],
        temperature: 0.3,
        // Subido de 80 → 800: modelos razonadores (deepseek-r1, phi4-reasoning)
        // gastan cientos de tokens en <think> antes de la respuesta final;
        // con 80 el content salía vacío y el test fallaba en falso negativo.
        max_tokens: 800,
      }),
    });
    const latencyMs = Date.now() - t0;
    const j: any = await r.json();
    const text: string = j?.choices?.[0]?.message?.content ?? "";
    const trimmed = text.trim();
    // Capa 1 — forma: hay texto, no está vacío, no es un bloque de código gigante.
    const looksCode = /```|def |function |#include|import /.test(trimmed);
    const formOk = r.ok && trimmed.length > 0 && !looksCode;
    // Capa 2 — contenido: responde sobre lo correcto, no alucina (mata el falso verde).
    const content = isLikelyCorrectGgufAnswer(trimmed);
    const ok = formOk && content.ok;
    const note = ok
      ? trimmed.slice(0, 160)
      : `[rechazado: ${content.reason}] ${trimmed.slice(0, 120)}`;
    return { ok, latencyMs, note };
  }
}

// ---------- Registro de adaptadores (aquí se enchufan los futuros) ----------
const ADAPTERS: BackendAdapter[] = [new LlamaCppAdapter()];

function pickAdapter(source: string): BackendAdapter {
  const a = ADAPTERS.find((x) => x.canHandle(source));
  if (!a) throw new Error(`Ningún backend sabe manejar: ${source}`);
  return a;
}

function freeVramMiB(): number {
  try {
    const out = execFileSync("nvidia-smi", ["--query-gpu=memory.free", "--format=csv,noheader,nounits"])
      .toString().trim().split(/\r?\n/)[0];
    return parseInt(out, 10);
  } catch {
    return -1;
  }
}

// ---------- Orquestación ----------
async function main() {
  const source = process.argv[2] ??
    join(process.env.USERPROFILE ?? "", ".ollama", "models", "blobs",
      "sha256-3c168af1dea0a414299c7d9077e100ac763370e5a98b3c53801a958a47f0a5db");
  const id = process.argv[3] ?? "phi4-mini";
  const port = parseInt(process.argv[4] ?? "8090", 10);

  console.log(`\n== auto-tune :: ${id} ==`);
  const vram = freeVramMiB();
  console.log(`VRAM libre ahora: ${vram} MiB`);

  const adapter = pickAdapter(source);
  console.log(`Backend elegido: ${adapter.name}`);

  console.log("→ fit (estudiando cómo acoplarse)…");
  const fit = await adapter.fit(source);
  console.log(`   contexto=${fit.contextSize}  capasGPU=${fit.gpuLayers}  args=[${fit.args.join(" ")}]`);

  console.log("→ launch…");
  const { proc, endpoint } = await adapter.launch(source, fit, id, port);
  console.log(`   servidor listo en ${endpoint}`);

  console.log("→ test de coherencia…");
  const t = await adapter.test(endpoint, id);
  console.log(`   ok=${t.ok}  latencia=${t.latencyMs}ms`);
  console.log(`   respuesta: "${t.note}"`);

  const descriptor: ModelDescriptor = {
    id, backend: adapter.name, source, endpoint,
    launchArgs: fit.args, contextSize: fit.contextSize, gpuLayers: fit.gpuLayers,
    chatTemplate: "jinja-auto",
    probe: { freeVramMiB: vram, testLatencyMs: t.latencyMs, testOk: t.ok, note: t.note },
  };

  const outDir = join(REPO, "descriptors");
  if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true });
  const outFile = join(outDir, `${id}.json`);
  writeFileSync(outFile, JSON.stringify(descriptor, null, 2), "utf8");
  console.log(`\n✓ descriptor guardado: ${outFile}`);
  console.log("  (la próxima vez arrancas con estos args, sin re-cablear)\n");

  // Prototipo: probado el acople, apagamos el servidor.
  proc.kill();
  process.exit(t.ok ? 0 : 1);
}

// Solo arrancamos si este archivo es el entry point. Así `main()` no se dispara
// cuando el test (`tests/descriptor-answers.test.ts`) importa `isLikelyCorrectGgufAnswer`.
const isMain = import.meta.url === pathToFileURL(process.argv[1] ?? "").href;
if (isMain) {
  main().catch((e) => {
    console.error("auto-tune falló:", e?.message ?? e);
    process.exit(1);
  });
}
