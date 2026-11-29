/**
 * Activity Log — Depadua House
 *
 * Eventos REALES derivados de los stores persistidos: respuestas del chat,
 * deployments, eventos del orquestador y escrituras del despacho. Es lo que
 * pinta el SystemLog del Welcome (antes: plantillas falsas en bucle).
 * Nada aquí se inventa; sin actividad, la lista está vacía.
 */

import { useChat } from "@/stores/chat";
import { useProjects } from "@/stores/website-projects";
import { useOrchestratorLog } from "@/stores/orchestrator";
import { useDespachoWorkspace } from "@/stores/despacho-workspace";

export type ActivityKind = "chat" | "deploy" | "orchestrator" | "fs";

export interface ActivityItem {
  id: string;
  kind: ActivityKind;
  /** Mensaje corto del evento (p.ej. "deepseek-chat respondió"). */
  label: string;
  /** Contexto extra (título de conversación, nombre de proyecto, path). */
  detail?: string;
  ts: number;
}

/** Los últimos `limit` eventos reales, ordenados del más reciente al más viejo. */
export function recentActivity(limit = 10): ActivityItem[] {
  const items: ActivityItem[] = [];

  try {
    // Eventos del orquestador (log persistido, el más rico).
    for (const ev of useOrchestratorLog.getState().events.slice(0, 20)) {
      items.push({
        id: `orch-${ev.id}`,
        kind: "orchestrator",
        label: ev.reason || ev.decision,
        detail: ev.task,
        ts: ev.ts,
      });
    }

    // Última respuesta de cada conversación reciente.
    for (const conv of useChat
      .getState()
      .conversations.slice(0, 15)
      .sort((a, b) => b.updatedAt - a.updatedAt)) {
      const last = conv.messages[conv.messages.length - 1];
      if (last && last.role === "assistant" && last.status === "complete" && last.content) {
        items.push({
          id: `chat-${last.id}`,
          kind: "chat",
          label: `${conv.model ?? "chat"} respondió`,
          detail: conv.title,
          ts: last.createdAt,
        });
      }
    }

    // Deployments reales.
    for (const p of useProjects.getState().projects) {
      for (const d of p.deployments) {
        items.push({
          id: `deploy-${d.id}`,
          kind: "deploy",
          label: d.status === "live" || d.status === "ready" ? "deploy en vivo" : `deploy ${d.status}`,
          detail: p.name,
          ts: d.createdAt,
        });
      }
    }

    // Escrituras del despacho (author + path + ts reales).
    for (const f of Object.values(useDespachoWorkspace.getState().files)) {
      items.push({
        id: `fs-${f.path}`,
        kind: "fs",
        label: "archivo escrito",
        detail: `${f.path}${f.author ? ` · ${f.author}` : ""}`,
        ts: f.updatedAt,
      });
    }
  } catch {
    /* un store roto no debe tumbar la vista */
  }

  return items.sort((a, b) => b.ts - a.ts).slice(0, limit);
}
