import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Home, MessageSquare, Globe, Plus, X, Network, Image, Film, Music, Folder, Settings } from 'lucide-react';
import { useChat } from '@/stores/chat';
import { useProjects } from '@/stores/website-projects';
import { useSettings } from '@/stores/settings';
import { useWorkspaceUI } from '@/stores/workspace-ui';
import { useT } from '@/lib/i18n';

export function WorkspaceTabs() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { conversations, createConversation } = useChat();
  const projects = useProjects(s => s.projects);
  const { lang, defaultModel } = useSettings();
  const tabs = useWorkspaceUI(s => s.tabs);
  const visit = useWorkspaceUI(s => s.visit);
  const closeTab = useWorkspaceUI(s => s.closeTab);
  const t = useT();
  const activeRef = useRef<HTMLButtonElement>(null);
  const focusAfterNavigation = useRef(false);
  const fixed: Record<string, { label: string; icon: typeof Home }> = {
    '/': { label: t('nav.home'), icon: Home }, '/orchestrator': { label: t('nav.orchestrator'), icon: Network },
    '/websites': { label: t('nav.websites'), icon: Globe }, '/images': { label: t('nav.images'), icon: Image },
    '/videos': { label: t('nav.videos'), icon: Film }, '/audio': { label: t('nav.audio'), icon: Music },
    '/files': { label: t('nav.files'), icon: Folder }, '/settings': { label: t('nav.settings'), icon: Settings },
  };
  const itemFor = (path: string) => {
    if (fixed[path]) return fixed[path];
    const id = path.split('/')[2];
    if (path.startsWith('/chat/')) { const c = conversations.find(c => c.id === id); return c ? { label: /^(New conversation|Nueva conversación)$/.test(c.title) ? (lang === 'es' ? 'Nueva conversación' : 'New conversation') : c.title, icon: MessageSquare } : null; }
    if (path.startsWith('/websites/')) { const p = projects.find(p => p.id === id); return p ? { label: p.name, icon: Globe } : null; }
    return null;
  };
  useEffect(() => { if (itemFor(pathname)) visit(pathname); }, [pathname, conversations.length, projects.length, visit]);
  useEffect(() => { activeRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); if (focusAfterNavigation.current) { activeRef.current?.focus(); focusAfterNavigation.current = false; } }, [pathname, tabs.length]);
  const visible = tabs.map(path => ({ path, item: itemFor(path) })).filter(tab => tab.item !== null);
  function close(path: string) {
    const index = visible.findIndex(tab => tab.path === path);
    closeTab(path);
    if (pathname === path) navigate(visible[index - 1]?.path ?? visible[index + 1]?.path ?? '/');
  }
  function move(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    focusAfterNavigation.current = true;
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? visible.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + visible.length) % visible.length;
    navigate(visible[next].path);
  }
  return <div className="workbench-tabbar"><div role="tablist" aria-label={lang === 'es' ? 'Pestañas del espacio de trabajo' : 'Workspace tabs'} className="workbench-tabs">{visible.map(({path, item}, index) => item && <div className="workbench-tab" data-active={pathname === path} key={path}>
    <button type="button" role="tab" aria-selected={pathname === path} tabIndex={pathname === path ? 0 : -1} ref={pathname === path ? activeRef : undefined} onClick={() => navigate(path)} onKeyDown={event => move(event, index)} title={item.label}><item.icon size={13}/><span>{item.label}</span></button>
    <button type="button" className="workbench-tab-close" aria-label={`${lang === 'es' ? 'Cerrar pestaña' : 'Close tab'}: ${item.label}`} onClick={() => close(path)}><X size={12}/></button>
  </div>)}</div><button type="button" className="workbench-tab-new" aria-label={lang === 'es' ? 'Nueva pestaña de conversación' : 'New conversation tab'} onClick={() => navigate(`/chat/${createConversation(defaultModel)}`)}><Plus size={15}/></button></div>;
}
