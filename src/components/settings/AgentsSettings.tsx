import { useState } from "react";
import { Bot, Plus, Trash2 } from "lucide-react";
import { useAgents } from "@/stores/agents";
import { uiText as ui } from "@/lib/ui-locale";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function AgentsSettings() {
  const { agents, activeId, createAgent, updateAgent, removeAgent, setActive } = useAgents();
  const [selectedId, setSelectedId] = useState(agents[0]?.id ?? "");
  const agent = agents.find((a) => a.id === selectedId) ?? agents[0];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Bot className="h-4 w-4 text-brand-400" /> {ui("Agentes")}
        </CardTitle>
        <CardDescription>
          {ui("Cada agente es un propósito fijado. En el chat eliges Normal (modelo tal cual) o un Agente (el modelo se convierte a ese propósito). El modelo se elige libremente en el compositor.")}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label={ui("Agente seleccionado")}
            className="rounded-md border bg-background p-2 text-sm"
            value={agent?.id ?? ""}
            onChange={(e) => setSelectedId(e.target.value)}
          >
            {agents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
                {a.id === activeId ? ui(" · por defecto") : ""}
              </option>
            ))}
          </select>
          <Button size="sm" variant="outline" onClick={() => { const id = createAgent(); setSelectedId(id); }}>
            <Plus className="h-3.5 w-3.5" /> {ui("Nuevo agente")}
          </Button>
          {agent && agent.id !== activeId && (
            <Button size="sm" variant="ghost" onClick={() => setActive(agent.id)}>{ui("Usar por defecto")}</Button>
          )}
          {agent && !agent.builtin && (
            <Button size="sm" variant="ghost" onClick={() => { removeAgent(agent.id); setSelectedId(""); }}>
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>

        {agent && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1 text-sm">
                {ui("Nombre")}
                <Input value={agent.name} onChange={(e) => updateAgent(agent.id, { name: e.target.value })} />
              </label>
              <label className="space-y-1 text-sm">
                {ui("Rol")}
                <Input value={agent.role} onChange={(e) => updateAgent(agent.id, { role: e.target.value })} />
              </label>
            </div>
            <label className="space-y-1 text-sm">
              {ui("Instrucciones (system prompt del agente)")}
              <Textarea
                rows={8}
                value={agent.instructions}
                onChange={(e) => updateAgent(agent.id, { instructions: e.target.value })}
                className="font-mono text-sm"
              />
            </label>
            <p className="text-xs text-muted-foreground">
              {ui("Estas instrucciones se añaden al prompt base del chat. El modelo no se fija aquí: cada conversación elige el suyo libremente.")}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
