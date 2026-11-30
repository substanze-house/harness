import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, AudioLines, Film, Folder, Globe, Image as ImageIcon, MessageSquare, Network, Settings2 } from 'lucide-react';
import { APP_NAME } from '@/lib/brand';
import { BrandMark } from '@/components/BrandMark';
import { Button } from '@/components/ui/button';
import { useChat } from '@/stores/chat';
import { useProjects } from '@/stores/website-projects';
import { useSettings } from '@/stores/settings';
import { useHouse } from '@/stores/house';
import { recentActivity, type ActivityItem } from '@/lib/activity-log';
import { useT } from '@/lib/i18n';

export function WelcomeView() {
  const navigate = useNavigate();
  const t = useT();
  const { conversations, createConversation } = useChat();
  const { projects, createProject } = useProjects();
  const { defaultModel, lang } = useSettings();
  const { house } = useHouse();
  const es = lang === 'es';
  const standardHouse = /^(Substance|SUBSTANZE|Substanze House|SubstanzeHouse|Depadua House)$/i.test(house.house.name);
  const capabilities = [
    { icon: MessageSquare, label: t('welcome.cap.chat.label'), desc: es ? 'Una conversación. Tu modelo. Tus ideas.' : 'Your conversation, your model, your ideas.', to: '/chat', kind: 'chat' },
    { icon: Globe, label: t('welcome.cap.websites.label'), desc: es ? 'Del primer brief a una web publicada.' : 'From a first brief to a published website.', to: '/websites', kind: 'web' },
    { icon: ImageIcon, label: t('welcome.cap.images.label'), desc: es ? 'Convierte una idea en una imagen.' : 'Turn an idea into an image.', to: '/images', kind: 'image' },
    { icon: Film, label: t('welcome.cap.videos.label'), desc: es ? 'Dale movimiento a lo que imaginas.' : 'Put what you imagine in motion.', to: '/videos', kind: 'video' },
    { icon: AudioLines, label: t('welcome.cap.audio.label'), desc: es ? 'Voces, música y nuevas composiciones.' : 'Voices, music and new compositions.', to: '/audio', kind: 'audio' },
    { icon: Folder, label: t('welcome.cap.files.label'), desc: es ? 'Todo el material de tu siguiente proyecto.' : 'All the material for your next project.', to: '/files', kind: 'files' },
  ];
  const startChat = () => navigate(`/chat/${createConversation(defaultModel)}`);
  const startWebsite = () => navigate(`/websites/${createProject({})}`);
  return <div className="workspace-page home-page"><div className="home-container">
    <div className="home-masthead"><span>{es ? 'Estudio de inteligencia artificial' : 'Artificial intelligence studio'}</span><span>{APP_NAME} / {es ? 'Espacio personal' : 'Personal workspace'}</span></div>
    <header className="home-hero"><div className="home-hero-copy">
      <div className="home-eyebrow"><span />{es ? 'Las herramientas. Tu criterio.' : 'The tools. Your direction.'}</div>
      <h1>{standardHouse ? <>{es ? 'Tu próximo' : 'Your next'}<br /><em>{es ? 'gran proyecto.' : 'great project.'}</em></> : house.copy.welcomeTitle}</h1>
      <p>{es ? 'Piensa, diseña y construye con IA. Elige tus modelos y reúne todo tu proceso creativo en un mismo estudio.' : 'Think, design and build with AI. Choose your models and bring your creative process into one studio.'}</p>
      <div className="home-actions"><Button className="app-primary" onClick={startChat}>{t('welcome.openChat')}<ArrowUpRight size={17} /></Button><Button variant="ghost" onClick={startWebsite}>{t('welcome.startWebsite')}<ArrowRight size={16} /></Button></div>
    </div><div className="home-brand-art" aria-hidden="true"><img src="/brand/umbral-1600.webp" srcSet="/brand/umbral-640.webp 640w, /brand/umbral-1600.webp 1600w" sizes="(max-width:1000px) 90vw, 50vw" width="1600" height="900" alt=""/><span className="home-art-signature"><BrandMark/>Substanze House</span></div>
    <div className="home-hero-foot"><span>{es ? 'Un estudio. Todas tus posibilidades.' : 'One studio. Every possibility.'}</span><span>{String(projects.length).padStart(2, '0')} {es ? 'proyectos' : 'projects'}<i />{String(conversations.length).padStart(2, '0')} {es ? 'conversaciones' : 'conversations'}</span></div></header>
    <section className="home-tools" aria-labelledby="studio-tools-heading"><div className="home-section-heading"><h2 id="studio-tools-heading">{es ? 'Elige por dónde empezar' : 'Choose where to begin'}</h2><span className="home-section-note">06 / {es ? 'herramientas' : 'tools'}</span></div>
      <div className="home-capabilities">{capabilities.map((c, index) => <button type="button" className="home-capability" data-tool={c.kind} key={c.to} onClick={() => navigate(c.to)}><div className="home-tool-top"><span className="home-tool-icon"><c.icon size={21} /></span><span className="home-tool-number">0{index + 1}</span></div><div className="home-tool-title"><strong>{c.label}</strong><ArrowUpRight size={17} /></div><p>{c.desc}</p></button>)}</div>
    </section>
    <button type="button" className="home-orchestrator" onClick={() => navigate('/orchestrator')}><span className="home-orchestrator-symbol"><Network size={26} /></span><span><small>{es ? 'Orquestación local' : 'Local orchestration'}</small><strong>{es ? 'Un razonador al frente. Tu equipo de IA detrás.' : 'One reasoner in charge. Your AI team behind it.'}</strong></span><ArrowUpRight size={22} /></button>
    <div className="home-lower"><section className="home-section"><div className="home-section-heading"><h2>{es ? 'Proyectos recientes' : 'Recent projects'}</h2><button type="button" onClick={() => navigate('/websites')}>{t('welcome.allProjects')}<ArrowUpRight size={14} /></button></div>{projects.length ? projects.slice(0, 4).map(p => <button className="home-project" key={p.id} onClick={() => navigate('/websites/' + p.id)}><Globe size={18} /><span><strong>{p.name}</strong><small>{p.description || p.type}</small></span><ArrowUpRight size={16} /></button>) : <div className="home-project-empty"><Folder size={24} /><p>{es ? 'El espacio está listo para tu primera idea.' : 'The space is ready for your first idea.'}</p><button type="button" onClick={startWebsite}>{es ? 'Crear un proyecto' : 'Create a project'}<ArrowRight size={14} /></button></div>}</section><section className="home-section"><div className="home-section-heading"><h2>{es ? 'Actividad del estudio' : 'Studio activity'}</h2><span className="home-section-note">{es ? 'Registro' : 'Log'}</span></div><SystemLog /></section></div>
    <div className="home-config"><Settings2 size={17} /><p>{es ? 'Tu estudio, tus modelos. Gestiona tus conexiones y preferencias.' : 'Your studio, your models. Manage connections and preferences.'}</p><button type="button" onClick={() => navigate('/settings')}>{t('welcome.openSettings')}<ArrowUpRight size={15} /></button></div>
  </div></div>;
}

function SystemLog() {
  const [entries, setEntries] = useState<ActivityItem[]>([]);
  const lang = useSettings(s => s.lang);
  useEffect(() => { const load = () => setEntries(recentActivity(8)); load(); const interval = setInterval(load, 5000); return () => clearInterval(interval); }, []);
  return <div className="home-log">{!entries.length ? <div className="home-log-empty"><span className="home-log-idle"/><p>{lang === 'es' ? 'Aún no hay actividad.' : 'No activity yet.'}<small>{lang === 'es' ? 'Las conversaciones, ejecuciones y publicaciones aparecerán aquí.' : 'Conversations, runs and publications will appear here.'}</small></p></div> : entries.map(e => <div className="home-log-row" key={e.id}><time>{new Date(e.ts).toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' })}</time><span title={e.detail ?? e.label}>{e.label}{e.detail ? ' · ' + e.detail : ''}</span></div>)}</div>;
}
