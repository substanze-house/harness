/**
 * engine-sidecar — arranca/para el motor local (llama-server) como proceso.
 * ----------------------------------------------------------------
 * Resuelve el "sidecar Tauri" pendiente (#6 del AGENTS.md): la app puede
 * arrancar el motor local sola al iniciar, sin que el usuario tenga que
 * correr `pnpm tsx scripts/auto-tune.ts` a mano.
 *
 * Cómo funciona:
 *   1. Lee el descriptor (`descriptors/deepseek-r1.json`) para obtener el
 *      path del GGUF, los launchArgs calculados por auto-tune, y el id.
 *   2. Hace spawn del binario `engine/bin/llama-server` vía @tauri-apps/plugin-shell.
 *      El nombre "llama-server" y el path al binario están definidos en el
 *      `shell:scope` de `src-tauri/capabilities/default.json`. AJUSTAR AHÍ
 *      el path si la app no encuentra el binario.
 *   3. Espera a que `GET /health` responda (con timeout).
 *   4. Para parar: `child.kill()`.
 *
 * Seguridad: fuera de Tauri (dev en navegador puro, vitest), todas las
 * funciones son noop o devuelven false — no rompen la UI.
 *
 * Cableado en App.tsx detrás del setting `autoStartEngine` (off por
 * defecto). Si el GGUF del descriptor no existe, falla rápido y el estado
 * queda "unavailable" sin romper la app. Ver `docs/SIDECAR.md`.
 */

import { Command, type Child } from "@tauri-apps/plugin-shell";
import { isTauri } from "@tauri-apps/api/core";
import engineDescriptorRaw from "../../descriptors/deepseek-r1.json";
import { getEngineEndpoint } from "./descriptor";

/** Forma del descriptor que necesitamos aquí (subset del auto-tuner). */
interface EngineDescriptorFull {
  id: string;
  source: string; // path al GGUF (blob de Ollama o .gguf directo)
  launchArgs: string[]; // [-c, N, -ngl, M]
  endpoint: string;
}

const descriptor = engineDescriptorRaw as EngineDescriptorFull;

/** Proceso hijo del llama-server, si está corriendo. */
let childProc: Child | null = null;

/** ¿Estamos dentro del webview Tauri? */
function inTauri(): boolean {
  return isTauri();
}

/**
 * ¿El motor responde a /health? No lanza. Devuelve false fuera de Tauri
 * o si no hay endpoint configurado.
 */
export async function isEngineHealthy(): Promise<boolean> {
  const endpoint = getEngineEndpoint();
  if (!endpoint) return false;
  try {
    const r = await fetch(`${endpoint}/health`, { signal: AbortSignal.timeout(2000) });
    return r.ok;
  } catch {
    return false;
  }
}

/**
 * Arranca el motor. Si ya está sano, no hace nada.
 *
 * @param timeoutMs cuánto esperar a que /health responda antes de rendirse.
 * @returns true si el motor está sano al terminar (ya estaba o arrancó).
 *
 * Lanza si: no estamos en Tauri, no hay descriptor, o el spawn falla.
 */
export async function startEngine(timeoutMs = 60_000): Promise<boolean> {
  if (!inTauri()) {
    console.warn("[engine-sidecar] fuera de Tauri — noop");
    return false;
  }
  if (await isEngineHealthy()) return true;

  // Si hay un child previo (posiblemente muerto), limpiar.
  if (childProc) {
    try {
      await childProc.kill();
    } catch {
      /* ya muerto */
    }
    childProc = null;
  }

  if (!descriptor?.source) {
    throw new Error("engine-sidecar: descriptor sin source (¿falta auto-tune?)");
  }

  // Construir args igual que auto-tune.ts LlamaCppAdapter.launch.
  // El endpoint en el descriptor tiene forma "http://127.0.0.1:PORT/v1".
  const portMatch = descriptor.endpoint.match(/:(\d+)\/v1/);
  const port = portMatch ? portMatch[1] : "8090";

  const args: string[] = [
    "-m", descriptor.source,
    ...descriptor.launchArgs,
    "--jinja",
    "--alias", descriptor.id,
    "--host", "127.0.0.1",
    "--port", port,
  ];

  console.log(`[engine-sidecar] spawn llama-server ${descriptor.id} (port ${port})`);

  // Flag de fallo temprano: si el spawn rompe (binario o GGUF ausentes),
  // no esperamos el timeout completo de /health.
  let spawnFailed = false;

  const cmd = Command.create("llama-server", args);
  cmd.on("error", (err: string) => {
    console.error("[engine-sidecar] error:", err);
    spawnFailed = true;
  });

  childProc = await cmd.spawn();

  // Esperar a que /health responda.
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (spawnFailed) {
      console.warn("[engine-sidecar] el proceso murió al arrancar (¿falta el modelo o el binario?)");
      childProc = null;
      return false;
    }
    if (await isEngineHealthy()) {
      console.log("[engine-sidecar] motor sano ✓");
      return true;
    }
    await new Promise((r) => setTimeout(r, 800));
  }
  console.warn("[engine-sidecar] timeout esperando /health");
  return false;
}

