import { useEffect, useState } from "react";
import { Outlet, useNavigate } from "react-router-dom";
import { useChat } from '@/stores/chat';
import { useSettings } from '@/stores/settings';
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";
import { WorkspaceTabs } from "./WorkspaceTabs";
import { WorkspaceInspector } from "./WorkspaceInspector";
import { WorkspaceStatus } from "./WorkspaceStatus";
import { useWorkspaceUI } from "@/stores/workspace-ui";
import { CommandPalette } from "./CommandPalette";

export function AppLayout() {
  const navigate = useNavigate();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const inspectorOpen = useWorkspaceUI(s => s.inspectorOpen);

  // ⌘K / Ctrl+K abre la paleta de comandos (global, una sola vez).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'n' && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        const id = useChat.getState().createConversation(useSettings.getState().defaultModel);
        navigate(`/chat/${id}`);
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    // El buscador del TopBar también la abre (evento desacoplado).
    const onOpen = () => setPaletteOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("depadua:open-palette", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("depadua:open-palette", onOpen);
    };
  }, [navigate]);

  return (
    <div className="workspace-shell workbench flex h-screen w-screen overflow-hidden bg-background" data-context-open={inspectorOpen}>
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <TopBar />
        <WorkspaceTabs />
        <div className="workbench-body">
          <main className="workbench-main"><Outlet /></main>
          {inspectorOpen && <WorkspaceInspector />}
        </div>
        <WorkspaceStatus />

      </div>
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </div>
  );
}
