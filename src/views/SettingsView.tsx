import { APP_NAME } from '@/lib/brand';
import { BrandMark } from '@/components/BrandMark';
import { uiText as ui, uiFormat } from '@/lib/ui-locale';
import { useUiLanguage } from '@/lib/use-ui-language';
import { useHouse } from '@/stores/house';
import { ModelsSettings } from "@/components/models/ModelsSettings";
import { ProvidersSimple } from "@/components/models/ProvidersSimple";
import { AgentsSettings } from "@/components/settings/AgentsSettings";
import { SearchSettings } from "@/components/settings/SearchSettings";
import { ChatAppearanceCard } from "@/components/settings/ChatAppearanceCard";
import { ModelPicker } from "@/components/models/ModelPicker";
import { useEffect, useState } from "react";
import {
  Key,
  Eye,
  EyeOff,
  Save,
  Trash2,
  RefreshCcw,
  Sparkles,
  Globe,
  Cpu,
  Palette,
  Sun,
  Moon,
  Download,
  Upload,
  Info,
  ExternalLink,
  Check,
  Github,
  Server,
  Loader2,
  Zap,
  X,
  Play,
  Square,
  Bot,
} from "lucide-react";
import { useSettings, type ApiKeys } from "@/stores/settings";
import { useEngine } from "@/stores/engine";
import { listProviderModels } from "@/lib/model-discovery";
import { isLocalUrl } from "@/lib/provider-router";
import { useChat } from "@/stores/chat";
import { useProjects } from "@/stores/website-projects";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { toast } from "sonner";
import { HouseEditor } from "@/components/house/HouseEditor";
import { OllamaPanel } from "@/components/house/OllamaPanel";
import { PROVIDERS, type ProviderId } from "@/lib/model-catalog";
import { providersDesdeEnv, envKeysConStore } from "@/lib/env-keys";
import { resetSeed } from "@/lib/ai-client";
import { probeProvider, type ProbeResult } from "@/lib/probe-provider";
import { startEngine, stopEngine, isEngineHealthy, startEngineWithModel } from "@/lib/engine-sidecar";
import descriptor from "../../descriptors/deepseek-r1.json";
import { useT } from "@/lib/i18n";
import { platform } from "@/lib/platform";

const mediaProviders: { id: keyof ApiKeys; label: string; desc: string; placeholder: string }[] = [
  { id: "elevenlabs", label: "ElevenLabs", desc: "Síntesis de voz.", placeholder: "…" },
  { id: "stability", label: "Stability AI", desc: "Generación de imágenes.", placeholder: "sk-…" },
  { id: "replicate", label: "Replicate", desc: "Cualquier modelo open-source.", placeholder: "r8_…" },
];

