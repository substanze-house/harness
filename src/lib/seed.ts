import { ProviderRequestError } from './provider-error';
/**
 * SEED — Standard Endpoint for Every Device
 * ------------------------------------------
 * El primer código. Una sola pieza, cero dependencias, que integra IA
 * en dispositivos de cualquier tamaño sobre los cimientos que ya existen.
 *
 * Principios (las bases):
 *  1. El estándar es el enchufe: habla la API OpenAI-compatible (/v1),
 *     la lingua franca que ya implementan Ollama, LM Studio, MiniMax,
 *     y prácticamente todo el ecosistema. No inventamos protocolo.
 *  2. Descubrir antes que asumir: SEED pregunta al dispositivo qué IA
 *     tiene disponible (local primero) en vez de dar nada por hecho.
 *  3. Privado por defecto: la política "private" no sale nunca del
 *     dispositivo. La nube es consentimiento explícito, no fallback mudo.
 *  4. Contratos verificables: completeJSON() promete una forma exacta,
 *     la valida, y si el modelo falla, le devuelve el error para que
 *     se repare. La incertidumbre se gestiona, no se ignora.
 *  5. Cualquier tamaño: corre donde corra `fetch` — navegador, móvil,
 *     Tauri, Node, una Raspberry. El perfil del dispositivo decide qué
 *     cerebro le cabe.
 *  6. Probado o no existe: seed.test.ts es parte de la semilla.
 *
 * Uso mínimo:
 *   const seed = await Seed.auto();                       // descubre y elige
 *   const r = await seed.complete({ messages: [...] });   // streaming incluido
 *
 * (c) 2026 Antonio Jose De Padua Perez. Condiciones de revisión en LICENSE.
 */

/* ================================================================== */
/* Tipos — los contratos                                              */
/* ================================================================== */

export type Role = "system" | "user" | "assistant";

/** Parte multimodal para mensajes con imágenes (formato vision de OpenAI). */
export interface ContentPart {
  type: "text" | "image_url";
  text?: string;
  /** dataURL (data:image/png;base64,…) o URL https. */
  image_url?: { url: string };
}

export interface Message {
  role: Role;
  /**
   * Texto plano, o partes multimodales cuando el mensaje lleva imágenes.
   * El body del request serializa esto VERBATIM — los endpoints
   * OpenAI-compatible lo aceptan tal cual; Anthropic se convierte aparte.
   */
  content: string | ContentPart[];
}

/** Un proveedor de inferencia: algo que habla /v1/chat/completions. */
export interface Provider {
  id: string;
  baseUrl: string; // termina en /v1
  kind: "local" | "remote";
  apiKey?: string;
  /** Latencia del sondeo en ms (solo locales). */
  latencyMs?: number;
  /** Modelos instalados/disponibles, si el proveedor los lista. */
  models?: string[];
  /** Modelo por defecto para proveedores remotos (la nube no se sondea). */
  defaultModel?: string;
}

export type DeviceSize = "tiny" | "small" | "medium" | "large" | "unknown";

export interface DeviceProfile {
  size: DeviceSize;
  memGB?: number;
  cores?: number;
}

/**
 * Política de enrutado:
 *  - "private": solo local. Si no hay IA local, error. Nada sale del dispositivo.
 *  - "fast":    el proveedor con menor latencia medida.
 *  - "any":     local si existe; nube si no. El equilibrio por defecto.
 */
export type Policy = "private" | "fast" | "any";

export interface CompleteOptions {
  messages: Message[];
  /** Si se omite, SEED elige según el dispositivo y los modelos instalados. */
  model?: string;
  temperature?: number;
  maxTokens?: number;
  reasoning?: { effort: string };
  reasoningEffort?: string;
  signal?: AbortSignal;
  /**
   * Contrato honesto de streaming: recibes el trozo nuevo Y el acumulado.
   * (delta, full) — sin ambigüedad sobre qué llega.
   */
  onToken?: (delta: string, full: string) => void;
  /** Reintentos ante fallo de red / 429 / 5xx, solo si aún no llegó ningún token. */
  retries?: number;
}

export interface Completion {
  content: string;
  model: string;
  provider: string;
  ms: number;
}

/** Eventos internos observables — la cadena de montaje se deja mirar. */
export type SeedEvent =
  | { type: "provider"; id: string; baseUrl: string; kind: "local" | "remote" }
  | { type: "model"; model: string; reason: "explicit" | "profile" | "first" | "default" }
  | { type: "retry"; attempt: number; error: string }
  | { type: "repair"; attempt: number; problems: string[] }
  | { type: "embed"; count: number; model: string }
  | { type: "done"; ms: number; chars: number };

