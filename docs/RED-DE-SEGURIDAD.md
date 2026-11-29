# Red de seguridad — cómo revertir cualquier fase

> Creado en la FASE 0 del roadmap "all in". Este documento es tu manual de emergencia.
> Si algo se rompe durante las fases de deploy/adaptaciones, vuelve aquí.

## Punto de control (línea base)

**Commit:** `b62102a` — "checkpoint: línea base de Substance antes de fases de deploy/adaptaciones"

Estado exacto de la app en el momento de empezar:
- 184 archivos, 25.615 líneas
- App Tauri 2 + React 18 + Vite 6 (web-ready)
- Build web verificado: `dist/` se genera en ~5s sin errores
- Sin backend de servidor; toda la lógica en `src/lib/`

## Comandos de emergencia

Todos se ejecutan desde `C:\dev\minimax-house\mavis-desktop`:

```bash
# Ver dónde estás (commits recientes)
git log --oneline -10

# Descartar TODO lo no commiteado (cambios en curso, sin commitear)
git checkout .
git clean -fd        # borra archivos nuevos sin commitear (¡cuidado!)

# Volver a la línea base (descarta TODO desde el checkpoint)
git reset --hard b62102a

# Ver qué cambiaría una fase antes de aceptarla
git diff
git status

# Crear tu propio punto de control antes de una fase riesgosa
git add -A && git commit -m "antes de FASE X"
```

## Qué está protegido (ignorado por git — no se pierde ni se commitea)

- `.env` — tus API keys (NUNCA entra en git)
- `node_modules/` — se regenera con `pnpm install`
- `src-tauri/target/` — build de Rust, se regenera
- `engine/` — 669M de binarios de inferencia local (cuda/ggml)
- `screenshots/` — capturas del README (14M)
- `dist/` — build web, se regenera con `pnpm build`

## Datos del usuario (¡IMPORTANTE!)

La app guarda tus datos en **localStorage del navegador**, no en git:
- `mavis-chat` — conversaciones
- `mavis-projects` — proyectos web
- `mavis-settings` — API keys (plaintext en localStorage)
- `mavis-despacho-workspace` — archivos del orquestador
- `mavis-house` — configuración de House

**Git no toca localStorage.** Revertir código NO pierde tus datos de la app.
Pero si vacías la caché del navegador o cambias de navegador, SÍ se pierden.

## Por fase: qué se añade y cómo se revierte

| Fase | Qué añade | Revertir |
|---|---|---|
| 1 (VPS) | `nginx.conf`, `Dockerfile`, `docker-compose.yml`, `docs/DEPLOY-VPS.md` (solo archivos nuevos) | `git checkout b62102a -- .` o bórralos |
| 2A (proxy) | carpeta `server/` nueva | bórrala, no toca `src/` |
| 2B (backend) | mueve `src/lib/*` a `server/` + cambia `src/lib/ai-client.ts` | `git reset --hard b62102a` (es la única destructiva) |
| 3.x (adaptaciones) | cambia `src/lib/skills.ts`, `house.ts`, `ProjectDetail.tsx`, etc. | `git checkout b62102a -- src/` |

## Señales de alarma

Si ves cualquiera de esto tras un cambio, PARA y revierte:
- La app no arranca (`pnpm dev` o el acceso directo fallan)
- `pnpm build` da errores de TypeScript
- Aparecen tus API keys en `git status` o en un commit
- El preview de un proyecto deja de renderizar
