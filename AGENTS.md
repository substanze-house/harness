# AGENTS.md — Substance

> Briefing permanente para cualquier asistente (IA o humano) que trabaje en este
> repo. Una sola fuente de verdad: el *para qué*, las reglas, dónde vive cada
> cosa y el método de trabajo. Destilado de `docs/HANDBOOK.md` (cómo se trabaja),
> `docs/BITACORA-2026-08-04.md` §8 (qué sigue), `docs/SEED.md` (contrato del
> motor) y `README.md` (arquitectura).
>
> La bitácora llamaba a este archivo `CLAUDE.md`. ZCode usa `AGENTS.md` como
> convención; el propósito es idéntico.

---

## 1. Qué es Substance

Un **estudio de IA de escritorio**, con código visible para evaluación profesional (ver LICENSE), en Tauri 2 + React 18. La
idea clave: el "motor" (chat, website builder, estudios, orquestador) se queda
igual y lo que cambia es la **"house"** — nombre, colores, tipografía, copy y el
bio del agente, todo en un `house.json`. Default: `Substance`.

La ventaja diferencial: **IA local primero**. phi4-mini corre en la GPU del
usuario vía llama.cpp; cero coste de API, funciona sin señal, los datos no salen
del dispositivo. La nube existe solo con consentimiento explícito (API key).

## 2. Stack

- **Tauri 2.1** (shell nativo) · **React 18.3** + **TypeScript 5.6** · **Vite 6**
- **Tailwind 3.4** + shadcn/ui · **Zustand 5** (con persistencia en localStorage)
- **React Router 6** · **Radix UI** · **lucide-react** · **Framer Motion**
- **Motor:** llama.cpp (C++/CUDA) con phi4-mini en GGUF

## 3. Levantar dev

```powershell
pnpm install
pnpm dev                # Vite en :1420 (web)
pnpm tauri:dev          # shell Tauri nativo
pnpm build              # type-check + bundle a dist/
npx tauri build         # .msi + nsis .exe de producción
```

Tests (runner `node:test`, sin deps extra):
```bash
npx tsx --test tests/seed.test.ts tests/seed-project.test.ts
```

Para que el motor local funcione: arrancar `llama-server` (ver §6) o correr el
auto-tuner `node scripts/auto-tune.ts`. Sin motor y sin API key, la app cae a
**modo demo** (respuestas enlatadas) — eso es degradación, no un bug.

## 4. Reglas de la casa (de HANDBOOK §12 — se consultan siempre)

1. **Solo familia phi-4.** Decisión tomada por hardware (8 GB de VRAM).
2. **Roles por prompt sobre los mismos pesos, sin swap.** Un solo modelo cargado,
   varios papeles. Es la mejor decisión arquitectónica: exprime los 8 GB.
3. **`--jinja` siempre** al arrancar `llama-server`. Sin él, phi4-mini escupe
   código en vez de conversar.
4. **Local primero.** Todo dentro, nada fuera, salvo API key explícita.
5. **Prototipo aislado antes de tocar producción** (como se hizo con `auto-tune.ts`).
6. **El descriptor sustituye a los cables.** Añadir un modelo = rellenar una ficha,
   no editar código. ✅ **Hecho:** `src/lib/descriptor.ts` lee
   `descriptors/<id>.json` y `ai-client.ts` lo consume.
7. **Un driver por backend, una vez.** Backend nuevo (MLX, vLLM, nube) = una clase
   nueva en `ADAPTERS` (`scripts/auto-tune.ts`). No sale gratis.

## 5. Hardware y sus límites (de HANDBOOK §10)

**GPU:** NVIDIA RTX 4060 — **8188 MiB** totales (~6,9 GB útiles). La VRAM libre es
**un número vivo** (se midieron 4552–4653 MiB libres con escritorio abierto):
**nunca hardcodees `-ngl`, mídelo en el momento**.

- phi4-mini cargado en GPU: ~3,1 GB · GGUF: 2,32 GB · contexto que cupo: 26.368 tokens, todas las capas en GPU.
- **Paralelismo:** dos modelos a la vez **no** van al doble de rápido. Se turnan
  los mismos núcleos CUDA. El paralelismo real es de latencia oculta, no de N
  tareas simultáneas.
- **Calidad:** phi4-mini son 3.8B. Ninguna rutina de acople arregla la calidad del
  modelo — el cuello es el tamaño, no la arquitectura.
- **Fine-tuning:** LoRA cabe en la 4060. Full fine-tune, no.

## 6. Comandos de la casa

