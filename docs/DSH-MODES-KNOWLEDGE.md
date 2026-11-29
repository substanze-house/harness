# Conocimiento: Modo Estándar y Modo Creador (DSH) → SUBSTANZE

> Fuente: paquetes `@deepseek-ai/dsh-agent-preset`, `dsh-agent-preset-registry`,
> `dsh-client-ui-agent-preset` y los presets `presets/standard.patch.yml` /
> `presets/cordis.patch.yml` del web-app (REA + lectura directa).

## 1. Cómo lo modela DSH

Un **Agent preset** no es un prompt suelto: es una **composición declarativa de
plugins hijos** en YAML de Cordis. Cada preset declara:

- `id` y `order`,
- `plugins`: lista de plugins con `id`, `name` y `config` (persona, tools,
  skills, plan mode, compactación, subagentes, web, workflow, present…).

Dos paquetes lo sostienen:

| Paquete | Rol |
|---|---|
| `dsh-agent-preset` | Define los plugins hijos de un agente; varios presets; cada sesión elige uno. Las definiciones cargan al inicio y los cambios afectan a agentes nuevos; los existentes conservan su composición. |
| `dsh-agent-preset-registry` | Elige tools/prompt/skills por preset; un proceso corre varias composiciones; las definiciones fallidas siguen visibles. |
| `dsh-client-ui-agent-preset` | Página de Ajustes: elegir preset y el default de tareas nuevas. La **autoría** se guía al modo Creador. |

La selección es **por sesión** (el navegador elige preset, `standard` por
defecto) y se persiste en el patch del perfil.

## 2. Diferencia real entre Estándar y Creador

Comparando los dos YAML, comparten casi todo (persona, instrucciones, fs,
fs-search, pwsh/bash, jobs, schedule, skills, goal, plan mode, compactación,
subagentes, workflow, web, present, todo, plugin manager/market).
Solo cambian tres cosas:

| | Estándar (`standard`) | Creador (`cordis`, analytics: `creator`) |
|---|---|---|
| Persona | “coding agent powered by {{model}}” | añade *“You help the user customize DeepSeek Harness itself.”* |
| Herramienta extra | `tool-office` (documentos) | `tool-cordis` (inspección/autoría de Cordis) |
| Skill | — | monta el skill `dsh-doc` vía `skill-filesystem` |

Es decir: **el Creador no es otro modelo ni otro agente recortado**; es la misma
base con una persona orientada a construir la propia herramienta y el juego de
herramientas/skill para hacerlo.

## 3. Traducción a SUBSTANZE

Un “preset” en SUBSTANZE = **persona + juego de herramientas + habilidades**,
elegible por conversación:

- **Estándar**: chat + archivos (carpetas autorizadas) + web (WEB_READ).
- **Creador**: lo mismo + capacidad de **crear/editar agentes** de la app
  (presets) e inspeccionar su estado; más adelante, tools/skills propias.

Primera versión (esta fase):

- `mode: 'standard' | 'creator'` por conversación (además del modo Normal/Agente).
- Herramientas de creador en el protocolo de texto:
  - `LIST_AGENTS` — lista los agentes existentes.
  - `CREATE_AGENT` con JSON `{name, role, instructions}`.
  - `UPDATE_AGENT` con JSON `{id, name?, role?, instructions?}`.
- Prompt de creador: explica que puede construir agentes de SUBSTANZE y que
  debe respetar el diseño y no inventar capacidades que la app no tiene.
