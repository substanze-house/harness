import descriptor from '../../descriptors/local-orchestrator.json';
import { platform } from './platform';
import type { CompletionRequest, CompletionResult } from './ai-client';
import { uiText as ui } from './ui-locale';

export const LOCAL_ORCHESTRATOR = descriptor.id;
export const LOCAL_ORCHESTRATOR_NAME = descriptor.name;
export const LOCAL_ORCHESTRATOR_ENDPOINT = descriptor.endpoint;
export const LOCAL_ORCHESTRATOR_ALIAS = descriptor.alias;
export const LOCAL_CONTEXT = descriptor.context_max;

/** Control traffic has one fixed loopback destination, without provider settings or API keys. */
export function validateLocalEndpoint(endpoint: string): void {
 const url = new URL(endpoint);
 if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || url.port !== '8092' || url.pathname !== '/v1' || url.username || url.password || url.search || url.hash) throw new Error(ui('El orquestador solo puede conectarse a su motor local reservado.'));
}

export async function checkLocalOrchestrator(signal?: AbortSignal): Promise<void> {
 validateLocalEndpoint(LOCAL_ORCHESTRATOR_ENDPOINT);
 let response: Response;
 try { response = await fetch(LOCAL_ORCHESTRATOR_ENDPOINT + '/models', { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(3000)]) : AbortSignal.timeout(3000), redirect: 'error' }); }
 catch { if (signal?.aborted) signal.throwIfAborted(); throw new Error(ui('El motor local está apagado. Arráncalo antes de continuar.')); }
 if (!response.ok) throw new Error(ui('El motor local todavía no está listo.'));
 const payload = await response.json();
 if (!Array.isArray(payload.data) || !payload.data.some((m: {id?:string}) => m.id === LOCAL_ORCHESTRATOR_ALIAS)) throw new Error(ui('El puerto local no sirve el modelo reservado del orquestador.'));
}

export async function startLocalOrchestrator(): Promise<void> {
 if (platform.kind !== 'desktop') throw new Error(ui('Arranca el motor desde la app instalada.'));
 await platform.startLocalOrchestrator();
 const deadline = Date.now() + 120000;
 while (Date.now() < deadline) {
  try { await checkLocalOrchestrator(); return; } catch { await new Promise(resolve => setTimeout(resolve, 800)); }
 }
 throw new Error(ui('El motor local no ha respondido. Comprueba la memoria disponible y el registro del motor.'));
}
export async function stopLocalOrchestrator(): Promise<void> {
 if (platform.kind === 'desktop') await platform.stopLocalOrchestrator();
}

export async function completeLocalOrchestrator(request: CompletionRequest & {localSchema?:Record<string,unknown>}): Promise<CompletionResult> {
 if (request.model !== LOCAL_ORCHESTRATOR) throw new Error(ui('La coordinación pertenece únicamente al modelo local.'));
 await checkLocalOrchestrator(request.signal);
 const started = Date.now();
 const response = await fetch(LOCAL_ORCHESTRATOR_ENDPOINT + '/chat/completions', {
  method:'POST', redirect:'error', signal: request.signal ? AbortSignal.any([request.signal, AbortSignal.timeout(180000)]) : AbortSignal.timeout(180000),
  headers: {'Content-Type':'application/json'},
  body:JSON.stringify({model:LOCAL_ORCHESTRATOR_ALIAS, messages:[...(request.systemPrompt ? [{role:'system',content:request.systemPrompt}] : []),...request.messages], ...(request.localSchema?{response_format:{type:'json_schema',json_schema:{name:'local_decision',strict:true,schema:request.localSchema}}}:request.systemPrompt?.includes("JSON")?{response_format:{type:"json_object"}}:{}), temperature:request.temperature ?? 0.2,max_tokens:Math.min(request.maxTokens ?? 3072,4096), stream:false}),
 });
 if (!response.ok) throw new Error(ui('El motor local rechazó la petición. Revisa el contexto y la memoria disponibles.') + ` (HTTP ${response.status})`);
 const data=await response.json(), choice=data.choices?.[0];
 const content=typeof choice?.message?.content==='string' ? choice.message.content.replace(/<think>[\s\S]*?<\/think>/gi,'').replace(/^[\s\S]*?<\/think>/i,'').trim() : '';
 if (choice?.finish_reason==='length') throw new Error(ui('El razonamiento local alcanzó su límite. Reduce la tarea o el contexto.'));
 if (!content) throw new Error(ui('El modelo local no devolvió una respuesta completa.'));
 request.onDelta?.(content);
 return {content,model:LOCAL_ORCHESTRATOR,provider:'local-orchestrator',ms:Date.now()-started,...data.usage?{usage:{prompt:data.usage.prompt_tokens,completion:data.usage.completion_tokens,total:data.usage.total_tokens}}:{}};
}

export function localJson(raw: string): unknown {
 const clean=raw.replace(/<think>[\s\S]*?<\/think>/gi,'').trim();
 const start=clean.indexOf('{'),end=clean.lastIndexOf('}');
 if(start<0||end<=start) throw new Error(ui('El orquestador local no produjo una decisión estructurada válida.'));
 try { return JSON.parse(clean.slice(start,end+1)); } catch { throw new Error(ui('El orquestador local no produjo una decisión estructurada válida.')); }
}
