# Entender Ollama

> Guía práctica. Lo que necesitas saber para usar Ollama con Substance (o con cualquier cosa).

## Qué es, en una frase

**Ollama es un "Docker para LLMs"**: un programa que descarga modelos, los corre en tu máquina, y te los sirve por HTTP. Tu portátil se convierte en un proveedor de IA sin mandar nada a la nube.

## La analogía correcta

- **Docker** te baja una imagen (`docker pull postgres`) y la corre como un servicio local en un puerto.
- **Ollama** te baja un modelo (`ollama pull llama3.2`) y lo corre como un servicio local en `localhost:11434`.

Mismo concepto, distinto dominio. Docker empaqueta sistemas operativos. Ollama empaqueta cerebros.

## Arquitectura en 30 segundos

```
┌─────────────────┐                ┌──────────────────┐
│  Substance      │   HTTP /v1     │  Ollama          │
│  (tu app)       │ ─────────────► │  (tu portátil)   │
│                 │                │                  │
│  "user: oye,    │                │  carga el modelo │
│   dame una web  │                │  en memoria,     │
│   bonita"       │                │  corre inferencia│
│                 │                │  en GPU/CPU      │
└─────────────────┘                └──────────────────┘
       ▲                                     │
       │         respuesta streaming          │
       └─────────────────────────────────────┘
```

Lo que pasa cuando mandas un mensaje:
1. Tu app (Substance) manda un `POST http://localhost:11434/v1/chat/completions` con tu texto.
2. Ollama agarra el modelo, lo mete en VRAM/RAM, **genera tokens uno a uno**.
3. Cada token se devuelve por HTTP streaming (SSE) — tu app lo va pintando en tiempo real.
4. Cuando el modelo dice "stop", Ollama cierra el stream.

Tiempo total: lo que tarde el modelo en pensar. En una M1/M2, **~30-80 tokens/segundo** con modelos 7B. En una GPU dedicada, **100-200 t/s** con 7B o **30-50 t/s** con 70B.

## Por qué importa el endpoint `/v1`

En 2023 OpenAI publicó la spec de su API y se convirtió en el estándar de facto. Todo el ecosistema la implementa: LangChain, LlamaIndex,Cursor, Continue, **Substance**, etc.

Ollama expone **exactamente la misma API** en `localhost:11434/v1`. Eso significa que cualquier app que funcione con OpenAI funciona con Ollama **sin tocar código**.

```
/v1/chat/completions  →  mismo formato
/v1/embeddings        →  mismo formato  
/v1/models            →  mismo formato
```

Por eso en Substance solo tienes que poner `http://localhost:11434/v1` como base URL y "ollama" como API key (no se valida). El modelo lo eliges tú.

## El catálogo de modelos

Ollama tiene un "registry" público (registry.ollama.ai). Cualquiera puede subir modelos. Los tags son la forma de identificar qué versión:

```
llama3.2:3b          # 3.2 mil millones de parámetros
qwen2.5-coder:7b     # 7B parámetros, fine-tuned para código
deepseek-r1:8b       # 8B parámetros, con razonamiento
mistral-small:24b    # 24B parámetros, balance general
nomic-embed-text     # 768 dimensiones, para embeddings/RAG
```

**Las cifras importan:**
- **3B** — 2 GB en disco, ~4 GB RAM. Corre en cualquier portátil. Sirve para chat general y tareas simples.
- **7B** — 4.7 GB en disco, ~8 GB RAM. El sweet spot. Mismo nivel que GPT-3.5 para muchas cosas.
- **13B** — 8 GB. Necesita 16 GB de RAM o GPU.
- **32B** — 20 GB. Empieza a rivalizar con GPT-4. Necesita GPU decente.
- **70B+** — 40+ GB. Casi siempre requiere GPU workstation.

**Las familias importan más:**
- **Llama** (Meta) — general purpose, sólida, gran community
- **Qwen2.5-Coder** (Alibaba) — la mejor open source para código ahora mismo
- **DeepSeek-R1** — razonamiento "thinking" (devuelve trace de su proceso)
- **Mistral** — francesa, rápida, multilingüe
- **CodeLlama** — vieja pero vigente, code-specific
- **Phi-3/4** (Microsoft) — pequeñas pero sorprendentemente capaces
- **Gemma** (Google) — optimizadas para pocos recursos
- **LLaVA, Llama 3.2 Vision** — multimodales (imagen + texto)

## Cuantización — el truco que hace todo posible

Un modelo "full precision" (FP16) de 7B ocupa 14 GB. Tu portátil tiene 16 GB de RAM, de los cuales 4-6 GB están ocupados por el sistema. No entra.

Solución: **cuantización**. Reducir la precisión numérica de los pesos.

| Cuant | Bits | Tamaño 7B | Calidad |
|---|---|---|---|
| FP16 | 16 | 14 GB | referencia |
| Q8_0 | 8 | 7.5 GB | ~99% |
| Q4_K_M | 4 | 4.1 GB | ~95% |
| Q3_K_S | 3 | 3.0 GB | ~90% |
| Q2_K | 2 | 2.4 GB | ~85% |

**La magia:** bajas de FP16 a Q4_K_M y pierdes solo 5% de calidad pero usas 1/3 de memoria. Por eso los tags que ves (`Q4_K_M`) son el formato de cuantización que Ollama descargó.

