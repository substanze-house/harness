import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

const browser = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1060 } });
const page = await context.newPage();
const failures = [];
page.on('pageerror', error => failures.push(error.message));
const requests = [];
const output = path.resolve(process.env.MODEL_TEST_OUTPUT ?? 'test-results/model-management');
await context.addInitScript(() => {
  if (localStorage.getItem('test-seeded')) return;
  localStorage.setItem('test-seeded', 'yes');
  localStorage.setItem('substanze-settings', JSON.stringify({ state: { apiKeys: {}, customModels: [], connections: [], defaultModel: 'deepseek/deepseek-chat', theme: 'dark', lang: 'es' }, version: 0 }));
  const conversation = id => ({ id, title: `Conversación ${id}`, messages: [], createdAt: 1, updatedAt: 1, model: 'deepseek/deepseek-chat' });
  localStorage.setItem('substanze-chat', JSON.stringify({ state: { conversations: [conversation('uno'), conversation('dos')], activeId: 'uno', isStreaming: false }, version: 0 }));
});
await context.route('http://127.0.0.1:9191/v1/**', async route => {
  if (route.request().url().endsWith('/models')) {
    await route.fulfill({ json: { data: [{ id: 'model-a' }, { id: 'model-b' }] }, headers: { 'Access-Control-Allow-Origin': '*' } }); return;
  }
  const body = route.request().postDataJSON();
  requests.push(body);
  const system = body.messages.find(m => m.role === 'system')?.content ?? '';
  const content = system.includes('PLANIFICADOR')
    ? JSON.stringify({ analisis: 'Propuesta concreta de una landing.', tier_recomendado: 'barato', razon_tier: 'Tarea sencilla.', especialistas: [{ especialista: 'frontend', tarea_asignada: 'Construir una landing accesible.' }] })
    : system.includes('DESTILADOR') ? 'Crear una landing accesible con horario y contacto.' : 'Respuesta del modelo seleccionado.';
  await route.fulfill({ contentType: 'text/event-stream', body: `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\ndata: [DONE]\n\n`, headers: { 'Access-Control-Allow-Origin': '*' } });
});
const origin = 'http://127.0.0.1:4173';
try {
  await page.goto(`${origin}/settings`);
  await page.getByText('Modelos y proveedores', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Añadir proveedor', exact: true }).click();
  await page.getByRole('button', { name: 'API personalizada', exact: true }).click();
  await page.getByLabel('Nombre de la conexión', { exact: true }).fill('Estudio Local');
  await page.getByLabel('Dirección del servicio', { exact: true }).fill('http://127.0.0.1:9191/v1');
  await page.getByRole('button', { name: 'Detectar y comprobar' }).click();
  await page.getByRole('checkbox', { name: 'model-a', exact: true }).check();
  await page.getByRole('checkbox', { name: 'model-b', exact: true }).check();
  await page.getByRole('button', { name: 'Añadir seleccionados (2)' }).click();
  await page.getByLabel('Nombre del modelo 1', { exact: true }).fill('Modelo A');
  await page.getByLabel('Nombre del modelo 2', { exact: true }).fill('Modelo B');
  await page.getByRole('button', { name: 'Aplicar', exact: true }).click();
  await page.getByText('Estudio Local', { exact: true }).waitFor();
  console.log('PASS provider creation and explicit discovery selection');

  await page.getByRole('button', { name: /^Modelo para nuevos chats:/ }).last().click();
  await page.getByRole('dialog').getByLabel('Proveedor del modelo', {exact:true}).selectOption({label:'Estudio Local'});
  await page.getByRole('dialog').getByRole('button', { name: /Modelo A/ }).click();
  await page.getByRole('dialog').getByRole('button', {name:'Usar este modelo',exact:true}).click();
  await page.goto(`${origin}/chat/uno`);
  await page.getByRole('button', { name: /^Modelo del chat:/ }).click();
  await page.getByRole('dialog').getByLabel('Proveedor del modelo', {exact:true}).selectOption({label:'Estudio Local'});
  await page.getByRole('dialog').getByLabel('Buscar modelos').fill('Modelo B');
  await page.getByRole('dialog').getByRole('button', { name: /Modelo B/ }).click();
  await page.getByRole('dialog').getByRole('button', {name:'Usar este modelo',exact:true}).click();
  await page.locator('textarea').fill('Comprueba este modelo');
  await page.locator('textarea').press('Enter');
  await page.getByText('Respuesta del modelo seleccionado.', { exact: true }).waitFor();
  assert.equal(requests.at(-1).model, 'model-b');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('substanze-chat')).state);
  assert.match(stored.conversations.find(c => c.id === 'uno').model, /\/model-b$/);
  assert.equal(stored.conversations.find(c => c.id === 'dos').model, 'deepseek/deepseek-chat');
  const settings = await page.evaluate(() => JSON.parse(localStorage.getItem('substanze-settings')).state);
  assert.match(settings.defaultModel, /\/model-a$/);
  console.log('PASS real chat send uses conversation model, preserving another chat and the default');

  await page.goto(`${origin}/orchestrator`);
  await page.getByRole('button', { name: /^Modelo del orquestador:/ }).click();
  await page.getByRole('dialog').getByLabel('Proveedor del modelo', {exact:true}).selectOption({label:'Estudio Local'});
  await page.getByRole('dialog').getByRole('button', { name: /Modelo A/ }).click();
  await page.getByRole('dialog').getByRole('button', {name:'Usar este modelo',exact:true}).click();
  await page.locator('textarea').first().fill('Una landing para una cafetería');
  await page.getByRole('button', { name: 'Destilar', exact: true }).click();
  await page.getByRole('button', { name: 'Razonar', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Razonar', exact: true }).click();
  await page.getByText('Propuesta concreta de una landing.', { exact: true }).waitFor();
  assert.ok(requests.slice(-2).every(r => r.model === 'model-a'));
  console.log('PASS distillation and planning use the selected coordinator model');
  await page.reload();
  await page.getByRole('button', { name: 'Modelo del orquestador: Modelo A', exact: true }).waitFor();
  assert.equal((await page.evaluate(() => JSON.parse(localStorage.getItem('substanze-settings')).state)).connections.length, 1);
  console.log('PASS persistence after reload');
  await page.goto(`${origin}/settings`);
  await page.getByText('Modelos y proveedores', { exact: true }).waitFor();
  await fs.mkdir(output, { recursive: true });
  await page.screenshot({ path: path.join(output, 'proveedores-depadua.png'), fullPage: false, animations: 'disabled' });
  await page.getByRole('button', { name: /^Modelo del orquestador:/ }).click();
  await page.getByRole('dialog').getByLabel('Buscar modelos').fill('Modelo');
  await page.screenshot({ path: path.join(output, 'selector-modelos-depadua.png'), animations: 'disabled' });
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.getByText('Modelos y proveedores', { exact: true }).waitFor();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  assert.equal(overflow, false, 'mobile layout should not overflow horizontally');
  assert.deepEqual(failures, []);
  console.log('PASS responsive layout and no page errors');
} catch (error) {
  console.log('URL', page.url());
  console.log('ERRORS', failures);
  console.log((await page.locator('body').innerText()).slice(-6000));
  await page.screenshot({ path: 'test-failure.png' });
  throw error;
} finally { await browser.close(); }
