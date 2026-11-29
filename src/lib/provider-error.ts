import { uiText as ui, uiFormat } from './ui-locale';
export class ProviderRequestError extends Error {
  constructor(readonly status: number) {
    super(providerErrorMessage(status));
    this.name = 'ProviderRequestError';
  }
}

export function providerErrorMessage(status: number): string {
  if (status === 402) return ui('El proveedor respondió, pero el saldo o el límite de crédito no permite generar la respuesta. Revisa la facturación o elige tú otro modelo.');
  if (status === 401 || status === 403) return ui('El proveedor rechazó la credencial o sus permisos. Revisa la clave de esta conexión en Ajustes.');
  if (status === 404) return ui('El proveedor no encuentra el modelo o la dirección solicitados. Revisa el identificador exacto y la dirección en Ajustes.');
  if (status === 429) return ui('El proveedor ha limitado las peticiones. Espera antes de volver a intentarlo.');
  if (status >= 500) return ui('El proveedor está fallando temporalmente. Inténtalo de nuevo más tarde.');
  return uiFormat('El proveedor rechazó la petición (HTTP {0}). Comprueba la configuración y el modelo seleccionado.', [status]);
}

/** Never surface vendor response bodies: they may include account identifiers. */
export function friendlyProviderError(error: unknown): Error {
  if (error instanceof ProviderRequestError) return error;
  const message = error instanceof Error ? error.message : String(error);
  const status = /(?:API|HTTP)\s*(\d{3})/i.exec(message)?.[1];
  if (status) return new ProviderRequestError(Number(status));
  if (error instanceof TypeError || /fetch|network|ENOTFOUND|ECONN|tiempo agotado/i.test(message)) return new Error(ui('No se pudo contactar con esta conexión. Revisa la dirección, la red y que el servidor esté encendido.'));
  return new Error(ui('No se pudo completar la petición con el proveedor y modelo elegidos. Revisa la configuración de esta conexión.'));
}

/** Normalize only historical provider errors, leaving ordinary messages intact. */
export function providerMessageForDisplay(content: string, status: string): string {
  if (status !== 'error') return content;
  const code = /(?:API|HTTP)\s*:?\s*(\d{3})/i.exec(content)?.[1];
  return code ? providerErrorMessage(Number(code)) : content;
}
