import { APP_NAME } from '@/lib/brand';
import { BrandMark } from '@/components/BrandMark';
import { uiText as ui } from '@/lib/ui-locale';
import { useUiLanguage } from '@/lib/use-ui-language';
import { describeSelection } from '@/lib/model-selection';
import { useConnectionHealth, selectionHealth } from '@/stores/connection-health';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { MessageSquare, Network, Globe, Image as ImageIcon, Film, Music, Folder, Settings, Plus, Star, PanelLeftClose, PanelLeftOpen, Trash2, MoreHorizontal, Search, X, ArrowUpRight } from 'lucide-react';
import { useState } from 'react';
import { cn, truncate } from '@/lib/utils';
import { useChat } from '@/stores/chat';
import { useProjects } from '@/stores/website-projects';
import { useSettings } from '@/stores/settings';
import { useEngine } from '@/stores/engine';
import { useWorkspaceUI } from '@/stores/workspace-ui';
import { ScrollArea } from '@/components/ui/scroll-area';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useT } from '@/lib/i18n';
import { LOCAL_ORCHESTRATOR_NAME } from '@/lib/local-orchestrator';

const navItems = [
  { to:'/chat', key:'nav.chat', icon:MessageSquare }, { to:'/orchestrator', key:'nav.orchestrator', icon:Network },
  { to:'/websites', key:'nav.websites', icon:Globe }, { to:'/images', key:'nav.images', icon:ImageIcon },
  { to:'/videos', key:'nav.videos', icon:Film }, { to:'/audio', key:'nav.audio', icon:Music }, { to:'/files', key:'nav.files', icon:Folder },
];

