import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem } from '@/components/ui/dropdown-menu';
import { uiText as ui } from '@/lib/ui-locale';
import { useUiLanguage } from '@/lib/use-ui-language';
import { ModelPicker } from "@/components/models/ModelPicker";
import { useLocation, useParams, useNavigate } from "react-router-dom";
import { Search, Sun, Moon, Languages, PanelRight } from "lucide-react";
import { useWorkspaceUI } from '@/stores/workspace-ui';
import { Button } from "@/components/ui/button";
import { useSettings } from "@/stores/settings";
import { useChat } from "@/stores/chat";
import { useProjects } from "@/stores/website-projects";
import { useT } from "@/lib/i18n";
import { isModelReady } from "@/lib/ai-client";
import { cn } from "@/lib/utils";
const routeLabels: Record<string, string> = {
  "/": "nav.home",
  "/chat": "nav.chat",
  "/orchestrator": "nav.orchestrator",
  "/websites": "nav.websites",
  "/images": "nav.images",
  "/videos": "nav.videos",
  "/audio": "nav.audio",
  "/files": "nav.files",
  "/settings": "nav.settings",
};

export function TopBar() {
  useUiLanguage();
  const location = useLocation();
  const params = useParams();
  const navigate = useNavigate();
  const { theme, setTheme, lang, setLang, defaultModel, setDefaultModel, customModels } = useSettings();
  const { conversations, activeId, setConversationModel } = useChat();
  const { projects } = useProjects();
  const t = useT();
  const inspectorOpen = useWorkspaceUI(s => s.inspectorOpen);
  const toggleInspector = useWorkspaceUI(s => s.toggleInspector);

  const activeConv = conversations.find((c) => c.id === (params.convId ?? activeId));
  const inChat = location.pathname.startsWith("/chat");
  const selectedModel = inChat ? activeConv?.model ?? defaultModel : defaultModel;
  const activeProject = projects.find((p) => p.id === (params.projectId ?? (location.pathname.startsWith('/websites/') ? location.pathname.split('/')[2] : undefined)));

  const baseLabelKey = routeLabels['/' + (location.pathname.split('/')[1] ?? '')];
  const baseLabel = baseLabelKey ? t(baseLabelKey) : t("nav.home");
  const title = (inChat ? activeConv?.title : undefined) ?? activeProject?.name ?? baseLabel;


  return (
    <header className="workspace-header h-14 border-b border-line flex items-center px-4 gap-3 bg-bg-base/80 backdrop-blur-md z-10 shrink-0">
      {/* Title */}
      <div className="workspace-breadcrumb flex items-center gap-2.5 min-w-0 flex-1">
        <span>{lang === 'es' ? 'Estudio' : 'Studio'}</span>
        <h1 className="text-sm font-display font-semibold truncate">{title === "New conversation" ? ui("Nueva conversación") : title}</h1>
        {activeProject && (
          <span className="text-[9px] uppercase tracking-[0.18em] font-mono font-semibold px-1.5 py-0.5 rounded bg-brand-500/15 text-brand-400 border border-brand-500/30">
            {ui(activeProject.status)}
          </span>
        )}

      </div>

      {/* Search — abre la paleta de comandos (⌘K) */}
      <div className="workspace-search relative w-56 max-w-md hidden md:block">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-txt-dim pointer-events-none" />
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event("depadua:open-palette"))}
          className="w-full h-8 pl-8 pr-3 flex items-center justify-between text-xs bg-bg-elev border border-line rounded-md font-mono text-txt-dim hover:border-brand-500/40 transition-colors"
        >
          <span>{lang === "es" ? ui("Buscar chats y proyectos") : ui("Search chats and projects")}</span>
          <kbd className="text-[9px] px-1 py-0.5 rounded bg-muted text-foreground">Ctrl K</kbd>
        </button>
      </div>

      <Button type="button" variant="ghost" size="icon" className="workbench-context-toggle h-8 w-8" aria-label={lang === 'es' ? 'Mostrar u ocultar contexto' : 'Toggle workspace context'} aria-pressed={inspectorOpen} onClick={toggleInspector} title={lang === 'es' ? 'Panel de contexto y lectura' : 'Context and reading panel'}><PanelRight size={16}/></Button>
      {/* Explicit, persistent interface language */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="sm" className="h-8 gap-1.5 px-2" aria-label={ui('Idioma')} title={ui('Idioma')}>
            <Languages className="h-4 w-4" /><span className="text-xs font-medium">{lang.toUpperCase()}</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-40">
          <DropdownMenuRadioGroup value={lang} onValueChange={value => setLang(value === 'en' ? 'en' : 'es')}>
            <DropdownMenuRadioItem value="es" lang="es">Español</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="en" lang="en">English</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      {/* Theme toggle */}
      <Button
        variant="ghost"
        size="icon"
        className="h-8 w-8"
        aria-label={ui(theme === "dark" ? "Tema claro" : "Tema oscuro")}
        onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
      >
        {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </Button>
    </header>
  );
}
