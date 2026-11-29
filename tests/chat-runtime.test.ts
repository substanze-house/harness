import {test} from 'node:test';
import assert from 'node:assert/strict';
const data=new Map<string,string>();
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>data.set(k,v),removeItem:(k:string)=>data.delete(k)}});
const {runChat,executeChatTool}=await import('../src/lib/chat-runtime');
const {complete,resetSeed}=await import('../src/lib/ai-client');
const {modelFromChoice}=await import('../src/lib/model-selection');
const primary='openrouter/vendor/a',reviewer='openrouter/vendor/b';
function configure(){data.set('substanze-settings',JSON.stringify({state:{apiKeys:{openrouter:'fixture'},apiBaseUrls:{openrouter:'https://fixture.example/v1'},customModels:[{...modelFromChoice('openrouter','vendor/a'),reasoning:{parameter:'reasoning',supportedEfforts:['low','medium','high']}},modelFromChoice('openrouter','vendor/b')]}}));resetSeed();}
const req=()=>({model:primary,messages:[{role:'user' as const,content:'Resuelve la tarea'}]});
const stream=(text:string)=>new Response(`data: ${JSON.stringify({choices:[{delta:{content:text}}]})}\n\ndata: [DONE]\n\n`);
test('explicit reasoning is sent only when advertised and supported',async()=>{
 configure();const old=fetch;const bodies:any[]=[];globalThis.fetch=async(_u,init)=>{bodies.push(JSON.parse(String(init?.body)));return stream('respuesta');};
 try{await complete({...req(),reasoningEffort:'medium'});assert.deepEqual(bodies[0].reasoning,{effort:'medium'});await complete({...req(),reasoningEffort:'default'});assert.equal('reasoning' in bodies[1],false);await assert.rejects(complete({...req(),reasoningEffort:'max'}),/no admite/);assert.equal(bodies.length,2);}finally{globalThis.fetch=old;}
});
test('collaboration calls exact proposal, reviewer and delivery models and records progress',async()=>{
 configure();const old=fetch;const models:string[]=[];const snapshots:any[]=[];globalThis.fetch=async(_u,init)=>{const body=JSON.parse(String(init?.body));models.push(body.model);return stream(`fase ${models.length}`);};
 try{const result=await runChat(req(),{collaboration:true,collaboratorModel:reviewer,onTasks:t=>snapshots.push(t)});assert.deepEqual(models,['vendor/a','vendor/b','vendor/a']);assert.equal(result.content,'fase 3');assert.ok(snapshots.at(-1).every((t:any)=>t.status==='done'));}finally{globalThis.fetch=old;}
});
test('credit failure stops collaboration without selecting another model',async()=>{
 configure();const old=fetch;let calls=0;let board:any[]=[];globalThis.fetch=async()=>{calls++;return new Response('{}',{status:402});};
 try{await assert.rejects(runChat(req(),{collaboration:true,collaboratorModel:reviewer,onTasks:t=>board=t}),/crédito/);assert.equal(calls,1);assert.equal(board[0].status,'error');assert.equal(board[1].status,'pending');}finally{globalThis.fetch=old;}
});
test('permissions reject writes, deletion and traversal before reaching Windows',async()=>{
 const folders=[{id:'grant',name:'Elegida',path:'C:\\fixture'}];let calls=0;const fileAction=async()=>{calls++;return 'ok';};
 await assert.rejects(executeChatTool({type:'write',path:'a.txt',content:'a'},{folders,fileAction}),/solo lectura/);
 await assert.rejects(executeChatTool({type:'delete',path:'a.txt'},{folders,fileAction,permissionMode:'workspace-write'}),/acceso completo/);
 await assert.rejects(executeChatTool({type:'read',path:'../outside.txt'},{folders,fileAction}),/ruta relativa/);
 await assert.rejects(executeChatTool({type:'read',path:'C:\\outside.txt'},{folders,fileAction}),/ruta relativa/);
 await assert.rejects(executeChatTool({type:'delete',path:'a.txt'},{folders,fileAction,permissionMode:'full',confirmDelete:async()=>false}),/canceló/);
 assert.equal(calls,0);
 assert.equal(await executeChatTool({type:'write',path:'carpeta1/a.txt',content:'a'},{folders,fileAction,permissionMode:'workspace-write'}),'ok');
 assert.equal(await executeChatTool({type:'delete',path:'carpeta1/a.txt'},{folders,fileAction,permissionMode:'full',confirmDelete:async()=>true}),'ok');assert.equal(calls,2);
});
test('tool results are executed and fed back; cancelled requests never touch files',async()=>{
 configure();const old=fetch;let calls=0;let writes=0;globalThis.fetch=async()=>stream(++calls===1?'```WRITE: carpeta1/a.txt\nhola\n```':'Guardado tras recibir confirmación.');
 const options={folders:[{id:'grant',name:'Elegida',path:'C:\\fixture'}],permissionMode:'workspace-write' as const,fileAction:async()=>{writes++;return 'Archivo guardado: a.txt';}};
 try{const result=await runChat(req(),options);assert.equal(writes,1);assert.match(result.content,/Archivo guardado/);const abort=new AbortController();abort.abort();await assert.rejects(runChat({...req(),signal:abort.signal},options),{name:'AbortError'});assert.equal(writes,1);}finally{globalThis.fetch=old;}
});
test('web read tool parses, fetches and strips html',async()=>{
 const {parseToolActions}=await import('../src/lib/orchestrator-tools');
 assert.deepEqual(parseToolActions('```WEB_READ: https://example.com\n```'),[{type:'web_read',url:'https://example.com'}]);
 assert.deepEqual(parseToolActions('```WEB_SEARCH: noticias hoy\n```'),[{type:'web_search',query:'noticias hoy'}]);
 const old=fetch;
 globalThis.fetch=async()=>new Response('<html><head><script>x()</script></head><body><p>Hola <b>mundo</b></p></body></html>',{headers:{'content-type':'text/html'}});
 try{const out=await executeChatTool({type:'web_read',url:'https://example.com'},{});assert.match(out,/Hola mundo/);assert.doesNotMatch(out,/x\(\)/);}finally{globalThis.fetch=old;}
});
test('creator mode lists and creates agents from tool blocks',async()=>{
 const {parseToolActions}=await import('../src/lib/orchestrator-tools');
 const actions=parseToolActions('```LIST_AGENTS```\n```CREATE_AGENT\n{"name":"Revisor","role":"Revisa","instructions":"Sé breve"}\n```');
 assert.equal(actions.length,2);
 const bare=parseToolActions('CREATE_AGENT\n{"name":"Revisor2","role":"R","instructions":"Breve"}');
 assert.deepEqual(bare,[{type:'agent_create',name:'Revisor2',role:'R',instructions:'Breve'}]);
 const opts={mode:'creator' as const};
 await executeChatTool(actions[1],opts);
 const list=await executeChatTool({type:'agent_list'},opts);
 assert.match(list,/Revisor/);
 const upd=await executeChatTool({type:'agent_update',id:(await import('../src/stores/agents')).useAgents.getState().agents.find(a=>a.name==='Revisor')!.id,patch:{role:'Revisor jefe'}},opts);
 assert.match(upd,/actualizado/);
 assert.match(await executeChatTool({type:'agent_list'},{}),/solo están disponibles en modo creador/);
});
test('run tool requires permission, confirmation and a cwd',async()=>{
 await assert.rejects(executeChatTool({type:'run',command:'pnpm test'},{}),/permiso/);
 await assert.rejects(executeChatTool({type:'run',command:'pnpm test'},{permissionMode:'workspace-write',confirmRun:async()=>false}),/canceló/);
 let seen='';
 const out=await executeChatTool({type:'run',command:'pnpm test'},{permissionMode:'workspace-write',folders:[{id:'g',name:'f',path:'C:\\f'}],confirmRun:async()=>true,runShell:async(_cmd,cwd)=>{seen=cwd??'';return 'ok';}});
 assert.equal(out,'ok');assert.equal(seen,'C:\\f');
});
test('web search uses the configured key and provider',async()=>{
 const out=await executeChatTool({type:'web_search',query:'x'},{searchKey:'k',searchWeb:async(_q,k)=>{assert.equal(k,'k');return 'resultados';}});
 assert.equal(out,'resultados');
 assert.match(await executeChatTool({type:'web_search',query:'x'},{}),/No hay clave/);
});
test('github search needs no key and parses',async()=>{
 const {parseToolActions}=await import('../src/lib/orchestrator-tools');
 assert.deepEqual(parseToolActions('```GITHUB_SEARCH: substanze harness\n```'),[{type:'github_search',query:'substanze harness'}]);
 const out=await executeChatTool({type:'github_search',query:'x'},{searchGithub:async(q)=>{assert.equal(q,'x');return 'repo A';}});
 assert.equal(out,'repo A');
});
test('session log recalls previous conversations',async()=>{
 const {useSessionLog}=await import('../src/stores/session-log');
 const {memoryPrompt}=await import('../src/lib/session-memory');
 useSessionLog.getState().append({conversationId:'c1',title:'A',user:'hola',assistant:'mundo'});
 const recent=useSessionLog.getState().recent('c2',5);
 assert.equal(recent.length,1);
 assert.match(memoryPrompt(recent,'es'),/hola/);
 assert.equal(memoryPrompt([],'es'),'');
});