```bash
# VRAM libre ahora
nvidia-smi --query-gpu=memory.total,memory.used,memory.free --format=csv,noheader

# Calcular parámetros óptimos para un modelo
engine/bin/llama-fit-params.exe -m <ruta-gguf>   # → p.ej. "-c 26368 -ngl -1"

# Auto-tuner completo (mide, calcula, arranca, prueba, guarda ficha)
node scripts/auto-tune.ts [rutaGGUF] [id] [puerto]   # default: phi4-mini, :8090

# Motor a mano (NOTA: --jinja NO es opcional)
engine/bin/llama-server.exe -m <ruta-gguf> -ngl 99 -c 4096 --port 8090 --alias phi4-mini --jinja
```

## 7. El método de trabajo (de HANDBOOK §3 — no negociable)

**Diagnóstico primero:** ¿este problema es de la **máquina** (código, bug) o del
**piloto** (falta contexto)? Confundirlas es donde se pierde el tiempo.

- *"El modelo dijo X falso"* → capa piloto. Dale contexto, no reescribas código.
- *"Se queda sin VRAM y peta"* → capa máquina. Escribe control de flujo, no promptees.

**Bucle anti-suposición (3 pasos):**
1. **Briefing** (humano): objetivo + restricciones + dónde mirar.
2. **Anclaje + devolución** (IA): lee los archivos **reales**, verifica, y dice
   *"esto entendí, esto voy a hacer"* **antes** de escribir código. Ahí se cazan
   las suposiciones baratas.
3. **Construir y verificar contra la realidad** (los dos): correrlo, no contra la
   confianza — contra lo que pasa.

**Señal de que funciona:** las afirmaciones vienen de comandos ejecutados, no de
memoria. *"Lo comprobé"* > *"creo que está en…"*.

**La regla madre de verificación:** **coherente ≠ correcto.** Un test en verde
solo prueba que pasó *lo que ese test mide*. Un mal test da confianza falsa, que
es peor que no tener test.

## 8. Mapa del código

| Capa | Dónde | Qué hace |
|---|---|---|
| **Fachada de inferencia** | `src/lib/ai-client.ts` | `complete()` — resuelve provider, elige runtime (SEED / Anthropic), streama. Caé a demo solo si no hay nada. |
| **Runtime OpenAI-compatible** | `src/lib/seed.ts` | `Seed.auto`/`complete`/`completeJSON`/`embed`. Descubrimiento por puerto, políticas (private/any). |
| **Descriptor del motor** | `src/lib/descriptor.ts` | Lee `descriptors/<id>.json` → endpoint del motor local. Puente auto-tuner ↔ ai-client. |
| **Catálogo + providers** | `src/lib/model-catalog.ts`, `provider-router.ts` | `PROVIDERS`, `CATALOG_MODELS`, `LOCAL_MODELS`, `ORCHESTRATOR_MODEL`. |
| **El Despacho (orquestador vivo)** | `src/lib/orchestrator-{protocol,executor,react,prompts,tools}.ts`, `orquestador-razonar.ts`, `destilador.ts`, `src/views/OrchestratorView.tsx` | Pipeline multi-etapa: destilar → razonar → mesa con debate. Ruta `/orchestrator`. |
| **Skills / audits** | `src/lib/skills.ts` | 6 audits (a11y, perf, responsive, seo, content, brand) + `impeccable` master. Score 0–100. |
| **Houses** | `src/lib/house.ts`, `houses/*.json`, `src/components/house/` | Capa de personalidad (nombre, colores, fuentes, copy, agente). |
| **Estado** | `src/stores/` (chat, settings, house, orchestrator, website-projects, despacho-workspace) | Zustand con persistencia en localStorage. |
| **Vistas** | `src/views/` | Chat, WebsiteBuilder, Image/Video/Audio Studio, Files, Settings, Orchestrator, Welcome. |
| **Auto-tuner (aislado)** | `scripts/auto-tune.ts`, `engine/bin/` | Mide VRAM, calcula `-c`/`-ngl`, arranca `llama-server`, prueba, escribe descriptor. |
| **Tests** | `tests/` (26+), runner `node:test` vía `tsx` | Streaming SSE, retry, discovery, JSON-repair, embeddings, project memory. Todos offline (mock fetch). |

## 9. ⚠️ Discrepancias conocidas (no corregir sin hablar)

- **`classify()` es código muerto.** `src/lib/orchestrator.ts` (el clasificador
  legacy que describe `docs/rlrc-orquestacion.md`) **no lo llama ningún botón del
  UI**. El orquestador real y vivo es **El Despacho** (`OrchestratorView.tsx`,
  ruta `/orchestrator`). No uses `rlrc-orquestacion.md` como spec del orquestador
  actual — describe el muerto. El `OrchestratorPanel` del sidebar siempre estará
  vacío porque solo lo escribe `classify()`.