/** Mata el motor si está corriendo. No lanza. */
export async function stopEngine(): Promise<void> {
  if (!childProc) return;
  try {
    await childProc.kill();
    console.log("[engine-sidecar] motor parado ✓");
  } catch (e) {
    console.warn("[engine-sidecar] no se pudo parar:", e);
  }
  childProc = null;
}

/** ¿Hay un child process en memoria (no implica que esté sano)? */
export function hasEngineProcess(): boolean {
  return childProc !== null;
}

/**
 * Harness: arranca el motor con CUALQUIER GGUF que el usuario elija.
 *
 * Usa el mismo puerto del descriptor (el que el routing de "engine/" ya
 * conoce), mata nuestro motor previo para liberarlo y sirve el modelo bajo
 * un alias derivado del nombre del archivo. El caller lo registra después
 * como modelo custom (provider "engine") para que aparezca en el selector.
 *
 * Lanza si: no estamos en Tauri, el puerto está ocupado por otro proceso,
 * o el binario/GGUF no arrancan (timeout).
 */
export async function startEngineWithModel(
  ggufPath: string,
  opts: { alias?: string; timeoutMs?: number } = {}
): Promise<{ alias: string; endpoint: string }> {
  if (!inTauri()) {
    throw new Error("El motor local solo vive en la app de escritorio.");
  }
  const fileName = ggufPath.split(/[\\/]/).pop() ?? "modelo";
  const alias = (opts.alias ?? fileName).replace(/\.gguf$/i, "").replace(/\s+/g, "-");
  const endpoint = getEngineEndpoint() ?? "http://127.0.0.1:8090/v1";
  const portMatch = endpoint.match(/:(\d+)\/v1/);
  const port = portMatch ? portMatch[1] : "8090";

  // Liberar nuestro motor previo (si es nuestro, lo matamos).
  await stopEngine();
  // Si algo EXTERNO ocupa el puerto y está sano, no podemos arrancar ahí.
  if (await isEngineHealthy()) {
    throw new Error(
      `El puerto ${port} está ocupado por otro servidor. Ciérralo o cambia el endpoint del descriptor.`
    );
  }

  console.log(`[engine-sidecar] spawn llama-server GGUF propio "${alias}" (port ${port})`);
  let spawnFailed = false;
  const cmd = Command.create("llama-server", [
    "-m", ggufPath,
    "--jinja",
    "--alias", alias,
    "--host", "127.0.0.1",
    "--port", port,
  ]);
  cmd.on("error", (err: string) => {
    console.error("[engine-sidecar] error:", err);
    spawnFailed = true;
  });
  childProc = await cmd.spawn();

  const deadline = Date.now() + (opts.timeoutMs ?? 180_000);
  while (Date.now() < deadline) {
    if (spawnFailed) {
      childProc = null;
      throw new Error(
        "llama-server no arrancó. ¿Existe engine/bin/llama-server junto a la app? (en instalación desde fuente: repo/engine/bin)"
      );
    }
    if (await isEngineHealthy()) {
      console.log(`[engine-sidecar] motor propio sano ✓ (${alias})`);
      return { alias, endpoint };
    }
    await new Promise((r) => setTimeout(r, 800));
  }
  throw new Error(
    "Timeout esperando al motor — ¿cabe el modelo en la VRAM libre? (nvidia-smi)"
  );
}