export function Sidebar() {
  useUiLanguage();
  const navigate=useNavigate(); const {pathname}=useLocation(); const t=useT();
  const collapsed=useWorkspaceUI(s=>s.sidebarCollapsed);
  const toggleSidebar=useWorkspaceUI(s=>s.toggleSidebar);
  const section=useWorkspaceUI(s=>s.sidebarSection);
  const setSidebarSection=useWorkspaceUI(s=>s.setSidebarSection);
  const {conversations,activeId,createConversation,setActive,deleteConversation,toggleStar}=useChat();
  const {projects,setActive:setActiveProject}=useProjects();
  const {defaultModel,lang}=useSettings(); const es=lang==='es'; const [query,setQuery]=useState('');
  const matches=(name:string)=>name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
  const sessionTitle=(name:string)=>/^(New conversation|Nueva conversación)$/.test(name)?(es?'Nueva conversación':'New conversation'):name;
  const sessions=conversations.filter(c=>matches(sessionTitle(c.title))).sort((a,b)=>b.updatedAt-a.updatedAt);
  const filteredProjects=projects.filter(p=>matches(p.name)).sort((a,b)=>b.updatedAt-a.updatedAt);
  const newChat=()=>{const id=createConversation(defaultModel);navigate(`/chat/${id}`);};
  const renderSession=(c:typeof sessions[number])=><ConversationItem key={c.id} title={sessionTitle(c.title)} updatedAt={c.updatedAt} active={pathname.startsWith('/chat')&&c.id===activeId} starred={c.starred} onClick={()=>{setActive(c.id);navigate(`/chat/${c.id}`);}} onStar={()=>toggleStar(c.id)} onDelete={()=>deleteConversation(c.id)}/>;
  return <aside className={cn('depadua-sidebar workbench-sidebar',collapsed?'w-[58px]':'w-[232px]')} data-collapsed={collapsed} aria-label={ui('Barra lateral')}>
    <div className="sidebar-brand-row"><button type="button" className="sidebar-brand" aria-label={ui('Volver al panel de inicio')} onClick={()=>navigate('/')}><BrandMark/>{!collapsed&&<span>{APP_NAME}</span>}</button><button type="button" className="sidebar-collapse" onClick={toggleSidebar} aria-label={ui(collapsed?'Expandir barra lateral':'Contraer barra lateral')}>{collapsed?<PanelLeftOpen size={15}/>:<PanelLeftClose size={15}/>}</button></div>
    <div className="workbench-sidebar-actions"><button type="button" className="sidebar-new-chat" aria-label={t('nav.newChat')} onClick={newChat}><Plus size={15}/><span>{t('nav.newChat')}</span><kbd>Ctrl N</kbd></button></div>
    <div className="workbench-tools-label">{es?'Herramientas':'Tools'}</div>
    <nav aria-label={es?'Herramientas del estudio':'Studio tools'}>{navItems.map(item=><NavLink key={item.to} to={item.to} aria-label={t(item.key)} title={t(item.key)}><item.icon size={16}/><span>{t(item.key)}</span></NavLink>)}</nav>
    {!collapsed&&<div className="workbench-library"><div className="workbench-library-switch" role="group" aria-label={es?'Contenido del espacio':'Workspace content'}><button type="button" aria-pressed={section==='sessions'} onClick={()=>setSidebarSection('sessions')}>{es?'Sesiones':'Sessions'}<span>{conversations.length}</span></button><button type="button" aria-pressed={section==='projects'} onClick={()=>setSidebarSection('projects')}>{es?'Proyectos':'Projects'}<span>{projects.length}</span></button></div>
      <label className="workbench-library-search"><Search size={13}/><input aria-label={es?'Buscar sesiones y proyectos':'Search sessions and projects'} placeholder={es?'Buscar en el espacio…':'Search workspace…'} value={query} onChange={event=>setQuery(event.target.value)}/>{query&&<button type="button" aria-label={es?'Limpiar búsqueda':'Clear search'} onClick={()=>setQuery('')}><X size={12}/></button>}</label>
      <ScrollArea className="workbench-library-scroll"><div className="workbench-library-content">{section==='sessions'?<>
        {sessions.some(c=>c.starred)&&<><div className="workbench-list-label"><Star size={10}/>{es?'Fijadas':'Pinned'}</div>{sessions.filter(c=>c.starred).map(renderSession)}</>}
        <div className="workbench-list-label">{es?'Recientes':'Recent'}<button type="button" aria-label={t('nav.newChat')} onClick={newChat}><Plus size={13}/></button></div>{sessions.filter(c=>!c.starred).map(renderSession)}
        {!sessions.length&&<p className="workbench-list-empty">{es?'No hay sesiones que mostrar.':'No sessions to show.'}</p>}
      </>:<><div className="workbench-list-label">{es?'Proyectos web':'Web projects'}<button type="button" aria-label={es?'Ver todos los proyectos':'View all projects'} onClick={()=>navigate('/websites')}><ArrowUpRight size={13}/></button></div>{filteredProjects.map(project=><button type="button" key={project.id} className="workbench-project-row" onClick={()=>{setActiveProject(project.id);navigate(`/websites/${project.id}`);}}><Globe size={14}/><span>{project.name}</span>{project.starred&&<Star size={11}/>}</button>)}{!filteredProjects.length&&<p className="workbench-list-empty">{es?'Tus proyectos aparecerán aquí.':'Your projects will appear here.'}</p>}<button type="button" className="workbench-create-project" onClick={()=>navigate('/websites')}><Plus size={13}/>{t('nav.newWebsite')}</button></>}</div></ScrollArea>
    </div>}
    <footer className="workbench-sidebar-footer">{!collapsed&&<details className="sidebar-system"><summary>{ui('Estado del sistema')}</summary><LabStatus/></details>}<NavLink to="/settings" title={t('nav.settings')} aria-label={t('nav.settings')}><Settings size={15}/><span>{t('nav.settings')}</span></NavLink><div className="sidebar-footer-label">{es?'Tu estudio de IA':'Your AI studio'}</div></footer>
  </aside>;
}