- **Catálogo del doc vs regla "solo phi-4".** `rlrc-orquestacion.md` lista
  qwen/deepseek/llama/llava como modelos del orquestador; la regla de la casa
  (§4.1) dice solo phi-4. Manda la regla.
- **Puerto del motor.** El catálogo/SEED tienen `localhost:8080` hardcodeado como
  fallback; el auto-tuner levanta en `:8090`. El descriptor (`descriptor.ts`)
  suplanta el 8090 en runtime vía `extraLocal`, así que **ambos coexisten**: sin
  descriptor, discovery prueba 8080; con descriptor, prueba 8090.

## 10. Estado de los pendientes (bitácora §8)

| # | Pendiente | Estado |
|---|---|---|
| 1 | Git + `.gitignore` + remoto | ✅ git iniciado, 3 commits. Falta el remoto. |
| 2 | Briefing permanente (`CLAUDE.md`/`AGENTS.md`) | ✅ Este archivo. |
| 3 | `ai-client.ts` lee el descriptor | ✅ `src/lib/descriptor.ts` + cableo en `ai-client.ts`. |
| 4 | Test real con respuestas conocidas (matar el falso verde) | ✅ `scripts/auto-tune.ts` ahora valida contenido; `tests/descriptor-answers.test.ts` anti-regresión. |
| 5 | Probar El Despacho e2e | ✅ `scripts/test-despacho-e2e.ts` + `docs/DEMO.md`. |
| 6 | Sidecar (app arranca/para el motor sola) | ✅ Cableado en `App.tsx` tras el setting `autoStartEngine` (off por defecto, toggle en Settings). Falla rápido si falta el GGUF; estado visible en StatusBar (`src/stores/engine.ts`). |
| 7 | Empaquetar CUDA en el instalador (~500 MB) | ⬜ Pendiente. |

### Cambios de la pasada a producción (2026-09)

- **"Fix definitivo" — lo decorativo ahora es real** (tests: `tests/fix-definitivo.test.ts`):
  - **Adjuntos de chat** (`src/lib/chat-attachments.ts`): texto leído e inyectado
    en el mensaje (todos los proveedores); imágenes ≤4MB como partes vision
    vía `applyVision()` en ai-client (flag `vision` del catálogo; Anthropic
    convertida a bloques base64). Sin persistir base64 en localStorage.
  - **Dictado por voz** (`src/lib/speech-to-text.ts`): MediaRecorder →
    Whisper (whisper-1). Botón Mic del chat (antes import muerto).
  - **Persona Código** en el chat (selector Normal/Código sobre prompts.ts).
  - **Paleta ⌘K** (`CommandPalette.tsx`): chats, proyectos, modelos y vistas;
    listener global en AppLayout; el buscador del TopBar la abre.
  - **Telemetría real** (`src/lib/activity-log.ts`): SystemLog del Welcome y
    LabStatus del Sidebar derivan de stores reales (chat, deploys, log del
    orquestador, despacho). Fuera plantillas falsas. Pills "operational"/
    "live" solo cuando hay proveedor listo.
  - **Librería de medios** (`stores/media.ts` + `lib/media-library.ts` +
    writeMediaFile/readMediaFile binarios): Image/Video/Audio Studio
    persisten en disco (substance/media/); FilesView con sección Librería,
    filtros, Upload REAL y descarga/borrado. Fuera samples Unsplash de video.
  - **Checklist de deploy real** (ProjectDetail): archivos/KB, index.html,
    URL asignada — calculado de project.files.
  - **El Despacho audita**: fases destilar/razonar/mesa escriben eventos
    reales (`appendPhaseEvent`) en useOrchestratorLog → el
    OrchestratorPanel del sidebar ya no está vacío. classify() legacy
    ELIMINADO (era código muerto).
  - **Memoria de proyecto** (`src/lib/project-context.ts`): card estructural
    (mapProject) + recall RAG (ProjectMemory con Ollama nomic-embed/OpenAI)
    inyectado en el chat del Website Builder con toggle.
  - Limpieza: ToolCall schema, shortcuts del sidebar, autoSave ahora honrado
    en el side-effect de disco.

