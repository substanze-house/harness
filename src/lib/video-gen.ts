import { uiText as ui, uiFormat } from './ui-locale';
/**
 * Video Generation — Substance
 *
 * Generación real de video vía Replicate. Modelos disponibles:
 *  - Runway Gen-3 (text-to-video, calidad cinematográfica)
 *  - Pika (text-to-video, estilizado)
 *  - Luma Dream Machine (text-to-video, fluido)
 *
 * Flujo async: POST crea la predicción → poll cada 3s → video listo.
 * El usuario puede seguir usando la app mientras se genera.
 */

import { envKeysConStore } from "./env-keys";
import type { ApiKeys } from "@/stores/settings";

export interface VideoGenRequest {
  prompt: string;
  model?: VideoModel;
  duration?: number; // segundos
  aspect?: "16:9" | "9:16" | "1:1";
}

export type VideoModel = "runway-gen3" | "pika" | "luma";

export interface VideoGenResult {
  predictionId: string;
  status: "starting" | "processing" | "succeeded" | "failed";
  videoUrl?: string;
  error?: string;
}

export interface VideoGenOptions {
  signal?: AbortSignal;
}

/** Modelos de Replicate con sus IDs y config. */
const MODEL_CONFIG: Record<VideoModel, {
  replicateId: string;
  defaultParams: Record<string, unknown>;
}> = {
  "runway-gen3": {
    replicateId: "runwayml/gen3-alpha",
    defaultParams: { duration: 5 },
  },
  pika: {
    replicateId: "pika/pika-v2",
    defaultParams: { duration: 5 },
  },
  luma: {
    replicateId: "luma/dream-machine",
    defaultParams: { duration: 5, loop: false },
  },
};

function getApiKey(): string {
  const stored = localStorage.getItem("mavis-settings");
  let keys: ApiKeys = {};
  if (stored) {
    try {
      keys = JSON.parse(stored)?.state?.apiKeys ?? {};
    } catch {}
  }
  const allKeys = envKeysConStore(keys);
  return allKeys.replicate ?? "";
}

/**
 * Lanza una generación de video en Replicate.
 * Devuelve el predictionId para hacer poll del estado.
 */
export async function startVideoGeneration(
  req: VideoGenRequest,
  opts: VideoGenOptions = {}
): Promise<{ predictionId: string }> {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error(
      ui("Falta la API key de Replicate. Añádela en Settings o en el keys.env (REPLICATE_API_KEY).")
    );
  }

  const model = req.model ?? "runway-gen3";
  const config = MODEL_CONFIG[model];
  const durationSec = req.duration ?? 5;

  // Mapear aspect ratio al parámetro del modelo.
  const aspectParam = req.aspect === "9:16" ? "9:16" : req.aspect === "1:1" ? "1:1" : "16:9";

  const input: Record<string, unknown> = {
    prompt: req.prompt,
    ...config.defaultParams,
    duration: durationSec,
  };

  // Runway usa aspect_ratio, otros pueden variar.
  if (model === "runway-gen3") {
    input.aspect_ratio = aspectParam;
  }

  // Endpoint documentado para modelos oficiales: /v1/models/{owner}/{name}/predictions
  const res = await fetch(`https://api.replicate.com/v1/models/${config.replicateId}/predictions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ input }),
    signal: opts.signal,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Replicate API ${res.status}: ${text || res.statusText}`);
  }

  const data = await res.json();
  if (!data?.id) {
    throw new Error(ui("Replicate no devolvió un ID de predicción."));
  }

  return { predictionId: data.id };
}

/**
 * Consulta el estado de una predicción.
 * Llamar cada 3s hasta que status sea "succeeded" o "failed".
 */
export async function pollVideoStatus(
  predictionId: string,
  opts: VideoGenOptions = {}
): Promise<VideoGenResult> {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error(ui("Falta la API key de Replicate."));
  }

  const res = await fetch(`https://api.replicate.com/v1/predictions/${predictionId}`, {
    headers: { Authorization: `Bearer ${apiKey}` },
    signal: opts.signal,
  });

  if (!res.ok) {
    throw new Error(`Replicate poll ${res.status}: ${res.statusText}`);
  }

  const data = await res.json();
  const status = data?.status ?? "processing";

  // El output puede ser un string (URL) o un array.
  let videoUrl: string | undefined;
  if (status === "succeeded") {
    if (typeof data?.output === "string") {
      videoUrl = data.output;
    } else if (Array.isArray(data?.output) && data.output.length > 0) {
      videoUrl = data.output[0];
    }
  }

  return {
    predictionId,
    status,
    videoUrl,
    error: data?.error,
  };
}

/**
 * Helper: hace poll automático cada 3s hasta terminar o timeout (5 min).
 * Llama onProgress con cada estado.
 */
export async function pollUntilDone(
  predictionId: string,
  onProgress: (status: VideoGenResult) => void,
  signal?: AbortSignal
): Promise<VideoGenResult> {
  const maxAttempts = 100; // 5 min a 3s por intento
  for (let i = 0; i < maxAttempts; i++) {
    if (signal?.aborted) throw new Error(ui("abortado"));
    const result = await pollVideoStatus(predictionId, { signal });
    onProgress(result);
    if (result.status === "succeeded" || result.status === "failed") {
      return result;
    }
    await new Promise((r) => setTimeout(r, 3000));
  }
  throw new Error(ui("Timeout: la generación tardó más de 5 minutos."));
}

/** Lista de modelos disponibles para la UI. */
export const VIDEO_MODELS: { id: VideoModel; label: string; desc: string }[] = [
  { id: "runway-gen3", label: "Runway Gen-3", desc: "Cinematográfico · 5-10s" },
  { id: "pika", label: "Pika", desc: "Estilizado · 5s" },
  { id: "luma", label: "Luma Dream Machine", desc: "Fluido · 5s" },
];
