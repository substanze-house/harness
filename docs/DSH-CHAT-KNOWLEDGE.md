# Conocimiento: el chat de DeepSeek Harness → Substanze House

> Base lógica de conocimiento, no una guía de copia. Fuente: los 338 paquetes
> `@deepseek-ai` del runtime de DSH 0.2.2-rc.5 (extraído de su ASAR) + análisis
> REA (`npx rea-agents analyze-javascript-application` sobre `dsh-client-ui-chat`,
> evidencia en `C:\SubstanzeHouse\analysis\dsh-chat-evidence.json`, 130 MB).
> Los README de cada paquete son la fuente de verdad; REA confirma estructura.

## 1. Cómo está montado el chat de DSH (modelo mental)

El chat **no es un componente**: es una composición de plugins Cordis.

- **Host** (Node): `dsh-agent-loop` (turn → request → stream → tool → persistir),
  `dsh-session` (log append-only que deriva el historial), `dsh-tool-*` (catálogo
  de herramientas) y `dsh-subagent`/`dsh-agent-team` (delegación).
- **Client** (navegador): `dsh-client-ui-*`, cada uno aporta una superficie del
  chat (mensajes, composer, tools, sesión, feedback, adjuntos, comandos…).
- **Contrato**: un único `Session` (log durable) alimenta a todos; la UI no guarda
  estado paralelo, solo **proyecta** el log.

Conclusión clave: DSH separa **estado durable (log)** de **presentación (plugins)**.
Substanze hoy guarda mensajes en un store y renderiza en un componente; la dirección
es la misma, pero conviene aislar el log como fuente única.

## 2. Catálogo de funciones del chat

### 2.1 Sesión y persistencia

| Función | Qué hace |
|---|---|
| `dsh-session` | Log **append-only** de todo hecho model-visible; de él se deriva el historial. Inspeccionar, replay, fork, flush. La compactación **oculta** entradas sin borrarlas. |
| `dsh-session-title` | Título desde el primer mensaje humano, o generador asíncrono (LLM), o renombrado manual. Nunca entra en el contexto del modelo. |
| `dsh-session-format-v0..v4` | Versionado y migración del formato de sesión. |
| `dsh-session-persistence-jsonl` / `-sqlite` | Persistencia en disco (JSONL / SQLite). |
| `dsh-deepseek-chat-import` | Importar chats exportados de chat.deepseek.com y continuarlos. |
| `dsh-compaction-tool-result-pruner` | Recorta salida de herramienta que se pasa del contexto (cabeza + marcador + cola); el original queda en el log. |

### 2.2 Mensajes y render

| Función | Qué hace |
|---|---|
| `dsh-client-ui-chat` | Render del chat desde el log: vistas previas de referencias, filas ocultas, filas de comando/fallo, **uso de tokens por turno**, footer de turno completado, **plegado de proceso**, render agrupado, dueño del scroll. |
| `dsh-client-ui-message-feedback` | Like/Dislike con diálogo de feedback (categoría y texto) y acuse. |
| `dsh-client-ui-attachment` | Rail de adjuntos ordenado, invitación de drop a pantalla completa, imágenes durables, lightbox. |
| `dsh-client-ui-file-actions` | Descargar/guardar originales, copiar imagen como PNG, revelar en escritorio. |
| `dsh-client-ui-file-drag` | Arrastrar imágenes del chat al composer o a otras apps. |
| `dsh-client-ui-secret-mask` | Enmascara claves/tokens pegados: primeros 8 caracteres + `*`. |
| `dsh-client-ui-trajectory` | Ledger de actividad por turno: usuario/asistente/herramienta/subtool/compactación, con tokens, duración y E/S. |
| `dsh-message-quotes` | Controles de cita de mensajes. |

### 2.3 Composer y entrada

| Función | Qué hace |
|---|---|
| `dsh-client-ui-input-trigger` | Escribir `/` o `@` abre menú agrupado de comandos, archivos y sesiones. |
| `dsh-client-ui-commands` | Comandos `/` registrados: popup, acción de cliente o ejecución directa; nunca se degrada a prompt plano. |
| `dsh-client-ui-model-selection` | `/model` y control del composer: mismo selector agrupado por proveedor; esfuerzo de razonamiento según modelo. |
| `dsh-client-ui-reference` | Menú `@` para citar archivos, carpetas o sesiones (referencia atómica). |
| `dsh-client-ui-skill` | Invocar skill con `/name`; consistente en web, TUI y ACP. |
| `dsh-client-ui-user-questions` | El agente pregunta al usuario junto al input; opciones, texto, skip, expiración con cuenta atrás. |
| `dsh-client-ui-permission-presets` | Presets de permisos por sesión: Read Only / Workspace Write / Full (y Auto experimental). |
| `dsh-client-ui-plan` | Modo plan: revisar plan antes de implementar; abre en sidebar derecho. |
| `dsh-client-ui-goal` | Estado de objetivo durable: editar, pausar, reanudar, limpiar. |
| `dsh-client-ui-context-menu` | Acciones de menú contextual sin importar componentes. |