- **Harness (fase 2) — "cada cual usa quien quiera"**:
  - Providers nativos **Substanze AI** (`api.substanze.ai`, key `sk-sub-…`,
    dev local vía Base URL `http://localhost:8000/v1`) y **Contexto**
    (runtime local `127.0.0.1:8765` sin key; gateway cloud vía override
    + key `sk-es-…`), con modelos substanze-v1/-pro y s-coder/s-media/
    s-research en el catálogo.
  - **Regla harness**: los endpoints LOCALES no exigen key (vLLM, LM Studio,
    Contexto Sc, custom en localhost) — `isLocalUrl()` en provider-router,
    aplicada en ai-client (getSeedForProvider + isModelReady) y probe.
  - **Detección de modelos**: `src/lib/model-discovery.ts` — GET /models de
    cualquier provider, chips en Settings para añadirlos al selector de un
    click (Anthropic no lista: error accionable).
  - **Cargador de GGUF propios**: `startEngineWithModel()` en engine-sidecar +
    botón "Cargar GGUF…" en la EngineCard — monta cualquier GGUF en
    llama-server y lo registra como modelo del selector.
  Tests: `tests/harness.test.ts` (11).

- **BYOK total (bring your own key)**: nuevos providers en el catálogo —
  Google Gemini (endpoint OpenAI-compatible), Groq, xAI/Grok, Mistral,
  OpenRouter (una key → cientos de modelos), Together, Qwen (DashScope),
  GLM (z.ai), LM Studio (local) y **Custom** (cualquier endpoint
  OpenAI-compatible: el usuario pone su Base URL en Settings y añade
  modelos en «Modelos propios»). El dropdown del TopBar, el probe de keys
  y el formulario de modelos custom derivan todos de `PROVIDERS`, así que
  se ganan sin tocar UI. CSP `connect-src` ampliado a `https:` (necesario
  para endpoints arbitrarios; `script-src` sigue `'self'`).
  Tests: `tests/byok-providers.test.ts`.

- **Demo mode eliminado**: `ai-client.ts` ya no finge respuestas — lanza
  `NoProviderError` (código `NO_PROVIDER`) y `ChatView` muestra la tarjeta
  "Sin IA configurada". Tests: `tests/no-provider.test.ts`.
- **Keys fuera del bundle**: las VITE_ se horneaban en el JS distribuible.
  Ahora se leen en runtime (`keys.env` instalada / `.env` dev) vía comando
  Rust `load_env_keys` (`src/lib/keys-file.ts`, `src-tauri/src/lib.rs`).
  `import.meta.env` ya no toca secrets. Verificado: ningún valor de `.env`
  en `dist/`.
- **Audio Studio real**: `src/lib/audio-gen.ts` — TTS ElevenLabs con fallback
  OpenAI (`tts-1-hd`), música vía Replicate MusicGen. Tests: `tests/audio-gen.test.ts`.
- **Sin datos sembrados**: fuera el proyecto "Aurora Studio", el mensaje
  asistente fake del chat y las muestras Unsplash de Image Studio (empty states).
- **video-gen**: endpoint corregido a `/v1/models/{model}/predictions`
  (el formato anterior con campo `model` en `/v1/predictions` no es el documentado).
- **Branding**: productName/identifier/window = "Depadua House" / `com.depadua.house`.

## 11. Fuera de alcance actual (ROADMAP `docs/ROADMAP-all-in.md`)

- **Fase 1** (deploy VPS nginx+Docker): escrita, sin validar en producción.
- **Fase 2A/2B** (proxy/backend para esconder API keys del navegador): sin empezar.
- **Fase 3.x** (adaptar `src/` al backend): sin empezar.

Estas son evolución del despliegue, no de la app de escritorio. La demo trabaja
sobre la app local.

---

*Cuando aprendas algo que valga para la próxima vez — no para hoy —, escríbelo
aquí o en `docs/HANDBOOK.md`. Este archivo crece.*


### Decisión del usuario — 2026-11-26: orquestador local reservado

El usuario ha pedido restaurar la arquitectura original: un único razonador local que quepa en la RTX 4060 de 8 GB, que destile y decida qué colaboradores convocar manteniendo el control. Se conserva el DeepSeek R1 7B Q4_K_M que ya estaba instalado y referenciado por el descriptor del proyecto (la referencia anterior a solo phi-4 describe una decisión histórica). El nuevo descriptor es descriptors/local-orchestrator.json, con motor reservado en 127.0.0.1:8092 y contexto máximo 8192 ajustado con la memoria libre real al arrancar. La ruta viva es LocalOrchestratorView.tsx; usa local-orchestration.ts y el transporte exclusivo local-orchestrator.ts. Los proveedores solo sirven colaboradores autorizados, nunca control. No restaurar el selector de proveedor para el coordinador ni asignar síntesis/revisión por puntuaciones de catálogo. Ver docs/LOCAL-ORCHESTRATOR.md y tests/local-orchestrator.test.ts. El chat mantiene su selección de proveedores y modelos.
