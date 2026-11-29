import { useLocation, useNavigate } from 'react-router-dom';
import { X, MessageSquare, Folder, ArrowUpRight, Network, SlidersHorizontal } from 'lucide-react';
import { useSettings } from '@/stores/settings';
import { useChat } from '@/stores/chat';
import { useProjects } from '@/stores/website-projects';
import { useWorkspaceUI } from '@/stores/workspace-ui';
import { describeSelection } from '@/lib/model-selection';
import { LOCAL_ORCHESTRATOR_NAME } from '@/lib/local-orchestrator';
import { OrchestratorPanel } from '@/components/orchestrator/OrchestratorPanel';

export function WorkspaceInspector() {
  const { pathname } = useLocation();
  const routeId = pathname.split('/')[2];
  const navigate = useNavigate();
  const { lang, chatDensity, chatWidth, setChatDensity, setChatWidth } = useSettings();
  const { activeId, conversations } = useChat();
  const projects = useProjects(s => s.projects);
  const toggle = useWorkspaceUI(s => s.toggleInspector);
  const es = lang === 'es';
  const chat = pathname.startsWith('/chat') ? conversations.find(c => c.id === (routeId ?? activeId)) : undefined;
  const project = projects.find(p => p.id === (pathname.startsWith('/websites/') ? routeId : chat?.projectId));
  const route = describeSelection(chat?.model ?? '');
  return <aside className="workbench-inspector" aria-label={es ? 'Contexto del espacio' : 'Workspace context'}>
    <header><span><SlidersHorizontal size={13}/>{es ? 'Contexto' : 'Context'}</span><button type="button" aria-label={es ? 'Cerrar panel de contexto' : 'Close context panel'} onClick={toggle}><X size={15}/></button></header>
    <div className="workbench-inspector-body">
      <section><div className="inspector-section-label">{es ? 'Espacio activo' : 'Active workspace'}</div><div className="inspector-active"><MessageSquare size={16}/><strong>{chat ? (/^(New conversation|Nueva conversación)$/.test(chat.title) ? (es ? 'Nueva conversación' : 'New conversation') : chat.title) : project?.name ?? 'SUBSTANZE'}</strong></div>
      {chat ? <dl><div><dt>{es ? 'Mensajes' : 'Messages'}</dt><dd>{chat.messages.filter(m => m.role !== 'system').length}</dd></div><div><dt>{es ? 'Proveedor' : 'Provider'}</dt><dd>{route.concrete ? route.provider : (es ? 'Sin elegir' : 'Not selected')}</dd></div><div><dt>{es ? 'Modelo' : 'Model'}</dt><dd>{route.concrete ? route.modelName : (es ? 'Sin elegir' : 'Not selected')}</dd></div></dl> : <p>{es ? 'Tus conversaciones, proyectos y herramientas, en un mismo estudio.' : 'Your conversations, projects and tools in one studio.'}</p>}</section>
      {chat && <section><div className="inspector-section-label">{es ? 'Carpetas autorizadas' : 'Authorized folders'}</div>{chat.folders?.length ? chat.folders.map(folder => <div className="inspector-folder" key={folder.id}><Folder size={14}/><span title={folder.path}>{folder.name}</span></div>) : <p>{es ? 'Añade carpetas desde el botón del compositor.' : 'Add folders using the composer button.'}</p>}</section>}
      <section><div className="inspector-section-label">{es ? 'Proyecto vinculado' : 'Linked project'}</div>{project ? <button className="inspector-link" type="button" onClick={() => navigate(`/websites/${project.id}`)}><Folder size={15}/><span>{project.name}</span><ArrowUpRight size={14}/></button> : <p>{es ? 'No hay un proyecto vinculado a esta vista.' : 'There is no project linked to this view.'}</p>}{project && <p>{project.files.length} {es ? 'archivos' : 'files'}</p>}</section>
      {chat && <section className="inspector-reading"><div className="inspector-section-label">{es ? 'Lectura' : 'Reading'}</div><label>{es ? 'Densidad' : 'Density'}<select aria-label={es ? 'Densidad del chat' : 'Chat density'} value={chatDensity} onChange={event => setChatDensity(event.target.value as typeof chatDensity)}><option value="compact">{es ? 'Compacta' : 'Compact'}</option><option value="comfortable">{es ? 'Cómoda' : 'Comfortable'}</option><option value="spacious">{es ? 'Amplia' : 'Spacious'}</option></select></label><label>{es ? 'Ancho de lectura' : 'Reading width'}<select aria-label={es ? 'Ancho del chat' : 'Chat width'} value={chatWidth} onChange={event => setChatWidth(event.target.value as typeof chatWidth)}><option value="narrow">{es ? 'Estrecho' : 'Narrow'}</option><option value="standard">{es ? 'Estándar' : 'Standard'}</option><option value="wide">{es ? 'Amplio' : 'Wide'}</option><option value="full">{es ? 'Completo' : 'Full'}</option></select></label></section>}
      <section><div className="inspector-section-label">{es ? 'Orquestación local' : 'Local orchestration'}</div><button type="button" className="inspector-link" onClick={() => navigate('/orchestrator')}><Network size={15}/><span>{LOCAL_ORCHESTRATOR_NAME}</span><ArrowUpRight size={14}/></button><p>{es ? 'El razonador local dirige a los colaboradores que autorices.' : 'The local reasoner directs the collaborators you authorize.'}</p></section>
      <details className="inspector-activity"><summary>{es ? 'Actividad del orquestador' : 'Orchestrator activity'}</summary><OrchestratorPanel/></details>
    </div>
    <footer>SUBSTANZE <span>{es ? 'Tu estudio de IA' : 'Your AI studio'}</span></footer>
  </aside>;
}
