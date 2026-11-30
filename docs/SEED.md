# SEED — Standard Endpoint for Every Device

> El primer código. Una pieza mínima, de cero dependencias, para integrar IA
> en dispositivos de cualquier tamaño — sobre los cimientos que ya existen.

`src/lib/seed.ts` (núcleo, v0.2.0) · `src/lib/seed-project.ts` (proyectos, v0.1.0)
· tests en `tests/` · condiciones de revisión en `LICENSE`

---

## Las bases

1. **El estándar es el enchufe.** SEED habla la API OpenAI-compatible (`/v1/chat/completions`,
   `/v1/embeddings`), la lingua franca que ya implementan Ollama, LM Studio, MiniMax y casi todo
   el ecosistema. No inventamos protocolo: nos apropiamos del que ganó. Lo nuevo, hecho de lo existente.

2. **Descubrir antes que asumir.** Al arrancar, SEED pregunta al dispositivo qué IA tiene:
   sondea los runtimes locales conocidos y mide su latencia. Un portátil con Ollama, un móvil
   con un runtime local, un servidor con GPU y una tablet sin nada reciben cada uno lo que son.

3. **Privado por defecto, nube por consentimiento.** La política `"private"` no sale jamás
   del dispositivo: si no hay IA local, error claro — nunca un fallback silencioso a la nube.
   La nube existe solo si tú le das clave.

4. **Contratos verificables.** `completeJSON()` promete una forma exacta: instruye al modelo,
   valida la respuesta contra un esquema y, si no cumple, le devuelve los errores para que se
   repare (N intentos). O cumple el contrato, o excepción. La incertidumbre se gestiona.

5. **Cualquier tamaño.** Corre donde corra `fetch`: navegador, móvil (WebView), Tauri, Node 18+,
   una Raspberry. `deviceProfile()` mide la máquina y sugiere el modelo que le cabe.

6. **Probado o no existe.** 26 tests, sin red ni modelos reales (fetch y embedder simulados):
   streaming SSE troceado, reintentos, descubrimiento, políticas, reparación JSON, embeddings,
   mapeo de proyectos, chunking, recall y persistencia.

## Uso

```ts
import { Seed } from "@/lib/seed";

// Descubre qué hay en este dispositivo y elige (local preferido):
const seed = await Seed.auto({
  policy: "any",                       // "private" | "fast" | "any"
  cloud: {                             // opcional — consentimiento explícito
    baseUrl: "https://api.MiniMax.com/v1",
    apiKey: tuClave,
    defaultModel: "MiniMax/M3",
  },
});

// Chat con streaming (contrato honesto: delta Y acumulado):
const r = await seed.complete({
  messages: [{ role: "user", content: "Preséntate en una línea" }],
  onToken: (delta, full) => pintar(full),
});

// El contrato verificable — pide una forma exacta, con auto-reparación:
const audit = await seed.completeJSON<{ title: string; score: number }>({
  messages: [{ role: "user", content: "Evalúa esta web..." }],
  schema: {
    type: "object",
    required: ["title", "score"],
    properties: { title: { type: "string" }, score: { type: "number" } },
  },
});

// Embeddings (la puerta de la memoria — requiere p. ej. `ollama pull nomic-embed-text`):
const [vec] = await seed.embed(["texto a vectorizar"]);
```

Observabilidad (la cadena de montaje se deja mirar):

```ts
const seed = await Seed.auto({ onEvent: (e) => console.log("[seed]", e) });
// {type:"provider"...} {type:"model"...} {type:"retry"...} {type:"repair"...} {type:"embed"...} {type:"done"...}
```

## Compartir carpetas — que entienda los proyectos

`seed-project.ts` es la estación de comprensión: le das una carpeta y la IA sabe dónde está.
Funciona sobre un contrato mínimo (`FileSource`: listar y leer) que cada entorno implementa
a su manera — por eso el mismo módulo sirve en Tauri, Node o un navegador.

**Paso 1 — Mapear (gratis, sin gastar un token):**

```ts
import { mapProject, projectCard } from "@/lib/seed-project";

const map = await mapProject(source);       // árbol, stack, lenguajes, archivos clave
const card = projectCard(map);              // tarjeta de texto compacta
// → inyecta `card` en el system prompt: la IA conoce el proyecto antes de la primera pregunta
```

