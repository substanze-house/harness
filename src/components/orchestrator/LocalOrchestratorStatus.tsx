import { useEffect, useState } from 'react';
import { Cpu, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useUiLanguage } from '@/lib/use-ui-language';
import { uiText as ui } from '@/lib/ui-locale';
import { checkLocalOrchestrator, startLocalOrchestrator, stopLocalOrchestrator, LOCAL_ORCHESTRATOR_NAME, LOCAL_CONTEXT } from '@/lib/local-orchestrator';

export function LocalOrchestratorStatus({disabled=false}:{disabled?:boolean}) {
 useUiLanguage();const[status,setStatus]=useState<'checking'|'ready'|'off'|'starting'>('checking'),[error,setError]=useState('');
 async function check(){try{await checkLocalOrchestrator();setStatus('ready');setError('');}catch{setStatus(current=>current==='starting'?'starting':'off');}}
 useEffect(()=>{void check();const id=setInterval(()=>void check(),10000);return()=>clearInterval(id);},[]);
 return <div className="rounded-xl border border-line bg-bg-elev p-4 space-y-3" aria-label={ui('Orquestador local reservado')}>
  <div className="flex items-center gap-3"><Cpu className="h-5 w-5 text-brand-400"/><div className="flex-1 min-w-0"><strong className="text-sm">{LOCAL_ORCHESTRATOR_NAME}</strong><p className="text-xs text-muted-foreground">{ui('Control local · RTX 4060 de 8 GB · contexto máximo')} {LOCAL_CONTEXT}</p></div><span role="status" className="text-xs" data-local-status={status}>{status==='ready'?ui('Motor local conectado'):status==='starting'?ui('Arrancando el motor local…'):status==='checking'?ui('Comprobando…'):ui('Motor local parado')}</span></div>
  <p className="text-xs text-muted-foreground">{ui('Este modelo destila, planifica, convoca y revisa. Los proveedores solo aportan colaboradores; nunca sustituyen al orquestador.')}</p>
  <div className="flex gap-2 flex-wrap"><Button size="sm" variant="outline" disabled={disabled||status==='starting'} onClick={async()=>{setError('');setStatus('starting');try{await startLocalOrchestrator();await check();}catch(e){setError(e instanceof Error?e.message:String(e));setStatus('off');}}}>{status==='starting'&&<Loader2 className="h-3 w-3 animate-spin mr-2"/>}{ui('Arrancar orquestador local')}</Button><Button size="sm" variant="ghost" disabled={disabled||status==='starting'} onClick={()=>void check()}>{ui('Comprobar conexión')}</Button>{status==='ready'&&<Button size="sm" variant="ghost" disabled={disabled} onClick={async()=>{try{await stopLocalOrchestrator();await check();}catch(e){setError(String(e));}}}>{ui('Parar motor')}</Button>}</div>
  {error&&<p role="alert" className="text-xs text-red-400 break-words">{ui(error)}</p>}
 </div>;
}
