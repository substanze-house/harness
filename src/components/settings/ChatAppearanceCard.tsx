import { uiText as ui } from "@/lib/ui-locale";
import { useSettings } from "@/stores/settings";
import { useChat } from "@/stores/chat";
import { platform } from "@/lib/platform";
import { LayoutTemplate } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";

const DEFAULT_WORKFLOW_ID = "folder-default-workflow";

/** El usuario decide cómo se ve el chat: densidad y ancho de lectura. */
export function ChatAppearanceCard() {
  const { chatDensity, chatWidth, setChatDensity, setChatWidth, defaultWorkflowFolder, setDefaultWorkflowFolder } = useSettings();
  const toggleWorkflow = (enabled: boolean) => {
    setDefaultWorkflowFolder(enabled);
    const chat = useChat.getState();
    if (!enabled) {
      for (const conv of chat.conversations) {
        if (conv.folders?.some((f) => f.id === DEFAULT_WORKFLOW_ID)) {
          chat.setConversationOptions(conv.id, { folders: conv.folders.filter((f) => f.id !== DEFAULT_WORKFLOW_ID) });
        }
      }
      return;
    }
    void platform.defaultChatFolder().then((folder) => {
      if (!folder) return;
      const live = useChat.getState();
      const id = live.activeId ?? live.conversations[0]?.id;
      if (!id) return;
      const conv = live.conversations.find((c) => c.id === id);
      if (conv?.folders?.some((f) => f.id === folder.id)) return;
      live.setConversationOptions(id, {
        folders: [...(conv?.folders ?? []), { ...folder, path: folder.path.replace(/^\\\\\?\\/, "") }],
        permissionMode: conv?.permissionMode && conv.permissionMode !== "read-only" ? conv.permissionMode : "workspace-write",
      });
    }).catch(() => {});
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <LayoutTemplate className="h-4 w-4 text-brand-400" /> {ui("Apariencia del chat")}
        </CardTitle>
        <CardDescription>
          {ui("Elige la densidad de los mensajes y el ancho de la columna de lectura. Se aplica al instante.")}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm">
          {ui("Densidad")}
          <select
            aria-label={ui("Densidad del chat")}
            className="w-full rounded-md border bg-background p-2"
            value={chatDensity}
            onChange={(e) => setChatDensity(e.target.value as typeof chatDensity)}
          >
            <option value="compact">{ui("Compacta")}</option>
            <option value="comfortable">{ui("Cómoda")}</option>
            <option value="spacious">{ui("Amplia")}</option>
          </select>
        </label>
        <label className="space-y-1 text-sm">
          {ui("Ancho")}
          <select
            aria-label={ui("Ancho del chat")}
            className="w-full rounded-md border bg-background p-2"
            value={chatWidth}
            onChange={(e) => setChatWidth(e.target.value as typeof chatWidth)}
          >
            <option value="narrow">{ui("Estrecho")}</option>
            <option value="standard">{ui("Estándar")}</option>
            <option value="wide">{ui("Amplio")}</option>
            <option value="full">{ui("Completo")}</option>
          </select>
        </label>
        <div className="flex items-center justify-between gap-3 rounded-lg border p-3 sm:col-span-2">
          <div>
            <p className="text-sm">{ui("Carpeta workflow por defecto")}</p>
            <p className="text-xs text-muted-foreground">{ui("Crea y autoriza C:\\SubstanzeHouse\\workflow al abrir la app y la adjunta a los chats nuevos.")}</p>
          </div>
          <Switch checked={defaultWorkflowFolder} onCheckedChange={toggleWorkflow} aria-label={ui("Carpeta workflow por defecto")} />
        </div>
      </CardContent>
    </Card>
  );
}
