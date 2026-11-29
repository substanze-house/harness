import { isAutomaticModel } from '@/lib/model-selection';
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  MessageSquare,
  Globe,
  Cpu,
  Sparkles,
  Layout,
  CornerDownLeft,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useChat } from "@/stores/chat";
import { useProjects } from "@/stores/website-projects";
import { useSettings } from "@/stores/settings";
import { allModels } from "@/lib/model-catalog";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/**
 * Command Palette (⌘K / Ctrl+K) — navegación real de la app:
 * conversaciones, proyectos, modelos (los activa) y vistas.
 * Solo dependencias existentes (Radix Dialog + Input).
 */

interface PaletteItem {
  id: string;
  group: "chats" | "projects" | "models" | "go";
  label: string;
  hint?: string;
  icon: typeof MessageSquare;
  action: () => void;
}

export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const navigate = useNavigate();
  const t = useT();
  const { conversations } = useChat();
  const { projects } = useProjects();
  const { defaultModel, setDefaultModel, customModels } = useSettings();
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  // Al abrir, resetea estado.
  useEffect(() => {
    if (open) {
      setQuery("");
      setIndex(0);
    }
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const out: PaletteItem[] = [];

    for (const c of [...conversations].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 20)) {
      out.push({
        id: `chat-${c.id}`,
        group: "chats",
        label: c.title || "Sin título",
        hint: `${c.messages.length} msg`,
        icon: MessageSquare,
        action: () => navigate(`/chat/${c.id}`),
      });
    }

    for (const p of projects.slice(0, 20)) {
      out.push({
        id: `proj-${p.id}`,
        group: "projects",
        label: p.name,
        hint: p.status,
        icon: Globe,
        action: () => navigate(`/websites/${p.id}`),
      });
    }

    for (const m of allModels(customModels).filter(m => !isAutomaticModel(m))) {
      out.push({
        id: `model-${m.id}`,
        group: "models",
        label: m.label,
        hint: m.id === defaultModel ? t("palette.active") : m.id,
        icon: Cpu,
        action: () => {
          const active = useChat.getState().activeId;
          if (active) useChat.getState().setConversationModel(active, m.id);
          else setDefaultModel(m.id);
          navigate("/chat");
        },
      });
    }

    const routes: Array<[string, string]> = [
      ["/", "nav.home"],
      ["/chat", "nav.chat"],
      ["/orchestrator", "nav.orchestrator"],
      ["/websites", "nav.websites"],
      ["/images", "nav.images"],
      ["/videos", "nav.videos"],
      ["/audio", "nav.audio"],
      ["/files", "nav.files"],
      ["/settings", "nav.settings"],
    ];
    for (const [to, key] of routes) {
      out.push({
        id: `go-${to}`,
        group: "go",
        label: t(key),
        hint: to,
        icon: Layout,
        action: () => navigate(to),
      });
    }

    return out;
  }, [conversations, projects, customModels, defaultModel, navigate, setDefaultModel, t]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 30);
    return items
      .filter(
        (i) =>
          i.label.toLowerCase().includes(q) ||
          (i.hint ?? "").toLowerCase().includes(q) ||
          i.group.includes(q)
      )
      .slice(0, 30);
  }, [items, query]);

  useEffect(() => {
    setIndex((i) => Math.min(i, Math.max(0, filtered.length - 1)));
  }, [filtered.length]);

  const run = (item: PaletteItem) => {
    onOpenChange(false);
    item.action();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setIndex((i) => Math.min(i + 1, filtered.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const item = filtered[index];
      if (item) run(item);
    }
  };

  // Scroll al item seleccionado.
  useEffect(() => {
    listRef.current
      ?.querySelector(`[data-idx="${index}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [index]);

  const groupOrder: Array<PaletteItem["group"]> = ["chats", "projects", "models", "go"];
  const groupLabel: Record<PaletteItem["group"], string> = {
    chats: t("palette.chats"),
    projects: t("palette.projects"),
    models: t("palette.models"),
    go: t("palette.go"),
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="p-0 overflow-hidden max-w-lg">
        <DialogTitle className="sr-only">{t("palette.placeholder")}</DialogTitle>
        <Input
          autoFocus
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setIndex(0);
          }}
          onKeyDown={onKeyDown}
          placeholder={t("palette.placeholder")}
          className="border-0 border-b border-border rounded-none focus-visible:ring-0 h-12 text-sm"
        />
        <div ref={listRef} className="max-h-[320px] overflow-y-auto scrollbar-thin py-2">
          {filtered.length === 0 && (
            <div className="px-4 py-8 text-center text-xs text-muted-foreground">
              {t("palette.noResults")}
            </div>
          )}
          {groupOrder.map((group) => {
            const groupItems = filtered
              .map((item, idx) => ({ item, idx }))
              .filter(({ item }) => item.group === group);
            if (groupItems.length === 0) return null;
            return (
              <div key={group}>
                <div className="px-4 pt-2 pb-1 text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
                  {groupLabel[group]}
                </div>
                {groupItems.map(({ item, idx }) => (
                  <button
                    key={item.id}
                    data-idx={idx}
                    onClick={() => run(item)}
                    onMouseEnter={() => setIndex(idx)}
                    className={cn(
                      "w-full flex items-center gap-2.5 px-4 py-2 text-left text-sm transition-colors",
                      idx === index ? "bg-brand-500/10 text-foreground" : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <item.icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="flex-1 truncate">{item.label}</span>
                    {item.hint && (
                      <span className="text-[10px] font-mono text-muted-foreground truncate max-w-[140px]">
                        {item.hint}
                      </span>
                    )}
                    {idx === index && <CornerDownLeft className="h-3 w-3 shrink-0 opacity-50" />}
                  </button>
                ))}
              </div>
            );
          })}
        </div>
        <div className="border-t border-border px-4 py-1.5 flex items-center gap-3 text-[10px] text-muted-foreground">
          <span className="flex items-center gap-1">
            <Sparkles className="h-3 w-3" /> {t("palette.hint")}
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
