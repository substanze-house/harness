import { uiText as ui } from '@/lib/ui-locale';
import { useUiLanguage } from '@/lib/use-ui-language';
import { type ReactNode, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { platform } from '@/lib/platform';
import { ChevronDown, FolderOpen, ShieldCheck, Users, SlidersHorizontal, Bot, Github, Cpu } from 'lucide-react';
import { useAgents } from '@/stores/agents';
import { Input } from '@/components/ui/input';
import { describeSelection, providerChoices } from '@/lib/model-selection';
import { allModels, isAutomaticModel, PROVIDERS } from '@/lib/model-catalog';
import { useConnectionHealth, selectionHealth } from '@/stores/connection-health';
import { useChat, type Conversation } from '@/stores/chat';
import { useSettings } from '@/stores/settings';
import { findModel } from '@/lib/model-catalog';
import type { ChatPermission, ChatFolder, ChatOptions } from '@/lib/chat-options';
import { ModelPicker } from '@/components/models/ModelPicker';
import { ModelConnectionStatus } from '@/components/models/ModelConnectionStatus';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuCheckboxItem, DropdownMenuSub, DropdownMenuSubTrigger, DropdownMenuSubContent, DropdownMenuRadioGroup, DropdownMenuRadioItem } from '@/components/ui/dropdown-menu';

const effortNames: Record<string,string>={default:'Predeterminado',none:'Sin razonamiento',minimal:'Mínimo',low:'Bajo',medium:'Medio',high:'Alto',xhigh:'Muy alto',max:'Máximo'};

