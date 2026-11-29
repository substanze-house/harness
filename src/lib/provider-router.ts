import { getEngineEndpoint } from './descriptor';
import { findModel, type ModelEntry } from './model-catalog';
import { connectionForModel, type ProviderConnection } from "./provider-connections";
/**
 * Provider Router — Substance
 *
 * Dado un model-string ("deepseek/deepseek-chat", "anthropic/claude-sonnet-4-5",
 * "ollama/llama3.2:3b"), resuelve a qué endpoint ir, con qué key y qué
 * wire protocol hablar. Es el único sitio que sabe cómo enrutar — ai-client
 * lo consulta y construye la instancia SEED (o el adapter Anthropic) bajo
 * demanda.
 *
 * No toca seed.ts: SEED sigue siendo single-cloud por invocación. Aquí
 * decidimos QUÉ cloud le pasamos en cada llamada.
 */

import { PROVIDERS, parseModelId, type ProviderId, type WireProtocol } from "./model-catalog";
import type { ApiKeys, ApiBaseUrls } from "@/stores/settings";

export interface ResolvedProvider {
  providerId: ProviderId;
  baseUrl: string;
  apiKey: string | undefined;
  wireProtocol: WireProtocol;
  modelId: string; // lo que la API espera en el campo `model`
}

/** Lee la key correcta del objeto ApiKeys para un provider. */
function keyForProvider(providerId: ProviderId, keys: ApiKeys): string | undefined {
  const cfg = PROVIDERS[providerId];
  const k = keys[cfg.keyField];
  if (k) return k;
  // Back-compat: el campo legacy "MiniMax" (capital) puede tener la key de minimax.
  if (providerId === "minimax" && keys.MiniMax) return keys.MiniMax;
  return undefined;
}

/** Base URL efectiva: override del usuario > default del catálogo. Un override vacío se ignora. */
function baseUrlForProvider(providerId: ProviderId, overrides: ApiBaseUrls): string {
  const cfg = PROVIDERS[providerId];
  const ov = overrides[providerId];
  return ov && ov.trim() ? ov.trim() : providerId === "engine" ? getEngineEndpoint() || cfg.baseUrl : cfg.baseUrl;
}

/**
 * Resuelve un model-string a endpoint + key + protocol.
 * Devuelve null si el model-string no es parseable (formato "provider/modelId").
 * Para modelos locales detectados por discovery (sin "/"), el caller debe
 * usar el path SEED directo.
 */
export function resolveProvider(
  model: string,
  keys: ApiKeys,
  baseUrls: ApiBaseUrls,
  connections: ProviderConnection[] = [],
  models: ModelEntry[] = []
): ResolvedProvider | null {
  const connection = connectionForModel(model, connections);
  if (connection) {
    const modelId = model.slice(model.indexOf('/') + 1);
    if (!connection.models.some(m => m.modelId === modelId)) return null;
    return { providerId: 'custom', baseUrl: connection.baseUrl.replace(/\/+$/, ''), apiKey: connection.apiKey || undefined, wireProtocol: connection.wireProtocol, modelId };
  }
  const parsed = parseModelId(model);
  if (!parsed) return null;
  const { provider: providerId, modelId } = parsed;
  const cfg = PROVIDERS[providerId];
  return {
    providerId,
    baseUrl: baseUrlForProvider(providerId, baseUrls),
    apiKey: keyForProvider(providerId, keys),
    wireProtocol: cfg.wireProtocol,
    modelId: findModel(model, models)?.modelId ?? modelId,
  };
}

/** ¿Tiene este provider una key configurada? (para mostrar estado en UI). */
export function providerHasKey(
  providerId: ProviderId,
  keys: ApiKeys
): boolean {
  return Boolean(keyForProvider(providerId, keys));
}

/**
 * Providers que corren en localhost o que por defecto no exigen key
 * (el runtime local de Contexto no pide key; el gateway cloud sí, y si
 * el usuario la pone, se usa).
 */
const LOCAL_PROVIDERS: ProviderId[] = ["ollama", "engine", "lmstudio", "contexto"];

/** ¿La URL apunta a la máquina local? (localhost / 127.0.0.1) */
export function isLocalUrl(url: string): boolean {
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test((url ?? "").trim());
}

/** ¿El modelo necesita key para funcionar? Locales no; remotos sí. */
export function modelNeedsKey(model: string): boolean {
  const parsed = parseModelId(model);
  if (!parsed) return true; // si no sabemos, asumimos que sí
  return !LOCAL_PROVIDERS.includes(parsed.provider);
}

/**
 * ¿El modelo está listo para usarse? (tiene key si la necesita).
 * Los modelos locales se consideran listos siempre — SEED discovery decidirá
 * si están encendidos.
 */
export function isModelReady(model: string, keys: ApiKeys): boolean {
  if (!modelNeedsKey(model)) return true;
  const parsed = parseModelId(model);
  if (!parsed) return false;
  return providerHasKey(parsed.provider, keys);
}