function ConversationItem({
  title,
  updatedAt,
  active,
  starred,
  onClick,
  onStar,
  onDelete,
}: {
  title: string;
  updatedAt: number;
  active: boolean;
  starred?: boolean;
  onClick: () => void;
  onStar: () => void;
  onDelete: () => void;
}) {
  const language = useUiLanguage();
  return (
    <div
      data-active={active}
      className={cn(
        "sidebar-conversation group relative w-full flex items-center gap-2 rounded-md text-sm h-8 transition-colors",
        active
          ? "bg-sidebar-accent text-sidebar-accent-foreground"
          : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground"
      )}
    >
      <button
        onClick={onClick}
        className="flex-1 flex items-center gap-2 px-2.5 min-w-0 text-left"
      >
        <MessageSquare className="h-3.5 w-3.5 shrink-0 opacity-60" />
        <span className="truncate text-xs">{truncate(title, 24)}</span>
      </button>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`${language === 'es' ? 'Opciones de la conversación' : 'Conversation options'}: ${title}`}
            className="opacity-0 group-hover:opacity-100 h-6 w-6 rounded flex items-center justify-center hover:bg-background/50"
            onClick={(e) => e.stopPropagation()}
          >
            <MoreHorizontal className="h-3.5 w-3.5" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" side="right">
          <DropdownMenuItem onClick={onStar}>
            <Star className={cn("h-3.5 w-3.5", starred && "fill-amber-500 text-amber-500")} />
            {starred ? ui("Unstar") : ui("Star")}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={onDelete} className="text-destructive">
            <Trash2 className="h-3.5 w-3.5" />
            {ui("Delete")}</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

/**
 * Lab status panel — Depadua House.
 * Stats REALES de los stores: modelo activo, estado del motor, deploys en
 * vivo y mensajes. Fuera los números inventados del tick.
 */
function LabStatus() {
  useUiLanguage();
  const { defaultModel, orchestratorModel, customModels, connections, lang } = useSettings();
  const { conversations, activeId } = useChat();
  const { pathname } = useLocation();
  useConnectionHealth();
  const model = pathname.startsWith('/orchestrator') ? orchestratorModel : pathname.startsWith('/chat') ? conversations.find(c => c.id === activeId)?.model ?? defaultModel : defaultModel;
  const route = describeSelection(model);
  const health = selectionHealth(model);
  const { projects } = useProjects();
  const engineStatus = useEngine((s) => s.status);

  const liveDeploys = projects.filter((p) =>
    p.deployments.some((d) => d.status === "live" || d.status === "ready")
  ).length;
  const messageCount = conversations.reduce((acc, c) => acc + c.messages.length, 0);

  const engineLabel =
    engineStatus === "running"
      ? "on"
      : engineStatus === "starting"
        ? "…"
        : engineStatus === "unavailable"
          ? "n/a"
          : "off";

  return (
    <div className="px-2.5 py-2 rounded-md border border-line bg-bg-base/40 font-mono text-[9.5px] uppercase tracking-[0.12em]">
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-txt-dim">{ui("Estado del sistema")}</span>
        <span className="flex items-center gap-1 text-mint-400">
          <span className="h-1 w-1 rounded-full bg-mint-500 animate-tick" />
          {pathname.startsWith('/orchestrator') ? (lang === 'es' ? 'control local' : 'local control') : health.status === "ready" ? ui("respuesta OK") : health.status === "catalog-ok" ? "accesible" : health.status === "error" ? ui("error") : ui("sin comprobar")}
        </span>
      </div>
      <div className="space-y-0.5">
        <Row k="model" v={pathname.startsWith('/orchestrator') ? LOCAL_ORCHESTRATOR_NAME : route.concrete ? route.modelId.split("/").pop() ?? route.modelId : ui("sin elegir")} accent />
        {!pathname.startsWith('/orchestrator') && <Row k="engine" v={engineLabel} />}
        <Row k="chats" v={conversations.length} />
        <Row k="live" v={liveDeploys} />
        <Row k="msgs" v={messageCount.toLocaleString()} />
      </div>
    </div>
  );
}

function Row({ k, v, accent }: { k: string; v: string | number; accent?: boolean }) {
  useUiLanguage();
  return (
    <div className="flex items-center justify-between">
      <span className="text-txt-dim">{k}</span>
      <span className={cn("tabular-nums", accent ? "text-brand-400 font-semibold" : "text-txt")}>
        {v}
      </span>
    </div>
  );
}
