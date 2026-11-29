import { readPersistedSettingsState } from "./persist";
/**
 * Model Discovery — Depadua House (harness)
 *
 * Lista los modelos que un provider ofrece vía GET {baseUrl}/models
 * (estándar OpenAI-compatible) para que el usuario los añada al selector
 * con un click. Es la pieza que convierte "traje tu key" en "traje tu
 * catálogo": no hace falta escribir Model IDs a mano.
 *
 * Anthropic no expone /models públicamente → se lanza con mensaje claro.
 */

import { PROVIDERS, type ProviderId } from "./model-catalog";
import { envKeysConStore } from "./env-keys";
import type { ApiKeys, ApiBaseUrls } from "@/stores/settings";

/**
 * Lee keys y overrides de Base URL del store persistido, con MERGE de las
 * keys del keys-file/env (las del archivo cuentan aunque no estén en la UI).
 */
function readStored(): { keys: ApiKeys; baseUrls: ApiBaseUrls } {
  let storeKeys: ApiKeys = {};
  let baseUrls: ApiBaseUrls = {};
  try {
    const parsed = { state: readPersistedSettingsState() };
    storeKeys = parsed?.state?.apiKeys ?? {};
    baseUrls = parsed?.state?.apiBaseUrls ?? {};
  } catch {
    /* sin store: solo keys del archivo */
  }
  return { keys: envKeysConStore(storeKeys), baseUrls };
}

/**
 * Devuelve los model IDs que el provider sirve (ordenados, sin duplicados).
 * Lanza con error accionable si no hay Base URL o el provider no lista.
 */
export async function listProviderModels(
  providerId: ProviderId,
  opts: { signal?: AbortSignal } = {}
): Promise<string[]> {
  const cfg = PROVIDERS[providerId];
  if (!cfg) throw new Error(`provider desconocido: ${providerId}`);
  if (cfg.wireProtocol === "anthropic") {
    throw new Error(
      "Anthropic no lista sus modelos por API — añádelos a mano en «Modelos propios» (p.ej. claude-sonnet-4-5)."
    );
  }

  const { keys, baseUrls } = readStored();
  const ov = baseUrls[providerId];
  const baseUrl = ov && ov.trim() ? ov.trim() : cfg.baseUrl;
  if (!baseUrl) {
    throw new Error("falta la Base URL del provider — configúrala en su sección de Settings.");
  }

  const headers: Record<string, string> = {};
  const key = (keys as Record<string, string | undefined>)[cfg.keyField];
  if (key && key.trim()) headers.Authorization = `Bearer ${key.trim()}`;

  const res = await fetch(`${baseUrl}/models`, {
    method: "GET",
    headers,
    signal: opts.signal ?? AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`${providerId} ${res.status}: ${text.slice(0, 120) || res.statusText}`);
  }
  const data = await res.json();
  const ids: string[] = (data?.data ?? [])
    .map((m: unknown) => (m as { id?: unknown })?.id)
    .filter((id: unknown): id is string => typeof id === "string" && id.length > 0);
  return [...new Set(ids)].sort((a, b) => a.localeCompare(b));
}