Ollama elige la cuantización automáticamente según tu RAM disponible. Si tienes 16 GB → Q4_K_M. Si tienes 8 GB → Q3_K_S.

## GPU vs CPU

Ollama detecta tu hardware y decide dónde correr:

- **Apple Silicon (M1/M2/M3)** — usa Metal, corre en la GPU unificada. Excelente relación rendimiento/consumo.
- **NVIDIA** — usa CUDA. Lo más rápido, pero necesitas drivers + CUDA toolkit.
- **AMD** — soporte ROCm reciente, no siempre estable.
- **CPU only** — funciona, pero 5-10x más lento. Para 3B va bien, para 32B es impracticable.

Verifica qué tienes con:
```bash
ollama ps
```

Te dice qué modelo está cargado y dónde (CPU/GPU).

## El "context window"

Cada modelo tiene un **límite de contexto** — cuántos tokens de input puede procesar a la vez. Importante porque:

- `llama3.2:3b` → **128k** context (enorme, pero se ralentiza mucho cerca del límite)
- `qwen2.5-coder:7b` → **128k** (idém)
- `mistral-small:24b` → **128k**

En Substance, el historial del chat se va acumulando. Si llegas a 100k tokens, el modelo empieza a olvidar lo de antes o directamente a cortarte. La mayoría de modelos en la práctica funcionan bien hasta **8-32k**; más allá depende del modelo y la RAM/VRAM.

## Comandos esenciales

```bash
# instalar
brew install ollama     # macOS
winget install Ollama    # Windows

# correr (en background)
ollama serve             # arranca el server en :11434

# descargar modelos
ollama pull llama3.2
ollama pull qwen2.5-coder:7b

# listar lo que tienes
ollama list

# correr en el terminal (chat directo)
ollama run llama3.2

# borrar un modelo
ollama rm qwen2.5-coder:32b

# ver qué está cargado ahora mismo
ollama ps

# parar todo
ollama stop
```

Truco: `ollama run` **sin args** entra en modo REPL, perfecto para probar prompts antes de pasar a una app.

## Por qué Substance + Ollama es una combinación seria

1. **Privacidad real** — los prompts y los archivos de tus webs nunca salen de tu máquina. Ni siquiera para inferencia.
2. **Sin coste por token** — pagas una vez el modelo (gratis, en disco) y luego es gratis para siempre. Sin suscripciones.
3. **Funciona offline** — sin internet, sigue funcionando. Útil en sitios remotos o en vuelo.
4. **Mismas skills, distinto motor** — la Website Builder, el editor, las 7 skills (accessibility, performance, etc.) funcionan igual con Ollama que con M3. Solo cambia el "cerebro" que escribe el HTML.
5. **Onboarding sin fricción** — la app detecta Ollama, lista los modelos, deja hacer pull con un click. Cero config.

## Cuándo usar Ollama vs M3/MiniMax

| Tarea | Ollama local | M3 cloud |
|---|---|---|
| **Privacidad estricta** | ✅ gana | ❌ datos salen |
| **Trabajo diario (rápido)** | ❌ más lento, 8B es G3.5 | ✅ M3-pro es GPT-4 |
| **Razonamiento largo** | ⚠️ modelos locales se pierden antes | ✅ M3 aguanta más |
| **Producción crítica** | ❌ no escala, single user | ✅ maneja tráfico |
| **Coste mensual** | ✅ una vez (gratis) | ❌ por token |
| **Cero internet** | ✅ | ❌ |
| **Aprender / experimentar** | ✅ ideal, iteras sin coste | ⚠️ cada iteración cuesta |

**Regla práctica:** desarrollo y experimentación con Ollama, producción y "necesito que esto sea GPT-4" con M3.

## Lo que Ollama NO hace bien (todavía)

- **Multimodal avanzado** — `llava` y `llama3.2-vision` funcionan pero están lejos de GPT-4V
- **Function calling complejo** — funciona, pero menos fiable que OpenAI
- **JSON mode estricto** — funciona, pero a veces se inventa
- **Velocidad de primer token** — 2-5s para cargar el modelo la primera vez; luego rápido
- **Contexto muy largo con modelos grandes** — un 70B con 128k context = necesitas 4 GPUs

Si tu trabajo depende de esas cosas, sigue usando M3. Para el resto, Ollama es **más que suficiente**.

## Setup rápido en Substance

```powershell
# 1. install
winget install Ollama

# 2. corre el server (en otra terminal, déjalo abierto)
ollama serve

# 3. abre Substance → Settings → API keys → Local · Ollama
#    click Pull en cualquier modelo recomendado
#    click Use cuando esté descargado
# 4. empieza a chatear / construir
```

That's it. No API key, no signup, no data sharing. Tu portátil, tus modelos, tu casa.

---

## Recursos

- **Ollama website**: https://ollama.com
- **Model library**: https://ollama.com/library
- **Discord**: https://discord.gg/ollama — comunidad activa, devs responden
- **GitHub**: https://github.com/ollama/ollama — open source, contribuciones bienvenidas

Para profundizar en cómo corren los modelos por dentro (transformers, KV cache, quantización, etc.), empieza por [The Illustrated Transformer](https://jalammar.github.io/illustrated-transformer/) y [Sebastian Raschka's blog](https://sebastianraschka.com/blog/2023/llm-from-scratch.html).
