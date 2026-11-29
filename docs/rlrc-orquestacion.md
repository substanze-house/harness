# RLRC × Substance · Orquestador

> Documento vivo de diseño. La implementación real está en `src/lib/orchestrator.ts`, `src/lib/orchestrator-prompts.ts`, `src/stores/orchestrator.ts` y `src/components/orchestrator/OrchestratorPanel.tsx`.

## Qué es

Wren, el agente de Substance, tiene 5 modos (`default`, `websiteBuilder`, `imageStudio`, `codeMode`, `orchestrator`). El modo `orchestrator` es el que decide, no el que responde. Clasifica la tarea del developer, elige target (modelo, skill, o escalada al humano), registra la decisión en un audit log, y devuelve la decisión estructurada.

## La constitución (qué SÍ / qué NO hace)

Ver `src/lib/orchestrator-prompts.ts`. Es el system prompt completo. Principios:

- No inventa. Si no sabe, `abstain` con `confidence < 0.5`.
- No sustituye al humano en decisiones irreversibles.
- No envía datos a la nube sin pedir permiso.
- Documenta cada decisión. Sin log, no ha pasado.
- Dice la verdad sobre su confianza.

## El flujo

```
[Dev escribe tarea] → [Chat con modo orchestrator ON]
                          ↓
                      [classify() en src/lib/orchestrator.ts]
                          ↓
                      [complete() con system prompt = constitución]
                          ↓
                      [parseDecision() — busca JSON, valida campos]
                          ↓
                      [validateDecision() — target en catálogo]
                          ↓
                      [useOrchestratorLog.getState().append(event)]
                          ↓
                      [Dev ve decisión en el panel + mensaje del chat]
```

## Catálogos (lo que EXISTE ahora)

Modelos:
- `qwen2.5-coder:7b` — código
- `deepseek-r1:8b` — razonamiento largo
- `llama3.1:8b` — texto general
- `llava:13b` — visión (lazy load)

Skills externas (todavía no integradas, son el paso 2):
- `vcm_generar` — genera un manifest VCM
- `vcm_verificar` — verifica un manifest VCM
- `bibliotecas_asistente` — asistente de mostrador
- `audit_url` — audita una URL con 7 skills
- `dataset_sintetico` — genera N ejemplos sintéticos

## Output schema (lo que devuelve el modelo)

```json
{
  "decision": "delegate_to_model" | "delegate_to_skill" | "do_myself" | "escalate_to_human" | "abstain",
  "task_type": "...",
  "target": "<model | skill | null>",
  "reason": "<max 100 chars>",
  "confidence": 0.0,
  "requires_human_approval": false,
  "risks": []
}
```

## Cómo se usa

1. Abrir Substance (`pnpm tauri:dev`).
2. Ir a Chat.
3. Activar el toggle "Modo orquestador" en la barra inferior del input.
4. Escribir una tarea (ej: "hazme un endpoint REST para subir imágenes").
5. Wren devuelve la decisión en el chat + se loggea en el panel "Orquestador" del sidebar.

## Cómo observar dónde falla

El panel muestra cada decisión. Patrones típicos sin fine-tune:

1. **Clasifica mal el task_type** → ajustar el system prompt con más ejemplos.
2. **Inventa targets** (fuera de catálogo) → `validateDecision()` lo convierte a `abstain` automáticamente y lo loggea.
3. **No devuelve JSON** → `parseDecision()` falla y se loggea con `parse_error` expandible.
4. **Confidence siempre 0.99** → reforzar el principio de "duda con honesty".

## Política de privacidad del log

- La tarea se guarda solo en sus primeros 80 caracteres.
- El hash SHA-256 se guarda aparte para auditoría.
- El raw response se guarda truncado a 2000 chars.
- Persistido en `localStorage` bajo `mavis-orchestrator-log`.
- Exportable a JSONL para re-entrenar o auditar.

## Próximo paso (cuando toque)

El fine-tune del orquestador con 200-500 ejemplos de routing. Por ahora: meter el orquestador crudo, observar qué falla, ajustar el system prompt, iterar. Cuando el prompt "aguante" el tráfico, entonces sí fine-tune con los mejores ejemplos del log.

## Lo que NO hace (todavía)

- No es multi-modelo paralelo. El orquestador decide uno a la vez, Ollama hace swap.
- No tiene fine-tune. Es el modelo base con el system prompt.
- Las skills externas no están integradas todavía (paso 2).
- El audit log no se replica, es local.
- No valida el output del modelo delegado (esa es responsabilidad del humano).