export function ChatControls({conversation,model,running,leading,actions}: {conversation?:Conversation;model:string;running:boolean;leading?:ReactNode;actions?:ReactNode}) {
  useUiLanguage();
  const navigate=useNavigate();const settings=useSettings();useConnectionHealth();
  const route=describeSelection(model),health=selectionHealth(model);
  const [panel,setPanel]=useState<'folders'|'connection'|'review'|'github'|'effort'|null>(null);
  const [ghQuery,setGhQuery]=useState('');
  const [ghResult,setGhResult]=useState('');
  const [ghBusy,setGhBusy]=useState(false);
  const [effortParam,setEffortParam]=useState<'reasoning'|'reasoning_effort'>('reasoning_effort');
  const [effortLevels,setEffortLevels]=useState<string[]>([]);
  const [modelOpen,setModelOpen]=useState(false);
  const [modelQuery,setModelQuery]=useState('');
  const configuredProviders = new Set(providerChoices().filter(p=>p.configured).map(p=>p.id));
  const availableModels = allModels(settings.customModels).filter(m=>!isAutomaticModel(m) && (configuredProviders.has(m.provider) || m.id.startsWith('connection-')));
  const visibleModels = availableModels.filter(m=>`${m.label} ${m.modelId} ${PROVIDERS[m.provider]?.label ?? ''}`.toLowerCase().includes(modelQuery.trim().toLowerCase()));
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  const levels=findModel(model,settings.customModels)?.reasoning?.supportedEfforts ?? [];
  const effort=levels.includes(conversation?.reasoningEffort??'')?conversation!.reasoningEffort!:'default';
  const permission=conversation?.permissionMode??'read-only',folders=conversation?.folders??[];
  const agents = useAgents((s)=>s.agents);
  const defaultAgentId = useAgents((s)=>s.activeId);
  const native=platform.kind==='desktop';
  const update=(patch:ChatOptions)=>{const id=conversation?.id??useChat.getState().createConversation(model);useChat.getState().setConversationOptions(id,patch);if(!conversation)navigate(`/chat/${id}`);};
  const changePermission=async(mode:ChatPermission)=>{setError('');setBusy(true);try{if(folders.length)await platform.setChatFolderPermissions(folders.map(f=>f.id),mode);update({permissionMode:mode});}catch(e){setError(String(e));}finally{setBusy(false);}};
  const chooseFolders=async()=>{setError('');setBusy(true);try{const selected=await platform.chooseChatFolders(permission);update({folders:[...folders,...selected]});}catch(e){setError(String(e));}finally{setBusy(false);}};
  return <div className="chat-controls" aria-label={ui("Controles del chat")}>
    <div className="composer-toolbar">
      <div className="composer-leading">
        {leading}
        <label className="composer-permission" title={ui("Permisos sobre las carpetas que elijas")}>
          <ShieldCheck aria-hidden="true" size={15}/>
          <select aria-label={ui("Permisos del agente")} value={permission} disabled={running||busy} onChange={e=>void changePermission(e.target.value as ChatPermission)}>
            <option value="read-only">{ui("Solo lectura")}</option><option value="workspace-write">{ui("Escritura en carpetas")}</option><option value="full">{ui("Acceso completo a carpetas")}</option>
          </select>
        </label>
        <label className="composer-permission" title={ui("Modo: Normal (modelo tal cual) o Agente (modelo convertido al propósito)")}>
          <Bot aria-hidden="true" size={15}/>
          <select aria-label={ui("Modo del chat")} value={conversation?.mode === 'agent' ? `agent:${conversation?.agentId ?? defaultAgentId}` : conversation?.mode === 'creator' ? 'creator' : 'normal'} disabled={running} onChange={e=>{const v=e.target.value;if(v==='normal')update({mode:'normal'});else if(v==='creator')update({mode:'creator'});else update({mode:'agent',agentId:v.slice(6)});}}>
            <option value="normal">{ui("Normal")}</option>
            {agents.map(a=><option key={a.id} value={`agent:${a.id}`}>{ui("Agente")} · {a.name}</option>)}
            <option value="creator">{ui("Creador")}</option>
          </select>
        </label>
        <button className="composer-icon" type="button" aria-label={ui("Buscar en GitHub")} title={ui("Buscar repositorios en GitHub (sin clave)")} disabled={running} onClick={()=>setPanel('github')}><Github size={16}/></button>
        <button className="composer-icon" type="button" aria-label={ui("Carpetas y conexión")} title={folders.length?`${folders.length} carpetas autorizadas`:ui('Elegir carpetas de Windows')} disabled={running} onClick={()=>setPanel('folders')}><FolderOpen size={16}/>{folders.length>0&&<span className="folder-count">{folders.length}</span>}</button>
      </div>
      <div className="composer-trailing">
        <ModelPicker compact showTrigger={false} open={modelOpen} onOpenChange={setModelOpen} label={ui("Modelo del chat")} value={model} disabled={running} onChange={next=>{if(conversation){useChat.getState().setConversationModel(conversation.id,next);if(!(findModel(next,useSettings.getState().customModels)?.reasoning?.supportedEfforts??[]).includes(conversation.reasoningEffort??''))update({reasoningEffort:'default'});}else settings.setDefaultModel(next);}}/>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><button type="button" className="composer-model-chip" disabled={running} aria-label={ui("Modelo y esfuerzo")} title={ui("Modelo, esfuerzo y opciones del chat")}><Cpu size={14}/><span className="chip-model">{describeSelection(model).provider} · {describeSelection(model).modelName}</span><span className="chip-effort">{ui(effortNames[effort]??effort)}</span>{conversation?.collaboration?<Users size={14}/>:null}<ChevronDown size={12}/></button></DropdownMenuTrigger>
          <DropdownMenuContent className="composer-menu" align="end" side="top" sideOffset={12}>
            <DropdownMenuLabel>{ui("Modelo")}</DropdownMenuLabel>
            <div className="px-2 pb-1"><Input value={modelQuery} onChange={e=>setModelQuery(e.target.value)} onKeyDown={e=>e.stopPropagation()} placeholder={ui("Buscar modelo…")} aria-label={ui("Buscar modelo")} className="h-8 text-xs"/></div>
            <div className="max-h-56 overflow-y-auto">
              {visibleModels.slice(0,40).map(m=><DropdownMenuItem key={m.id} onSelect={()=>{if(conversation){useChat.getState().setConversationModel(conversation.id,m.id);if(!(findModel(m.id,useSettings.getState().customModels)?.reasoning?.supportedEfforts??[]).includes(conversation.reasoningEffort??''))update({reasoningEffort:'default'});}else settings.setDefaultModel(m.id);}}><span className="flex-1 truncate">{m.label}</span><span className="text-xs text-muted-foreground">{PROVIDERS[m.provider]?.label ?? m.provider}</span></DropdownMenuItem>)}
              {!visibleModels.length&&<p className="composer-menu-note">{ui("No hay modelos configurados. Conecta un proveedor en Ajustes.")}</p>}
            </div>
            <DropdownMenuItem onSelect={()=>setModelOpen(true)}>{ui("Configurar proveedores y modelos…")}</DropdownMenuItem>
            <DropdownMenuSeparator/>
            <DropdownMenuLabel>{ui("Esfuerzo")}</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={effort} onValueChange={value=>update({reasoningEffort:value})}><DropdownMenuRadioItem value="default">{ui("Predeterminado")}</DropdownMenuRadioItem>{levels.map(level=><DropdownMenuRadioItem key={level} value={level}>{ui(effortNames[level]??level)}</DropdownMenuRadioItem>)}</DropdownMenuRadioGroup>
            {!levels.length&&<p className="composer-menu-note">{ui("Este modelo no declara niveles de esfuerzo.")}</p>}
            <DropdownMenuItem onSelect={()=>{const e=findModel(model,settings.customModels);setEffortParam(e?.reasoning?.parameter??'reasoning_effort');setEffortLevels(e?.reasoning?.supportedEfforts??[]);setPanel('effort');}}>{levels.length?ui("Editar escala de esfuerzo…"):ui("Declarar escala de esfuerzo…")}</DropdownMenuItem>
            <DropdownMenuSeparator/>
            <DropdownMenuLabel>{ui("Opciones del chat")}</DropdownMenuLabel>
            <DropdownMenuCheckboxItem checked={conversation?.collaboration??false} onCheckedChange={value=>update({collaboration:value})} onSelect={e=>e.preventDefault()}>{ui("Colaboración entre agentes")}</DropdownMenuCheckboxItem>
            {conversation?.collaboration&&<DropdownMenuItem onSelect={()=>setPanel('review')}>{ui("Elegir modelo del revisor…")}</DropdownMenuItem>}
            <p className="composer-menu-note">{ui("La colaboración coordina propuesta, revisión y respuesta. Puede aumentar el coste.")}</p>
            <DropdownMenuLabel>{ui("Modo de conversación")}</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={settings.chatPersona} onValueChange={value=>settings.setChatPersona(value as 'default'|'codeMode')}><DropdownMenuRadioItem value="default">{ui("General")}</DropdownMenuRadioItem><DropdownMenuRadioItem value="codeMode">{ui("Programación")}</DropdownMenuRadioItem></DropdownMenuRadioGroup>
            <DropdownMenuSeparator/>
            <DropdownMenuItem onSelect={()=>setPanel('folders')}>{ui("Carpetas y permisos…")}</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {actions}
      </div>
    </div>
    <div className="composer-meta"><button type="button" className="connection-indicator" data-status={health.status} onClick={()=>setPanel('connection')} title={ui(health.message)}><span aria-hidden="true" className="connection-dot"/><span>{!route.concrete?ui('Elige un modelo'):health.status==='ready'?ui('Modelo conectado'):health.status==='catalog-ok'?ui('Proveedor accesible'):health.status==='error'?ui('Revisar conexión'):health.status==='checking'?ui('Comprobando…'):ui('Sin comprobar')}</span><ChevronDown size={11}/></button><span>{conversation?.collaboration?ui('Equipo de agentes activo'):ui('Enter para enviar · Shift + Enter para otra línea')}</span></div>
    {health.status==='error'&&<p role="alert" className="composer-error">{ui(health.message)}</p>}
    {error&&<p role="alert" className="composer-error">{ui(error)}</p>}
    <Dialog open={panel!==null} onOpenChange={open=>{if(!open)setPanel(null);}}><DialogContent className="workspace-dialog max-w-lg max-h-[85vh] overflow-y-auto"><DialogHeader><DialogTitle>{panel==='folders'?ui('Carpetas y permisos'):panel==='review'?ui('Colaboración entre agentes'):panel==='github'?ui('Buscar en GitHub'):panel==='effort'?ui('Escala de esfuerzo'):ui('Conexión del modelo')}</DialogTitle><DialogDescription>{panel==='folders'?ui('Tú eliges a qué carpetas de Windows puede acceder este chat.'):panel==='review'?ui('El equipo prepara una propuesta, la revisa y redacta la respuesta.'):panel==='github'?ui('Busca repositorios públicos con la API de GitHub, sin clave. Los resultados incluyen enlaces.'):panel==='effort'?ui('El modelo que elijas solo ofrecerá los niveles que declares aquí.'):ui('Comprueba el proveedor y el modelo exactos de esta conversación.')}</DialogDescription></DialogHeader>
      {panel==='folders'&&<div className="space-y-4 text-sm"><Button variant="outline" disabled={running||busy||!native} onClick={()=>void chooseFolders()}>{ui("Elegir carpetas de Windows…")}</Button>{!native&&<p className="text-muted-foreground">{ui("La selección de carpetas está disponible en la app instalada.")}</p>}{!folders.length&&<p className="text-muted-foreground">{ui("Sin carpetas autorizadas: el agente no puede leer ni modificar archivos de tu equipo.")}</p>}{folders.map((folder,i)=><div key={folder.id} className="flex items-center gap-2 rounded-lg border p-3"><span className="flex-1 break-all text-xs">{ui("Carpeta")} {i+1}: {folder.path}</span><Button size="sm" variant="ghost" disabled={running||busy} onClick={async()=>{try{await platform.revokeChatFolder(folder.id);update({folders:folders.filter(f=>f.id!==folder.id)});}catch(e){setError(String(e));}}}>{ui("Quitar")}</Button></div>)}<p className="text-xs text-muted-foreground leading-relaxed">{ui("Solo lectura permite consultar archivos. Escritura permite crearlos y modificarlos. Acceso completo añade el borrado de archivos con confirmación, dentro de las carpetas elegidas. Los archivos leídos podrán enviarse al proveedor. Las carpetas autorizadas se conservan entre sesiones; revócalas cuando quieras.")}</p></div>}
      {panel==='review'&&<div className="space-y-4"><ModelPicker label={ui("Modelo del revisor")} value={conversation?.collaboratorModel||model} disabled={running} onChange={next=>update({collaboratorModel:next})}/><p className="text-xs text-muted-foreground">{ui("El revisor usa el mismo modelo del chat hasta que elijas otro. Si es distinto, utiliza su esfuerzo predeterminado. La colaboración realiza varias peticiones.")}</p></div>}
      {panel==='connection'&&<ModelConnectionStatus model={model} disabled={running}/>}
      {panel==='effort'&&<div className="space-y-4">
        <p className="text-xs text-muted-foreground">{ui("Declara qué niveles de razonamiento acepta este modelo. Se guarda en tu catálogo local y se aplica al enviar.")}</p>
        <label className="block space-y-1 text-sm">{ui("Parámetro del proveedor")}
          <select value={effortParam} onChange={e=>setEffortParam(e.target.value as 'reasoning'|'reasoning_effort')} className="w-full rounded-md border bg-background p-2">
            <option value="reasoning_effort">reasoning_effort (OpenAI, DeepSeek V4)</option>
            <option value="reasoning">reasoning (SDK compatibles)</option>
          </select>
        </label>
        <div className="space-y-2 text-sm">{ui("Niveles admitidos")}
          <div className="flex flex-wrap gap-2">{["none","minimal","low","medium","high","xhigh","max"].map(level=>{const on=effortLevels.includes(level);return <button key={level} type="button" aria-pressed={on} onClick={()=>setEffortLevels(s=>on?s.filter(x=>x!==level):[...s,level])} className={`rounded-full border px-2.5 py-1 text-xs ${on?'bg-brand-500 text-white border-brand-500':'text-muted-foreground'}`}>{ui(effortNames[level]??level)}</button>;})}</div>
        </div>
        <div className="flex justify-end gap-2"><Button variant="outline" onClick={()=>setPanel(null)}>{ui("Cancelar")}</Button><Button disabled={!effortLevels.length} onClick={()=>{const entry=findModel(model,settings.customModels);if(!entry)return;settings.addCustomModel({...entry,reasoning:{parameter:effortParam,supportedEfforts:effortLevels}});setPanel(null);}}>{ui("Guardar en el modelo")}</Button></div>
      </div>}
      {panel==='github'&&<div className="space-y-3">
        <form onSubmit={async e=>{e.preventDefault();if(!ghQuery.trim())return;setGhBusy(true);setGhResult('');try{setGhResult(await platform.searchGithub(ghQuery.trim()));}catch(err){setGhResult(ui('Error: ')+String(err));}finally{setGhBusy(false);}}}>
          <div className="flex gap-2"><Input value={ghQuery} onChange={e=>setGhQuery(e.target.value)} placeholder={ui("p. ej. llama.cpp, agentes en typescript…")} aria-label={ui("Consulta de búsqueda en GitHub")}/><Button type="submit" disabled={ghBusy||!ghQuery.trim()}>{ghBusy?ui('Buscando…'):ui('Buscar')}</Button></div>
        </form>
        {ghResult&&<pre className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-lg border p-3 text-xs leading-relaxed">{ghResult}</pre>}
      </div>}
    </DialogContent></Dialog>
  </div>;
}
