export type ChatPermission = 'read-only' | 'workspace-write' | 'full';
export interface ChatFolder { id: string; name: string; path: string }
export interface ChatOptions {
  reasoningEffort?: string;
  permissionMode?: ChatPermission;
  collaboration?: boolean;
  collaboratorModel?: string;
  folders?: ChatFolder[];
  /** Agente (preset) que responde en esta conversación. */
  agentId?: string;
  /** "normal": el modelo tal cual. "agent": adopta el propósito del agente. "creator": construye SUBSTANZE. */
  mode?: "normal" | "agent" | "creator";
}
export interface CollaborationTask {
  id: string; label: string; model: string; status: 'pending' | 'running' | 'done' | 'error';
}
