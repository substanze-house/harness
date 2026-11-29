import { uiText as ui } from '@/lib/ui-locale';
import { useUiLanguage } from '@/lib/use-ui-language';
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Plus,
  Globe,
  Search,
  Filter,
  Grid3x3,
  List,
  Star,
  ExternalLink,
  Clock,
  ArrowUpRight,
  Sparkles,
  Rocket,
} from "lucide-react";
import { useProjects, type WebsiteProject, type ProjectType, type ProjectStyle, type ProjectStatus } from "@/stores/website-projects";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn, formatDate, truncate } from "@/lib/utils";
import { NewProjectDialog } from "@/components/website-builder/NewProjectDialog";
import { ProjectDetail } from "@/components/website-builder/ProjectDetail";
import { motion } from "framer-motion";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useT } from "@/lib/i18n";

const typeIcons: Record<ProjectType, string> = {
  landing: "🚀",
  portfolio: "🖼️",
  saas: "⚡",
  ecommerce: "🛍️",
  blog: "📝",
  agency: "✨",
  restaurant: "🍽️",
  event: "🎟️",
  personal: "👤",
};

export function WebsiteBuilderView() {
  useUiLanguage();
  const t = useT();
  const navigate = useNavigate();
  const { projectId } = useParams();
  const { projects, createProject, activeId, setActive, deleteProject } = useProjects();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<ProjectStatus | "all">("all");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [showNew, setShowNew] = useState(false);

  const statusFilters: { id: ProjectStatus | "all"; label: string }[] = [
    { id: "all", label: t("web.filter.all") },
    { id: "draft", label: t("web.filter.drafts") },
    { id: "demo", label: t("web.filter.demos") },
    { id: "in-progress", label: t("web.filter.inProgress") },
    { id: "live", label: t("web.filter.live") },
  ];

  // route to detail
  useEffect(() => {
    if (projectId && projectId !== activeId) {
      setActive(projectId);
    }
  }, [projectId, activeId, projects, setActive, navigate]);

  // detail view
  if (projectId) {
    return <ProjectDetail />;
  }

  const filtered = projects
    .filter((p) => (filter === "all" ? true : p.status === filter))
    .filter((p) => {
      if (!search) return true;
      const s = search.toLowerCase();
      return (
        p.name.toLowerCase().includes(s) ||
        p.description.toLowerCase().includes(s) ||
        p.tags.some((t) => t.toLowerCase().includes(s))
      );
    });

  const onCreate = (data: { name: string; type: ProjectType; style: ProjectStyle; brief: string; description: string }) => {
    const id = createProject({ ...data, status: "draft" });
    setShowNew(false);
    navigate(`/websites/${id}`);
  };

  return (
    <div className="workspace-page collection-page websites-page">
      {/* Header */}
      <div className="page-heading">
        <div className="collection-heading">
          <div className="collection-title-row">
            <div>
              <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
                <Globe className="h-5 w-5 text-brand-500" />
                {t("web.title")}
              </h1>
              <p className="text-sm text-muted-foreground mt-0.5">
                {t("web.desc")}
              </p>
            </div>
            <Button variant="default" onClick={() => setShowNew(true)} className="app-primary gap-1.5">
              <Plus className="h-4 w-4" />
              {t("web.newProject")}
            </Button>
          </div>

          <div className="section-toolbar">
            <div className="collection-search relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label={ui("Buscar proyectos")} placeholder={t("web.searchPlaceholder")}
                className="pl-9 h-8 text-sm"
              />
            </div>

            <div className="filter-group">
              {statusFilters.map((f) => (
                <button
                  key={f.id}
                  aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}
                  className={cn(
                    "px-2.5 h-7 text-xs font-medium rounded transition-colors",
                    filter === f.id
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="filter-group ml-auto">
              <button
                aria-label={ui("Vista de cuadrícula")} aria-pressed={view === "grid"} onClick={() => setView("grid")}
                className={cn(
                  "h-7 w-7 flex items-center justify-center rounded transition-colors",
                  view === "grid" ? "bg-background shadow-sm" : "text-muted-foreground"
                )}
              >
                <Grid3x3 className="h-3.5 w-3.5" />
              </button>
              <button
                aria-label={ui("Vista de lista")} aria-pressed={view === "list"} onClick={() => setView("list")}
                className={cn(
                  "h-7 w-7 flex items-center justify-center rounded transition-colors",
                  view === "list" ? "bg-background shadow-sm" : "text-muted-foreground"
                )}
              >
                <List className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Project list */}
      <div className="flex-1 min-h-0 overflow-y-auto scrollbar-thin">
        <div className="collection-content">
          {filtered.length === 0 ? (
            <EmptyState onCreate={() => setShowNew(true)} />
          ) : view === "grid" ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filtered.map((p) => (
                <ProjectCard
                  key={p.id}
                  project={p}
                  onOpen={() => {
                    setActive(p.id);
                    navigate(`/websites/${p.id}`);
                  }}
                />
              ))}
              <CreateCard onClick={() => setShowNew(true)} />
            </div>
          ) : (
            <div className="space-y-2">
              {filtered.map((p) => (
                <ProjectRow
                  key={p.id}
                  project={p}
                  onOpen={() => {
                    setActive(p.id);
                    navigate(`/websites/${p.id}`);
                  }}
                  onDelete={() => deleteProject(p.id)}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {showNew && (
        <NewProjectDialog
          onClose={() => setShowNew(false)}
          onCreate={onCreate}
        />
      )}
    </div>
  );
}

function ProjectCard({ project, onOpen }: { project: WebsiteProject; onOpen: () => void }) {
  useUiLanguage();
  const t = useT();
  const live = project.deployments.find((d) => d.status === "live");
  return (
    <motion.div
      whileHover={{ y: -2 }}
      transition={{ duration: 0.15 }}
    >
      <Card
        className="website-card overflow-hidden cursor-pointer hover:border-brand-500/40 transition-all group"
        onClick={onOpen}
      >
        {/* Preview */}
        <div className="project-cover aspect-[16/10] bg-gradient-to-br from-zinc-900 via-zinc-950 to-black relative overflow-hidden">
          <div className="absolute inset-0 dot-pattern opacity-30" />
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="text-5xl opacity-90 group-hover:scale-110 transition-transform">
              {typeIcons[project.type]}
            </div>
          </div>
          <div className="absolute top-2 left-2 flex items-center gap-1">
            <StatusPill status={project.status} />
            {project.starred && (
              <Star className="h-3.5 w-3.5 text-amber-500 fill-amber-500" />
            )}
          </div>
          {live && (
            <div className="absolute top-2 right-2">
              <a
                href={live.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="flex items-center gap-1 text-[10px] font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-1.5 py-0.5 rounded hover:bg-emerald-500/20"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                {t("common.live")}
                <ExternalLink className="h-2.5 w-2.5" />
              </a>
            </div>
          )}
        </div>

        <CardContent className="p-4">
          <div className="font-semibold text-sm truncate mb-0.5">{project.name}</div>
          <div className="text-xs text-muted-foreground line-clamp-1 mb-3">
            {project.description || t("web.noDescription")}
          </div>
          <div className="flex items-center justify-between text-[10px] text-muted-foreground">
            <span className="flex items-center gap-1">
              <Clock className="h-3 w-3" />
              {formatDate(project.updatedAt)}
            </span>
            <div className="flex items-center gap-1">
              {project.tags.slice(0, 2).map((t) => (
                <span key={t} className="text-[10px]">#{t}</span>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}

function ProjectRow({
  project,
  onOpen,
  onDelete,
}: {
  project: WebsiteProject;
  onOpen: () => void;
  onDelete: () => void;
}) {
  useUiLanguage();
  const t = useT();
  return (
    <div
      onClick={onOpen}
      className="project-list-row flex items-center gap-3 p-3 rounded-lg border border-border hover:border-brand-500/40 cursor-pointer transition-all group"
    >
      <div className="project-list-icon h-10 w-10 rounded-lg bg-gradient-to-br from-brand-500/20 to-brand-700/20 flex items-center justify-center text-xl shrink-0">
        {typeIcons[project.type]}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-sm truncate">{project.name}</span>
          <StatusPill status={project.status} />
        </div>
        <div className="text-xs text-muted-foreground truncate">
          {project.description || t("web.noDescription")}
        </div>
      </div>
      <div className="text-xs text-muted-foreground shrink-0">{formatDate(project.updatedAt)}</div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            onClick={(e) => e.stopPropagation()}
            className="opacity-0 group-hover:opacity-100 h-7 w-7 rounded flex items-center justify-center hover:bg-muted"
          >
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={onOpen}>
            <Globe className="h-3.5 w-3.5" />
            {t("common.open")}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={onDelete} className="text-destructive">
            {t("common.delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function CreateCard({ onClick }: { onClick: () => void }) {
  useUiLanguage();
  const t = useT();
  return (
    <button
      onClick={onClick}
      className="create-project-card aspect-[16/10] rounded-xl border-2 border-dashed border-border hover:border-brand-500/40 transition-all flex flex-col items-center justify-center text-muted-foreground hover:text-foreground group"
    >
      <div className="h-12 w-12 rounded-full bg-muted group-hover:bg-brand-500/10 flex items-center justify-center mb-2 transition-colors">
        <Plus className="h-5 w-5 group-hover:text-brand-500" />
      </div>
      <div className="text-sm font-semibold">{t("web.newProject")}</div>
      <div className="text-xs">{t("web.startNew")}</div>
    </button>
  );
}

function StatusPill({ status }: { status: ProjectStatus }) {
  useUiLanguage();
  const t = useT();
  const map = {
    draft: { label: t("web.status.draft"), variant: "outline" as const },
    demo: { label: t("web.status.demo"), variant: "brand" as const },
    "in-progress": { label: t("web.status.inProgress"), variant: "warning" as const },
    live: { label: t("web.status.live"), variant: "success" as const },
    archived: { label: t("web.status.archived"), variant: "secondary" as const },
  };
  const s = map[status];
  return (
    <Badge variant={s.variant} className="text-[9px] uppercase tracking-wider">
      {s.label}
    </Badge>
  );
}

function EmptyState({ onCreate }: { onCreate: () => void }) {
  useUiLanguage();
  const t = useT();
  return (
    <div className="page-empty">
      <div className="empty-mark">
        <Rocket className="h-6 w-6 text-white" />
      </div>
      <h2 className="text-xl font-bold mb-1.5">{t("web.noProjects")}</h2>
      <p className="text-sm text-muted-foreground mb-5 max-w-md mx-auto">
        {t("web.noProjectsDesc")}
      </p>
      <Button variant="default" onClick={onCreate} className="app-primary gap-1.5">
        <Sparkles className="h-4 w-4" />
        {t("web.startFirst")}
      </Button>
    </div>
  );
}
