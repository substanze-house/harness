import type { ChatOptions, CollaborationTask } from '@/lib/chat-options';
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { uid } from "@/lib/utils";
import { STORAGE_KEYS } from "@/lib/persist";
import { platform } from "@/lib/platform";
import { useSettings } from "@/stores/settings";

export type MessageRole = "user" | "assistant" | "system";
export type MessageStatus = "pending" | "streaming" | "complete" | "error";

export interface ChatAttachment {
  id: string;
  name: string;
  type: string;
  size: number;
  // base64 or path
  data?: string;
  previewUrl?: string;
}

export interface ChatMessage {
  id: string;
  role: MessageRole;
  content: string;
  status: MessageStatus;
  createdAt: number;
  attachments?: ChatAttachment[];
  model?: string;
  error?: string;
  collaborationTasks?: CollaborationTask[];
  usage?: { prompt?: number; completion?: number; total?: number };
  feedback?: "like" | "dislike";
}

export interface Conversation extends ChatOptions {
  id: string;
  title: string;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
  model: string;
  starred?: boolean;
  /** When set, this conversation is bound to a website project. */
  projectId?: string;
}

interface ChatState {
  conversations: Conversation[];
  activeId: string | null;
  isStreaming: boolean;
  createConversation: (model?: string) => string;
  setActive: (id: string | null) => void;
  setConversationModel: (id: string, model: string) => void;
  setConversationOptions: (id: string, options: ChatOptions) => void;
  deleteConversation: (id: string) => void;
  renameConversation: (id: string, title: string) => void;
  toggleStar: (id: string) => void;
  clearAll: () => void;
  appendMessage: (convId: string, msg: Omit<ChatMessage, "id" | "createdAt">) => string;
  updateMessage: (convId: string, msgId: string, patch: Partial<ChatMessage>) => void;
  deleteMessage: (convId: string, msgId: string) => void;
  setStreaming: (v: boolean) => void;
}

// Conversación vacía: la bienvenida la pinta el EmptyState del ChatView
// como UI honesta — no un mensaje asistente falso en el historial.
const seedConversation = (): Conversation => {
  const now = Date.now();
  return {
    id: uid(),
    title: "New conversation",
    messages: [],
    createdAt: now,
    updatedAt: now,
    model: "",
  };
};

export const useChat = create<ChatState>()(
  persist(
    (set, get) => ({
      conversations: [],
      activeId: null,
      isStreaming: false,
      createConversation: (model) => {
        const conv = seedConversation();
        if (model) conv.model = model;
        set((s) => ({ conversations: [conv, ...s.conversations], activeId: conv.id }));
        if (!useSettings.getState().defaultWorkflowFolder) return conv.id;
        // Carpeta de trabajo por defecto (workflow) para el chat nuevo.
        void platform.defaultChatFolder().then((folder) => {
          if (!folder) return;
          set((s) => ({
            conversations: s.conversations.map((c) => c.id === conv.id && !c.folders?.length
              ? { ...c, folders: [{ ...folder, path: folder.path.replace(/^\\\\\?\\/, "") }], permissionMode: c.permissionMode && c.permissionMode !== "read-only" ? c.permissionMode : "workspace-write", updatedAt: Date.now() }
              : c),
          }));
        }).catch(() => {});
        return conv.id;
      },
      setActive: (id) => set({ activeId: id }),
      setConversationOptions: (id, options) => set(s => ({ conversations:s.conversations.map(c => c.id === id ? {...c,...options,updatedAt:Date.now()} : c) })),
      setConversationModel: (id, model) => set(s => ({
        conversations: s.conversations.map(c => c.id === id ? { ...c, model, updatedAt: Date.now() } : c),
      })),
      deleteConversation: (id) =>
        set((s) => {
          const conversations = s.conversations.filter((c) => c.id !== id);
          return {
            conversations,
            activeId: s.activeId === id ? conversations[0]?.id ?? null : s.activeId,
          };
        }),
      renameConversation: (id, title) =>
        set((s) => ({
          conversations: s.conversations.map((c) =>
            c.id === id ? { ...c, title, updatedAt: Date.now() } : c
          ),
        })),
      toggleStar: (id) =>
        set((s) => ({
          conversations: s.conversations.map((c) =>
            c.id === id ? { ...c, starred: !c.starred } : c
          ),
        })),
      clearAll: () => set({ conversations: [], activeId: null }),
      appendMessage: (convId, msg) => {
        const id = uid();
        set((s) => ({
          conversations: s.conversations.map((c) =>
            c.id === convId
              ? {
                  ...c,
                  messages: [...c.messages, { ...msg, id, createdAt: Date.now() }],
                  updatedAt: Date.now(),
                }
              : c
          ),
        }));
        return id;
      },
      updateMessage: (convId, msgId, patch) =>
        set((s) => ({
          conversations: s.conversations.map((c) =>
            c.id === convId
              ? {
                  ...c,
                  messages: c.messages.map((m) => (m.id === msgId ? { ...m, ...patch } : m)),
                  updatedAt: Date.now(),
                }
              : c
          ),
        })),
      deleteMessage: (convId, msgId) =>
        set((s) => ({
          conversations: s.conversations.map((c) =>
            c.id === convId
              ? { ...c, messages: c.messages.filter((m) => m.id !== msgId) }
              : c
          ),
        })),
      setStreaming: (v) => set({ isStreaming: v }),
    }),
    {
      name: STORAGE_KEYS.chat,
      // Las carpetas se conservan: el host persiste los permisos (chat-folders.json).
      onRehydrateStorage: () => (state) => {
        if (state && state.conversations.length === 0) {
          const conv = seedConversation();
          state.conversations = [conv];
          state.activeId = conv.id;
        }
      },
    }
  )
);
