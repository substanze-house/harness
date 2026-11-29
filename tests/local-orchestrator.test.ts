import test from 'node:test';
import assert from 'node:assert/strict';
import { LOCAL_ORCHESTRATOR as LOCAL, completeLocalOrchestrator, validateLocalEndpoint, localJson } from '../src/lib/local-orchestrator';
import { validateLocalPlan, planLocally, runLocalPlan, distillLocally } from '../src/lib/local-orchestration';
import type { CompletionRequest, CompletionResult } from '../src/lib/ai-client';
import type { DespachoWorkspaceState } from '../src/stores/despacho-workspace';

const allowed=[{id:LOCAL,label:'Local',provider:'local'},{id:'worker/exact',label:'Authorized worker',provider:'custom'}];
const raw={analisis:'Build one page',especialistas:[{especialista:'frontend',modelo:'worker/exact',tarea_asignada:'Review layout'}],ejecutor:'worker/exact',rondas:1,criterios:['A file exists']};
const plan=()=>validateLocalPlan(structuredClone(raw),'Build index.html',allowed);
const result=(content:string,model=LOCAL):CompletionResult=>({content,model,provider:'fixture',ms:0});
function workspace(){const files:Record<string,any>={};return {files,writeFile:(path:string,content:string,author:string)=>{files[path]={path,content,author,updatedAt:1};},listFiles:()=>Object.values(files),readFile:(path:string)=>files[path]??null} as DespachoWorkspaceState;}
const write='```WRITE: index.html\n<h1>Fixture</h1>\n```\nCreated.';

