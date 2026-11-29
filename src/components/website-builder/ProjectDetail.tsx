import { uiText as ui, uiFormat } from '@/lib/ui-locale';
import { useUiLanguage } from '@/lib/use-ui-language';
import { useEffect, useState, useRef } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  FileCode,
  Eye,
  Rocket,
  Send,
  Square,
  Sparkles,
  Globe,
  Github,
  Plus,
  Save,
  ExternalLink,
  Code2,
  MessageSquare,
  Loader2,
  CheckCircle2,
  XCircle,
  Trash2,
  MoreHorizontal,
  Star,
  Upload,
} from "lucide-react";
import { useProjects, type WebsiteProject, type WebsiteFile } from "@/stores/website-projects";
import { useChat } from "@/stores/chat";
import { useSettings } from "@/stores/settings";
import { complete, buildPromptHistory } from "@/lib/ai-client";
import { getSystemPrompt } from "@/lib/prompts";
import { buildProjectContext } from "@/lib/project-context";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn, uid, formatDate } from "@/lib/utils";
import { ChatMessageBubble } from "@/components/chat/ChatMessageBubble";
import { SkillsPanel } from "@/components/website-builder/SkillsPanel";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";

type DetailTab = "code" | "preview" | "skills" | "deploy";

export function ProjectDetail() {
  useUiLanguage();
  const navigate = useNavigate();
  const { projectId } = useParams();
  const { projects, updateProject, deleteProject, addFile, updateFile, removeFile, addDeployment, toggleStar } = useProjects();
  const { defaultModel, streamingEnabled, lang } = useSettings();
  const { conversations, createConversation, appendMessage, updateMessage } = useChat();
  const project = projects.find((p) => p.id === projectId);

  const [tab, setTab] = useState<DetailTab>("code");
  const [activeFile, setActiveFile] = useState<string | null>(null);
  const [aiInput, setAiInput] = useState("");
  const [aiThinking, setAiThinking] = useState(false);
  const [contextEnabled, setContextEnabled] = useState(true);
  const [deploying, setDeploying] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  // local conversation for project (looked up by projectId, not by title
  // — title is editable and "📐 ProjectName" is a fragile contract)
  const projectConv = project
    ? conversations.find((c) => c.projectId === project.id)
    : undefined;

  useEffect(() => {
    if (project && project.files.length > 0 && !activeFile) {
      setActiveFile(project.files[0].path);
    }
  }, [project, activeFile]);

  if (!project) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="text-center">
          <p className="text-muted-foreground mb-2">{ui("Project not found")}</p>
          <Button aria-label={ui("Volver a Websites")} onClick={() => navigate("/websites")}>{ui("Back to projects")}</Button>
        </div>
      </div>
    );
  }

  const file = project.files.find((f) => f.path === activeFile);
  const previewSrcDoc = buildPreviewSrcDoc(project.files);

  const onAsk = async (text: string) => {
    if (!text.trim() || aiThinking) return;
    setAiInput("");

    // ensure we have a project conversation
    let convId = projectConv?.id;
    if (!convId) {
      convId = createConversation(defaultModel);
      useChat.getState().renameConversation(convId, `📐 ${project.name}`);
      // bind to the project so it survives renames
      useChat.setState((s) => ({
        conversations: s.conversations.map((c) =>
          c.id === convId ? { ...c, projectId: project.id } : c
        ),
      }));
    }

    const userMsgId = appendMessage(convId, {
      role: "user",
      content: text,
      status: "complete",
    });
    const assistantMsgId = appendMessage(convId, {
      role: "assistant",
      content: "",
      status: streamingEnabled ? "streaming" : "pending",
      model: defaultModel,
    });

    setAiThinking(true);
    const abort = new AbortController();
    abortRef.current = abort;

    try {
      const conv = useChat.getState().conversations.find((c) => c.id === convId)!;
      // Memoria del proyecto: card estructural + recall semántico (si hay
      // embedder) con la pregunta como query — el modelo SABE qué hay en
      // el proyecto sin que el usuario pegue archivos.
      const contextBlock = contextEnabled
        ? await buildProjectContext(project.id, text)
        : "";
      const basePrompt = getSystemPrompt("websiteBuilder", lang);
      const systemPrompt = contextBlock
        ? `${basePrompt}\n\n## Contexto real del proyecto\n${contextBlock}`
        : basePrompt;
      const history = buildPromptHistory(conv, { systemPrompt });

      const result = await complete({
        model: defaultModel,
        messages: history,
        systemPrompt,
        stream: streamingEnabled,
        onDelta: (acc) => {
          updateMessage(convId!, assistantMsgId, { content: acc });
        },
        signal: abort.signal,
      });

      // Parse for tool calls (file updates) — simple "FILE: path\n```\ncontent\n```" format
      parseFileUpdates(result.content).forEach(({ path, content }) => {
        if (project.files.find((f) => f.path === path)) {
          updateFile(project.id, path, content);
        } else {
          addFile(project.id, { path, content, language: path.split(".").pop() });
        }
      });

      updateMessage(convId!, assistantMsgId, { content: result.content, status: "complete" });

      const updated = parseFileUpdates(result.content).length;
      if (updated > 0) {
        toast.success(uiFormat("Updated {0} file{1}", [updated, updated > 1 ? "s" : ""]));
      }
    } catch (err: any) {
      if (err?.name === "AbortError") {
        const cur = useChat.getState().conversations.find((c) => c.id === convId);
        const m = cur?.messages.find((x) => x.id === assistantMsgId);
        updateMessage(convId!, assistantMsgId, {
          status: "complete",
          content: (m?.content ?? "") + "\n\n_[stopped]_",
        });
      } else {
        updateMessage(convId!, assistantMsgId, {
          status: "error",
          error: String(err?.message ?? err),
          content: `Error: ${err?.message ?? err}`,
        });
      }
    } finally {
      setAiThinking(false);
      abortRef.current = null;
    }
  };

  const onStop = () => abortRef.current?.abort();

  const onDeploy = async () => {
    setDeploying(true);
    setTab("deploy");
    addDeployment(project.id, { status: "building", url: "" });
    try {
      const { deployProject } = await import("@/lib/deploy");
      const result = await deployProject(project);
      addDeployment(project.id, { status: "ready", url: result.url });
      toast.success(uiFormat("Publicado en {0}", [result.url]));
    } catch (err: any) {
      addDeployment(project.id, { status: "failed", url: "", message: err?.message ?? String(err) });
      toast.error(uiFormat("Deploy falló: {0}", [err?.message ?? String(err)]));
    } finally {
      setDeploying(false);
    }
  };

  return (
    <div className="workspace-page project-detail-page">
      {/* Header */}
      <div className="project-detail-heading border-b border-border shrink-0">
        <div className="px-5 py-3 flex items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            aria-label={ui("Volver a Websites")} onClick={() => navigate("/websites")}
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="font-semibold text-sm truncate">{project.name}</h2>
              <Badge variant="brand" className="text-[9px] uppercase tracking-wider">
                {ui(project.status)}
              </Badge>
              <Badge variant="outline" className="text-[9px]">
                {ui(project.type)}
              </Badge>
              <Badge variant="outline" className="text-[9px]">
                {ui(project.style)}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground truncate">{project.description}</p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={() => toggleStar(project.id)}
          >
            <Star
              className={cn("h-3.5 w-3.5", project.starred && "fill-amber-500 text-amber-500")}
            />
          </Button>
          <Tabs value={tab} onValueChange={(v) => setTab(v as DetailTab)}>
            <TabsList className="h-8">
              <TabsTrigger value="code" className="h-6 text-xs gap-1">
                <Code2 className="h-3 w-3" /> {ui("Code")}</TabsTrigger>
              <TabsTrigger value="preview" className="h-6 text-xs gap-1">
                <Eye className="h-3 w-3" /> {ui("Preview")}</TabsTrigger>
              <TabsTrigger value="skills" className="h-6 text-xs gap-1">
                <Sparkles className="h-3 w-3" /> {ui("Skills")}</TabsTrigger>
              <TabsTrigger value="deploy" className="h-6 text-xs gap-1">
                <Rocket className="h-3 w-3" /> {ui("Deploy")}</TabsTrigger>
            </TabsList>
          </Tabs>
          <Button
            variant="default"
            size="sm"
            className="h-7 gap-1"
            onClick={onDeploy}
            disabled={deploying}
          >
            {deploying ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Rocket className="h-3 w-3" />
            )}
            {ui("Deploy")}</Button>
        </div>
      </div>

      {/* Main split */}
      <div className="project-detail-layout">
        {/* Left: file tree + main area */}
        <div className="flex-1 min-w-0 flex flex-col">
          {tab === "code" && (
            <div className="flex-1 min-h-0 flex">
              {/* File tree */}
              <div className="project-file-tree border-r border-border shrink-0">
                <div className="px-3 py-2 flex items-center justify-between border-b border-border">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {ui("Files")}</span>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button className="h-5 w-5 rounded flex items-center justify-center hover:bg-muted">
                        <Plus className="h-3 w-3" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem
                        onClick={() => {
                          const path = `new-file-${Date.now()}.txt`;
                          addFile(project.id, { path, content: "" });
                          setActiveFile(path);
                        }}
                      >
                        <FileCode className="h-3.5 w-3.5" /> {ui("New file")}</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                <ScrollArea className="h-[calc(100%-37px)]">
                  <div className="p-1.5 space-y-0.5">
                    {project.files.map((f) => (
                      <FileTreeItem
                        key={f.path}
                        file={f}
                        active={f.path === activeFile}
                        onSelect={() => setActiveFile(f.path)}
                        onDelete={() => {
                          removeFile(project.id, f.path);
                          if (activeFile === f.path) {
                            setActiveFile(project.files[0]?.path ?? null);
                          }
                        }}
                      />
                    ))}
                  </div>
                </ScrollArea>
              </div>

              {/* Editor */}
              <div className="flex-1 min-w-0 flex flex-col">
                {file ? (
                  <>
                    <div className="px-4 py-1.5 border-b border-border flex items-center justify-between text-xs">
                      <span className="font-mono text-muted-foreground">{file.path}</span>
                      <span className="text-[10px] text-muted-foreground">
                        {file.content.length} {ui("chars")}
                      </span>
                    </div>
                    <CodeEditor
                      value={file.content}
                      onChange={(v) => updateFile(project.id, file.path, v)}
                      language={file.language ?? file.path.split(".").pop() ?? "text"}
                    />
                  </>
                ) : (
                  <div className="flex-1 flex items-center justify-center text-muted-foreground text-sm">
                    {ui("Select a file to edit")}</div>
                )}
              </div>
            </div>
          )}

          {tab === "preview" && (
            <div className="flex-1 min-h-0 bg-zinc-900 flex flex-col">
              <div className="px-4 py-1.5 border-b border-zinc-800 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <div className="flex gap-1">
                    <div className="h-2 w-2 rounded-full bg-red-500/60" />
                    <div className="h-2 w-2 rounded-full bg-amber-500/60" />
                    <div className="h-2 w-2 rounded-full bg-emerald-500/60" />
                  </div>
                  <span className="font-mono text-zinc-400">
                    {project.name.toLowerCase().replace(/\s+/g, "-")}.preview
                  </span>
                </div>
                <span className="text-[10px] text-zinc-500">{ui("Auto-refresh on save")}</span>
              </div>
              <iframe
                srcDoc={previewSrcDoc}
                className="flex-1 w-full bg-white"
                title="preview"
                sandbox="allow-scripts"
              />
            </div>
          )}

          {tab === "skills" && (
            <div className="flex-1 min-h-0 overflow-y-auto scrollbar-thin p-5">
              <SkillsPanel projectId={project.id} />
            </div>
          )}

          {tab === "deploy" && (
            <div className="flex-1 min-h-0 overflow-y-auto scrollbar-thin">
              <DeployPanel project={project} deploying={deploying} onDeploy={onDeploy} />
            </div>
          )}
        </div>

        {/* Right: AI assistant */}
        <div className="project-chat-panel">
          <div className="px-4 py-3 border-b border-border flex items-center gap-2 shrink-0">
            <div className="studio-partner-mark">
              <Sparkles className="h-3.5 w-3.5 text-white" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold">{ui("Wren · partner")}</div>
              <div className="text-[10px] text-muted-foreground">
                {ui("Tell me what to change. I'll edit the files.")}</div>
            </div>
          </div>

          <ScrollArea className="flex-1 min-h-0">
            <div className="p-3 space-y-3">
              {projectConv ? (
                projectConv.messages.map((m) => (
                  <div
                    key={m.id}
                    className={cn(
                      "rounded-lg p-2.5 text-sm",
                      m.role === "user"
                        ? "bg-brand-500/10 border border-brand-500/20"
                        : "bg-muted/40 border border-border"
                    )}
                  >
                    <div className="flex items-center gap-1.5 mb-1">
                      <span className="text-[10px] font-semibold uppercase tracking-wider">
                        {m.role === "user" ? ui("You") : "Wren"}
                      </span>
                      {m.status === "streaming" && (
                        <span className="h-1.5 w-1.5 rounded-full bg-brand-500 animate-pulse" />
                      )}
                    </div>
                    {m.content ? (
                      <ChatMessageBubble content={m.content} isStreaming={m.status === "streaming"} />
                    ) : (
                      <div className="text-muted-foreground text-xs italic">{ui("thinking…")}</div>
                    )}
                  </div>
                ))
              ) : (
                <div className="text-center py-6">
                  <Sparkles className="h-6 w-6 text-brand-500 mx-auto mb-2" />
                  <p className="text-sm font-semibold mb-1">{ui("Ready when you are.")}</p>
                  <p className="text-xs text-muted-foreground max-w-[260px] mx-auto">
                    {ui("Ask me to add a section, change the copy, fix the colors, build a contact form — anything.")}</p>
                  <div className="mt-3 space-y-1.5">
                    {[
                      "Make the hero punchier and add a subhead",
                      "Add a 'Selected work' section with 3 cards",
                      "Add a contact form with name, email, message",
                    ].map((p) => (
                      <button
                        key={p}
                        onClick={() => onAsk(ui(p))}
                        className="block w-full text-left text-xs px-2.5 py-1.5 rounded-md border border-border hover:border-brand-500/40 hover:bg-muted/40 transition-colors"
                      >
                        {ui(p)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </ScrollArea>

          <div className="p-3 border-t border-border shrink-0">
            <div className="relative">
              <Textarea
                value={aiInput}
                onChange={(e) => setAiInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    onAsk(aiInput);
                  }
                }}
                placeholder={ui("What should I change?")}
                className="pr-10 min-h-[60px] text-sm resize-none"
                disabled={aiThinking}
              />
              {aiThinking ? (
                <Button
                  onClick={onStop}
                  size="icon"
                  variant="destructive"
                  className="absolute right-1.5 bottom-1.5 h-7 w-7"
                >
                  <Square className="h-3 w-3 fill-current" />
                </Button>
              ) : (
                <Button
                  onClick={() => onAsk(aiInput)}
                  disabled={!aiInput.trim()}
                  size="icon"
                  variant="default"
                  className="absolute right-1.5 bottom-1.5 h-7 w-7"
                >
                  <Send className="h-3 w-3" />
                </Button>
              )}
            </div>
            {/* Toggle de memoria de proyecto: card estructural + recall RAG. */}
            <label className="flex items-center gap-1.5 mt-1.5 text-[10px] text-muted-foreground cursor-pointer select-none">
              <input
                type="checkbox"
                checked={contextEnabled}
                onChange={(e) => setContextEnabled(e.target.checked)}
                className="accent-brand-500 h-3 w-3"
              />
              {ui("Contexto del proyecto (la IA ve los archivos del proyecto)")}</label>
          </div>
        </div>
      </div>
    </div>
  );
}

function FileTreeItem({
  file,
  active,
  onSelect,
  onDelete,
}: {
  file: WebsiteFile;
  active: boolean;
  onSelect: () => void;
  onDelete: () => void;
}) {
  useUiLanguage();
  return (
    <div
      className={cn(
        "group flex items-center gap-1.5 rounded text-xs h-7 px-2 cursor-pointer",
        active
          ? "bg-brand-500/15 text-foreground"
          : "text-muted-foreground hover:bg-muted hover:text-foreground"
      )}
      onClick={onSelect}
    >
      <FileCode className="h-3 w-3 shrink-0" />
      <span className="truncate flex-1">{file.path}</span>
      <button
        onClick={(e) => {
          e.stopPropagation();
          onDelete();
        }}
        className="opacity-0 group-hover:opacity-100 h-5 w-5 rounded flex items-center justify-center hover:bg-destructive/20 text-muted-foreground hover:text-destructive"
      >
        <Trash2 className="h-3 w-3" />
      </button>
    </div>
  );
}

function CodeEditor({
  value,
  onChange,
  language,
}: {
  value: string;
  onChange: (v: string) => void;
  language: string;
}) {
  useUiLanguage();
  return <textarea aria-label={ui("Código fuente del archivo")} value={value} onChange={e=>onChange(e.target.value)} spellCheck={false} wrap="off" className="project-code-editor" style={{tabSize:2}}/>;
}

function DeployPanel({
  project,
  deploying,
  onDeploy,
}: {
  project: WebsiteProject;
  deploying: boolean;
  onDeploy: () => void;
}) {
  useUiLanguage();
  const latestLive = project.deployments.find((d) => d.status === "live");
  return (
    <div className="p-6 max-w-2xl mx-auto">
      <div className="text-center mb-8">
        <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 mb-4 shadow-lg shadow-brand-500/30">
          <Rocket className="h-6 w-6 text-white" />
        </div>
        <h2 className="text-2xl font-bold mb-1.5">{ui("Deploy your site")}</h2>
        <p className="text-sm text-muted-foreground max-w-md mx-auto">
          {ui("One click. Wren builds the bundle, pushes to the edge, gives you a public URL.")}</p>
      </div>

      {latestLive && (
        <Card className="p-4 mb-4">
          <div className="flex items-center justify-between">
            <div className="min-w-0 flex-1">
              <div className="text-xs text-muted-foreground mb-1">{ui("Latest deployment")}</div>
              <a
                href={latestLive.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm font-mono text-brand-500 hover:underline flex items-center gap-1.5"
              >
                {latestLive.url}
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <Badge variant="success">
              <CheckCircle2 className="h-3 w-3 mr-1" /> {ui("Live")}</Badge>
          </div>
        </Card>
      )}

      {/* Checklist REAL: calculado de project.files y el historial de deploys. */}
      <Card className="p-5 mb-4">
        <div className="space-y-3">
          <DeployCheck
            label={uiFormat("{0} archivos · {1} KB", [project.files.length, (
              project.files.reduce(
                (acc, f) => acc + new TextEncoder().encode(f.content).length,
                0
              ) / 1024
            ).toFixed(1)])}
            ok={project.files.length > 0}
          />
          <DeployCheck
            label="index.html presente"
            ok={project.files.some(
              (f) => f.path === "index.html" || f.path.endsWith("/index.html")
            )}
          />
          <DeployCheck label="URL asignada" ok={Boolean(latestLive)} pending={deploying} />
        </div>
      </Card>

      <Button
        onClick={onDeploy}
        disabled={deploying}
        variant="default"
        size="xl"
        className="w-full gap-2"
      >
        {deploying ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            {ui("Building & deploying…")}</>
        ) : (
          <>
            <Rocket className="h-4 w-4" />
            {latestLive ? ui("Redeploy") : ui("Deploy now")}
          </>
        )}
      </Button>

      {project.deployments.length > 0 && (
        <div className="mt-8">
          <h3 className="text-sm font-semibold mb-3">{ui("History")}</h3>
          <div className="space-y-2">
            {project.deployments.map((d) => (
              <div
                key={d.id}
                className="flex items-center justify-between p-3 rounded-lg border border-border"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-mono truncate">
                    {d.url || "(building…)"}
                  </div>
                  <div className="text-[10px] text-muted-foreground">
                    {formatDate(d.createdAt)}
                  </div>
                </div>
                <DeploymentStatus status={d.status} />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function DeployCheck({ label, ok, pending }: { label: string; ok: boolean; pending?: boolean }) {
  useUiLanguage();
  return (
    <div className="flex items-center gap-2.5 text-sm">
      {pending ? (
        <Loader2 className="h-4 w-4 text-brand-500 animate-spin" />
      ) : ok ? (
        <CheckCircle2 className="h-4 w-4 text-emerald-500" />
      ) : (
        <XCircle className="h-4 w-4 text-muted-foreground" />
      )}
      <span className={ok || pending ? "text-foreground" : "text-muted-foreground"}>
        {label}
      </span>
    </div>
  );
}

function DeploymentStatus({ status }: { status: "pending" | "building" | "ready" | "live" | "failed" }) {
  useUiLanguage();
  const map = {
    pending: { variant: "secondary" as const, label: "Pending" },
    building: { variant: "warning" as const, label: "Building" },
    ready: { variant: "default" as const, label: "Ready" },
    live: { variant: "success" as const, label: "Live" },
    failed: { variant: "destructive" as const, label: "Failed" },
  };
  const s = map[status];
  return (
    <Badge variant={s.variant} className="text-[9px]">
      {s.label}
    </Badge>
  );
}

/**
 * Build a single HTML document from the project files so the preview iframe can render it directly.
 * Inlines CSS and JS, leaves external files as <link>/<script src> if absolute URLs are detected.
 */
function buildPreviewSrcDoc(files: WebsiteFile[]): string {
  const html = files.find((f) => f.path === "index.html")?.content ?? "";
  if (!html) return "<!doctype html><html><body><p>No index.html</p></body></html>";

  let out = html;

  // inline CSS
  for (const f of files) {
    if (f.path.endsWith(".css")) {
      const linkRe = new RegExp(`<link[^>]*href=["']\\.{0,2}\\/?${escapeRe(f.path)}["'][^>]*>`, "g");
      if (linkRe.test(out)) {
        out = out.replace(linkRe, `<style>${f.content}</style>`);
      } else {
        // append to head
        out = out.replace(/<\/head>/i, `<style>${f.content}</style></head>`);
      }
    }
    if (f.path.endsWith(".js")) {
      const scriptRe = new RegExp(
        `<script[^>]*src=["']\\.{0,2}\\/?${escapeRe(f.path)}["'][^>]*></script>`,
        "g"
      );
      if (scriptRe.test(out)) {
        out = out.replace(scriptRe, `<script>${f.content}</script>`);
      } else {
        out = out.replace(/<\/body>/i, `<script>${f.content}</script></body>`);
      }
    }
  }
  return out;
}

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Parses assistant output for file updates in the format:
 *   ```FILE: path/to/file.ext
 *   ...content...
 *   ```
 */
function parseFileUpdates(text: string): { path: string; content: string }[] {
  const re = /```FILE:\s*([^\n]+)\n([\s\S]*?)```/g;
  const out: { path: string; content: string }[] = [];
  let m;
  while ((m = re.exec(text)) !== null) {
    out.push({ path: m[1].trim(), content: m[2] });
  }
  return out;
}