/* ================================================================== */
/* Perfil del dispositivo — qué cerebro le cabe                        */
/* ================================================================== */

/** Clasifica el tamaño a partir de memoria (GB) y núcleos. Exportada para tests. */
export function sizeFromSpecs(memGB?: number, cores?: number): DeviceSize {
  if (memGB == null && cores == null) return "unknown";
  const m = memGB ?? 4;
  const c = cores ?? 4;
  if (m <= 2 || c <= 2) return "tiny";
  if (m <= 6) return "small";
  if (m <= 16) return "medium";
  return "large";
}

/**
 * Modelo local orientativo por tamaño de dispositivo.
 * Es una tabla editable, no una ley: cámbiala cuando salgan modelos mejores.
 */
export const MODEL_FOR_SIZE: Record<DeviceSize, string> = {
  tiny: "llama3.2:1b",
  small: "llama3.2:3b",
  medium: "llama3.1:8b",
  large: "qwen2.5-coder:32b",
  unknown: "llama3.2:3b",
};

/**
 * Mide el dispositivo donde SEED está corriendo.
 * Navegador: navigator.deviceMemory + hardwareConcurrency.
 * Node: os.totalmem + os.cpus (import dinámico para no romper bundlers).
 */
export async function deviceProfile(): Promise<DeviceProfile> {
  // Vía globalThis para compilar limpio en cualquier entorno (sin tipos DOM/Node).
  const g: any = globalThis;
  if (g.navigator?.hardwareConcurrency) {
    const memGB: number | undefined = g.navigator.deviceMemory;
    const cores: number = g.navigator.hardwareConcurrency;
    return { size: sizeFromSpecs(memGB, cores), memGB, cores };
  }
  if (g.process?.versions?.node) {
    try {
      // Especificador compuesto: evita que bundlers de navegador intenten
      // resolver "node:os" en compilación (solo se ejecuta en Node).
      const os: any = await import(/* @vite-ignore */ "node:" + "os");
      const memGB = Math.round(os.totalmem() / 1024 ** 3);
      const cores = os.cpus().length || undefined;
      return { size: sizeFromSpecs(memGB, cores), memGB, cores };
    } catch {
      /* sin os: caemos al desconocido */
    }
  }
  return { size: "unknown" };
}

/* ================================================================== */
/* Descubrimiento — preguntar al dispositivo qué IA tiene              */
/* ================================================================== */

/** Runtimes locales conocidos que exponen la API estándar. Lista viva. */
export const KNOWN_LOCAL: Array<{ id: string; baseUrl: string }> = [
  { id: "depadua-engine", baseUrl: "http://localhost:8080/v1" }, // motor propio (llama.cpp), sin Ollama
  { id: "ollama", baseUrl: "http://localhost:11434/v1" },
  { id: "lmstudio", baseUrl: "http://localhost:1234/v1" },
];

export interface DiscoverOptions {
  /** Nube opcional (consentimiento explícito): endpoint + clave. */
  cloud?: { baseUrl: string; apiKey: string; id?: string; defaultModel?: string };
  /** Endpoints locales extra (otro puerto, un servidor en tu LAN...). */
  extraLocal?: Array<{ id: string; baseUrl: string }>;
  /** Timeout por sondeo, ms. */
  timeoutMs?: number;
  /** Inyectable para tests — el contrato también aplica al propio SEED. */
  fetchImpl?: typeof fetch;
}

function timeoutSignal(ms: number): AbortSignal {
  const anySignal: any = typeof AbortSignal !== "undefined" ? AbortSignal : undefined;
  if (anySignal?.timeout) return anySignal.timeout(ms);
  const c = new AbortController();
  setTimeout(() => c.abort(), ms);
  return c.signal;
}

const now = (): number =>
  typeof performance !== "undefined" ? performance.now() : Date.now();

/**
 * Sondea los runtimes locales conocidos (GET /v1/models) y añade la nube
 * si hay clave. Devuelve proveedores ordenados: local primero, rápido primero.
 * Un dispositivo sin nada devuelve [] — eso también es una respuesta.
 */
