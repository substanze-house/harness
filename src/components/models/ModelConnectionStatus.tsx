import { uiText as ui } from '@/lib/ui-locale';
import { useUiLanguage } from '@/lib/use-ui-language';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSettings } from '@/stores/settings';
import { useConnectionHealth, selectionHealth, checkSelectionConnection } from '@/stores/connection-health';
import { describeSelection } from '@/lib/model-selection';
import { Button } from '@/components/ui/button';

export function ModelConnectionStatus({ model, disabled = false }: { model: string; disabled?: boolean }) {
  useUiLanguage();
  useSettings();
  useConnectionHealth();
  const [, tick] = useState(0);
  useEffect(() => { const id = setInterval(() => tick(v => v + 1), 30000); return () => clearInterval(id); }, []);
  const navigate = useNavigate();
  const route = describeSelection(model);
  const health = selectionHealth(model);
  return <div className="model-connection-status rounded-lg border border-line bg-bg-elev p-3 space-y-2 text-xs" data-connection-status={health.status} aria-label={ui("Conexión del modelo seleccionado")}>
    <div className="flex flex-wrap gap-x-5 gap-y-1"><span><span className="text-muted-foreground">{ui("Proveedor:")}</span>{route.provider}</span><span className="break-all"><span className="text-muted-foreground">{ui("Modelo:")}</span>{route.concrete ? route.modelId : ui('Selecciona un modelo concreto')}</span></div>
    {route.address && <p className="text-muted-foreground break-all">{ui("Conexión:")}{route.address}</p>}
    <div className="connection-actions flex flex-wrap gap-2 items-center"><p role="status" className={`flex-1 min-w-[180px] ${health.status === 'error' ? 'text-red-400' : health.status === 'ready' || health.status === 'catalog-ok' ? 'text-emerald-500' : 'text-muted-foreground'}`}>{ui(health.message)}</p>
      <Button variant="outline" size="sm" disabled={disabled || !route.concrete || !route.configured || health.status === 'checking'} onClick={() => void checkSelectionConnection(model)}>{ui("Comprobar conexión")}</Button>
      <Button variant="ghost" size="sm" onClick={() => navigate('/settings')}>{ui("Configurar proveedor")}</Button>
    </div>
    <p className="connection-note text-muted-foreground">{ui("La comprobación consulta el catálogo; no genera texto ni verifica el crédito disponible.")}</p>
  </div>;
}