test('local control is pinned to the reserved loopback route',()=>{
 validateLocalEndpoint('http://127.0.0.1:8092/v1');
 for(const address of ['https://example.com/v1','http://127.0.0.1:8090/v1','http://user:pass@127.0.0.1:8092/v1','http://127.0.0.1:8092/v1?remote=true'])assert.throws(()=>validateLocalEndpoint(address));
});
test('invalid decisions do not acquire unauthorized models, roles, rounds or truthy approval',()=>{
 for(const patch of [{ejecutor:'openrouter/auto'},{especialistas:[{...raw.especialistas[0],modelo:'not-authorized'}]},{rondas:20},{criterios:[]},{especialistas:[raw.especialistas[0],raw.especialistas[0]]}])assert.throws(()=>validateLocalPlan({...raw,...patch},'Goal',allowed));
 assert.throws(()=>localJson('I cannot produce JSON'));
});
test('distillation and exact assignments are decisions of the local model, not profile scores',async()=>{
 const requests:CompletionRequest[]=[];const local=async(req:CompletionRequest)=>{requests.push(req);return result(req.systemPrompt?.includes('JSON exacto')?JSON.stringify(raw):'A faithful brief.');};
 assert.equal(await distillLocally('My idea',undefined,{local}),'A faithful brief.');
 const chosen=await planLocally('Build index.html',allowed,undefined,{local});assert.equal(chosen.ejecutor,'worker/exact');assert.ok(requests.every(req=>req.model===LOCAL));
});
test('workers only contribute and execute; local synthesis, file authorization and final review retain control',async()=>{
 const trace:string[]=[];const ws=workspace();let localCount=0;
 const output=await runLocalPlan(plan(),{currentAllowed:allowed,workspace:ws,tools:true,repair:false},{local:async(req)=>{trace.push('local');assert.equal(req.model,LOCAL);localCount++;return result(localCount===1?'Local decisions':JSON.stringify({accept:true,reason:'Evidence accepted',instructions:''}));},worker:async(req)=>{trace.push('worker');assert.equal(req.model,'worker/exact');return result(req.systemPrompt?.includes('Eres el ejecutor')?write:'Layout recommendation','worker/exact');}});
 assert.deepEqual(trace,['worker','local','worker','local','local']);assert.equal(output.status,'complete');assert.match(ws.readFile('index.html')!.content,/Fixture/);
});
test('a local rejection prevents all proposed file writes',async()=>{
 const ws=workspace();let count=0;
 const output=await runLocalPlan(plan(),{currentAllowed:allowed,workspace:ws,tools:true,repair:false},{local:async()=>result(++count===1?'Decisions':JSON.stringify({accept:false,reason:'Rejected',instructions:'Fix it'})),worker:async(req)=>result(req.systemPrompt?.includes('Eres el ejecutor')?write:'Advice')});assert.equal(output.status,'incomplete');assert.equal(ws.listFiles().length,0);
});
test('a provider credit failure stops execution without retry or substitute model',async()=>{
 let workers=0,local=0;
 await assert.rejects(runLocalPlan(plan(),{currentAllowed:allowed,tools:false,repair:true},{worker:async()=>{workers++;throw Error('HTTP 402');},local:async()=>{local++;return result('unused');}}),/402/);assert.equal(workers,1);assert.equal(local,0);
});
test('revoked collaborators cannot be invoked from an older plan',async()=>{
 let calls=0;await assert.rejects(runLocalPlan(plan(),{currentAllowed:[allowed[0]],tools:false,repair:false},{worker:async()=>{calls++;return result('unused');}}));assert.equal(calls,0);
});
test('cancellation during local file approval prevents side effects',async()=>{
 const controller=new AbortController(),ws=workspace();let count=0;
 await assert.rejects(runLocalPlan(plan(),{currentAllowed:allowed,workspace:ws,tools:true,repair:false,signal:controller.signal},{local:async()=>{count++;if(count===2)controller.abort();return result(count===1?'Decisions':JSON.stringify({accept:true,reason:'Approved',instructions:''}));},worker:async(req)=>result(req.systemPrompt?.includes('Eres el ejecutor')?write:'Advice')}));assert.equal(ws.listFiles().length,0);
});
test('unsafe paths and deletion never reach workspace tools',async()=>{
 for(const command of ['```DELETE: index.html```','```WRITE: ../escape.html\nX\n```']){const ws=workspace();await assert.rejects(runLocalPlan(plan(),{currentAllowed:allowed,workspace:ws,tools:true,repair:false},{local:async()=>result('Decisions'),worker:async(req)=>result(req.systemPrompt?.includes('Eres el ejecutor')?command:'Advice')}));assert.equal(ws.listFiles().length,0);}
});
test('text-only claims cannot pass as a file deliverable, even if the local judge accepts',async()=>{
 const output=await runLocalPlan(plan(),{currentAllowed:allowed,workspace:workspace(),tools:true,repair:false},{local:async(req)=>result(req.systemPrompt?.includes('JSON estricto')?JSON.stringify({accept:true,reason:'Approved',instructions:''}):'Decisions'),worker:async()=>result('I created everything, trust me.')});assert.equal(output.status,'incomplete');
});
test('an unavailable local runtime never redirects control to any provider',async()=>{
 const original=globalThis.fetch;const urls:string[]=[];globalThis.fetch=async(input)=>{urls.push(String(input));throw Error('offline');};
 try{await assert.rejects(completeLocalOrchestrator({model:LOCAL,messages:[{role:'user',content:'Test'}]}));assert.deepEqual(urls,['http://127.0.0.1:8092/v1/models']);await assert.rejects(completeLocalOrchestrator({model:'openrouter/auto',messages:[]}));assert.equal(urls.length,1);}finally{globalThis.fetch=original;}
});

test('a string approval cannot authorize tool writes',async()=>{
 const ws=workspace();let count=0;
 await assert.rejects(runLocalPlan(plan(),{currentAllowed:allowed,workspace:ws,tools:true,repair:false},{local:async()=>result(++count===1?'Decisions':JSON.stringify({accept:'false',reason:'Reject',instructions:''})),worker:async(req)=>result(req.systemPrompt?.includes('Eres el ejecutor')?write:'Advice')}));assert.equal(ws.listFiles().length,0);
});
