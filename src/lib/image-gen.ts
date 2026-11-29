import { uiText as ui, uiFormat } from './ui-locale';
/**
 * Image Generation — Substance
 *
 * Generación real de imágenes vía OpenAI DALL-E 3. Si no hay key de OpenAI,
 * cae a un fallback que avisa (no simula con picsum — eso es deshonesto).
 *
 * DALL-E 3 soporta: 1024x1024 (square), 1792x1024 (wide), 1024x1792 (tall).
 */

import { envKeysConStore } from "./env-keys";

export interface ImageGenRequest {
  prompt: string;
  aspect?: "1:1" | "16:9" | "9:16";
  style?: string;
  n?: number;
}

export interface ImageGenResult {
  url: string;
  prompt: string;
  revisedPrompt?: string;
}

export interface ImageGenOptions {
  signal?: AbortSignal;
}

/**
 * Genera una imagen real con DALL-E 3.
 * Lanza error si no hay API key configurada.
 */
export async function generateImage(
  req: ImageGenRequest,
  opts: ImageGenOptions = {}
): Promise<ImageGenResult> {
  const keys = envKeysConStore(
    JSON.parse(localStorage.getItem("mavis-settings") ?? "{}")?.state?.apiKeys ?? {}
  );
  const apiKey = keys.openai;

  if (!apiKey) {
    throw new Error(
      ui("Falta la API key de OpenAI para generar imágenes. Añádela en Settings o en el keys.env (OPENAI_API_KEY).")
    );
  }

  // Mapear aspect ratio al tamaño de DALL-E 3.
  const size =
    req.aspect === "16:9" ? "1792x1024"
    : req.aspect === "9:16" ? "1024x1792"
    : "1024x1024";

  // Mapear estilo al parámetro style de DALL-E 3.
  const styleParam =
    req.style === "Photorealistic" || req.style === "Editorial" ? "natural"
    : "vivid";

  // Enriquecer el prompt con el estilo si no es photorealistic.
  const fullPrompt = enrichPrompt(req.prompt, req.style);

  const res = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "dall-e-3",
      prompt: fullPrompt,
      n: 1,
      size,
      style: styleParam,
      response_format: "url",
    }),
    signal: opts.signal,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`OpenAI Images API ${res.status}: ${text || res.statusText}`);
  }

  const data = await res.json();
  const img = data?.data?.[0];
  if (!img?.url) {
    throw new Error(ui("La API no devolvió una imagen."));
  }

  return {
    url: img.url,
    prompt: req.prompt,
    revisedPrompt: img.revised_prompt,
  };
}

/** Enriquece el prompt con el estilo elegido para guiar a DALL-E. */
function enrichPrompt(prompt: string, style?: string): string {
  if (!style || style === "Photorealistic") return prompt;
  const styleMap: Record<string, string> = {
    Editorial: "editorial photography style, magazine quality",
    Illustration: "digital illustration, clean lines, vibrant colors",
    "3D Render": "3D render, octane, cinematic lighting, high detail",
    Anime: "anime style, cel shaded, studio quality",
    "Oil Paint": "oil painting, textured brushstrokes, fine art",
  };
  const suffix = styleMap[style];
  return suffix ? `${prompt}, ${suffix}` : prompt;
}
