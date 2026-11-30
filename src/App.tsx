import { useUiLanguage } from '@/lib/use-ui-language';
import { APP_NAME } from '@/lib/brand';
import { useEffect } from "react";
import { Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppLayout } from "@/components/layout/AppLayout";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { ChatView } from "@/views/ChatView";
import { OrchestratorView } from "@/views/OrchestratorView";
import { WebsiteBuilderView } from "@/views/WebsiteBuilderView";
import { ImageStudioView } from "@/views/ImageStudioView";
import { VideoStudioView } from "@/views/VideoStudioView";
import { AudioStudioView } from "@/views/AudioStudioView";
import { FilesView } from "@/views/FilesView";
import { SettingsView } from "@/views/SettingsView";
import { WelcomeView } from "@/views/WelcomeView";
import { DesignView } from "@/views/DesignView";
import { useChat } from "@/stores/chat";
import { useSettings } from "@/stores/settings";
import { useEngine } from "@/stores/engine";
import { startEngine } from "@/lib/engine-sidecar";
import { platform } from "@/lib/platform";

export default function App() {
  const lang = useUiLanguage();
  useEffect(() => { document.documentElement.lang = lang; document.title = APP_NAME; }, [lang]);
  const navigate = useNavigate();
  const location = useLocation();
  const { conversations, activeId, createConversation, setActive } = useChat();

  // seed a conversation if there are none
  useEffect(() => {
    if (conversations.length === 0) {
      const id = createConversation(useSettings.getState().defaultModel);
      setActive(id);
      navigate("/chat");
    } else if (!activeId) {
      setActive(conversations[0].id);
    }
  }, [conversations.length, activeId, createConversation, setActive, navigate]);

  // Carpeta workflow por defecto: sincroniza el flag del host y la adjunta si procede.
  useEffect(() => {
    const enabled = useSettings.getState().defaultWorkflowFolder;
    void platform.setDefaultWorkflow(enabled);
    if (!enabled) return;
    const state = useChat.getState();
    const id = state.activeId ?? state.conversations[0]?.id;
    if (!id) return;
    const conv = state.conversations.find((c) => c.id === id);
    if (!conv || conv.folders?.length) return;
    void platform.defaultChatFolder().then((folder) => {
      if (!folder) return;
      const live = useChat.getState().conversations.find((c) => c.id === id);
      if (!live || live.folders?.length) return;
      useChat.getState().setConversationOptions(id, {
        folders: [{ ...folder, path: folder.path.replace(/^\\\\\?\\/, "") }],
        permissionMode: live.permissionMode && live.permissionMode !== "read-only" ? live.permissionMode : "workspace-write",
      });
    }).catch(() => {});
  }, []);

  // Motor local (sidecar llama-server): arranque opt-in, no bloqueante.
  // Si no existe el modelo o el binario, queda "unavailable" silenciosamente.
  useEffect(() => {
    if (!useSettings.getState().autoStartEngine) return;
    const engine = useEngine.getState();
    engine.setStatus("starting");
    startEngine()
      .then((ok) => engine.setStatus(ok ? "running" : "unavailable"))
      .catch(() => engine.setStatus("unavailable"));
  }, []);

  return (
    <TooltipProvider delayDuration={200}>
      <ErrorBoundary>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="/" element={<ErrorBoundary><WelcomeView /></ErrorBoundary>} />
            <Route path="/chat" element={<ErrorBoundary><ChatView /></ErrorBoundary>} />
            <Route path="/chat/:convId" element={<ErrorBoundary><ChatView /></ErrorBoundary>} />
            <Route path="/orchestrator" element={<ErrorBoundary><OrchestratorView /></ErrorBoundary>} />
            <Route path="/websites" element={<ErrorBoundary><WebsiteBuilderView /></ErrorBoundary>} />
            <Route path="/websites/:projectId" element={<ErrorBoundary><WebsiteBuilderView /></ErrorBoundary>} />
            <Route path="/images" element={<ErrorBoundary><ImageStudioView /></ErrorBoundary>} />
            <Route path="/videos" element={<ErrorBoundary><VideoStudioView /></ErrorBoundary>} />
            <Route path="/audio" element={<ErrorBoundary><AudioStudioView /></ErrorBoundary>} />
            <Route path="/files" element={<ErrorBoundary><FilesView /></ErrorBoundary>} />
            <Route path="/design" element={<ErrorBoundary><DesignView /></ErrorBoundary>} />
            <Route path="/settings" element={<ErrorBoundary><SettingsView /></ErrorBoundary>} />
            <Route path="*" element={<ErrorBoundary><WelcomeView /></ErrorBoundary>} />
          </Route>
        </Routes>
      </ErrorBoundary>
    </TooltipProvider>
  );
}
