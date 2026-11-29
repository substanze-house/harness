/**
 * Descriptor del motor local — el puente entre el auto-tuner y ai-client.
 *
 * El auto-tuner (`scripts/auto-tune.ts`) mide la VRAM libre, calcula cuántas
 * capas caben en GPU, arranca `llama-server` y escribe el resultado en
 * `descriptors/<id>.json`. Este módulo lee ese descriptor en runtime para que
 * `ai-client.ts` sepa en qué endpoint vive el motor (p.ej. `:8090`) sin que
 * nadie tenga que recablear puertos a mano.
 *
 * ANTES de este módulo: `ai-client` ignoraba la URL resuelta para locales y
 * escaneaba puertos fijos (8080/11434/1234). El auto-tuner levanta el motor en
 * 8090, que no estaba en la lista → el motor nunca se encontraba → la app caía
 * silenciosamente a modo demo. Este módulo es lo que rompe esa caída muda.
 *
 * Fallback honesto: si el descriptor falta o no tiene endpoint, devuelve
 * `null`. Quien llama decide qué hacer (típicamente, caer a discovery por
 * puerto, como antes). No se inventa ninguna URL aquí.
 */

// Import estático: Vite lo resuelve como módulo en build. Si el archivo no
// existe, el build falla — es justo, el descriptor es parte del repo.
// 2026-08-13: cambiado de phi4-mini (alucinaba) a deepseek-r1:7b (razonador,
// pasa el test de coherencia). El nombre del archivo sigue al `id` del modelo.
import engineDescriptor from "../../descriptors/deepseek-r1.json";

/**
 * Subconjunto del `ModelDescriptor` del auto-tuner. Solo los campos que el
 * frontend consume realmente. `launchArgs`/`gpuLayers` son cosa del sidecar
 * (pendiente #6, no construido); aquí no se usan.
 */
export interface EngineDescriptor {
  /** id limpio del modelo (sirve de alias en `llama-server --alias`). */
  id: string;
  /** Backend que lo sirve ("llama.cpp" hoy). */
  backend: string;
  /** Endpoint OpenAI-compatible, p.ej. `http://127.0.0.1:8090/v1`. */
  endpoint: string;
  /** Tamaño de contexto que el auto-tuner calculó para esta GPU (-c). */
  contextSize: number;
}

/**
 * Devuelve el endpoint del motor local leído del descriptor, o `null` si no
 * hay descriptor válido. NUNCA lanza: un descriptor roto no debe tumbar la
 * app, solo degradar a discovery por puerto (el comportamiento de antes).
 */
export function getEngineEndpoint(): string | null {
  const d = engineDescriptor as { endpoint?: unknown };
  const endpoint = typeof d?.endpoint === "string" ? d.endpoint.trim() : "";
  return endpoint.length > 0 ? endpoint : null;
}

/**
 * Devuelve el descriptor completo del motor, o `null` si falta. Útil para
 * mostrar info en UI (contexto, backend) sin duplicar la lectura.
 */
export function getEngineDescriptor(): EngineDescriptor | null {
  const d = engineDescriptor as Partial<EngineDescriptor> & { endpoint?: unknown };
  const endpoint = getEngineEndpoint();
  if (!endpoint) return null;
  return {
    id: typeof d.id === "string" ? d.id : "engine",
    backend: typeof d.backend === "string" ? d.backend : "llama.cpp",
    endpoint,
    contextSize: typeof d.contextSize === "number" ? d.contextSize : 0,
  };
}

/**
 * El alias que `llama-server --alias` sirve. Hoy coincide con `descriptor.id`
 * (sin sufijo `:latest`). El catálogo debe usar este mismo valor como
 * `modelId` del provider `engine` para que las llamadas cuadren con el server.
 */
export function getEngineModelAlias(): string | null {
  const d = getEngineDescriptor();
  return d ? d.id : null;
}