### 2.4 Agente, ejecución y delegación

| Función | Qué hace |
|---|---|
| `dsh-agent-loop` | Conduce el turno: request → stream → tool → historia durable. |
| `dsh-agent` | Crear/reanudar agentes, steering, contexto inyectado, cancelar, esperar idle. |
| `dsh-agent-team` | Tablero de tareas compartido sobre un árbol de subagentes; compare-and-set de propiedad. |
| `dsh-subagent` | Delegar a proveedores: spawn/fork local durable, o ACP/DSH SDK/Codex/Claude Code de una sola vez. |
| `dsh-client-ui-subagent` | Navegar conversaciones de subagentes, actividad, tokens, duración, stop y continuar. |
| `dsh-client-ui-jobs` | Trabajos en background con ciclo de vida, progreso y salida expandible. |
| `dsh-client-ui-approval` | Presentación de aprobación en el navegador sobre el waterfall de eventos remotos. |
| `dsh-client-ui-action-cards` | Tarjeta de acción bajo una respuesta completada (experimento que la propuso). |
| `dsh-client-ui-deliverables` | Tarjeta de archivos cambiados al final del turno + archivos entregados + enlaces a referencias. |

### 2.5 Herramientas y bucles

| Función | Qué hace |
|---|---|
| `dsh-tools` | Catálogo: `bash`/`pwsh` (persistentes), `fs`, `fs-search`, `skill`, `web`, `todo`, `subagent`, `office`, `terminal`, `schedule`, `workflow`, `str-replace-editor`, `session-query`, `working-directory`, `workspace-dependencies`, `goal`, `jobs`, `ask-user`, `present`, `ralph`. |
| `dsh-tool-executor-native` / `-ptc` | Ejecutores de tool (nativo / PTC). |
| `dsh-tool-call-timeout-policy` | Política de timeout por llamada. |
| `dsh-repeat-tool-reminder` | Detecta llamadas repetidas con argumentos idénticos y pide cambiar de enfoque (advisory). |
| `dsh-plan-mode` | Explorar/diseñar antes de ejecutar; plan → aprobación → continuar. |

## 3. Qué puede incorporar Substanze House

Leyenda: ✅ ya tiene · 🟡 parcial · ➕ a incorporar.

| Prioridad | Función DSH | Estado en Substanze | Acción |
|---|---|---|---|
| **P0** | Input trigger `/` + `@` (comandos, referencias, skills) | ➕ (solo paleta Ctrl+K) | Menú en el composer; referencias `@archivo` |
| **P0** | Deliverables / archivos cambiados por turno | ➕ | Tarjeta de archivos tras el turno (Despacho/workspace) |
| **P0** | Secret mask | ➕ | Enmascarar claves en el texto enviado |
| **P0** | Message feedback (like/dislike) | ➕ | Botones + diálogo, persistir |
| **P0** | Uso de tokens por turno | ➕ | Footer del turno (usage ya viene del provider) |
| **P1** | Session como log append-only + compactación | 🟡 (store en localStorage) | Aislar log durable; pruner de contexto |
| **P1** | Subagentes (spawn/fork + árbol) | 🟡 (colaboración propuesta/revisión + orquestador local) | Árbol de subagentes con sesiones propias |
| **P1** | Herramientas fs/web/todo/terminal/skill | 🟡 (WRITE/READ/LIST/RUN_SKILL) | Ampliar catálogo de tools |
| **P1** | Plan mode (`/plan`) | 🟡 (El Despacho planifica) | Plan reutilizable dentro del chat |
| **P1** | Approval en navegador (waterfall) | 🟡 (permisos de carpeta) | Aprobación por operación |
| **P2** | Attachments rail + drop + lightbox + drag | 🟡 (chips + visión) | Rail ordenado, drop, lightbox |
| **P2** | Trajectory / jobs / goal / user-questions | ➕ | Ledger de turno, trabajos, preguntas del agente |
| **P2** | File actions (descargar, copiar imagen, revelar) | ➕ | Acciones en adjuntos y archivos |

## 4. Decisión de arquitectura que sacamos

1. **Un log de sesión como fuente única** (append-only + derivación de historial +
   compactación). Sustituye al `messages[]` plano del store.
2. **La UI consume el log**, no estado paralelo: mensajes, tools, tokens, títulos
   y feedback son proyecciones del mismo log.
3. **Composer dirigido por triggers** (`/`, `@`): la puerta a comandos, referencias,
   skills y selección de modelo sin más botones.
4. **Herramientas como plugins**, no bloques `WRITE` hardcodeados: cada tool tiene
   presentación, timeout, y recordatorio anti-bucle.
