import { LocalOrchestratorStatus } from '@/components/orchestrator/LocalOrchestratorStatus';
import { uiText as ui, uiFormat } from '@/lib/ui-locale';
import { useUiLanguage } from '@/lib/use-ui-language';
import { ModelConnectionStatus } from './ModelConnectionStatus';
import { useEffect, useRef, useState } from 'react';
import { Plus, Server, Trash2, Loader2, X } from 'lucide-react';
import { useSettings } from '@/stores/settings';
import { allModels, PROVIDERS, isAutomaticModel, type ModelEntry, type ProviderId } from '@/lib/model-catalog';
import { connectionModelId, discoverConnectionModels, validateConnection, type ProviderConnection } from '@/lib/provider-connections';
import { envKeysConStore } from '@/lib/env-keys';
import { resetSeed } from '@/lib/ai-client';
import { getEngineEndpoint } from '@/lib/descriptor';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ModelPicker } from './ModelPicker';

const profile = { razonamiento: 3, codigo: 3, escritura: 3, velocidad: 3, coste: 3 };
function modelRow(connectionId: string, provider: ProviderId, modelId = '', label = modelId): ModelEntry {
  return { id: connectionModelId(connectionId, modelId), modelId, label, provider, tier: 'barato', profile: { ...profile }, custom: true, vision: false };
}
function newConnection(provider: ProviderId): ProviderConnection {
  const id = `p-${crypto.randomUUID()}`;
  const cfg = PROVIDERS[provider];
  return { id, label: provider === 'custom' ? '' : cfg.label, provider, baseUrl: provider === 'engine' ? getEngineEndpoint() || cfg.baseUrl : cfg.baseUrl, wireProtocol: cfg.wireProtocol, apiKey: '', models: allModels().filter(m => m.provider === provider && !isAutomaticModel(m)).map(m => ({ ...m, id: connectionModelId(id, m.modelId), custom: true })) };
}

