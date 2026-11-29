import { create } from "zustand";
import { persist } from "zustand/middleware";
import { uid } from "@/lib/utils";
import { STORAGE_KEYS } from "@/lib/persist";

/**
 * Media Library — índice persistido (localStorage), bytes en disco
 * (substance/media/, ver tauri-file-source). Lo alimentan los studios
 * (imágenes, video, audio) y el Upload de FilesView.
 */

export type MediaKind = "image" | "audio" | "video" | "file";

export interface MediaItem {
  id: string;
  kind: MediaKind;
  /** Path relativo bajo substance/media/. */
  path: string;
  title: string;
  prompt?: string;
  mime: string;
  size: number;
  createdAt: number;
  /** URL remota original (OpenAI/Replicate), fallback fuera de Tauri. */
  sourceUrl?: string;
}

interface MediaState {
  items: MediaItem[];
  addItem: (item: Omit<MediaItem, "id" | "createdAt">) => MediaItem;
  removeItem: (id: string) => void;
  clear: () => void;
}

export const useMedia = create<MediaState>()(
  persist(
    (set) => ({
      items: [],
      addItem: (item) => {
        const full: MediaItem = { ...item, id: uid(), createdAt: Date.now() };
        set((s) => ({ items: [full, ...s.items] }));
        return full;
      },
      removeItem: (id) => set((s) => ({ items: s.items.filter((i) => i.id !== id) })),
      clear: () => set({ items: [] }),
    }),
    { name: STORAGE_KEYS.media }
  )
);
