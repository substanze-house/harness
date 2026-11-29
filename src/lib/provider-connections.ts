import { uiText as ui } from './ui-locale';
import { isAutomaticModel } from './model-catalog';
import { ProviderRequestError } from './provider-error';
import type { ModelEntry, ProviderId, WireProtocol } from './model-catalog';

/** An independent endpoint; two connections may use the same vendor. */
export interface ProviderConnection {
  id: string;
  label: string;
  provider: ProviderId;
  baseUrl: string;
  wireProtocol: WireProtocol;
  apiKey: string;
  models: ModelEntry[];
}

export function connectionModelId(connectionId: string, modelId: string): string {
  return `connection-${connectionId}/${modelId}`;
}

export function connectionForModel(model: string, connections: ProviderConnection[]): ProviderConnection | undefined {
  return connections.find(c => model.startsWith(`connection-${c.id}/`));
}

export function validateConnection(connection: ProviderConnection): string | null {
  if (!/^[a-z][a-z0-9-]*$/.test(connection.id)) return ui('Usa un identificador con letras minúsculas, números y guiones.');
  if (!connection.label.trim()) return ui('Escribe un nombre para la conexión.');
  try {
    const url = new URL(connection.baseUrl);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) throw new Error();
  } catch { return ui('Escribe una dirección HTTP o HTTPS sin credenciales, parámetros ni fragmentos.'); }
  if (!['openai', 'anthropic'].includes(connection.wireProtocol)) return ui('Protocolo no compatible.');
  if (connection.apiKey && !/^[\x21-\x7e]+$/.test(connection.apiKey)) return ui('La clave contiene caracteres no válidos.');
  if (!connection.models.length) return ui('Añade al menos un modelo.');
  const ids = new Set<string>();
  for (const model of connection.models) {
    if (isAutomaticModel(model)) return ui("Elige un modelo concreto. Las rutas automáticas no se admiten.");
    if (!model.modelId.trim() || !model.label.trim() || ids.has(model.modelId)) return ui('Cada modelo necesita un identificador único y un nombre.');
    if (model.id !== connectionModelId(connection.id, model.modelId)) return ui('El modelo no pertenece a esta conexión.');
    ids.add(model.modelId);
    for (const n of [model.contextWindow, model.maxOutputTokens]) {
      if (n !== undefined && (!Number.isSafeInteger(n) || n <= 0)) return ui('Los límites de tokens deben ser enteros positivos.');
    }
  }
  return null;
}

/** Explicit draft discovery: never saves or changes a selected model. */
export async function discoverConnectionCatalog(connection: Pick<ProviderConnection, 'baseUrl' | 'wireProtocol' | 'apiKey'>, signal?: AbortSignal): Promise<Array<{id: string; name?: string; reasoning?: ModelEntry["reasoning"]}>> {
  const base = connection.baseUrl.replace(/\/+$/, '');
  const headers: Record<string, string> = {};
  if (connection.wireProtocol === 'anthropic') {
    headers['anthropic-version'] = '2023-06-01';
    headers['anthropic-dangerous-direct-browser-access'] = 'true';
    if (connection.apiKey) headers['x-api-key'] = connection.apiKey;
  } else if (connection.apiKey) headers.Authorization = `Bearer ${connection.apiKey}`;
  const url = connection.wireProtocol === 'anthropic' ? `${base.replace(/\/v1$/, '')}/v1/models` : `${base}/models`;
  const res = await fetch(url, { headers, signal: signal ?? AbortSignal.timeout(12000) });
  if (!res.ok) throw new ProviderRequestError(res.status);
  const json = await res.json();
  if (!Array.isArray(json.data)) throw new Error(ui("El proveedor no devolvió una lista compatible. Añade los modelos manualmente."));
  const efforts=['none','minimal','low','medium','high','xhigh','max'];
  const catalog = json.data.filter((m: any) => typeof m?.id === 'string' && m.id.trim()).map((m: any) => {
    const declared=m.reasoning?.supported_efforts;
    const supported=declared===null?efforts:Array.isArray(declared)?declared.filter((v: unknown)=>typeof v==='string'&&efforts.includes(v)):[];
    const levels=m.reasoning?.mandatory?supported.filter((v: string)=>v!=='none'):supported;
    return {id:m.id,...typeof m.name==='string'?{name:m.name}:{},...levels.length?{reasoning:{parameter:'reasoning' as const,supportedEfforts:levels}}:{}};
  });
  return [...new Map<string,{id:string;name?:string;reasoning?:ModelEntry['reasoning']}>(catalog.map((m: any)=>[m.id,m])).values()].sort((a,b)=>a.id.localeCompare(b.id));
}

export async function discoverConnectionModels(connection: Pick<ProviderConnection,'baseUrl'|'wireProtocol'|'apiKey'>,signal?:AbortSignal):Promise<string[]> {
 return (await discoverConnectionCatalog(connection,signal)).map(m=>m.id);
}
