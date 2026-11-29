# Changelog · Substance

> Historial de cambios relevantes. No incluye cada commit, solo lo que importa para entender el estado del proyecto.

## [0.1.0 · orquestador] — 2026-08-03

### Añadido

**El orquestador de Wren** — el agente ahora tiene un quinto modo: `orchestrator`. En este modo Wren no responde, decide. Clasifica la tarea del developer, elige un target (modelo, skill, o escalada al humano), registra la decisión en un audit log, y devuelve la decisión estructurada.

Archivos nuevos:
- `src/lib/orchestrator-prompts.ts` — la constitución (system prompt). Define los 7 tipos de tarea, los catálogos de modelos y skills, los principios no negociables (no inventar, no sustituir al humano, no enviar a la nube sin permiso, documentar, decir la verdad sobre la confianza), y los ejemplos de cada tipo de decisión.
- `src/lib/orchestrator.ts` — la lógica: `classify()` toma la tarea, llama a `complete()` con la constitución como system prompt, parsea el JSON, valida que el target esté en el catálogo, y registra el evento en el audit log.
- `src/stores/orchestrator.ts` — Zustand store con `persist` (localStorage bajo `mavis-orchestrator-log`). Rota a 500 eventos máximo. Cada evento es JSON con timestamp, tarea sanitizada, decisión, target, razón, confianza, duración, outcome y raw response truncado.
- `src/components/orchestrator/OrchestratorPanel.tsx` — UI del audit log en el sidebar. Muestra cada decisión con colores por tipo (cyan = modelo, verde = skill, gris = yo, ámbar = humano, rojo = abstain), confidence como porcentaje, duración en ms, botón export a JSONL, botón clear. Cada fila es expandible para ver el raw response y la tarea completa.
- `docs/rlrc-orquestacion.md` — documento de diseño vivo. La constitución, el flujo, los catálogos, cómo observar dónde falla el orquestador sin fine-tune, y qué viene después.

Archivos modificados:
- `src/lib/prompts.ts` — añade el modo `orchestrator` que importa la constitución desde `orchestrator-prompts.ts`. Una sola fuente de verdad.
- `src/views/ChatView.tsx` — toggle "Modo orquestador" en la barra inferior del input. Cuando está activo, el handleSend llama a `classify()` en lugar de a `complete()`, y muestra la decisión estructurada como mensaje del assistant.
- `src/components/layout/Sidebar.tsx` — importa y renderiza el `OrchestratorPanel` entre el nav y las conversaciones recientes.

### Lo que demuestra

- **Honestidad operativa como arquitectura, no como feature.** Un orquestador que dice `abstain` con `confidence: 0.4` es defendible. Uno que siempre dice `0.99` sin razón es teatro. La honestidad está en el system prompt, no en el marketing.
- **"Calidad sin atajos" aplicada al orquestador.** El modelo base (Qwen 2.5 7B) hace lo que puede con el system prompt. Sin fine-tune, vemos los fallos reales: clasificación dudosa, prosa en vez de JSON, confianza inflada. Esos fallos son los datos de oro para el fine-tune posterior, NO el fine-tune antes de saber qué falla.
- **Privacidad por defecto.** El audit log guarda solo los primeros 80 chars de la tarea más un hash SHA-256, nunca la tarea completa. El dev puede marcar "guardar para re-entrenar" más adelante; por ahora, la privacidad es la opción conservadora.
- **Trazabilidad sin lock-in.** Cada decisión se puede exportar a JSONL. Si el proyecto se cierra, el log se queda contigo.

### Lo que NO hace (todavía)

- **No es multi-modelo paralelo.** Decide uno a la vez. Ollama hace swap entre modelos (5GB VRAM compartido).
- **No tiene fine-tune.** Es el modelo base con el system prompt. Se itera en el prompt hasta que "aguante" el tráfico, entonces sí fine-tune.
- **Las skills externas no están integradas.** El orquestador puede DECIDIR delegar a una skill, pero todavía no la ejecuta. Es el paso 2.
- **El audit log es local.** No se replica. Si el dev borra localStorage, se pierde. La exportación JSONL es la copia de seguridad.
- **No valida el output del modelo delegado.** El orquestador acepta lo que el modelo devuelve. La validación final es del humano.

### Cómo se prueba

```bash
cd C:\dev\minimax-house\mavis-desktop
pnpm tauri:dev          # o npm run tauri:dev
```

1. Abrir Substance.
2. Ir a Chat.
3. Activar el toggle "Modo orquestador" en la barra inferior del input.
4. Escribir una tarea (ej: "hazme un endpoint REST para subir imágenes").
5. Wren devuelve una decisión estructurada en el chat.
6. El panel "Orquestador" del sidebar muestra la misma decisión con su confianza, target, razón, duración y outcome.

### Próximos pasos (cuando se decida)

1. **Recoger tráfico real.** Dejar el orquestador funcionando 1-2 semanas con tareas reales del developer. Acumular 50-100 decisiones con `outcome: success` y `confidence > 0.8`.
2. **Iterar el system prompt.** Cuando se ven los mismos fallos 3+ veces, ajustar la constitución. Eso es la constitución definitiva.
3. **Fine-tune.** 200-500 ejemplos extraídos del log, balanceados por tipo de decisión. Modelo base: Qwen 2.5 7B Instruct, QLoRA, 3-5 épocas.
4. **Integrar skills externas.** `vcm_generar`, `vcm_verificar`, `bibliotecas_asistente`, `audit_url`, `dataset_sintetico`. Cada una como un módulo que recibe el input del orquestador y devuelve output estructurado.
5. **Router multi-modelo paralelo.** Decisión de qué modelo cargar en cada momento según el task_type. Esto requiere 24GB+ VRAM para paralelismo real; con 8GB se queda en swap.

## Estado actual

- App: arranca sin errores con `pnpm tauri:dev`.
- Sidebar: muestra el panel "Orquestador" debajo del nav.
- Chat: toggle "Modo orquestador" funcional.
- Audit log: persiste en localStorage, rotativo a 500 eventos, exportable a JSONL.
- Stack: Tauri 2.1, React 18, TypeScript 5.6, Vite 6, Tailwind, shadcn/ui (subset), Zustand 5, Ollama (preparado, no usado aún por el orquestador).
- Documentación: este changelog + `docs/rlrc-orquestacion.md`.
