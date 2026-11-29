import { create } from 'zustand';
import { describeSelection, fetchChoiceModels } from '@/lib/model-selection';
import { friendlyProviderError, ProviderRequestError } from '@/lib/provider-error';

export interface ConnectionHealth {
  status: 'unchecked' | 'checking' | 'catalog-ok' | 'ready' | 'error';
  message: string;
  at: number;
  httpStatus?: number;
}
export const useConnectionHealth = create<{ records: Record<string, ConnectionHealth>; set: (key: string, value: ConnectionHealth) => void }>(set => ({
  records: {}, set: (key, value) => set(s => ({ records: { ...s.records, [key]: value } })),
}));

export function selectionHealth(model: string): ConnectionHealth {
  const route = describeSelection(model);
  if (!route.concrete) return { status: 'unchecked', message: 'Elige tú un proveedor y un modelo concreto. La selección automática está desactivada.', at: 0 };
  if (!route.configured) return { status: 'unchecked', message: 'Falta configurar esta conexión en Ajustes.', at: 0 };
  const health = useConnectionHealth.getState().records[route.healthKey];
  if (!health || ((health.status === 'catalog-ok' || health.status === 'ready') && Date.now() - health.at > 300000)) return { status: 'unchecked', message: 'Conexión sin comprobar.', at: 0 };
  return health;
}

/** The request retains the key it started with, even if settings change mid-flight. */
export function recordSelectionHealth(key: string, error?: unknown): void {
  if ((error as { name?: string })?.name === 'AbortError') return;
  const safe = error ? friendlyProviderError(error) : undefined;
  useConnectionHealth.getState().set(key, safe
    ? { status: 'error', message: safe.message, at: Date.now(), ...(safe instanceof ProviderRequestError ? { httpStatus: safe.status } : {}) }
    : { status: 'ready', message: 'Conexión confirmada por una respuesta del modelo.', at: Date.now() });
}

export async function checkSelectionConnection(model: string): Promise<void> {
  const route = describeSelection(model);
  if (!route.concrete || !route.configured) return;
  const previous = selectionHealth(model);
  useConnectionHealth.getState().set(route.healthKey, { status: 'checking', message: 'Comprobando conexión…', at: Date.now() });
  try {
    const ids = await fetchChoiceModels(route.choiceId);
    if (!ids.includes(route.modelId)) throw new ProviderRequestError(404);
    // A late catalog response cannot overwrite newer generation evidence.
    const current = useConnectionHealth.getState().records[route.healthKey];
    const evidence = current?.status !== 'checking' ? current : previous;
    if (evidence?.status === 'ready') { useConnectionHealth.getState().set(route.healthKey, evidence); return; }
    useConnectionHealth.getState().set(route.healthKey, evidence?.httpStatus === 402
      ? { ...evidence, message: 'Proveedor accesible. La última generación falló por saldo o límite de crédito insuficiente.', at: Date.now() }
      : { status: 'catalog-ok', message: 'Proveedor accesible y modelo listado. Generación y saldo todavía sin verificar.', at: Date.now() });
  } catch (error) { recordSelectionHealth(route.healthKey, error); }
}