export function ModelsSettings() {
  useUiLanguage();
  const settings = useSettings();
  const { connections, apiKeys, apiBaseUrls, customModels, defaultModel, setDefaultModel, orchestratorModel, setOrchestratorModel } = settings;
  const [draft, setDraft] = useState<ProviderConnection | null>(null);
  const [legacy, setLegacy] = useState<ProviderId | null>(null);
  const [mode, setMode] = useState<'catalog' | 'custom'>('catalog');
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [candidates, setCandidates] = useState<string[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  const effectiveKeys = envKeysConStore(apiKeys);
  const existing = (Object.keys(PROVIDERS) as ProviderId[]).filter(id => {
    const cfg = PROVIDERS[id];
    return !!effectiveKeys[cfg.keyField] || !!apiBaseUrls[id] || customModels.some(m => !m.id.startsWith('connection-') && m.provider === id);
  });
  const patch = (value: Partial<ProviderConnection>) => {
    setDraft(d => d ? { ...d, ...value } : d); setError(''); setStatus('');
    if ('baseUrl' in value || 'apiKey' in value || 'wireProtocol' in value) { setCandidates([]); setSelected([]); }
  };
  const open = (connection: ProviderConnection, legacyId: ProviderId | null = null) => {
    setDraft(structuredClone(connection)); setLegacy(legacyId); setMode(connection.provider === 'custom' ? 'custom' : 'catalog');
    setError(''); setStatus(''); setCandidates([]); setSelected([]); setSearch('');
  };
  const save = () => {
    if (!draft) return;
    const normalized = { ...draft, label: draft.label.trim(), baseUrl: draft.baseUrl.trim().replace(/\/+$/, ''), apiKey: draft.apiKey.trim(), models: draft.models.map(m => ({ ...m, modelId: m.modelId.trim(), label: m.label.trim(), id: connectionModelId(draft.id, m.modelId.trim()) })) };
    const failure = validateConnection(normalized);
    if (failure) { setError(failure); return; }
    if (legacy) {
      settings.setApiKey(PROVIDERS[legacy].keyField, normalized.apiKey);
      settings.setProviderBaseUrl(legacy, normalized.baseUrl);
      // Overrides keep stable legacy IDs, including factory models referenced by chats.
      for (const m of normalized.models) settings.addCustomModel({ ...m, id: `${legacy}/${m.modelId}`, provider: legacy });
    } else settings.saveConnection(normalized);
    resetSeed(); setDraft(null); setStatus(ui('Proveedor guardado. Tus modelos seleccionados se mantienen.'));
  };
  const discover = async () => {
    if (!draft) return;
    let url: URL;
    try { url = new URL(draft.baseUrl); if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) throw new Error(); }
    catch { setError('Escribe primero una dirección HTTP o HTTPS válida.'); return; }
    setBusy(true); setError(''); setStatus(''); setCandidates([]); setSelected([]);
    const controller = new AbortController(); abort.current = controller;
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const fallbackKey = legacy ? envKeysConStore({})[PROVIDERS[legacy].keyField] ?? '' : '';
      const ids = (await discoverConnectionModels({ ...draft, apiKey: draft.apiKey || fallbackKey }, controller.signal)).filter(id => !isAutomaticModel({ provider: draft.provider, modelId: id }));
      setCandidates(ids); setStatus(uiFormat('Conexión comprobada: {0} modelos disponibles.', [ids.length]));
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { clearTimeout(timeout); setBusy(false); abort.current = null; }
  };
  const updateModel = (index: number, values: Partial<ModelEntry>) => {
    if (draft) patch({ models: draft.models.map((m, i) => i === index ? { ...m, ...values, id: connectionModelId(draft.id, values.modelId ?? m.modelId) } : m) });
  };
  return <Card>
    <CardHeader><CardTitle>{ui("Modelos y proveedores")}</CardTitle><CardDescription>{ui("Conecta un proveedor del catálogo o una API propia. Cada conexión conserva su dirección, autenticación y modelos.")}</CardDescription></CardHeader>
    <CardContent className="space-y-5">
      <div className="settings-model-choices grid sm:grid-cols-2 gap-3 rounded-xl bg-muted/40 p-3">
        <div className="settings-model-choice space-y-2 min-w-0"><p className="model-picker-caption">{ui("Conversaciones nuevas")}</p><ModelPicker label={ui("Modelo para nuevos chats")} value={defaultModel} onChange={setDefaultModel} /><ModelConnectionStatus model={defaultModel} /></div>
        <div className="settings-model-choice space-y-2 min-w-0"><p className="model-picker-caption">{ui("Orquestador local")}</p><LocalOrchestratorStatus /></div>
      </div>
      <div className="space-y-2">
        {existing.map(id => <div key={id} className="provider-row flex items-center gap-3 rounded-xl border border-line px-4 py-3">
          <Server className="h-4 w-4 text-muted-foreground" /><div className="flex-1 min-w-0"><p className="text-sm font-medium">{ui(PROVIDERS[id].label)}</p><p className="text-xs text-muted-foreground">{effectiveKeys[PROVIDERS[id].keyField] ? ui('Credencial configurada') : ui('Configuración existente')} {ui("· Comprueba el modelo elegido arriba")}</p></div>
          <Button size="sm" variant="outline" disabled={!!draft} onClick={() => {
            const connection = newConnection(id);
            const entries = allModels(customModels).filter(m => m.provider === id && !m.id.startsWith('connection-') && !isAutomaticModel(m));
            open({ ...connection, baseUrl: apiBaseUrls[id] || PROVIDERS[id].baseUrl, apiKey: apiKeys[PROVIDERS[id].keyField] ?? '', models: entries.map(m => ({ ...m, id: connectionModelId(connection.id, m.modelId) })) }, id);
          }}>{ui("Editar")}</Button>
        </div>)}
        {connections.map(connection => <div key={connection.id} className="provider-row flex items-center gap-3 rounded-xl border border-line px-4 py-3">
          <Server className="h-4 w-4 text-brand-400" /><div className="flex-1 min-w-0"><p className="text-sm font-medium truncate">{connection.label}</p><p className="text-xs text-muted-foreground">{connection.models.length} {ui("modelos · Comprueba el modelo elegido arriba")}</p></div>
          <Button size="sm" variant="outline" disabled={!!draft} onClick={() => open(connection)}>{ui("Editar")}</Button>
          <Button size="sm" variant="ghost" disabled={!!draft} aria-label={uiFormat("Eliminar {0}", [connection.label])} onClick={() => {
            if (confirm(uiFormat("¿Eliminar la conexión «{0}»? Los chats se conservarán; tendrás que elegir otro modelo si la usaban.", [connection.label]))) { settings.removeConnection(connection.id); resetSeed(); }
          }}><Trash2 className="h-4 w-4" /></Button>
        </div>)}
        {!existing.length && !connections.length && <p className="text-sm text-muted-foreground py-3">{ui("Añade tu primer proveedor. También puedes usar los motores locales de abajo.")}</p>}
      </div>
      {!draft && <Button variant="outline" onClick={() => open(newConnection('deepseek'))}><Plus className="h-4 w-4 mr-2" />{ui("Añadir proveedor")}</Button>}
      {draft && <div className="provider-editor rounded-xl border border-line bg-muted/30 p-4 space-y-4">
        <div className="flex justify-between items-center"><h3 className="font-semibold">{legacy || connections.some(c => c.id === draft.id) ? ui('Editar proveedor') : ui('Añadir proveedor')}</h3><Button variant="ghost" size="icon" disabled={busy} aria-label={ui("Cancelar edición")} onClick={() => setDraft(null)}><X className="h-4 w-4" /></Button></div>
        <fieldset disabled={busy} className="space-y-4">
          {!legacy && !connections.some(c => c.id === draft.id) && <div className="flex rounded-lg bg-muted p-1 gap-1">
            <Button variant={mode === 'catalog' ? 'secondary' : 'ghost'} className="flex-1" onClick={() => { setMode('catalog'); setDraft(newConnection('deepseek')); setError(''); setStatus(''); setCandidates([]); }}>{ui("Proveedor del catálogo")}</Button>
            <Button variant={mode === 'custom' ? 'secondary' : 'ghost'} className="flex-1" onClick={() => { setMode('custom'); setDraft(newConnection('custom')); setError(''); setStatus(''); setCandidates([]); }}>{ui("API personalizada")}</Button>
          </div>}
          {mode === 'catalog' && !legacy && !connections.some(c => c.id === draft.id) && <label className="block space-y-1 text-sm">{ui("Proveedor")}<select aria-label={ui("Proveedor")} className="w-full rounded-md border bg-background p-2" value={draft.provider} onChange={e => { setDraft(newConnection(e.target.value as ProviderId)); setCandidates([]); setStatus(''); setError(''); }}>
            {Object.values(PROVIDERS).filter(p => p.id !== 'custom').map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select></label>}
          <label className="block space-y-1 text-sm">{ui("Nombre de la conexión")}<Input aria-label={ui("Nombre de la conexión")} value={draft.label} onChange={e => patch({ label: e.target.value })} placeholder={ui("Por ejemplo, mi servidor local")} /></label>
          <label className="block space-y-1 text-sm">{ui("Clave de API")}<Input aria-label={ui("Clave de API")} type="password" autoComplete="new-password" value={draft.apiKey} onChange={e => patch({ apiKey: e.target.value })} placeholder={legacy && effectiveKeys[PROVIDERS[legacy].keyField] && !apiKeys[PROVIDERS[legacy].keyField] ? ui('Se usa la credencial del archivo de configuración') : ui('Opcional para servidores locales')} /></label>
          <details open={mode === 'custom'}><summary className="cursor-pointer text-sm font-medium">{ui("Configuración de la conexión")}</summary><div className="space-y-3 pt-3">
            <label className="block space-y-1 text-sm">{ui("Dirección del servicio")}<Input aria-label={ui("Dirección del servicio")} value={draft.baseUrl} onChange={e => patch({ baseUrl: e.target.value })} placeholder="http://localhost:8000/v1" /></label>
            <label className="block space-y-1 text-sm">{ui("Protocolo")}<select aria-label={ui("Protocolo")} disabled={!!legacy} value={draft.wireProtocol} className="w-full rounded-md border bg-background p-2" onChange={e => patch({ wireProtocol: e.target.value as 'openai' | 'anthropic' })}><option value="openai">{ui("OpenAI Chat Completions (compatible)")}</option><option value="anthropic">Anthropic Messages</option></select></label>
          </div></details>
          <div className="flex flex-wrap gap-2 items-center"><h4 className="font-medium text-sm flex-1">{ui("Modelos de esta conexión")}</h4><Button variant="outline" size="sm" onClick={discover}>{busy && <Loader2 className="h-3 w-3 mr-1 animate-spin" />}{ui("Detectar y comprobar")}</Button><Button variant="outline" size="sm" onClick={() => patch({ models: [...draft.models, modelRow(draft.id, draft.provider)] })}>{ui("Añadir modelo")}</Button></div>
          <div className="space-y-2">
            {draft.models.map((model, index) => <div key={index} className="rounded-lg border border-line p-3 space-y-2">
              <div className="provider-model-fields grid grid-cols-[1fr_1fr_auto] gap-2"><Input aria-label={uiFormat("Identificador del modelo {0}", [index + 1])} placeholder={ui("Identificador API")} value={model.modelId} onChange={e => updateModel(index, { modelId: e.target.value, ...(model.label === model.modelId ? { label: e.target.value } : {}) })} /><Input aria-label={uiFormat("Nombre del modelo {0}", [index + 1])} placeholder={ui("Nombre visible")} value={model.label} onChange={e => updateModel(index, { label: e.target.value })} /><Button variant="ghost" size="icon" aria-label={uiFormat("Quitar modelo {0}", [index + 1])} onClick={() => patch({ models: draft.models.filter((_, i) => i !== index) })}><X className="h-4 w-4" /></Button></div>
              <details><summary className="text-xs text-muted-foreground cursor-pointer">{ui("Capacidades y límites")}</summary><div className="grid sm:grid-cols-2 gap-3 pt-3">
                <label className="text-xs space-y-1">{ui("Ventana de contexto")}<Input aria-label={uiFormat("Contexto del modelo {0}", [index + 1])} type="number" min="1" step="1" value={model.contextWindow ?? ''} onChange={e => updateModel(index, { contextWindow: e.target.value ? Number(e.target.value) : undefined })} /></label>
                <label className="text-xs space-y-1">{ui("Máximo de salida")}<Input aria-label={uiFormat("Salida máxima del modelo {0}", [index + 1])} type="number" min="1" step="1" value={model.maxOutputTokens ?? ''} onChange={e => updateModel(index, { maxOutputTokens: e.target.value ? Number(e.target.value) : undefined })} /></label>
                <label className="text-xs space-y-1">{ui("Esfuerzos admitidos (vacío = predeterminado)")}<Input aria-label={uiFormat("Esfuerzos del modelo {0}", [index+1])} placeholder="low, medium, high" value={model.reasoning?.supportedEfforts.join(', ') ?? ''} onChange={e=>{const levels=e.target.value.split(',').map(x=>x.trim()).filter(Boolean);updateModel(index,{reasoning:levels.length?{parameter:model.reasoning?.parameter ?? 'reasoning',supportedEfforts:levels}:undefined});}} /></label>
                {model.reasoning&&<label className="text-xs space-y-1">{ui("Formato de esfuerzo")}<select className="w-full border rounded bg-background p-2" value={model.reasoning.parameter} onChange={e=>updateModel(index,{reasoning:{...model.reasoning!,parameter:e.target.value as 'reasoning'|'reasoning_effort'}})}><option value="reasoning">OpenRouter: reasoning.effort</option><option value="reasoning_effort">{ui("Compatible: reasoning_effort")}</option></select></label>}
                <label className="text-xs flex gap-2 items-center"><input type="checkbox" checked={model.vision === true} onChange={e => updateModel(index, { vision: e.target.checked })} />{ui("Acepta imágenes")}</label>
              </div></details>
            </div>)}
          </div>
          {candidates.length > 0 && <div className="space-y-2 rounded-lg bg-muted p-3"><Input aria-label={ui("Buscar modelos detectados")} placeholder={ui("Filtrar modelos detectados…")} value={search} onChange={e => setSearch(e.target.value)} /><div className="max-h-48 overflow-y-auto">{candidates.filter(id => id.toLowerCase().includes(search.toLowerCase())).map(id => <label key={id} className="flex items-center gap-2 text-xs py-1"><input type="checkbox" checked={selected.includes(id)} onChange={e => setSelected(s => e.target.checked ? [...s, id] : s.filter(x => x !== id))} />{id}</label>)}</div><Button variant="outline" size="sm" disabled={!selected.length} onClick={() => { patch({ models: [...draft.models, ...selected.filter(id => !draft.models.some(m => m.modelId === id)).map(id => modelRow(draft.id, draft.provider, id))] }); setCandidates([]); setSelected([]); }}>{ui("Añadir seleccionados (")}{selected.length})</Button></div>}
          <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => { setDraft(null); setError(''); setStatus(''); }}>{ui("Cancelar")}</Button><Button onClick={save}>{ui("Aplicar")}</Button></div>
        </fieldset>
      </div>}
      {error && <p role="alert" className="text-sm text-red-400">{ui(error)}</p>}
      {status && <p role="status" className="text-sm text-muted-foreground">{ui(status)}</p>}
    </CardContent>
  </Card>;
}
