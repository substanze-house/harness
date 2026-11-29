import { uiText as ui, uiFormat } from './ui-locale';
/**
 * Audio Generation — Depadua House
 *
 * Voz (TTS): ElevenLabs si hay key; fallback OpenAI speech (tts-1-hd).
 *   Con solo la key de OpenAI ya hay TTS funcional.
 * Música: Replicate MusicGen (meta/musicgen), mismo patrón async de
 *   video-gen.ts: POST predicción → poll cada 3s → URL del audio.
 *
 * Sin keys se lanza un error claro — nunca se finge audio.
 */

import { envKeysConStore } from "./env-keys";
import type { ApiKeys } from "@/stores/settings";

function readKeys(): ApiKeys {
  try {
    return JSON.parse(localStorage.getItem("mavis-settings") ?? "{}")?.state?.apiKeys ?? {};
  } catch {
    return {};
  }
}

/* ------------------------------------------------------------------ */
/* TTS — texto a voz                                                   */
/* ------------------------------------------------------------------ */

export type TtsProvider = "elevenlabs" | "openai";

export interface TtsVoice {
  id: string;
  name: string;
  provider: TtsProvider;
}

/** Voces de OpenAI speech — estables, no requieren llamada a la API. */
export const OPENAI_VOICES: TtsVoice[] = [
  { id: "alloy", name: "Alloy", provider: "openai" },
  { id: "echo", name: "Echo", provider: "openai" },
  { id: "fable", name: "Fable", provider: "openai" },
  { id: "onyx", name: "Onyx", provider: "openai" },
  { id: "nova", name: "Nova", provider: "openai" },
  { id: "shimmer", name: "Shimmer", provider: "openai" },
];

export interface TtsRequest {
  text: string;
  voice: TtsVoice;
}

export interface TtsResult {
  /** Object URL local del audio (blob) — listo para <audio> y descarga. */
  url: string;
  provider: TtsProvider;
  voiceId: string;
}

/**
 * Lista las voces reales de la cuenta de ElevenLabs del usuario.
 * Lanza si no hay key.
 */
export async function listElevenLabsVoices(opts: { signal?: AbortSignal } = {}): Promise<TtsVoice[]> {
  const keys = envKeysConStore(readKeys());
  if (!keys.elevenlabs) {
    throw new Error(ui("Falta la API key de ElevenLabs. Añádela en Settings o en el keys.env (ELEVENLABS_API_KEY)."));
  }
  const res = await fetch("https://api.elevenlabs.io/v1/voices", {
    headers: { "xi-api-key": keys.elevenlabs },
    signal: opts.signal,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`ElevenLabs API ${res.status}: ${text || res.statusText}`);
  }
  const data = await res.json();
  const voices: TtsVoice[] = (data?.voices ?? [])
    .filter((v: any) => v?.voice_id && v?.name)
    .map((v: any) => ({ id: v.voice_id, name: v.name, provider: "elevenlabs" as const }));
  if (voices.length === 0) throw new Error(ui("ElevenLabs no devolvió voces para esta key."));
  return voices;
}

/** ¿Qué proveedor de TTS está disponible? (elevenlabs > openai > ninguno) */
export function resolveTtsProvider(): TtsProvider | null {
  const keys = envKeysConStore(readKeys());
  if (keys.elevenlabs) return "elevenlabs";
  if (keys.openai) return "openai";
  return null;
}

/** ¿Hay key de Replicate (música)? */
export function hasReplicateKey(): boolean {
  return Boolean(envKeysConStore(readKeys()).replicate);
}

