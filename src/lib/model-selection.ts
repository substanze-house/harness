import { uiText as ui, uiFormat } from './ui-locale';
import { allModels, findModel, PROVIDERS, isAutomaticModel, type ModelEntry, type ProviderId } from './model-catalog';
import { connectionForModel, discoverConnectionModels, discoverConnectionCatalog, type ProviderConnection } from './provider-connections';
import { resolveProvider, isLocalUrl } from './provider-router';
import { readPersistedSettingsState } from './persist';
import { envKeysConStore } from './env-keys';
import type { ApiKeys, ApiBaseUrls } from '@/stores/settings';

function snapshot() {
  const state = readPersistedSettingsState();
  return {
    keys: envKeysConStore((state.apiKeys ?? {}) as ApiKeys),
    urls: (state.apiBaseUrls ?? {}) as ApiBaseUrls,
    connections: (Array.isArray(state.connections) ? state.connections : []) as ProviderConnection[],
    models: (Array.isArray(state.customModels) ? state.customModels : []) as ModelEntry[],
  };
}

export { isAutomaticModel } from './model-catalog';

export interface ProviderChoice { id: string; name: string; configured: boolean }

function choiceRoute(id: string) {
  const s = snapshot();
  const connection = s.connections.find(c => `connection-${c.id}` === id);
  const representative = connection?.models[0]?.id ?? `${id}/__catalog__`;
  return resolveProvider(representative, s.keys, s.urls, s.connections, s.models);
}

export function providerChoices(): ProviderChoice[] {
  const s = snapshot();
  return [
    ...Object.values(PROVIDERS).map(p => ({ id: p.id, name: p.label })),
    ...s.connections.map(c => ({ id: `connection-${c.id}`, name: c.label })),
  ].map(p => { const r = choiceRoute(p.id); return { ...p, configured: !!r?.baseUrl && (!!r.apiKey?.trim() || isLocalUrl(r.baseUrl)) }; });
}

export function providerChoiceId(model: string): string { return model.includes('/') ? model.slice(0, model.indexOf('/')) : ''; }

function credentialTag(value: string): string {
  let hash = 2166136261;
  for (const ch of value) hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619);
  return (hash >>> 0).toString(36);
}

export function describeSelection(model: string) {
  const s = snapshot();
  const entry = findModel(model, s.models);
  const connection = connectionForModel(model, s.connections);
  const r = resolveProvider(model, s.keys, s.urls, s.connections, s.models);
  const provider = connection?.label ?? (entry ? PROVIDERS[entry.provider]?.label : undefined) ?? 'Sin proveedor';
  let address = '';
  try { const u = new URL(r?.baseUrl ?? ''); address = u.origin + u.pathname; } catch { /* missing configuration */ }
  return {
    provider, modelName: entry?.label ?? 'Sin modelo', modelId: entry?.modelId ?? '', address,
    choiceId: providerChoiceId(model),
    concrete: !!entry && !isAutomaticModel(entry),
    configured: !!r?.baseUrl && (!!r.apiKey?.trim() || isLocalUrl(r.baseUrl)),
    healthKey: JSON.stringify([model, r?.baseUrl ?? '', r?.wireProtocol ?? '', credentialTag(r?.apiKey ?? '')]),
  };
}

export async function fetchChoiceModels(choiceId: string, signal?: AbortSignal): Promise<string[]> {
  const r = choiceRoute(choiceId);
  if (!r?.baseUrl) throw new Error(ui("Configura la dirección del proveedor en Ajustes."));
  if (!r.apiKey && !isLocalUrl(r.baseUrl)) throw new Error(ui("Configura la credencial del proveedor en Ajustes."));
  return discoverConnectionModels({ baseUrl: r.baseUrl, apiKey: r.apiKey ?? '', wireProtocol: r.wireProtocol }, signal);
}

export function modelFromChoice(choiceId: string, modelId: string): ModelEntry {
  const s = snapshot();
  const id = `${choiceId}/${modelId}`;
  const existing = findModel(id, s.models);
  const connection = s.connections.find(c => `connection-${c.id}` === choiceId);
  return existing ?? { id, modelId, label: modelId, provider: connection?.provider ?? choiceId as ProviderId, tier: 'barato', custom: true, vision: false, profile: { razonamiento: 3, codigo: 3, escritura: 3, velocidad: 3, coste: 3 } };
}

export function concreteModelsForChoice(choiceId: string, extra: ModelEntry[] = []): ModelEntry[] {
  const s = snapshot();
  return [...new Map([...allModels(s.models), ...extra].filter(m => providerChoiceId(m.id) === choiceId && !isAutomaticModel(m)).map(m => [m.id, m])).values()];
}

export async function fetchChoiceModelEntries(choiceId:string,signal?:AbortSignal):Promise<ModelEntry[]> {
 const r=choiceRoute(choiceId);if(!r?.baseUrl)throw new Error(ui("Configura el proveedor."));
 const catalog=await discoverConnectionCatalog({baseUrl:r.baseUrl,apiKey:r.apiKey ?? '',wireProtocol:r.wireProtocol},signal);
 return catalog.map(info=>({...modelFromChoice(choiceId,info.id),...info.name?{label:info.name}:{},...info.reasoning?{reasoning:info.reasoning}:{}}));
}