export function SettingsView() {
  useUiLanguage();
  const houseName=useHouse(state=>state.house.house.name);
  const {
    apiKeys,
    apiBaseUrls,
    setApiKey,
    removeApiKey,
    setProviderBaseUrl,
    theme,
    setTheme,
    defaultModel,
    setDefaultModel,
    autoSave,
    setAutoSave,
    sendOnEnter,
    setSendOnEnter,
    showTimestamps,
    setShowTimestamps,
    streamingEnabled,
    setStreamingEnabled,
    autoStartEngine,
    setAutoStartEngine,
    lang,
    setLang,
    customModels,
    addCustomModel,
    removeCustomModel,
  } = useSettings();
  const { clearAll: clearChats } = useChat();
  const { projects } = useProjects();
  const [show, setShow] = useState<Record<string, boolean>>({});
  const [probe, setProbe] = useState<Record<string, "probing" | ProbeResult>>({});
  const [detect, setDetect] = useState<Record<string, string[] | "loading">>({});
  const t = useT();
  const [compactSettings,setCompactSettings]=useState(()=>window.matchMedia("(max-width: 1100px)").matches);
  useEffect(()=>{const query=window.matchMedia("(max-width: 1100px)");const changed=()=>setCompactSettings(query.matches);query.addEventListener("change",changed);return()=>query.removeEventListener("change",changed);},[]);

  const setKey = (provider: keyof ApiKeys, value: string) => {
    setApiKey(provider, value);
    resetSeed(); // una key nueva/cambiada debe usarse de inmediato, sin recargar
    const label = mediaProviders.find((p) => p.id === provider)?.label ?? provider;
    if (value) toast.success(uiFormat("{0} key saved", [label]));
  };

  const onExport = () => {
    const data = {
      settings: localStorage.getItem("mavis-settings"),
      chat: localStorage.getItem("mavis-chat"),
      projects: localStorage.getItem("mavis-projects"),
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `substanze-export-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(t("settings.data.exported"));
  };

  const onImport = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json";
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const data = JSON.parse(text);
        if (data.settings) localStorage.setItem("mavis-settings", data.settings);
        if (data.chat) localStorage.setItem("mavis-chat", data.chat);
        if (data.projects) localStorage.setItem("mavis-projects", data.projects);
        toast.success(t("settings.data.imported"));
        setTimeout(() => location.reload(), 800);
      } catch {
        toast.error(t("settings.data.invalidFile"));
      }
    };
    input.click();
  };

  const onReset = () => {
    if (!confirm(t("settings.data.resetConfirm"))) return;
    // Antes (bug) solo se borraban 3 de las 6 keys mavis-*: faltaban
    // mavis-house, mavis-orchestrator-log y mavis-despacho-workspace,
    // que seguían cargándose tras el "reset". Ahora se borran todas.
    // Nota: esto NO toca el disco ($APPLOCALDATA/substance/). Los
    // archivos generados por el Despacho/proyectos siguen ahí; si el
    // usuario quiere borrarlos, hay que hacerlo manualmente o añadir
    // un botón "borrar archivos en disco" aparte.
    localStorage.removeItem("mavis-settings");
    localStorage.removeItem("mavis-chat");
    localStorage.removeItem("mavis-projects");
    localStorage.removeItem("mavis-house");
    localStorage.removeItem("mavis-orchestrator-log");
    localStorage.removeItem("mavis-despacho-workspace");
    location.reload();
  };

  return (
    <div className="workspace-page settings-page scrollbar-thin">
      <div className="settings-container">
        <div className="settings-heading">
          <h1 className="text-2xl font-bold tracking-tight">{t("settings.title")}</h1>
          <p className="text-sm text-muted-foreground mt-1">
            {t("settings.subtitle")}
          </p>
        </div>

        <Tabs defaultValue="api" orientation={compactSettings?"horizontal":"vertical"} className="settings-layout">
          <TabsList className="settings-nav" aria-label={ui("Secciones de ajustes")}>
            <TabsTrigger value="api" className="gap-1.5">
              <Key className="h-3.5 w-3.5" /> {ui("Modelos")}</TabsTrigger>
            <TabsTrigger value="agents" className="gap-1.5">
              <Bot className="h-3.5 w-3.5" /> {ui("Agentes")}</TabsTrigger>
            <TabsTrigger value="preferences" className="gap-1.5">
              <Sparkles className="h-3.5 w-3.5" /> {t("settings.tabs.preferences")}
            </TabsTrigger>
            <TabsTrigger value="house" className="gap-1.5">
              <Palette className="h-3.5 w-3.5" /> {lang === "es" ? ui("Personalización") : ui("Appearance")}
            </TabsTrigger>
            <TabsTrigger value="data" className="gap-1.5">
              <Globe className="h-3.5 w-3.5" /> {t("settings.tabs.data")}
            </TabsTrigger>
            <TabsTrigger value="about" className="gap-1.5">
              <Info className="h-3.5 w-3.5" /> {t("settings.tabs.about")}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="agents" className="space-y-4 mt-4">
            <AgentsSettings />
          </TabsContent>

          {/* API keys */}
          <TabsContent value="api" className="space-y-4 mt-4">
            <ProvidersSimple />
            <SearchSettings />
            <details className="rounded-xl border border-line p-3">
              <summary className="cursor-pointer text-sm">{ui("Avanzado: conexiones y capacidades")}</summary>
              <div className="pt-3"><ModelsSettings /></div>
            </details>

            {/* Media providers (no alimentan chat/orquestador — sólo studios) */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">{t("settings.media.title")}</CardTitle>
                <CardDescription>
                  {t("settings.media.desc")}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {mediaProviders.map((p) => {
                  const value = (apiKeys as Record<string, string | undefined>)[p.id] ?? "";
                  const shown = show[p.id];
                  return (
                    <div key={p.id} className="space-y-1.5">
                      <div className="flex items-center gap-2">
                        <Label htmlFor={p.id} className="text-sm">
                          {ui(p.label)}
                        </Label>
                        {value && (
                          <Badge variant="success" className="text-[9px]">
                            <Check className="h-2.5 w-2.5 mr-0.5" /> {t("settings.providers.set")}
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">{ui(p.desc)}</p>
                      <div className="relative">
                        <Input
                          id={p.id}
                          type={shown ? "text" : "password"}
                          value={value}
                          onChange={(e) => setKey(p.id, e.target.value)}
                          placeholder={p.placeholder}
                          className="pr-9 font-mono text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => setShow((s) => ({ ...s, [p.id]: !s[p.id] }))}
                          className="absolute right-2 top-1/2 -translate-y-1/2 h-6 w-6 rounded flex items-center justify-center text-muted-foreground hover:text-foreground"
                        >
                          {shown ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            {/* Ollama — local LLM */}
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Server className="h-4 w-4 text-mint-500" />
                  <CardTitle className="text-base">{t("settings.ollama.title")}</CardTitle>
                  <Badge variant="success" className="text-[9px] font-mono">{t("settings.ollama.badge")}</Badge>
                </div>
                <CardDescription>
                  {t("settings.ollama.desc")}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <OllamaPanel />
              </CardContent>
            </Card>

            {/* —— Motor local (llama.cpp sidecar) —— */}
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Cpu className="h-4 w-4 text-mint-500" />
                  <CardTitle className="text-base">{ui("Motor local · llama.cpp")}</CardTitle>
                </div>
                <CardDescription>
                  {ui("El motor propio de la casa: llama-server con el modelo del descriptor, en tu GPU. Cero nube, cero coste por token.")}</CardDescription>
              </CardHeader>
              <CardContent>
                <EngineCard />
              </CardContent>
            </Card>

            {/* —— Modelos propios —— */}
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-brand-500" />
                  <CardTitle className="text-base">{ui("Modelos propios")}</CardTitle>
                </div>
                <CardDescription>
                  {ui("Crea modelos con nombre propio. Cada uno usa un provider que ya tienes configurado + un modelId. Aparecen en el selector del TopBar.")}</CardDescription>
              </CardHeader>
              <CardContent>
                <CustomModelsCard
                  customModels={customModels.filter(m => !m.id.startsWith("connection-"))}
                  onAdd={addCustomModel}
                  onRemove={removeCustomModel}
                  onSetDefault={setDefaultModel}
                  defaultModel={defaultModel}
                />
              </CardContent>
            </Card>
          </TabsContent>

          {/* House */}
          <TabsContent value="house" className="space-y-4 mt-4">
            <ChatAppearanceCard />
            <HouseEditor />
          </TabsContent>

          {/* Preferences */}
          <TabsContent value="preferences" className="space-y-4 mt-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">{t("settings.prefs.defaultModel.title")}</CardTitle>
                <CardDescription>{t("settings.prefs.defaultModel.desc")}</CardDescription>
              </CardHeader>
              <CardContent>
                <ModelPicker label={ui("Modelo para nuevos chats")} value={defaultModel} onChange={setDefaultModel} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">{t("settings.prefs.appearance.title")}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="preference-row flex items-center justify-between">
                  <div>
                    <Label>{t("settings.prefs.theme")}</Label>
                    <p className="text-xs text-muted-foreground mt-0.5">{t("settings.prefs.themeDesc")}</p>
                  </div>
                  <div className="flex items-center gap-1 bg-muted rounded-md p-0.5">
                    <button
                      aria-label={ui("Tema oscuro")} aria-pressed={theme === "dark"}
                      onClick={() => setTheme("dark")}
                      className={`h-7 w-7 flex items-center justify-center rounded ${
                        theme === "dark" ? "bg-background shadow-sm" : "text-muted-foreground"
                      }`}
                    >
                      <Moon className="h-3.5 w-3.5" />
                    </button>
                    <button
                      aria-label={ui("Tema claro")} aria-pressed={theme === "light"}
                      onClick={() => setTheme("light")}
                      className={`h-7 w-7 flex items-center justify-center rounded ${
                        theme === "light" ? "bg-background shadow-sm" : "text-muted-foreground"
                      }`}
                    >
                      <Sun className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <Separator />
                <div className="preference-row flex items-center justify-between">
                  <div>
                    <Label>{t("settings.prefs.language")}</Label>
                    <p className="text-xs text-muted-foreground mt-0.5">{t("settings.prefs.languageDesc")}</p>
                  </div>
                  <div className="flex items-center gap-1 bg-muted rounded-md p-0.5">
                    <button
                      onClick={() => setLang("es")}
                      className={`h-7 px-2 flex items-center justify-center rounded text-xs font-medium ${
                        lang === "es" ? "bg-background shadow-sm" : "text-muted-foreground"
                      }`}
                    >
                      Español
                    </button>
                    <button
                      onClick={() => setLang("en")}
                      className={`h-7 px-2 flex items-center justify-center rounded text-xs font-medium ${
                        lang === "en" ? "bg-background shadow-sm" : "text-muted-foreground"
                      }`}
                    >
                      English
                    </button>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">{t("settings.prefs.chatBehavior")}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="preference-row flex items-center justify-between">
                  <div>
                    <Label htmlFor="pref-streaming">{t("settings.prefs.streaming")}</Label>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {t("settings.prefs.streamingDesc")}
                    </p>
                  </div>
                  <Switch id="pref-streaming" checked={streamingEnabled} onCheckedChange={setStreamingEnabled} />
                </div>
                <Separator />
                <div className="preference-row flex items-center justify-between">
                  <div>
                    <Label htmlFor="pref-send-on-enter">{t("settings.prefs.sendOnEnter")}</Label>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {t("settings.prefs.sendOnEnterDesc")}
                    </p>
                  </div>
                  <Switch id="pref-send-on-enter" checked={sendOnEnter} onCheckedChange={setSendOnEnter} />
                </div>
                <Separator />
                <div className="preference-row flex items-center justify-between">
                  <div>
                    <Label htmlFor="pref-timestamps">{t("settings.prefs.timestamps")}</Label>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {t("settings.prefs.timestampsDesc")}
                    </p>
                  </div>
                  <Switch id="pref-timestamps" checked={showTimestamps} onCheckedChange={setShowTimestamps} />
                </div>
                <Separator />
                <div className="preference-row flex items-center justify-between">
                  <div>
                    <Label htmlFor="pref-auto-save">{t("settings.prefs.autoSave")}</Label>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {t("settings.prefs.autoSaveDesc")}
                    </p>
                  </div>
                  <Switch id="pref-auto-save" checked={autoSave} onCheckedChange={setAutoSave} />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">{t("settings.prefs.engineTitle")}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="preference-row flex items-center justify-between">
                  <div>
                    <Label htmlFor="pref-auto-start-engine">{t("settings.prefs.engine")}</Label>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {t("settings.prefs.engineDesc")}
                    </p>
                  </div>
                  <Switch id="pref-auto-start-engine" checked={autoStartEngine} onCheckedChange={setAutoStartEngine} />
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Data */}
          <TabsContent value="data" className="space-y-4 mt-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">{t("settings.data.workspace")}</CardTitle>
                <CardDescription>
                  {t("settings.data.projectCount", { count: projects.length })}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                <Button onClick={onExport} variant="outline" className="w-full justify-start gap-2">
                  <Download className="h-3.5 w-3.5" />
                  {t("settings.data.export")}
                </Button>
                <Button onClick={onImport} variant="outline" className="w-full justify-start gap-2">
                  <Upload className="h-3.5 w-3.5" />
                  {t("settings.data.import")}
                </Button>
                <Button
                  onClick={onReset}
                  variant="outline"
                  className="w-full justify-start gap-2 text-destructive hover:text-destructive"
                >
                  <RefreshCcw className="h-3.5 w-3.5" />
                  {t("settings.data.reset")}
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">{t("settings.data.chats")}</CardTitle>
                <CardDescription>{t("settings.data.clearChatsDesc")}</CardDescription>
              </CardHeader>
              <CardContent>
                <Button
                  onClick={() => {
                    if (confirm(t("settings.data.clearChatsConfirm"))) {
                      clearChats();
                      toast.success(t("settings.data.chatsCleared"));
                    }
                  }}
                  variant="outline"
                  className="gap-2"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {t("settings.data.clearChats")}
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          {/* About */}
          <TabsContent value="about" className="space-y-4 mt-4">
            <Card>
              <CardHeader>
                <div className="flex items-center gap-3">
                  <div className="settings-about-mark">
                    <BrandMark className="h-7 w-7" />
                  </div>
                  <div>
                    <CardTitle>{APP_NAME}</CardTitle>
                    <CardDescription>{t("settings.about.version")}</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <p>
                  {t("settings.about.desc")}
                </p>
                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">{t("settings.about.engine")}</span>
                    <span className="font-mono">Tauri 2.x</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">{t("settings.about.ui")}</span>
                    <span className="font-mono">React 18 + Tailwind</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">{lang === "es" ? ui("Licencia") : ui("License")}</span>
                    <Badge variant="outline">{lang === "es" ? "Revisión profesional" : "Professional evaluation"}</Badge>
                  </div>
                </div>
                <Separator />
                <a
                  href="https://MiniMax.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-brand-500 hover:underline text-xs flex items-center gap-1"
                >
                  MiniMax.com <ExternalLink className="h-3 w-3" />
                </a>
              </CardContent>
            </Card>

            {/* Authorship and evaluation terms — bilingual */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">{ui("Créditos")}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <p className="text-txt-muted">{ui('Diseñado y desarrollado por')}{' '}<a href="https://substanze.ai" target="_blank" rel="noopener noreferrer" className="text-brand-400 hover:underline">Antonio Jose De Padua Perez</a>. {lang === 'es' ? 'Código disponible para revisión profesional. Otros usos requieren autorización; consulta LICENSE en GitHub.' : 'Code available for professional evaluation. Other uses require permission; see LICENSE on GitHub.'}</p>


                <Separator />

                <div className="flex flex-wrap gap-2">
                  <Button asChild variant="default" size="sm" className="gap-1.5">
                    <a
                      href="https://github.com/substanze-house/harness"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Github className="h-3.5 w-3.5" />
                      {t("settings.about.viewOnGithub")}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </Button>
                  <Button asChild variant="outline" size="sm" className="gap-1.5">
                    <a
                      href="https://substanze.ai"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Antonio Jose De Padua Perez
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </Button>
                </div>

                <p className="text-[10px] font-mono uppercase tracking-[0.18em] text-txt-dim">
                  {t("settings.about.license")}
                </p>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

/* ==================================================================
   EngineCard — control del motor local (llama.cpp sidecar)
   ------------------------------------------------------------------
   Opción A de docs/SIDECAR.md: botón manual de arrancar/parar.
   El estado se consulta con isEngineHealthy() al montar y cada 5 s.
   Fuera de Tauri (dev en navegador) las funciones son no-op y el
   botón avisa de que el motor solo vive en la app de escritorio.
   ================================================================== */

function EngineCard() {
  useUiLanguage();
  // null = aún no sabemos; true = sano; false = parado
  const [running, setRunning] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const addCustomModel = useSettings((s) => s.addCustomModel);
  const setEngineStatus = useEngine((s) => s.setStatus);
  const desc = descriptor as {
    id: string;
    source: string;
    endpoint: string;
    launchArgs: string[];
    contextSize?: number;
  };

  useEffect(() => {
    let alive = true;
    const poll = async () => {
      const ok = await isEngineHealthy();
      if (alive) setRunning(ok);
    };
    poll();
    const t = setInterval(poll, 5000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  // Harness: montar CUALQUIER GGUF propio en el motor y registrarlo en el
  // selector. El usuario elige el archivo; llama-server lo sirve con un
  // alias derivado del nombre.
  const onLoadGguf = async () => {
    setBusy(true);
    try {
      const picked = await platform.pickFile({
        filters: [{ name: ui("Modelo GGUF (llama.cpp)"), extensions: ["gguf"] }],
      });
      if (!picked) return;
      toast.info(ui("Cargando el modelo en el motor… la primera carga puede tardar"));
      const { alias } = await startEngineWithModel(picked);
      addCustomModel({
        id: `engine/${alias}`,
        label: alias,
        tier: "local",
        provider: "engine",
        modelId: alias,
        profile: { razonamiento: 3, codigo: 3, escritura: 3, velocidad: 3, coste: 5 },
        custom: true,
      });
      setEngineStatus("running");
      setRunning(true);
      toast.success(uiFormat("\"{0}\" cargado — ya está en el selector de modelos", [alias]));
    } catch (e: any) {
      toast.error(String(e?.message ?? e));
    } finally {
      setBusy(false);
    }
  };

  const onToggle = async () => {
    setBusy(true);
    try {
      if (running) {
        await stopEngine();
        setRunning(await isEngineHealthy());
        toast.success(ui("Motor local parado"));
      } else {
        // La primera carga del modelo en VRAM tarda 30-60 s.
        toast.info(ui("Calentando motor… la primera carga tarda 30-60 s"));
        const ok = await startEngine(90_000);
        setRunning(ok);
        if (ok) toast.success(uiFormat("Motor local sano ({0})", [desc.id]));
        else
          toast.error(
            ui("El motor no llegó a estar sano. Revisa VRAM libre (nvidia-smi) y que el GGUF del descriptor exista.")
          );
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          {running === null ? (
            <Badge variant="outline" className="text-[9px] font-mono">{ui("comprobando…")}</Badge>
          ) : running ? (
            <Badge variant="success" className="text-[9px] gap-0.5">
              <Check className="h-2.5 w-2.5" /> {ui("motor sano")}</Badge>
          ) : (
            <Badge variant="warning" className="text-[9px]">{ui("parado")}</Badge>
          )}
          <span className="text-xs font-mono text-muted-foreground truncate">
            {desc.id} · {desc.endpoint}
          </span>
        </div>
        <Button
          onClick={onToggle}
          disabled={busy || running === null}
          variant={running ? "outline" : "default"}
          size="sm"
          className="gap-1.5 shrink-0"
        >
          {busy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : running ? (
            <Square className="h-3.5 w-3.5" />
          ) : (
            <Play className="h-3.5 w-3.5" />
          )}
          {busy ? "…" : running ? ui("Parar motor") : ui("Arrancar motor")}
        </Button>
        <Button
          onClick={onLoadGguf}
          disabled={busy}
          variant="outline"
          size="sm"
          className="gap-1.5 shrink-0"
          title={ui("Monta cualquier modelo GGUF propio (llama.cpp) y úsalo en toda la app")}
        >
          <Upload className="h-3.5 w-3.5" />
          {ui("Cargar GGUF…")}</Button>
      </div>
      <p className="text-xs text-muted-foreground">
        {ui("Contexto")}{desc.contextSize?.toLocaleString?.() ?? "—"} tokens ·{" "}
        <span className="font-mono">{desc.launchArgs.join(" ")}</span>{ui(". Solo disponible dentro de la app de escritorio — en el navegador el motor se gestiona aparte (ver")}<span className="font-mono">docs/SIDECAR.md</span>{ui("). Requiere los binarios de llama.cpp en")}<span className="font-mono">engine/bin</span> {ui("(instalación desde fuente): el instalador NO los incluye (~685 MB con CUDA). Con \"Cargar GGUF…\" puedes montar cualquier modelo propio donde existan los binarios.")}</p>
    </div>
  );
}

/* ==================================================================
   CustomModelsCard — UI para gestionar modelos propios
   ------------------------------------------------------------------
   Cada modelo propio = (label + provider + modelId + tier).
   Se persisten en el store y aparecen en el selector del TopBar.
   ================================================================== */

type CustomModelsCardProps = {
  customModels: import("@/lib/model-catalog").ModelEntry[];
  onAdd: (m: import("@/lib/model-catalog").ModelEntry) => void;
  onRemove: (id: string) => void;
  onSetDefault: (id: string) => void;
  defaultModel: string;
};

function CustomModelsCard({
  customModels,
  onAdd,
  onRemove,
  onSetDefault,
  defaultModel,
}: CustomModelsCardProps) {
  useUiLanguage();
  const [label, setLabel] = useState("");
  const [provider, setProvider] = useState<ProviderId>("deepseek");
  const [modelId, setModelId] = useState("");
  const [tier, setTier] = useState<import("@/lib/model-catalog").Tier>("barato");

  const providerIds = Object.keys(PROVIDERS) as ProviderId[];

  const handleAdd = () => {
    const trimmedLabel = label.trim();
    const trimmedModelId = modelId.trim();
    if (!trimmedLabel || !trimmedModelId) return;
    const id = `${provider}/${trimmedModelId}`;
    onAdd({
      id,
      label: trimmedLabel,
      tier,
      provider,
      modelId: trimmedModelId,
      profile: { razonamiento: 3, codigo: 3, escritura: 3, velocidad: 3, coste: 3 },
      custom: true,
    });
    toast.success(uiFormat("Modelo \"{0}\" añadido", [trimmedLabel]));
    setLabel("");
    setModelId("");
  };

  return (
    <div className="space-y-5">
      {/* Formulario de alta */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">{ui("Nombre")}</Label>
          <Input
            placeholder={ui("ej: QUID")}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className="text-sm"
          />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">{ui("Model ID")}</Label>
          <Input
            placeholder={ui("ej: deepseek-chat")}
            value={modelId}
            onChange={(e) => setModelId(e.target.value)}
            className="text-sm font-mono"
          />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">{ui("Provider")}</Label>
          <select
            value={provider}
            onChange={(e) => setProvider(e.target.value as ProviderId)}
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
          >
            {providerIds.map((p) => (
              <option key={p} value={p}>
                {PROVIDERS[p].label}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">{ui("Tier")}</Label>
          <select
            value={tier}
            onChange={(e) =>
              setTier(e.target.value as import("@/lib/model-catalog").Tier)
            }
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
          >
            <option value="barato">{ui("Barato (cloud económico)")}</option>
            <option value="caro">{ui("Caro (cloud premium)")}</option>
            <option value="local">{ui("Local (gratis, on-device)")}</option>
          </select>
        </div>
      </div>

      <Button onClick={handleAdd} variant="gradient" size="sm" className="w-full sm:w-auto">
        <Sparkles className="h-3.5 w-3.5" /> {ui("Añadir modelo")}</Button>

      {/* Lista de modelos propios */}
      <div className="space-y-2">
        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
          {ui("Tus modelos (")}{customModels.length})
        </p>
        {customModels.length === 0 ? (
          <p className="text-sm text-muted-foreground italic py-4 text-center border border-dashed border-border rounded-md">
            {ui("Aún no has creado modelos propios.")}</p>
        ) : (
          customModels.map((m) => {
            const isDefault = m.id === defaultModel;
            return (
              <div
                key={m.id}
                className="flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="h-1.5 w-1.5 rounded-full bg-brand-500 flex-shrink-0" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium truncate">{m.label}</span>
                      {isDefault && (
                        <Badge variant="success" className="text-[9px]">
                          {ui("Activo")}</Badge>
                      )}
                    </div>
                    <span className="text-xs text-muted-foreground font-mono truncate block">
                      {m.id}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  {!isDefault && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      onClick={() => {
                        onSetDefault(m.id);
                        toast.success(uiFormat("\"{0}\" es ahora el modelo por defecto", [m.label]));
                      }}
                    >
                      {ui("Usar")}</Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                    onClick={() => {
                      onRemove(m.id);
                      toast.success(uiFormat("\"{0}\" eliminado", [m.label]));
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
