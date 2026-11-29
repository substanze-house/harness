import { uiText as ui, uiFormat } from './ui-locale';
/**
 * Speech to Text — Depadua House
 *
 * Dictado real del chat: MediaRecorder captura el micro → OpenAI Whisper
 * (/v1/audio/transcriptions, model whisper-1) → texto en el input.
 * Sin key de OpenAI el botón se desactiva con explicación — sin fingir.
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

/** ¿Hay key de OpenAI para Whisper? */
export function dictationAvailable(): boolean {
  return Boolean(envKeysConStore(readKeys()).openai);
}

/** Graba del micrófono hasta stop(). Envoltura fina de MediaRecorder. */
export class DictationRecorder {
  private media: MediaStream | null = null;
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];

  async start(): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error(ui("Este entorno no permite acceso al micrófono."));
    }
    this.media = await navigator.mediaDevices.getUserMedia({ audio: true });
    this.chunks = [];
    this.recorder = new MediaRecorder(this.media);
    this.recorder.ondataavailable = (e) => {
      if (e.data.size > 0) this.chunks.push(e.data);
    };
    this.recorder.start();
  }

  /** Para la grabación, libera el micro y devuelve el audio capturado. */
  async stop(): Promise<Blob | null> {
    const rec = this.recorder;
    if (!rec || rec.state === "inactive") {
      this.release();
      return null;
    }
    return new Promise((resolve) => {
      rec.onstop = () => {
        const blob = new Blob(this.chunks, { type: rec.mimeType || "audio/webm" });
        this.release();
        resolve(blob.size > 0 ? blob : null);
      };
      rec.stop();
    });
  }

  private release(): void {
    this.media?.getTracks().forEach((t) => t.stop());
    this.media = null;
    this.recorder = null;
  }
}

/** Transcribe audio con Whisper. Devuelve el texto limpio. */
export async function transcribeBlob(
  blob: Blob,
  opts: { signal?: AbortSignal } = {}
): Promise<string> {
  const key = envKeysConStore(readKeys()).openai;
  if (!key) {
    throw new Error(ui("Falta la API key de OpenAI para el dictado. Añádela en Settings."));
  }

  const form = new FormData();
  form.append("file", blob, "dictation.webm");
  form.append("model", "whisper-1");
  // Sin language: Whisper auto-detecta (es/en/…).

  const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}` },
    body: form,
    signal: opts.signal,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Whisper ${res.status}: ${text.slice(0, 120) || res.statusText}`);
  }
  const data = await res.json();
  return String(data?.text ?? "").trim();
}
