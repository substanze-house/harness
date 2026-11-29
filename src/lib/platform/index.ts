/**
 * Punto único de acceso a la plataforma.
 *
 * Detecta Tauri sin importar su runtime (`window.__TAURI_INTERNALS__` lo
 * inyecta el webview) para que el bundle web no dependa de `isTauri()`.
 */
import { desktopPlatform } from "./desktop";
import { webPlatform } from "./web";
import type { Platform } from "./types";

export const isDesktopRuntime: boolean =
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export const platform: Platform = isDesktopRuntime ? desktopPlatform : webPlatform;

export type { ChatFolder, ChatPermission, FileAction, PickFileOptions, Platform } from "./types";