/** Sintetiza voz real. Devuelve un object URL con el mp3. */
export async function generateSpeech(
  req: TtsRequest,
  opts: { signal?: AbortSignal } = {}
): Promise<TtsResult> {
  const keys = envKeysConStore(readKeys());

  let res: Response;
  if (req.voice.provider === "elevenlabs") {
    if (!keys.elevenlabs) {
      throw new Error(ui("Falta la API key de ElevenLabs. Añádela en Settings o en el keys.env (ELEVENLABS_API_KEY)."));
    }
    res = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(req.voice.id)}?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "xi-api-key": keys.elevenlabs,
        },
        body: JSON.stringify({
          text: req.text,
          model_id: "eleven_multilingual_v2",
          voice_settings: { stability: 0.5, similarity_boost: 0.75 },
        }),
        signal: opts.signal,
      }
    );
  } else {
    if (!keys.openai) {
      throw new Error(
        ui("Falta la API key de OpenAI para sintetizar voz. Añádela en Settings o en el keys.env (OPENAI_API_KEY).")
      );
    }
    res = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${keys.openai}`,
      },
      body: JSON.stringify({
        model: "tts-1-hd",
        voice: req.voice.id,
        input: req.text,
        response_format: "mp3",
      }),
      signal: opts.signal,
    });
  }

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`${req.voice.provider} TTS ${res.status}: ${text || res.statusText}`);
  }
  const blob = await res.blob();
  if (blob.size === 0) throw new Error(ui("El proveedor devolvió audio vacío."));
  return {
    url: URL.createObjectURL(blob),
    provider: req.voice.provider,
    voiceId: req.voice.id,
  };
}

/* ------------------------------------------------------------------ */
/* Música — Replicate MusicGen                                         */
/* ------------------------------------------------------------------ */

const MUSICGEN_MODEL = "meta/musicgen";

export interface MusicRequest {
  prompt: string;
  /** Segundos de audio. MusicGen admite hasta 30s. */
  durationSec?: number;
}

export interface MusicResult {
  predictionId: string;
  status: "starting" | "processing" | "succeeded" | "failed";
  audioUrl?: string;
  error?: string;
}

function requireReplicateKey(): string {
  const keys = envKeysConStore(readKeys());
  if (!keys.replicate) {
    throw new Error(ui("Falta la API key de Replicate. Añádela en Settings o en el keys.env (REPLICATE_API_KEY)."));
  }
  return keys.replicate;
}

/** Lanza una generación de música en Replicate. Devuelve el predictionId. */
export async function startMusicGeneration(
  req: MusicRequest,
  opts: { signal?: AbortSignal } = {}
): Promise<{ predictionId: string }> {
  const apiKey = requireReplicateKey();
  const duration = Math.min(30, Math.max(1, Math.round(req.durationSec ?? 10)));

  const res = await fetch(`https://api.replicate.com/v1/models/${MUSICGEN_MODEL}/predictions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      input: {
        prompt: req.prompt,
        duration,
        model_version: "stereo-large",
        output_format: "mp3",
      },
    }),
    signal: opts.signal,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Replicate API ${res.status}: ${text || res.statusText}`);
  }
  const data = await res.json();
  if (!data?.id) throw new Error(ui("Replicate no devolvió un ID de predicción."));
  return { predictionId: data.id };
}

/** Consulta el estado de una predicción de música. */
export async function pollMusicStatus(
  predictionId: string,
  opts: { signal?: AbortSignal } = {}
): Promise<MusicResult> {
  const apiKey = requireReplicateKey();
  const res = await fetch(`https://api.replicate.com/v1/predictions/${predictionId}`, {
    headers: { Authorization: `Bearer ${apiKey}` },
    signal: opts.signal,
  });
  if (!res.ok) {
    throw new Error(`Replicate poll ${res.status}: ${res.statusText}`);
  }
  const data = await res.json();
  const status = data?.status ?? "processing";

  let audioUrl: string | undefined;
  if (status === "succeeded") {
    if (typeof data?.output === "string") {
      audioUrl = data.output;
    } else if (Array.isArray(data?.output) && data.output.length > 0) {
      audioUrl = data.output[0];
    }
    if (!audioUrl) throw new Error(ui("La predicción terminó sin audio."));
  }

  return { predictionId, status, audioUrl, error: data?.error };
}

/** Poll automático cada 3s hasta terminar (máx 10 min — MusicGen es lento). */
export async function pollMusicUntilDone(
  predictionId: string,
  onProgress: (r: MusicResult) => void,
  signal?: AbortSignal
): Promise<MusicResult> {
  const maxAttempts = 200;
  for (let i = 0; i < maxAttempts; i++) {
    if (signal?.aborted) throw new Error(ui("abortado"));
    const result = await pollMusicStatus(predictionId, { signal });
    onProgress(result);
    if (result.status === "succeeded" || result.status === "failed") return result;
    await new Promise((r) => setTimeout(r, 3000));
  }
  throw new Error(ui("Timeout: la generación tardó más de 10 minutos."));
}

/**
 * Descarga el audio del host de entrega de Replicate a un object URL local,
 * para poder reproducirlo y descargarlo sin depender del CDN remoto.
 */
export async function fetchAudioAsObjectUrl(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Descarga de audio ${res.status}: ${res.statusText}`);
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}
