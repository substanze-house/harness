import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Seed } from '../src/lib/seed';
import { ProviderRequestError } from '../src/lib/provider-error';

const data = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (k: string) => data.get(k) ?? null,
  setItem: (k: string, v: string) => data.set(k, v), removeItem: (k: string) => data.delete(k),
} });
const { describeSelection, concreteModelsForChoice, modelFromChoice } = await import('../src/lib/model-selection');
const { selectionHealth, checkSelectionConnection, useConnectionHealth } = await import('../src/stores/connection-health');
const { complete, resetSeed } = await import('../src/lib/ai-client');
const model = 'openrouter/vendor/concrete-model';
function configure(extra: Record<string, unknown> = {}) {
  const entry = modelFromChoice('openrouter', 'vendor/concrete-model');
  data.set('substanze-settings', JSON.stringify({ state: {
    apiKeys: { openrouter: 'fixture-credential' }, apiBaseUrls: { openrouter: 'https://gateway.example/v1' },
    customModels: [entry], defaultModel: model, orchestratorModel: model, ...extra,
  } }));
  useConnectionHealth.setState({ records: {} }); resetSeed();
}
const request = () => ({ model, messages: [{ role: 'user' as const, content: 'Hello' }] });
const stream = () => new Response('data: {"choices":[{"delta":{"content":"confirmed response"}}]}\n\ndata: [DONE]\n\n', { headers: { 'Content-Type': 'text/event-stream' } });

test('automatic routers and empty selections never cause a generation request', async () => {
  configure(); let calls=0; const previous=fetch;
  globalThis.fetch = async () => { calls++; return stream(); };
  try {
    assert.equal(concreteModelsForChoice('openrouter').some(m=>m.modelId==='openrouter/auto'),false);
    await assert.rejects(complete({ ...request(), model:'openrouter/openrouter/auto' }), /selección automática/);
    await assert.rejects(complete({ ...request(), model:'' }), /modelo concreto/);
    assert.equal(calls,0);
  } finally {globalThis.fetch=previous;}
});

test('a saved credential starts unchecked; reading a catalog is not generation evidence', async () => {
  configure(); const previous=fetch;
  globalThis.fetch=async()=>Response.json({data:[{id:'vendor/concrete-model'}]});
  try {
    assert.equal(selectionHealth(model).status,'unchecked');
    await checkSelectionConnection(model);
    assert.equal(selectionHealth(model).status,'catalog-ok');
    assert.match(selectionHealth(model).message,/sin verificar/);
  } finally {globalThis.fetch=previous;}
});

test('402 is concise, not retried, does not change the model, and a catalog check does not erase it', async()=>{
  configure(); const previous=fetch; const calls:string[]=[];
  globalThis.fetch=async(input)=>{calls.push(String(input));return String(input).endsWith('/models')
    ? Response.json({data:[{id:'vendor/concrete-model'}]})
    : Response.json({error:{message:'private account https://vendor.example/keys/PRIVATE-ID',metadata:{huge:'x'.repeat(5000)}}},{status:402});};
  try {
    await assert.rejects(complete(request()), e=>e instanceof ProviderRequestError && e.status===402 && !e.message.includes('PRIVATE-ID') && e.message.length<300);
    assert.equal(calls.length,1);
    assert.equal(selectionHealth(model).httpStatus,402);
    assert.match(selectionHealth(model).message,/crédito/);
    await checkSelectionConnection(model);
    assert.equal(selectionHealth(model).status,'error');
    assert.equal(selectionHealth(model).httpStatus,402);
    assert.equal(JSON.parse(data.get('substanze-settings')!).state.orchestratorModel,model);
    assert.equal(JSON.parse(data.get('substanze-settings')!).state.defaultModel,model);
  } finally {globalThis.fetch=previous;}
});

test('only successful generation confirms the model; changed credentials invalidate that evidence',async()=>{
  configure();const previous=fetch;globalThis.fetch=async()=>stream();
  try {
    await complete(request());assert.equal(selectionHealth(model).status,'ready');
    const state=JSON.parse(data.get('substanze-settings')!).state;state.apiKeys.openrouter='changed-fixture';data.set('substanze-settings',JSON.stringify({state}));
    assert.equal(selectionHealth(model).status,'unchecked');
  }finally{globalThis.fetch=previous;}
});

test('local provider routing honors the exact selected endpoint and declared API model ID',async()=>{
  configure({apiBaseUrls:{engine:'http://127.0.0.1:9199/v1'}});
  const previous=fetch;const calls:{url:string;model:string}[]=[];
  globalThis.fetch=async(input,init)=>{calls.push({url:String(input),model:JSON.parse(String(init?.body)).model});return stream();};
  try{
    await complete({...request(),model:'engine/deepseek-r1:latest'});
    assert.deepEqual(calls,[{url:'http://127.0.0.1:9199/v1/chat/completions',model:'deepseek-r1'}]);
  }finally{globalThis.fetch=previous;}
});

test('streamed error envelopes are errors rather than successful empty replies',async()=>{
  configure();const previous=fetch;let calls=0;
  globalThis.fetch=async()=>{calls++;return new Response('data: {"error":{"code":402,"message":"private account detail"}}\n\n');};
  try{await assert.rejects(complete(request()),e=>e instanceof ProviderRequestError && e.status===402);assert.equal(calls,1);assert.equal(selectionHealth(model).status,'error');}
  finally{globalThis.fetch=previous;}
});

test('nontransient HTTP errors never trigger a second request',async()=>{
  for(const status of [400,401,402,403,404]){
    let calls=0;const seed=new Seed({id:'fixture',kind:'remote',baseUrl:'https://fixture.example/v1'},{retryBaseMs:1,fetchImpl:async()=>{calls++;return new Response('private vendor payload',{status});}});
    await assert.rejects(seed.complete({model:'specific-model',messages:[]}),e=>e instanceof ProviderRequestError&&e.status===status);
    assert.equal(calls,1);
  }
});

test('model selection metadata never exposes a credential or URL authentication fields',()=>{
  configure();const route=describeSelection(model);
  assert.equal(route.provider,'OpenRouter');assert.equal(route.modelId,'vendor/concrete-model');
  assert.equal(JSON.stringify(route).includes('fixture-credential'),false);
});

test('historical provider failures display concise messages without altering ordinary chat text',async()=>{
 const {providerMessageForDisplay}=await import('../src/lib/provider-error');
 const saved='seed: API 402: {"message":"PRIVATE_ACCOUNT_URL"}';
 assert.match(providerMessageForDisplay(saved,'error'),/crédito/);
 assert.equal(providerMessageForDisplay(saved,'error').includes('PRIVATE_ACCOUNT_URL'),false);
 assert.equal(providerMessageForDisplay(saved,'complete'),saved);
});
