/**
 * Tests de Audio Generation — producción: TTS real (ElevenLabs/OpenAI) y
 * música vía Replicate MusicGen. fetch mockeado; sin claves = error claro.
 * Ejecutar:  npx tsx --test tests/audio-gen.test.ts
 */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

/* ------------------------------------------------------------------ */
/* Stubs de entorno                                                    */
/* ------------------------------------------------------------------ */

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

// URL.createObjectURL no existe para Blobs en Node.
(globalThis as any).URL.createObjectURL = () => "blob:mock";

const calls: Array<{ url: string; init: any }> = [];
(globalThis as any).fetch = async (url: any, init: any = {}) => {
  calls.push({ url: String(url), init });
  const u = String(url);
  if (u.includes("/v1/audio/speech")) {
    return new Response(new Blob(["mp3-bytes"], { type: "audio/mpeg" }), { status: 200 });
  }
  if (u.includes("/v1/text-to-speech/")) {
    return new Response(new Blob(["mp3-eleven"], { type: "audio/mpeg" }), { status: 200 });
  }
  if (u.includes("/v1/models/meta/musicgen/predictions")) {
    return new Response(JSON.stringify({ id: "pred_123", status: "starting" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }
  throw new Error(`fetch inesperado en el test: ${u}`);
};

const KEY_ENV_VARS = [
  "DEEPSEEK_API_KEY", "KIMI_API_KEY", "MINIMAX_API_KEY", "ANTHROPIC_API_KEY",
  "OPENAI_API_KEY", "ELEVENLABS_API_KEY", "STABILITY_API_KEY", "REPLICATE_API_KEY",
];

function clearAllKeys() {
  for (const v of KEY_ENV_VARS) delete (process.env as any)[v];
  stubLocalStorage();
}

clearAllKeys();
const {
  generateSpeech,
  startMusicGeneration,
  resolveTtsProvider,
  hasReplicateKey,
  OPENAI_VOICES,
} = await import("../src/lib/audio-gen.ts");

beforeEach(() => {
  calls.length = 0;
  clearAllKeys();
});

/* ------------------------------------------------------------------ */
/* TTS                                                                 */
/* ------------------------------------------------------------------ */

test("resolveTtsProvider: ninguna key → null; openai → openai; elevenlabs gana", () => {
  assert.equal(resolveTtsProvider(), null);
  process.env.OPENAI_API_KEY = "sk-test";
  assert.equal(resolveTtsProvider(), "openai");
  process.env.ELEVENLABS_API_KEY = "xi-test";
  assert.equal(resolveTtsProvider(), "elevenlabs");
});

test("generateSpeech (OpenAI): POST /v1/audio/speech con Bearer y devuelve object URL", async () => {
  process.env.OPENAI_API_KEY = "sk-test";
  const res = await generateSpeech({ text: "Hola mundo", voice: OPENAI_VOICES[0] });
  assert.equal(res.provider, "openai");
  assert.equal(res.url, "blob:mock");
  const call = calls.find((c) => c.url.includes("/v1/audio/speech"));
  assert.ok(call, "debe llamar a /v1/audio/speech");
  assert.equal(call.init.headers.Authorization, "Bearer sk-test");
  const body = JSON.parse(call.init.body);
  assert.equal(body.model, "tts-1-hd");
  assert.equal(body.voice, "alloy");
  assert.equal(body.input, "Hola mundo");
});

test("generateSpeech sin ninguna key: error claro, no audio fingido", async () => {
  await assert.rejects(
    generateSpeech({ text: "Hola", voice: OPENAI_VOICES[0] }),
    /OpenAI/
  );
});

test("generateSpeech (ElevenLabs): usa xi-api-key y el voice_id en la URL", async () => {
  process.env.ELEVENLABS_API_KEY = "xi-test";
  const res = await generateSpeech({
    text: "Hola",
    voice: { id: "voz-123", name: "Voz", provider: "elevenlabs" },
  });
  assert.equal(res.provider, "elevenlabs");
  const call = calls.find((c) => c.url.includes("/v1/text-to-speech/voz-123"));
  assert.ok(call, "debe llamar a /v1/text-to-speech/{voice_id}");
  assert.equal(call.init.headers["xi-api-key"], "xi-test");
});

/* ------------------------------------------------------------------ */
/* Música — Replicate MusicGen                                         */
/* ------------------------------------------------------------------ */

test("hasReplicateKey refleja la key", () => {
  assert.equal(hasReplicateKey(), false);
  process.env.REPLICATE_API_KEY = "r8_test";
  assert.equal(hasReplicateKey(), true);
});

test("startMusicGeneration sin key: error claro", async () => {
  await assert.rejects(startMusicGeneration({ prompt: "lofi" }), /Replicate/);
});

test("startMusicGeneration: POST al endpoint documentado de modelos oficiales", async () => {
  process.env.REPLICATE_API_KEY = "r8_test";
  const { predictionId } = await startMusicGeneration({ prompt: "lofi beats", durationSec: 15 });
  assert.equal(predictionId, "pred_123");
  const call = calls.find((c) => c.url.includes("/v1/models/meta/musicgen/predictions"));
  assert.ok(call, "debe usar /v1/models/meta/musicgen/predictions");
  assert.equal(call.init.headers.Authorization, "Bearer r8_test");
  const input = JSON.parse(call.init.body).input;
  assert.equal(input.prompt, "lofi beats");
  assert.equal(input.duration, 15);
});

test("startMusicGeneration acota la duración al rango de MusicGen (1-30s)", async () => {
  process.env.REPLICATE_API_KEY = "r8_test";
  await startMusicGeneration({ prompt: "x", durationSec: 120 });
  const call = calls.find((c) => c.url.includes("musicgen"));
  assert.equal(JSON.parse(call.init.body).input.duration, 30);
});