**Paso 2 — Memorizar (RAG, embeddings locales):**

```ts
import { ProjectMemory } from "@/lib/seed-project";

const memory = new ProjectMemory(seed);              // Seed cumple el contrato Embedder
await memory.index(source, { onProgress: (d, t) => console.log(`${d}/${t}`) });

const hits = await memory.recall("¿dónde se calcula la factura?", 5);
const contexto = ProjectMemory.contextBlock(hits);   // bloque listo para el prompt

// Persistencia: guarda memory.toJSON() donde quieras y revive con ProjectMemory.fromJSON()
```

**Adaptadores.** Para Node/scripts ya viene `nodeFileSource(root)` incluido (y probado).
Para Tauri, el esqueleto es este (orientativo — ajusta a tu versión del plugin-fs):

```ts
import { readDir, readTextFile } from "@tauri-apps/plugin-fs";
import type { FileSource, FileEntry } from "@/lib/seed-project";

async function tauriFileSource(root: string): Promise<FileSource> {
  const list = async (): Promise<FileEntry[]> => {
    const out: FileEntry[] = [];
    const walk = async (dir: string, rel: string) => {
      for (const e of await readDir(dir)) {
        const relPath = rel ? `${rel}/${e.name}` : e.name;
        if (e.isDirectory) await walk(`${dir}/${e.name}`, relPath);
        else out.push({ path: relPath });
      }
    };
    await walk(root, "");
    return out;
  };
  return { list, read: (p) => readTextFile(`${root}/${p}`) };
}
// La carpeta se elige con plugin-dialog: open({ directory: true })
```

El filtrado de ruido (node_modules, .git, locks, minificados, binarios) ya lo hace SEED:
la teoría general de la basura también distingue el residuo fértil del que no lo es.

## Tamaño del dispositivo → modelo sugerido

| Tamaño | RAM aprox. | Modelo local orientativo |
|---|---|---|
| tiny | ≤ 2 GB | `llama3.2:1b` |
| small | ≤ 6 GB | `llama3.2:3b` |
| medium | ≤ 16 GB | `llama3.1:8b` |
| large | > 16 GB | `qwen2.5-coder:32b` |

La tabla vive en `MODEL_FOR_SIZE` — edítala cuando salgan modelos mejores.

## Tests

```bash
npx tsx --test tests/seed.test.ts tests/seed-project.test.ts
```

(`tsx` ya está en las devDependencies de mavis-desktop. Sugerido en package.json:
`"test": "tsx --test tests/seed.test.ts tests/seed-project.test.ts"`.)

## Integración en mavis-desktop

SEED convive con `ai-client.ts` sin tocarlo. La migración natural: `ai-client.ts` conserva su
API pública (`complete`, demo mode, configuración desde Settings) y delega el transporte en SEED.
El Website Builder gana `completeJSON` (archivos generados como JSON validado, no texto suelto)
y, con `seed-project`, el botón "Compartir carpeta": elegir un directorio con plugin-dialog,
mapearlo, indexarlo, y que cada mensaje del chat lleve `projectCard` + `contextBlock` dentro.

## Límites honestos

- No entrena ni afina modelos: integra inferencia. El fine-tuning es otra estación.
- No toca NPUs directamente: llega a ellas a través de los runtimes locales que exponen `/v1`.
  Cuando los móviles expongan el suyo, SEED ya sabrá hablarle — ese es el sentido del estándar.
- La memoria RAG vive en RAM y se serializa a JSON; para proyectos enormes (decenas de miles de
  fragmentos) la estación siguiente es un índice en disco.
- Requiere un entorno con `fetch` (navegador, Node 18+, Tauri, Deno, Bun) y, para compilar
  con TypeScript, `lib: ["dom"]` o `@types/node` (mavis-desktop ya cumple ambas).

## Roadmap corto

1. ~~`embed()` sobre `/v1/embeddings`~~ ✔ (v0.2.0)
2. ~~Compartir carpetas: mapa + memoria RAG del proyecto~~ ✔ (seed-project v0.1.0)
3. Streaming de tool-calls (el modelo pide ejecutar herramientas del dispositivo).
4. Presupuestos: tokens/coste/latencia como límites de primera clase por petición.
5. Índice RAG persistente en disco para proyectos grandes.

---

*Hecho de residuo recombinado, como todo lo bueno. — SubstanzeHouse, agosto 2026*
