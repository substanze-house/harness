import { create } from 'zustand';
import { persist } from 'zustand/middleware';

type WorkspaceUI = {
  tabs: string[];
  sidebarCollapsed: boolean;
  sidebarSection: 'sessions' | 'projects';
  inspectorOpen: boolean;
  drafts: Record<string, string>;
  visit: (path: string) => void;
  closeTab: (path: string) => void;
  toggleSidebar: () => void;
  setSidebarSection: (section: 'sessions' | 'projects') => void;
  toggleInspector: () => void;
  setDraft: (id: string, value: string | ((previous: string) => string)) => void;
};

/** Presentation state only. Drafts stay in memory and never enter persisted settings. */
export const useWorkspaceUI = create<WorkspaceUI>()(persist((set) => ({
  tabs: [], sidebarCollapsed: false, sidebarSection: 'sessions', inspectorOpen: false, drafts: {},
  visit: (path) => set(s => s.tabs.includes(path) ? s : { tabs: [...s.tabs, path] }),
  closeTab: (path) => set(s => ({ tabs: s.tabs.filter(tab => tab !== path) })),
  toggleSidebar: () => set(s => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  setSidebarSection: (sidebarSection) => set({ sidebarSection }),
  toggleInspector: () => set(s => ({ inspectorOpen: !s.inspectorOpen })),
  setDraft: (id, value) => set(s => ({ drafts: { ...s.drafts, [id]: typeof value === 'function' ? value(s.drafts[id] ?? '') : value } })),
}), {
  name: 'substanze-workspace-ui',
  partialize: s => ({ sidebarCollapsed: s.sidebarCollapsed, sidebarSection: s.sidebarSection, inspectorOpen: s.inspectorOpen }),
}));
