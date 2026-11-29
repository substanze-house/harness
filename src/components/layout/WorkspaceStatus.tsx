import { Activity, Network } from 'lucide-react';
import { useLocation, useParams, useNavigate } from 'react-router-dom';
import { useChat } from '@/stores/chat';
import { useSettings } from '@/stores/settings';
import { useEngine } from '@/stores/engine';
import { describeSelection } from '@/lib/model-selection';
import { LOCAL_ORCHESTRATOR_NAME } from '@/lib/local-orchestrator';

export function WorkspaceStatus() {
  const { pathname } = useLocation(); const { convId } = useParams(); const navigate = useNavigate();
  const { conversations, activeId } = useChat(); const { lang, defaultModel } = useSettings();
  const engine = useEngine(s => s.status); const es = lang === 'es';
  const chat = conversations.find(c => c.id === (convId ?? activeId));
  const route = describeSelection(pathname.startsWith('/chat') ? chat?.model ?? defaultModel : defaultModel);
  const orchestrator = pathname.startsWith('/orchestrator');
  return <footer className="workbench-status"><div><Activity size={12}/><span>SUBSTANZE</span><span className="status-separator">/</span><button type="button" onClick={() => navigate('/settings')} title={es ? 'Abrir ajustes de modelos' : 'Open model settings'}>{orchestrator ? LOCAL_ORCHESTRATOR_NAME : route.concrete ? `${route.provider} · ${route.modelName}` : (es ? 'Elige tu modelo' : 'Choose your model')}</button></div><div><Network size={12}/><span>{es ? 'Motor del estudio' : 'Studio engine'}: {engine === 'running' ? (es ? 'en marcha' : 'running') : engine === 'starting' ? (es ? 'iniciando' : 'starting') : (es ? 'parado' : 'stopped')}</span><span className="status-version">v0.1.0</span></div></footer>;
}
