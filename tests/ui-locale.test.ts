import test from 'node:test';
import assert from 'node:assert/strict';
import { currentUiLanguage, setUiLanguage, uiText, uiFormat } from '../src/lib/ui-locale';
import { providerErrorMessage } from '../src/lib/provider-error';
import { formatDate } from '../src/lib/utils';

test('Spanish is the default; static copy switches in both directions', () => {
  assert.equal(currentUiLanguage(), 'es');
  assert.equal(uiText('New website project'), 'Nuevo proyecto web');
  assert.equal(uiText('Photorealistic'), 'Fotorealista');
  assert.equal(uiText('Close'), 'Cerrar');
  setUiLanguage('en');
  assert.equal(uiText('Solo lectura'), 'Read only');
  assert.equal(uiText('Predeterminado'), 'Default');
  assert.equal(uiText('Comprobar conexión'), 'Check connection');
  assert.equal(uiText('Estado del sistema'), 'System status');
  assert.equal(uiText('Nueva conversación'), 'New conversation');
  setUiLanguage('es');
});

test('interpolated user values and unknown user content are preserved verbatim', () => {
  const original = 'Depadua House / Café Aurora $& {0}';
  assert.equal(uiText('Mi contenido personal: ' + original), 'Mi contenido personal: ' + original);
  assert.equal(uiFormat('Eliminar {0}', [original], 'en'), 'Delete ' + original);
  assert.equal(uiFormat('Publicado en {0}', ['https://example.com'], 'en'), 'Published at https://example.com');
});

test('connection errors and dates follow the selected interface language', () => {
  setUiLanguage('en');
  assert.match(providerErrorMessage(402), /balance or credit limit/);
  assert.match(providerErrorMessage(418), /HTTP 418/);
  assert.equal(formatDate(Date.now()), 'just now');
  setUiLanguage('es');
  assert.match(providerErrorMessage(402), /saldo o el límite/);
  assert.equal(formatDate(Date.now()), 'ahora');
});
