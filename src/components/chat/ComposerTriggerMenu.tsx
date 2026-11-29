import { uiText as ui } from "@/lib/ui-locale";
import { useUiLanguage } from "@/lib/use-ui-language";
import { useMemo } from "react";
import { useChat, type Conversation } from "@/stores/chat";
import { useSettings } from "@/stores/settings";
import type { ChatPermission } from "@/lib/chat-options";

interface Props {
  input: string;
  conversation?: Conversation;
  onReplace: (next: string) => void;
}

/**
 * Menú del composer disparado por `/` o `@` (igual que el input-trigger de DSH,
 * versión mínima propia):
 *  - `/`  → comandos (permisos, persona, limpiar).
 *  - `@`  → referencias a las carpetas autorizadas del chat.
 * Seleccionar ejecuta la acción; nunca degrada el comando a prompt plano.
 */
export function ComposerTriggerMenu({ input, conversation, onReplace }: Props) {
  useUiLanguage();
  const { setConversationOptions, createConversation, conversations } = useChat();
  const { setChatPersona } = useSettings();

  const { kind, query } = useMemo(() => {
    const m = /(?:^|\s)([\/@])([^\s]*)$/.exec(input);
    if (!m) return { kind: null, query: "" };
    return { kind: m[1] as "/" | "@", query: m[2] };
  }, [input]);

  if (!kind) return null;

  // Reemplaza la palabra-trigger del final del input.
  const replaceWord = (next: string) =>
    onReplace(
      input.replace(/(?:^|\s)[\/@][^\s]*$/, (m) => (m.startsWith(" ") ? " " + next : next))
    );

  const convId = () => conversation?.id ?? createConversation("");
  const setPermission = (mode: ChatPermission) => {
    setConversationOptions(convId(), { permissionMode: mode });
    replaceWord("");
  };
  const setPersona = (p: "default" | "codeMode") => {
    setChatPersona(p);
    replaceWord("");
  };

  const items: Array<{ id: string; label: string; hint: string; run: () => void }> = [];

  if (kind === "/") {
    const q = query.toLowerCase();
    const slash: Array<{ id: string; label: string; hint: string; run: () => void }> = [
      { id: "model", label: ui("Cambiar modelo"), hint: "/model", run: () => { document.querySelector<HTMLButtonElement>('button[aria-label^="Modelo del chat"]')?.click(); replaceWord(""); } },
      { id: "perm-ro", label: ui("Permiso: solo lectura"), hint: "/permission read-only", run: () => setPermission("read-only") },
      { id: "perm-w", label: ui("Permiso: escritura en carpetas"), hint: "/permission workspace-write", run: () => setPermission("workspace-write") },
      { id: "perm-f", label: ui("Permiso: acceso completo"), hint: "/permission full", run: () => setPermission("full") },
      { id: "persona-general", label: ui("Persona: general"), hint: "/persona general", run: () => setPersona("default") },
      { id: "persona-codigo", label: ui("Persona: código"), hint: "/persona codigo", run: () => setPersona("codeMode") },
      { id: "clear", label: ui("Limpiar compositor"), hint: "/clear", run: () => replaceWord("") },
    ];
    items.push(...slash.filter((i) => !q || i.label.toLowerCase().includes(q)));
  } else {
    const others = conversations.filter((c) => c.id !== conversation?.id && c.title).slice(0, 6);
    items.push(
      ...others.map((c) => ({
        id: `chat-${c.id}`,
        label: `Chat: ${c.title}`,
        hint: "chat",
        run: () => replaceWord(c.title),
      }))
    );
    const folders = conversation?.folders ?? [];
    items.push(
      ...folders.map((f, i) => ({
        id: `folder-${i}`,
        label: `${ui("Carpeta")} ${i + 1}: ${f.name}`,
        hint: `carpeta${i + 1}`,
        run: () => replaceWord(`carpeta${i + 1}`),
      }))
    );
    if (folders.length === 0 && others.length === 0) {
      items.push({ id: "no-refs", label: ui("Sin carpetas autorizadas"), hint: "", run: () => {} });
    }
  }

  if (items.length === 0) return null;

  return (
    <div
      className="composer-trigger-menu absolute bottom-full left-0 mb-2 w-72 rounded-lg p-1 z-30"
      role="listbox"
      style={{ background: "var(--ui-bg-panel)", border: "1px solid var(--ui-border)", boxShadow: "var(--ui-shadow-md)" }}
    >
      {items.map((it) => (
        <button
          key={it.id}
          type="button"
          role="option"
          onMouseDown={(e) => {
            e.preventDefault();
            it.run();
          }}
          className="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-sm hover:bg-white/5"
          style={{ color: "var(--ui-fg)" }}
        >
          <span className="truncate">{it.label}</span>
          {it.hint && (
            <span className="shrink-0 text-[10px]" style={{ color: "var(--ui-fg-dim)" }}>
              {it.hint}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
