# Sidecar del motor local — cómo activarlo

> Resuelve el pendiente #6 del `AGENTS.md`: que la app arranque el motor
> local (llama-server) sola al iniciar, sin que el usuario tenga que correr
> `auto-tune.ts` a mano.

## Estado actual (2026-08-13)

✅ **Hecho:**
- `src/lib/engine-sidecar.ts` — funciones `startEngine()`, `stopEngine()`,
  `isEngineHealthy()`, `hasEngineProcess()`.
- `src-tauri/capabilities/default.json` — permisos `shell:allow-execute/spawn/kill`
  + scope con el binario `engine/bin/llama-server`.
- Descriptor `descriptors/deepseek-r1.json` con `source`, `launchArgs`, `id`
  (lo que `engine-sidecar.ts` necesita para construir el comando).

⏸️ **Pendiente (lo que tú decides cuándo activar):**
- Cablear `startEngine()` en `App.tsx` (auto-start al montar) o en un botón
  manual de la UI (más conservador).

## Cómo activarlo (2 opciones)

### Opción A — Botón manual en Settings (recomendado, conservador)

Añade un botón "Arrancar motor local" / "Parar motor" en `SettingsView.tsx`
que llame a `startEngine()` / `stopEngine()`. El usuario decide cuándo. Ejemplo:

```tsx
import { startEngine, stopEngine, isEngineHealthy } from "@/lib/engine-sidecar";
import { useEffect, useState } from "react";

// dentro del componente:
const [running, setRunning] = useState(false);
useEffect(() => { isEngineHealthy().then(setRunning); }, []);

<button onClick={async () => {
  if (running) { await stopEngine(); setRunning(false); }
  else { const ok = await startEngine(); setRunning(ok); }
}}>
  {running ? "Parar motor" : "Arrancar motor"}
</button>
```

### Opción B — Auto-start al montar la app

En `App.tsx` (o un `<EngineAutostart />` componente):

```tsx
import { startEngine } from "@/lib/engine-sidecar";
import { useEffect } from "react";

function EngineAutostart() {
  useEffect(() => {
    // Auto-arrancar en background, sin bloquear la UI.
    startEngine(90_000).catch((e) =>
      console.warn("engine autostart falló:", e)
    );
  }, []);
  return null;
}

// y en el árbol: <EngineAutostart />
```

⚠️ **Riesgo de la opción B**: si el motor tarda en cargar (60-90s), la primera
petición del orquestador puede fallar con "no hay motor". Considera mostrar
un indicador de "calentando motor…" en la UI.

## Probarlo

```bash
cd C:/dev/minimax-house/mavis-desktop
pnpm tauri:dev
```

1. La app abre.
2. Si activaste la opción A: ve a Settings → "Arrancar motor". Espera ~30-60s
   (carga del modelo en VRAM). Verás "motor sano" en la consola del webview.
3. Si activaste la opción B: ocurre automáticamente al montar.
4. Ve a **El Despacho**, ejecuta un plan con el modelo local — debería usar
   `deepseek-r1` correctamente.

## Ajuste del path del binario

El `shell:scope` en `src-tauri/capabilities/default.json` define:

```json
{
  "name": "llama-server",
  "command": "engine/bin/llama-server",
  "args": true
}
```

`command` es el path al binario. Si la app no lo encuentra:
- En **dev** (`pnpm tauri:dev`): el CWD suele ser el root del repo, así que
  `engine/bin/llama-server` debería funcionar. Si no, prueba path absoluto:
  `"C:/dev/minimax-house/mavis-desktop/engine/bin/llama-server"`.
- En **prod** (instalador): el binario debe empaquetarse. Hay que añadirlo
  a `tauri.conf.json` → `bundle.resources` o `externalBin`. Pendiente.

## Troubleshooting

- **"No hay descriptor"**: corre primero `pnpm tsx scripts/auto-tune.ts`
  para generar `descriptors/deepseek-r1.json`.
- **Motor arranca pero health nunca responde**: revisa VRAM libre
  (`nvidia-smi`), puede que el modelo no quepa. El `auto-tune.ts` calcula
  los `-ngl` óptimos; úsalos.
- **CSP bloquea `127.0.0.1:8090`**: el CSP de `tauri.conf.json` permite
  `localhost:*` pero NO `127.0.0.1`. Cambia el endpoint del descriptor a
  `http://localhost:8090/v1` o añade `127.0.0.1` al CSP.
