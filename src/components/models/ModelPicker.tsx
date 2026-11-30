import { uiText as ui } from '@/lib/ui-locale';
import { useUiLanguage } from '@/lib/use-ui-language';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, ChevronDown, Cpu } from 'lucide-react';
import { useSettings } from '@/stores/settings';
import type { ModelEntry } from '@/lib/model-catalog';
import { concreteModelsForChoice, describeSelection, fetchChoiceModels, fetchChoiceModelEntries, isAutomaticModel, modelFromChoice, providerChoiceId, providerChoices } from '@/lib/model-selection';
import { friendlyProviderError } from '@/lib/provider-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';

export function ModelPicker({ value, onChange, label, disabled = false, compact = false, open: controlledOpen, onOpenChange, showTrigger = true }: {
  value: string; onChange: (value: string) => void; label: string; disabled?: boolean; compact?: boolean;
  open?: boolean; onOpenChange?: (open: boolean) => void; showTrigger?: boolean;
}) {
  useUiLanguage();
  const settings = useSettings();
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = controlledOpen ?? uncontrolledOpen;
  const setOpenState = (next: boolean) => {
    if (controlledOpen === undefined) setUncontrolledOpen(next);
    onOpenChange?.(next);
  };
  const [choice, setChoice] = useState('');
  const [selected, setSelected] = useState('');
  const [query, setQuery] = useState('');
  const [extra, setExtra] = useState<ModelEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const controller = useRef<AbortController | null>(null);
  const generation = useRef(0);
  const navigate = useNavigate();
  const current = describeSelection(value);
  const providers = providerChoices().filter(p => p.configured);
  const provider = providers.find(p => p.id === choice);
  const models = concreteModelsForChoice(choice, extra);
  const draft = models.find(m => m.id === selected);
  const close = (next: boolean) => { if (!next) { generation.current++; controller.current?.abort(); } setOpenState(next); };
  const load = async () => {
    const version = ++generation.current;
    const abort = new AbortController(); controller.current = abort;
    const timeout = setTimeout(() => abort.abort(), 12000);
    setBusy(true); setError('');
    try {
      const entries = await fetchChoiceModelEntries(choice, abort.signal);
      if (version !== generation.current) return;
      setExtra(entries.filter(m => !isAutomaticModel(m)));
      if (!entries.length) setError('El proveedor no publica modelos. Puedes declarar su identificador en Ajustes.');
    } catch (e) { if (version === generation.current) setError(friendlyProviderError(e).message); }
    finally { clearTimeout(timeout); if (version === generation.current) setBusy(false); }
  };
  const apply = () => {
    if (!draft || isAutomaticModel(draft) || !provider?.configured) return;
    const connection = settings.connections.find(c => `connection-${c.id}` === choice);
    if(connection) settings.saveConnection({...connection,models:[...connection.models.filter(m=>m.id!==draft.id&&!isAutomaticModel(m)),draft]});
    else settings.addCustomModel(draft);
    onChange(draft.id); close(false);
  };
  return <>
    {showTrigger && <Button variant="outline" size="sm" disabled={disabled} aria-label={`${label}: ${current.concrete ? current.modelName : ui('Elegir proveedor y modelo')}`} onClick={() => {
      setChoice(providerChoiceId(value)); setSelected(current.concrete ? value : ''); setQuery(''); setExtra([]); setError(''); setBusy(false); close(true);
    }} className={`h-auto min-h-10 max-w-[350px] gap-2 text-left ${compact ? "composer-model-trigger" : ""}`}>
      <Cpu className="model-picker-icon h-4 w-4 shrink-0 text-brand-400" />
      <span className="min-w-0"><span className="model-picker-label block text-[10px] text-muted-foreground">{label}</span><span className="model-picker-name block truncate text-xs">{current.concrete ? `${current.provider} · ${current.modelName}` : ui('Elegir proveedor y modelo')}</span></span><ChevronDown className="h-3 w-3 shrink-0" />
    </Button>}
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-w-xl max-h-[85vh] flex flex-col">
        <DialogHeader><DialogTitle>{label}</DialogTitle><DialogDescription>{ui("Elige el proveedor y después un modelo concreto. Solo se guarda al pulsar «Usar este modelo». No se cambia automáticamente si falla.")}</DialogDescription></DialogHeader>
        <label className="space-y-1 text-sm">{ui("1. Proveedor / conexión")}<select aria-label={ui("Proveedor del modelo")} value={choice} className="w-full rounded-md border bg-background p-2" onChange={e => {
          generation.current++; controller.current?.abort(); setChoice(e.target.value); setSelected(''); setExtra([]); setQuery(''); setError(''); setBusy(false);
        }}><option value="">{ui("Selecciona un proveedor")}</option>{providers.map(p => <option key={p.id} value={p.id}>{p.id.startsWith('connection-') ? p.name : ui(p.name)}{p.configured ? '' : ui(' · sin configurar')}</option>)}</select></label>
        {choice && <>
          {!provider?.configured && <p role="status" className="text-xs text-amber-500">{ui("Configura la dirección y la credencial de este proveedor en Ajustes.")}</p>}
          <div className="flex items-center gap-2"><span className="text-sm flex-1">{ui("2. Modelo concreto")}</span><Button size="sm" variant="outline" disabled={busy || !provider?.configured} onClick={() => void load()}>{busy ? ui('Cargando modelos…') : ui('Cargar modelos del proveedor')}</Button></div>
          <Input aria-label={ui("Buscar modelos")} placeholder={ui("Buscar por nombre o identificador exacto…")} value={query} onChange={e => setQuery(e.target.value)} />
          <div className="overflow-y-auto min-h-0 space-y-1" role="group" aria-label={ui("Modelos concretos")}>
            {models.filter(m => `${m.label} ${m.modelId}`.toLowerCase().includes(query.trim().toLowerCase())).map(model => <button type="button" key={model.id} aria-pressed={model.id === selected} onClick={() => setSelected(model.id)} className="w-full flex items-center justify-between rounded-lg p-3 text-left hover:bg-muted focus-visible:bg-muted">
              <span className="min-w-0"><span className="block text-sm">{model.label}</span><span className="block text-xs text-muted-foreground break-all">{model.modelId}{model.vision ? ui(' · Imágenes') : ''}</span></span>{model.id === selected && <Check className="h-4 w-4 text-brand-400 shrink-0" />}
            </button>)}
            {models.length === 0 && <p role="status" className="text-xs text-muted-foreground py-5">{ui("Carga el catálogo del proveedor o añade un modelo concreto en Ajustes. Las opciones automáticas no se ofrecen.")}</p>}
          </div>
        </>}
        {error && <p role="alert" className="text-sm text-red-400">{ui(error)}</p>}
        <div className="border-t pt-3 space-y-2"><p className="text-xs break-all">{ui("Elección pendiente:")}{draft ? `${provider?.name} → ${draft.modelId}` : ui('Ninguna. Selecciona tú el modelo.')}</p><div className="flex flex-wrap gap-2 justify-end"><Button variant="ghost" onClick={() => { close(false); navigate('/settings'); }}>{ui("Configurar proveedores")}</Button><Button variant="outline" onClick={() => close(false)}>{ui("Cancelar")}</Button><Button disabled={!draft || !provider?.configured || busy} onClick={apply}>{ui("Usar este modelo")}</Button></div></div>
      </DialogContent>
    </Dialog>
  </>;
}