export async function discover(opts: DiscoverOptions = {}): Promise<Provider[]> {
  const f = opts.fetchImpl ?? fetch;
  const timeout = opts.timeoutMs ?? 1200;
  const candidates = [...KNOWN_LOCAL, ...(opts.extraLocal ?? [])];
  const found: Provider[] = [];

  await Promise.all(
    candidates.map(async (c) => {
      const t0 = now();
      try {
        const r = await f(`${c.baseUrl}/models`, { signal: timeoutSignal(timeout) });
        if (!r.ok) return;
        const data: any = await r.json().catch(() => null);
        const models: string[] = (data?.data ?? [])
          .map((m: any) => m?.id)
          .filter((x: any) => typeof x === "string");
        found.push({
          id: c.id,
          baseUrl: c.baseUrl,
          kind: "local",
          latencyMs: Math.round(now() - t0),
          models,
        });
      } catch {
        /* apagado o inalcanzable: silencio, no error */
      }
    })
  );

  if (opts.cloud?.apiKey) {
    found.push({
      id: opts.cloud.id ?? "cloud",
      baseUrl: opts.cloud.baseUrl,
      kind: "remote",
      apiKey: opts.cloud.apiKey,
      defaultModel: opts.cloud.defaultModel,
    });
  }

  return found.sort((a, b) =>
    a.kind === b.kind
      ? (a.latencyMs ?? Number.MAX_SAFE_INTEGER) - (b.latencyMs ?? Number.MAX_SAFE_INTEGER)
      : a.kind === "local"
        ? -1
        : 1
  );
}

/** Aplica la política sobre los proveedores descubiertos. */
export function pick(providers: Provider[], policy: Policy = "any"): Provider | null {
  if (!providers.length) return null;
  const locals = providers.filter((p) => p.kind === "local");
  if (policy === "private") return locals[0] ?? null;
  if (policy === "fast") {
    return [...providers].sort(
      (a, b) =>
        (a.latencyMs ?? Number.MAX_SAFE_INTEGER) - (b.latencyMs ?? Number.MAX_SAFE_INTEGER)
    )[0];
  }
  return locals[0] ?? providers[0];
}

/* ================================================================== */
/* Esquemas — el contrato con el modelo                                */
/* ================================================================== */

/** Subconjunto mínimo de JSON Schema: suficiente para prometer una forma. */
export type Schema =
  | { type: "string"; enum?: string[] }
  | { type: "number" }
  | { type: "boolean" }
  | { type: "array"; items: Schema; minItems?: number }
  | {
      type: "object";
      properties: Record<string, Schema>;
      required?: string[];
    };

/** Valida un valor contra un Schema. Devuelve la lista de problemas ([] = válido). */
export function validate(value: unknown, schema: Schema, path = "$"): string[] {
  const problems: string[] = [];
  const t = schema.type;

  if (t === "string") {
    if (typeof value !== "string") problems.push(`${path}: se esperaba string`);
    else if (schema.enum && !schema.enum.includes(value))
      problems.push(`${path}: "${value}" no está en [${schema.enum.join(", ")}]`);
    return problems;
  }
  if (t === "number") {
    if (typeof value !== "number" || Number.isNaN(value))
      problems.push(`${path}: se esperaba number`);
    return problems;
  }
  if (t === "boolean") {
    if (typeof value !== "boolean") problems.push(`${path}: se esperaba boolean`);
    return problems;
  }
  if (t === "array") {
    if (!Array.isArray(value)) {
      problems.push(`${path}: se esperaba array`);
      return problems;
    }
    if (schema.minItems != null && value.length < schema.minItems)
      problems.push(`${path}: mínimo ${schema.minItems} elementos, hay ${value.length}`);
    value.forEach((v, i) => problems.push(...validate(v, schema.items, `${path}[${i}]`)));
    return problems;
  }
  // object
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    problems.push(`${path}: se esperaba object`);
    return problems;
  }
  const obj = value as Record<string, unknown>;
  for (const key of schema.required ?? []) {
    if (!(key in obj)) problems.push(`${path}.${key}: falta (required)`);
  }
  for (const [key, sub] of Object.entries(schema.properties)) {
    if (key in obj) problems.push(...validate(obj[key], sub, `${path}.${key}`));
  }
  return problems;
}

/**
 * Extrae el primer JSON plausible de una respuesta de modelo:
 * tolera vallas ```json, prosa alrededor, y espacios.
 */
