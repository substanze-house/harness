import type { AgentPreset } from "@/stores/agents";

/**
 * Bloque de agente para el system prompt.
 * Solo se usa en modo agente: convierte el modelo al propósito fijado del preset.
 * En modo normal no se inyecta nada (el modelo responde tal cual).
 */
export function agentPromptBlock(agent?: AgentPreset | null): string {
  if (!agent) return "";
  const lines = [
    "## Modo agente",
    "Adopta el siguiente propósito y responde siempre como ese agente, sin salirte de él.",
    `Nombre: ${agent.name}`,
    `Rol: ${agent.role}`,
  ];
  const instructions = agent.instructions?.trim();
  if (instructions) lines.push("", instructions);
  return "\n\n" + lines.join("\n");
}
