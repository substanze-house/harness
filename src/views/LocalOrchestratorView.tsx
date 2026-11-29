import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Network, Play, Square, Save, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { LocalOrchestratorStatus } from '@/components/orchestrator/LocalOrchestratorStatus';
import { useSettings } from '@/stores/settings';
import { useDespachoWorkspace } from '@/stores/despacho-workspace';
import { useProjects } from '@/stores/website-projects';
import { useUiLanguage } from '@/lib/use-ui-language';
import { uiText as ui } from '@/lib/ui-locale';
import { LOCAL_ORCHESTRATOR, LOCAL_ORCHESTRATOR_NAME } from '@/lib/local-orchestrator';
import { availableCollaborators, distillLocally, planLocally, runLocalPlan, type LocalPlan, type LocalRunResult, type LocalProgress } from '@/lib/local-orchestration';
import { SPECIALISTS } from '@/lib/specialists';
import { appendPhaseEvent } from '@/lib/orchestrator';

export function LocalOrchestratorView() {
 useUiLanguage(); const navigate=useNavigate(); const {customModels}=useSettings(); const workspace=useDespachoWorkspace();
 const[idea,setIdea]=useState(''),[goal,setGoal]=useState(''),[plan,setPlan]=useState<LocalPlan|null>(null),[result,setResult]=useState<LocalRunResult|null>(null);
 const[authorized,setAuthorized]=useState<string[]>([]),[busy,setBusy]=useState(''),[error,setError]=useState(''),[events,setEvents]=useState<LocalProgress[]>([]),[tools,setTools]=useState(true),[repair,setRepair]=useState(true),[selectedFile,setSelectedFile]=useState('');
 const abortRef=useRef<AbortController|null>(null);
 useEffect(()=>()=>abortRef.current?.abort(),[]);
 const catalog=availableCollaborators(customModels), allowed=catalog.filter(m=>m.id===LOCAL_ORCHESTRATOR||authorized.includes(m.id));
 const name=(id:string)=>catalog.find(m=>m.id===id)?.label??id;
 const invalidate=()=>{setPlan(null);setResult(null);};
 async function task(kind:'distill'|'plan'|'run') {
  if(busy)return; const abort=new AbortController();abortRef.current=abort;setBusy(kind);setError('');
  try {
   if(kind==='distill'){invalidate();setGoal(await distillLocally(idea,abort.signal));}
   if(kind==='plan'){invalidate();setPlan(await planLocally(goal,allowed,abort.signal));}
   if(kind==='run'&&plan){setEvents([]);setResult(null);const output=await runLocalPlan(plan,{signal:abort.signal,workspace:useDespachoWorkspace.getState(),currentAllowed:allowed,tools,repair,onProgress:event=>setEvents(list=>[...list,event])});setResult(output);}
   appendPhaseEvent({task:goal||idea,decision:'do_myself',task_type:'razonamiento_largo',target:LOCAL_ORCHESTRATOR,reason:'Control local: '+kind});
  } catch(e){setError(abort.signal.aborted?ui('Ejecución cancelada. Los archivos ya creados se conservan.'):e instanceof Error?e.message:String(e));}
  finally{setBusy('');abortRef.current=null;}
 }
 const files=workspace.listFiles();
 const box='rounded-xl border border-line bg-bg-elev p-5 space-y-4';
 return <div className="workspace-page orchestrator-page h-full overflow-y-auto"><div className="max-w-5xl mx-auto w-full p-5 sm:p-8 space-y-6">
  <header className="flex items-start gap-3"><span className="orchestrator-mark"><Network size={22}/></span><div><h1 className="text-2xl font-semibold">{ui('Orquestador local')}</h1><p className="text-sm text-muted-foreground mt-1">{ui('Un único modelo de razonamiento dirige todo el trabajo. Tú autorizas los recursos; él decide a quién convocar.')}</p></div></header>
  <LocalOrchestratorStatus disabled={Boolean(busy)}/>
  <section className={box}><h2 className="font-semibold">{ui('1. Tu idea y la destilación local')}</h2>
   <Textarea aria-label={ui('Idea para el orquestador')} value={idea} disabled={Boolean(busy)} maxLength={8000} onChange={e=>{setIdea(e.target.value);setGoal('');invalidate();}} placeholder={ui('¿Qué quieres resolver o construir?')}/>
   <div className="flex flex-wrap gap-2"><Button disabled={Boolean(busy)||!idea.trim()} onClick={()=>void task('distill')}>{busy==='distill'&&<Loader2 size={14} className="animate-spin mr-2"/>}{ui('Destilar con el modelo local')}</Button><Button variant="ghost" disabled={Boolean(busy)||!idea.trim()} onClick={()=>{setGoal(idea.trim());invalidate();}}>{ui('Usar mi texto sin destilar')}</Button></div>
   {goal&&<div className="space-y-2"><label className="text-sm font-medium" htmlFor="local-goal">{ui('Encargo que revisará el orquestador')}</label><Textarea id="local-goal" value={goal} disabled={Boolean(busy)} maxLength={10000} rows={6} onChange={e=>{setGoal(e.target.value);invalidate();}}/></div>}
  </section>
  <section className={box}><h2 className="font-semibold">{ui('2. Recursos autorizados')}</h2><p className="text-sm text-muted-foreground">{ui('El modelo local siempre está disponible. Autoriza hasta doce modelos colaboradores. Sus llamadas pueden consumir el saldo de sus proveedores. El orquestador elegirá entre ellos.')}</p>
   <p className="rounded-lg border border-brand-500/25 p-3 text-sm">{LOCAL_ORCHESTRATOR_NAME} · {ui('Controlador permanente')}</p>
   <div className="grid sm:grid-cols-2 gap-2">{catalog.filter(m=>m.id!==LOCAL_ORCHESTRATOR).map(model=><label key={model.id} className="flex items-start gap-2 rounded-lg border border-line p-3 text-xs"><input type="checkbox" aria-label={model.label} checked={authorized.includes(model.id)} disabled={Boolean(busy)||!authorized.includes(model.id)&&authorized.length>=12} onChange={e=>{setAuthorized(current=>e.target.checked?[...current,model.id]:current.filter(id=>id!==model.id));invalidate();}}/><span className="min-w-0"><strong className="block">{model.label}</strong><span className="break-all text-muted-foreground">{model.id}</span></span></label>)}</div>
   <Button disabled={Boolean(busy)||!goal.trim()} onClick={()=>void task('plan')}>{busy==='plan'&&<Loader2 size={14} className="animate-spin mr-2"/>}{ui('Pedir al orquestador su plan')}</Button>
  </section>
  {plan&&<section className={box}><h2 className="font-semibold">{ui('3. Decisión del orquestador')}</h2><p className="text-sm whitespace-pre-wrap">{plan.analisis}</p>
   <ul className="space-y-2">{plan.especialistas.map(assignment=><li key={assignment.especialista} className="rounded-lg border border-line p-3 text-sm"><strong>{ui(SPECIALISTS[assignment.especialista as keyof typeof SPECIALISTS].label)}</strong><p className="text-xs text-brand-400 mt-1 break-all">{name(assignment.modelo)} · {assignment.modelo}</p><p className="text-xs mt-1">{assignment.tarea_asignada}</p></li>)}</ul>
   <p className="text-sm">{ui('Ejecutor elegido por el modelo local')}: <strong>{name(plan.ejecutor)}</strong></p><p className="text-xs text-muted-foreground">{ui('Máximo de rondas de consulta')}: {plan.rondas} · {ui('La síntesis y todas las revisiones permanecen en el orquestador local.')}</p><ul className="list-disc pl-5 text-sm">{plan.criterios.map((criterion,index)=><li key={index}>{criterion}</li>)}</ul>
   <div className="flex gap-4 flex-wrap text-sm"><label className="flex gap-2 items-center"><input type="checkbox" checked={tools} disabled={Boolean(busy)} onChange={e=>setTools(e.target.checked)}/>{ui('Crear archivos en el espacio interno')}</label><label className="flex gap-2 items-center"><input type="checkbox" checked={repair} disabled={Boolean(busy)} onChange={e=>setRepair(e.target.checked)}/>{ui('Permitir un intento de corrección local')}</label></div><p className="text-xs text-muted-foreground">{ui('El ejecutor propone cambios. El orquestador local debe autorizarlos antes de escribir. El borrado está deshabilitado. La revisión de IA no sustituye las pruebas técnicas.')}</p>
   <Button disabled={Boolean(busy)} onClick={()=>void task('run')}><Play size={14} className="mr-2"/>{ui('Aprobar el plan y ejecutar')}</Button>
  </section>}
  {busy&&<Button variant="outline" onClick={()=>abortRef.current?.abort()}><Square size={14} className="mr-2"/>{ui('Detener')}</Button>}
  {error&&<p role="alert" className="rounded-xl border border-red-500/30 p-4 text-sm text-red-400">{ui(error)}</p>}
  {events.length>0&&<section className={box}><h2 className="font-semibold">{ui('Actividad bajo control local')}</h2><ol className="space-y-2 text-xs" aria-live="polite">{events.map((event,index)=><li key={index}>{index+1}. {ui(event.message)}{event.model&&<span className="text-muted-foreground break-all"> · {name(event.model)}</span>}</li>)}</ol></section>}
  {result&&<section className={box}><h2 className="font-semibold">{result.status==='complete'?ui('Resultado aceptado por el orquestador local'):ui('Resultado pendiente de corrección')}</h2><p className="text-sm whitespace-pre-wrap">{result.review}</p><details><summary className="cursor-pointer text-sm">{ui('Resolución local')}</summary><pre className="text-xs whitespace-pre-wrap mt-3">{result.resolution}</pre></details><pre className="text-sm whitespace-pre-wrap break-words">{result.answer}</pre><p className="text-xs text-muted-foreground">{ui('Llamadas de ejecución')}: {result.calls}</p></section>}
  {files.length>0&&<section className={box}><div className="flex items-center gap-3 justify-between"><h2 className="font-semibold">{ui('Archivos del espacio interno')}</h2><Button size="sm" variant="outline" disabled={Boolean(busy)} onClick={()=>{const project=workspace.toProject();const id=useProjects.getState().createProject({...project,name:idea.slice(0,70)||'SUBSTANZE',brief:goal});navigate('/websites/'+id);}}><Save size={14} className="mr-2"/>{ui('Guardar como proyecto')}</Button></div><p className="text-xs text-muted-foreground">{ui('Los archivos anteriores se conservan. Una escritura puede actualizar un archivo con la misma ruta.')}</p><div className="flex flex-wrap gap-2">{files.map(file=><Button size="sm" variant="ghost" key={file.path} onClick={()=>setSelectedFile(file.path)}>{file.path}</Button>)}</div>{selectedFile&&<pre className="text-xs whitespace-pre-wrap break-all max-h-96 overflow-auto rounded-lg border border-line p-3">{workspace.readFile(selectedFile)?.content}</pre>}</section>}
 </div></div>;
}