export function extractJSON(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidates: string[] = [];
  if (fenced) candidates.push(fenced[1]);
  candidates.push(text);
  const first = text.search(/[{[]/);
  if (first >= 0) {
    const lastBrace = Math.max(text.lastIndexOf("}"), text.lastIndexOf("]"));
    if (lastBrace > first) candidates.push(text.slice(first, lastBrace + 1));
  }
  for (const c of candidates) {
    try {
      return JSON.parse(c.trim());
    } catch {
      /* siguiente candidato */
    }
  }
  throw new Error("seed: la respuesta no contiene JSON parseable");
}

/* ================================================================== */
/* Seed — el cliente                                                   */
/* ================================================================== */

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface SeedOptions {
  fetchImpl?: typeof fetch;
  onEvent?: (e: SeedEvent) => void;
  /** Espera base entre reintentos (ms). Exportado a opciones para tests. */
  retryBaseMs?: number;
}

export class Seed {
  constructor(
    private provider: Provider,
    private opts: SeedOptions = {},
    private profile?: DeviceProfile
  ) {}

  /**
   * La puerta de entrada: descubre qué hay en este dispositivo, mide su
   * tamaño, aplica la política y devuelve un cliente listo.
   */
  static async auto(
    options: DiscoverOptions & { policy?: Policy } & SeedOptions = {}
  ): Promise<Seed> {
    const [providers, profile] = await Promise.all([discover(options), deviceProfile()]);
    const provider = pick(providers, options.policy ?? "any");
    if (!provider) {
      throw new Error(
        options.policy === "private"
          ? "seed: la política 'private' exige IA local y este dispositivo no tiene ninguna encendida (¿ollama serve?)"
          : "seed: ningún proveedor de IA disponible (ni local ni nube configurada)"
      );
    }
    const seed = new Seed(provider, options, profile);
    options.onEvent?.({
      type: "provider",
      id: provider.id,
      baseUrl: provider.baseUrl,
      kind: provider.kind,
    });
    return seed;
  }

  get providerInfo(): Provider {
    return this.provider;
  }

  get deviceInfo(): DeviceProfile | undefined {
    return this.profile;
  }

  /** Elige modelo: explícito > adecuado al tamaño > primero instalado > defecto del proveedor. */
  resolveModel(explicit?: string): string {
    const emit = (model: string, reason: "explicit" | "profile" | "first" | "default") => {
      this.opts.onEvent?.({ type: "model", model, reason });
      return model;
    };
    if (explicit) return emit(explicit, "explicit");
    const suggested = MODEL_FOR_SIZE[this.profile?.size ?? "unknown"];
    if (this.provider.models?.length) {
      const hit = this.provider.models.find((m) => m.startsWith(suggested.split(":")[0]));
      if (hit) return emit(hit, "profile");
      return emit(this.provider.models[0], "first");
    }
    if (this.provider.defaultModel) return emit(this.provider.defaultModel, "default");
    throw new Error(
      `seed: el proveedor "${this.provider.id}" no lista modelos ni tiene defaultModel — indica \`model\` explícitamente`
    );
  }

  /**
   * Chat completion con streaming SSE contra cualquier endpoint /v1.
   * Reintenta ante fallo transitorio SOLO si aún no se emitió ningún token
   * (reintentar a mitad de stream duplicaría texto: el contrato lo prohíbe).
   */
  async complete(o: CompleteOptions): Promise<Completion> {
    const f = this.opts.fetchImpl ?? fetch;
    const model = this.resolveModel(o.model);
    const retries = o.retries ?? 1;
    const baseMs = this.opts.retryBaseMs ?? 300;
    const t0 = now();

    let lastError: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      let emitted = false;
      try {
        const res = await f(`${this.provider.baseUrl}/chat/completions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(this.provider.apiKey
              ? { Authorization: `Bearer ${this.provider.apiKey}` }
              : {}),
          },
          body: JSON.stringify({
            model,
            messages: o.messages,
            temperature: o.temperature ?? 0.7,
            max_tokens: o.maxTokens ?? 2048,
            ...(o.reasoning ? {reasoning:o.reasoning} : {}),
            ...(o.reasoningEffort ? {reasoning_effort:o.reasoningEffort} : {}),
            stream: true,
          }),
          signal: o.signal,
        });

        if (!res.ok) {
          const text = await res.text().catch(() => "");
          const retriable = res.status === 429 || res.status >= 500;
          const err = new ProviderRequestError(res.status);
          if (retriable && attempt < retries) {
            lastError = err;
            this.opts.onEvent?.({ type: "retry", attempt: attempt + 1, error: String(err) });
            await sleep(baseMs * (attempt + 1));
            continue;
          }
          throw err;
        }
        if (!res.body) throw new Error("seed: respuesta sin cuerpo");

        const reader = (res.body as ReadableStream<Uint8Array>).getReader();
        const decoder = new TextDecoder();
        let full = "";
        let buffer = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (o.signal?.aborted) {
            await reader.cancel().catch(() => {});
            break;
          }
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? ""; // la línea incompleta espera al siguiente trozo
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith("data:")) continue;
            const data = trimmed.slice(5).trim();
            if (data === "[DONE]") continue;
            let json: any;
            try { json = JSON.parse(data); } catch { continue; }
            if (json.error) throw new ProviderRequestError(Number(json.error.code) || 502);
            const delta: string = json.choices?.[0]?.delta?.content ?? '';
            if (delta) {
              emitted = true;
              full += delta;
              o.onToken?.(delta, full);
            }
          }
        }

        const ms = Math.round(now() - t0);
        this.opts.onEvent?.({ type: "done", ms, chars: full.length });
        return { content: full, model, provider: this.provider.id, ms };
      } catch (err) {
        if (emitted || attempt >= retries || o.signal?.aborted || (err instanceof ProviderRequestError && err.status !== 429 && err.status < 500)) throw err;
        lastError = err;
        this.opts.onEvent?.({ type: "retry", attempt: attempt + 1, error: String(err) });
        await sleep(baseMs * (attempt + 1));
      }
    }
    throw lastError instanceof Error ? lastError : new Error(String(lastError));
  }

  /**
   * El contrato verificable: pide una respuesta con forma exacta.
   * Si el JSON no cumple el esquema, devuelve los errores al modelo
   * para que se repare (hasta maxRepairs veces). O cumple, o excepción.
   */
  async completeJSON<T = unknown>(
    o: Omit<CompleteOptions, "onToken"> & { schema: Schema; maxRepairs?: number }
  ): Promise<T> {
    const maxRepairs = o.maxRepairs ?? 2;
    const contract: Message = {
      role: "system",
      content:
        `Responde ÚNICAMENTE con JSON válido (sin prosa, sin vallas de código) ` +
        `que cumpla exactamente este esquema:\n${JSON.stringify(o.schema)}`,
    };
    let messages: Message[] = [contract, ...o.messages];

    for (let attempt = 0; ; attempt++) {
      const r = await this.complete({ ...o, messages });
      let problems: string[];
      let parsed: unknown;
      try {
        parsed = extractJSON(r.content);
        problems = validate(parsed, o.schema);
      } catch (e) {
        problems = [String(e instanceof Error ? e.message : e)];
      }
      if (!problems.length) return parsed as T;
      if (attempt >= maxRepairs) {
        throw new Error(
          `seed: el modelo no cumplió el contrato tras ${attempt + 1} intentos: ${problems.join("; ")}`
        );
      }
      this.opts.onEvent?.({ type: "repair", attempt: attempt + 1, problems });
      messages = [
        ...messages,
        { role: "assistant", content: r.content },
        {
          role: "user",
          content:
            `Tu respuesta no cumple el contrato. Problemas:\n- ${problems.join("\n- ")}\n` +
            `Devuelve SOLO el JSON corregido.`,
        },
      ];
    }
  }

  /** Elige el modelo de embeddings: explícito > uno instalado que "embed" > error con pista. */
  resolveEmbedModel(explicit?: string): string {
    if (explicit) return explicit;
    const hit = this.provider.models?.find((m) => m.toLowerCase().includes("embed"));
    if (hit) return hit;
    throw new Error(
      `seed: el proveedor "${this.provider.id}" no tiene modelo de embeddings — ` +
        `instala uno (p. ej. \`ollama pull nomic-embed-text\`) o indícalo explícitamente`
    );
  }

  /**
   * Embeddings sobre el endpoint estándar /v1/embeddings.
   * Convierte textos en vectores — la pieza que da memoria al dispositivo (RAG).
   * Devuelve los vectores en el MISMO orden que los textos de entrada (contrato).
   */
  async embed(texts: string[], model?: string): Promise<number[][]> {
    if (!texts.length) return [];
    const f = this.opts.fetchImpl ?? fetch;
    const m = this.resolveEmbedModel(model);
    const res = await f(`${this.provider.baseUrl}/embeddings`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(this.provider.apiKey ? { Authorization: `Bearer ${this.provider.apiKey}` } : {}),
      },
      body: JSON.stringify({ model: m, input: texts }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`seed: embeddings API ${res.status}: ${text || res.statusText}`);
    }
    const data: any = await res.json();
    const rows: any[] = (data?.data ?? []).slice();
    rows.sort((a, b) => (a?.index ?? 0) - (b?.index ?? 0));
    const out: number[][] = rows.map((r) => r?.embedding).filter(Array.isArray);
    if (out.length !== texts.length) {
      throw new Error(
        `seed: embeddings incompletos — se pidieron ${texts.length}, llegaron ${out.length}`
      );
    }
    this.opts.onEvent?.({ type: "embed", count: texts.length, model: m });
    return out;
  }
}

export const SEED_VERSION = "0.2.0";
