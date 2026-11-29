# Roadmap "all in"

> Reconstruido el 2026-08-07 a partir de la tabla de reversiones de
> [`RED-DE-SEGURIDAD.md`](./RED-DE-SEGURIDAD.md) y del inventario real de
> `src/lib/`. **No es un plan nuevo.** Es lo que ya estaba implícito en los docs
> de seguridad, escrito aquí por primera vez para que "Fase N" deje de ser
> ambiguo.
>
> Si una fase dice algo que contradice lo que ya construiste, lo construido manda
> y este doc se corrige.

## El objetivo de fondo

Llevar Substance de **app de escritorio puro** (toda la lógica en el navegador,
API keys en `localStorage`) a un **producto desplegable en un VPS** sin perder la
red de seguridad. Cada fase deja un punto de retorno.

---

## Estado de cada fase

| Fase | Qué hace | Estado | Punto de retorno |
|---|---|---|---|
| 0 | Línea base + red de seguridad | ✅ Hecho | `b62102a` |
| 1 | Deploy VPS (nginx + Docker) | ✅ Escrito, ⚠️ **no validado** | `5eb23f9` |
| 2A | Proxy servidor (carpeta `server/`) | ⬜ Sin empezar | bórrala, no toca `src/` |
| 2B | Backend: mover `src/lib/*` al servidor | ⬜ Sin empezar | **destructiva** — `git reset --hard b62102a` |
| 3.x | Adaptaciones de `src/` a las decisiones de 2A/2B | ⬜ Sin empezar | `git checkout b62102a -- src/` |

---

## Fase 0 — línea base (✅)

- Commit `b62102a`: "checkpoint: línea base de Substance antes de fases de deploy/adaptaciones".
- App Tauri 2 + React 18 + Vite 6, web-ready. `dist/` se genera sin errores.
- Sin servidor; toda la lógica en `src/lib/`.
- Ver detalle en [`RED-DE-SEGURIDAD.md`](./RED-DE-SEGURIDAD.md).

## Fase 1 — deploy VPS (✅ escrito, ⚠️ sin validar)

- Archivos: `Dockerfile`, `docker-compose.yml`, `deploy/nginx.conf`, [`DEPLOY-VPS.md`](./DEPLOY-VPS.md).
- Commit `5eb23f9`.
- **No toca `src/`.** Sirve el `dist/` existente con nginx.
- ⚠️ **No validado todavía**: requiere Docker, que corre en el VPS destino, no en
  la máquina de desarrollo. La validación real la hace el humano en el servidor
  (pasos en `DEPLOY-VPS.md` §1–§5). Hasta entonces, la cadena de Fase 1 está
  escrita pero **no probada**.

## Fase 2A — proxy servidor (⬜)

**Propuesto** (falta confirmar antes de construir):

Crea una carpeta `server/` con un proxy que esconda las API keys del navegador.
Hoy las keys viven en `localStorage` en texto plano (ver `RED-DE-SEGURIDAD.md` —
"`mavis-settings` — API keys (plaintext en localStorage)"). Un proxy las movería
al servidor y expondría al navegador solo una ruta interna (`/api/*`).

Esto **resuelve una tensión real**: el `DEPLOY-VPS.md` actual dice "no proxyas
nada" porque hoy no hay proxy. Si Fase 2A se hace, esa afirmación cambia.

- Archivos: `server/` nueva. **No toca `src/`.**
- Revertir: `rm -rf server/`.
- **Decisión abierta antes de empezar:** ¿el proxy solo inyecta keys (thin proxy)
  o también enruta CORS / rate-limits? Eso cambia el alcance.

## Fase 2B — backend (⬜, destructiva)

Mueve la lógica de `src/lib/*` (hoy 27 módulos: `ai-client.ts`, `seed.ts`,
`orchestrator*.ts`, `skills.ts`, `house.ts`, `provider-router.ts`, etc.) al
servidor y deja el frontend como cliente que llama a `/api`.

- **Es la única fase destructiva del roadmap.** Mover `src/lib/` rompe los
  imports del frontend, que hay que reescribir.
- Revertir: `git reset --hard b62102a` (no hay punto intermedio limpio salvo
  que se haga un checkpoint antes de empezar).
- No se empieza sin que Fase 2A esté validada en producción.

## Fase 3.x — adaptaciones (⬜)

Cambios puntuales en `src/` para que el frontend hable con el servidor de 2A/2B
en vez de con las APIs de proveedores directo. Ejemplos (extraídos de la tabla de
reversiones): `skills.ts`, `house.ts`, vistas como `ProjectDetail.tsx`.

- Revertir: `git checkout b62102a -- src/` (solo `src/`, sin tocar `server/`).

---

## Regla de orden

1. **No se valida una fase sin que la anterior esté validada en producción.**
   Fase 2A no se empieza hasta que Fase 1 responda en `https://tu-dominio.com`.
2. **Cada fase deja un commit de checkpoint** antes de pasar a la siguiente.
3. **Fase 2B requiere checkpoint explícito** (`git add -A && git commit -m
   "antes de Fase 2B"`) porque es la única sin reversión limpia.

## Lo que este doc NO es

- No es un plan de producto. No decide *qué* features vienen.
- No sustituye al roadmap técnico de [`SEED.md`](./SEED.md) (embeddings, RAG,
  tool-calls, presupuestos). Esos son evolución del motor; esto es cómo se
  despliega lo que ya existe.
- No reemplaza la [`RED-DE-SEGURIDAD.md`](./RED-DE-SEGURIDAD.md): esta dice *qué
  es cada fase y por qué*, aquella *cómo revertirla*. Se leen juntas.
