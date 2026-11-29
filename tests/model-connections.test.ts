import { test } from 'node:test';
import assert from 'node:assert/strict';
import { connectionModelId, validateConnection, discoverConnectionModels, type ProviderConnection } from '../src/lib/provider-connections';
import { resolveProvider } from '../src/lib/provider-router';
import { allModels } from '../src/lib/model-catalog';

const data = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (key: string) => data.get(key) ?? null,
  setItem: (key: string, value: string) => data.set(key, value),
  removeItem: (key: string) => data.delete(key),
} });
function connection(id: string, baseUrl: string, apiKey = ''): ProviderConnection {
  return { id, label: id, provider: 'custom', baseUrl, wireProtocol: 'openai', apiKey,
    models: [{ id: connectionModelId(id, 'org/same-model'), modelId: 'org/same-model', label: 'Same model', provider: 'custom', tier: 'barato', custom: true, profile: { razonamiento: 3, codigo: 3, escritura: 3, velocidad: 3, coste: 3 } }] };
}

test('two endpoints with the same model retain independent routing and credentials', () => {
  const a = connection('alpha', 'https://alpha.example/v1', 'fixture-a');
  const b = connection('beta', 'https://beta.example/v1', 'fixture-b');
  assert.equal(resolveProvider(a.models[0].id, {}, {}, [a, b])?.apiKey, 'fixture-a');
  assert.equal(resolveProvider(b.models[0].id, {}, {}, [a, b])?.baseUrl, b.baseUrl);
  assert.equal(resolveProvider('connection-alpha/deleted', {}, {}, [a]), null);
});

test('validation rejects duplicate models, invalid endpoints and impossible capacities', () => {
  const c = connection('valid', 'http://127.0.0.1:8000/v1');
  assert.equal(validateConnection(c), null);
  assert.ok(validateConnection({ ...c, baseUrl: 'javascript:alert(1)' }));
  assert.ok(validateConnection({ ...c, models: [...c.models, ...c.models] }));
  assert.ok(validateConnection({ ...c, models: [{ ...c.models[0], maxOutputTokens: 1.5 }] }));
});

test('draft discovery keeps only valid unique IDs and sends protocol-specific headers', async () => {
  const original = globalThis.fetch;
  let observed: { url: string; headers: Headers } | undefined;
  globalThis.fetch = async (input, init) => {
    observed = { url: String(input), headers: new Headers(init?.headers) };
    return Response.json({ data: [{ id: 'z' }, { id: 'a' }, { id: 'a' }, { id: null }] });
  };
  try {
    assert.deepEqual(await discoverConnectionModels({ baseUrl: 'https://host.example/v1/', wireProtocol: 'anthropic', apiKey: 'fixture' }), ['a', 'z']);
    assert.equal(observed!.url, 'https://host.example/v1/models');
    assert.equal(observed!.headers.get('x-api-key'), 'fixture');
    assert.equal(observed!.headers.get('Authorization'), null);
  } finally { globalThis.fetch = original; }
});

test('saving, editing and removing connections keeps old settings and selections intact', async () => {
  const { useSettings } = await import('../src/stores/settings');
  const { useChat } = await import('../src/stores/chat');
  const c = connection('saved', 'http://localhost:8000/v1');
  useSettings.setState({ apiKeys: { deepseek: 'existing-fixture' }, defaultModel: 'deepseek/deepseek-chat', orchestratorModel: c.models[0].id, connections: [], customModels: [] });
  const first = useChat.getState().createConversation('deepseek/deepseek-chat');
  const second = useChat.getState().createConversation('engine/deepseek-r1:latest');
  useSettings.getState().saveConnection(c);
  useChat.getState().setConversationModel(first, c.models[0].id);
  useSettings.getState().saveConnection({ ...c, label: 'Renamed', models: [{ ...c.models[0], label: 'Renamed model' }] });
  assert.equal(useSettings.getState().customModels.length, 1);
  assert.equal(useSettings.getState().apiKeys.deepseek, 'existing-fixture');
  assert.equal(useChat.getState().conversations.find(x => x.id === second)?.model, 'engine/deepseek-r1:latest');
  useSettings.getState().removeConnection(c.id);
  assert.equal(useSettings.getState().defaultModel, 'deepseek/deepseek-chat');
  assert.equal(useSettings.getState().orchestratorModel, c.models[0].id);
  assert.equal(useSettings.getState().customModels.length, 0);
  assert.equal(useChat.getState().conversations.find(x => x.id === first)?.model, c.models[0].id);
});

test('factory model overrides replace metadata without duplicate selector entries', () => {
  const m = allModels()[0];
  const merged = allModels([{ ...m, label: 'Override', vision: false }]);
  assert.equal(merged.filter(x => x.id === m.id).length, 1);
  assert.equal(merged.find(x => x.id === m.id)?.label, 'Override');
});

test('completion uses the chosen endpoint and a rotated credential without local fallback', async () => {
  const { complete, resetSeed, isModelReady } = await import('../src/lib/ai-client');
  const c = connection('requests', 'https://gateway.example/v1', 'first-fixture');
  c.models[0].maxOutputTokens = 50;
  const persist = () => data.set('substanze-settings', JSON.stringify({ state: { connections: [c], customModels: c.models } }));
  persist(); resetSeed();
  const observed: { url: string; auth: string | null; body: any }[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    observed.push({ url: String(input), auth: new Headers(init?.headers).get('Authorization'), body: JSON.parse(String(init?.body)) });
    return new Response('data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n\n', { headers: { 'Content-Type': 'text/event-stream' } });
  };
  try {
    const request = { model: c.models[0].id, messages: [{ role: 'user' as const, content: 'Hello' }], maxTokens: 100 };
    assert.equal((await complete(request)).content, 'ok');
    c.apiKey = 'second-fixture'; persist();
    await complete(request);
    assert.deepEqual(observed.map(x => x.auth), ['Bearer first-fixture', 'Bearer second-fixture']);
    assert.ok(observed.every(x => x.url === `${c.baseUrl}/chat/completions` && x.body.model === 'org/same-model' && x.body.max_tokens === 50));
    await assert.rejects(complete({ ...request, images: ['data:image/png;base64,fixture'] }), /imágenes/);
    data.set('substanze-settings', JSON.stringify({ state: {} }));
    assert.equal(isModelReady(c.models[0].id), false);
    await assert.rejects(complete(request), /ya no existe/);
    assert.equal(observed.length, 2);
  } finally { globalThis.fetch = original; resetSeed(); }
});
