import { uiText as ui, uiFormat } from '@/lib/ui-locale';
import { useUiLanguage } from '@/lib/use-ui-language';
import { useState } from "react";
import { Download, Trash2, ChevronRight, ChevronDown, Activity } from "lucide-react";
import { useOrchestratorLog } from "@/stores/orchestrator";
import { useSettings, type Lang } from "@/stores/settings";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useT } from "@/lib/i18n";

/**
 * OrchestratorPanel — UI del audit log del orquestador.
 *
 * Muestra cada decisión en vivo, con:
 *  - timestamp relativo (hace X segundos)
 *  - decisión coloreada según el tipo
 *  - target + razón
 *  - confidence como barra
 *  - outcome (success / abstain / escalated / error)
 *  - raw response expandible (para debugging del system prompt)
 *
 * Botones: clear (vacía el log) y export (descarga JSONL para
 * re-entrenar o auditar).
 */

function timeAgo(ts: number, lang: Lang): string {
  const diff = Date.now() - ts;
  const fmt = (n: number, unit: string) =>
    lang === "en" ? `${n}${unit} ago` : `hace ${n}${unit}`;
  if (diff < 60_000) return fmt(Math.floor(diff / 1000), "s");
  if (diff < 3_600_000) return fmt(Math.floor(diff / 60_000), "m");
  if (diff < 86_400_000) return fmt(Math.floor(diff / 3_600_000), "h");
  return new Date(ts).toLocaleDateString();
}

const DECISION_COLORS: Record<string, string> = {
  delegate_to_model: "bg-cyan-500/15 text-cyan-700 border-cyan-500/30",
  delegate_to_skill: "bg-emerald-500/15 text-emerald-700 border-emerald-500/30",
  do_myself: "bg-slate-500/15 text-slate-700 border-slate-500/30",
  escalate_to_human: "bg-amber-500/15 text-amber-700 border-amber-500/30",
  abstain: "bg-rose-500/15 text-rose-700 border-rose-500/30",
};

const OUTCOME_DOT: Record<string, string> = {
  success: "bg-emerald-500",
  abstain: "bg-rose-500",
  escalated: "bg-amber-500",
  error: "bg-red-500",
};

const TASK_TYPE_LABEL: Record<string, string> = {
  texto_general: "texto",
  codigo: "código",
  razonamiento_largo: "razonamiento",
  vision: "visión",
  skill_externa: "skill",
  escalada_humana: "humano",
  abstencion: "abstain",
};

export function OrchestratorPanel() {
  useUiLanguage();
  const events = useOrchestratorLog((s) => s.events);
  const clear = useOrchestratorLog((s) => s.clear);
  const exportJsonl = useOrchestratorLog((s) => s.exportJsonl);
  const t = useT();

  const [isOpen, setIsOpen] = useState(true);

  const handleExport = () => {
    const text = exportJsonl();
    const blob = new Blob([text], { type: "application/x-jsonlines" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `orchestrator-log-${new Date().toISOString().slice(0, 10)}.jsonl`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="border-b border-border">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className={cn(
          "w-full flex items-center gap-2 px-4 py-2.5",
          "hover:bg-muted/40 transition-colors text-left"
        )}
      >
        <Activity className="h-3.5 w-3.5 text-cyan-600" />
        <span className="text-xs font-semibold flex-1">{t("orchPanel.title")}</span>
        <span className="text-[10px] text-muted-foreground tabular-nums">
          {events.length}
        </span>
        {isOpen ? (
          <ChevronDown className="h-3 w-3 text-muted-foreground" />
        ) : (
          <ChevronRight className="h-3 w-3 text-muted-foreground" />
        )}
      </button>

      {isOpen && (
        <div className="px-3 pb-3 space-y-2">
          {events.length === 0 ? (
            <p className="text-[11px] text-muted-foreground px-2 py-3 italic">
              {t("orchPanel.empty")}
            </p>
          ) : (
            <>
              <div className="flex gap-1.5 px-1">
                <Button
                  onClick={handleExport}
                  size="sm"
                  variant="ghost"
                  className="h-6 text-[10px] flex-1"
                  disabled={events.length === 0}
                >
                  <Download className="h-3 w-3 mr-1" />
                  {t("orchPanel.exportJsonl")}
                </Button>
                <Button
                  onClick={clear}
                  size="sm"
                  variant="ghost"
                  className="h-6 text-[10px] text-muted-foreground hover:text-rose-600"
                  disabled={events.length === 0}
                >
                  <Trash2 className="h-3 w-3" />
                </Button>
              </div>

              <ScrollArea className="max-h-[300px]">
                <div className="space-y-1.5">
                  {events.map((e) => (
                    <EventRow key={e.id} event={e} />
                  ))}
                </div>
              </ScrollArea>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function EventRow({ event: e }: { event: ReturnType<typeof useOrchestratorLog.getState>["events"][number] }) {
  useUiLanguage();
  const [expanded, setExpanded] = useState(false);
  const t = useT();
  const lang = useSettings((s) => s.lang);
  const decisionClass =
    DECISION_COLORS[e.decision] ?? "bg-slate-500/15 text-slate-700 border-slate-500/30";

  return (
    <div className="rounded-md border border-border bg-card/50 px-2.5 py-1.5 text-[11px]">
      <div className="flex items-start gap-1.5">
        <span
          className={cn("h-1.5 w-1.5 rounded-full mt-1 shrink-0", OUTCOME_DOT[e.outcome])}
          title={uiFormat("outcome: {0}", [e.outcome])}
        />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1 flex-wrap">
            <span
              className={cn(
                "px-1.5 py-0.5 rounded text-[10px] font-semibold border",
                decisionClass
              )}
            >
              {e.decision.replace("delegate_to_", "→").replace("escalate_to_human", "↑humano").replace("do_myself", "yo")}
            </span>
            {e.target && (
              <code className="text-[10px] bg-muted px-1 rounded truncate max-w-[120px]">
                {e.target}
              </code>
            )}
            <span className="text-[10px] text-muted-foreground tabular-nums ml-auto shrink-0">
              {timeAgo(e.ts, lang)}
            </span>
          </div>
          <p className="text-[11px] text-foreground/80 mt-0.5 line-clamp-2" title={e.reason}>
            {e.reason}
          </p>
          <div className="flex items-center gap-2 mt-1 text-[10px] text-muted-foreground">
            <span>{TASK_TYPE_LABEL[e.task_type] ?? e.task_type}</span>
            <span>·</span>
            <span className="tabular-nums">{t("orchPanel.confidence", { n: (e.confidence * 100).toFixed(0) })}</span>
            <span>·</span>
            <span className="tabular-nums">{e.duration_ms}ms</span>
            {(e.decision === "escalate_to_human" || e.outcome === "escalated") && (
              <>
                <span>·</span>
                <span className="text-amber-600">{t("orchPanel.approval")}</span>
              </>
            )}
            <button
              onClick={() => setExpanded((v) => !v)}
              className="ml-auto text-[10px] hover:text-foreground"
            >
              {expanded ? "−" : "+"}
            </button>
          </div>
          {expanded && (
            <div className="mt-1.5 space-y-1">
              {e.task && (
                <div>
                  <span className="text-[9px] uppercase tracking-wide text-muted-foreground">{t("orchPanel.task")}</span>
                  <p className="text-[10px] text-foreground/70 line-clamp-3" title={e.task}>
                    {e.task}
                    {e.task.length >= 80 ? "…" : ""}
                  </p>
                </div>
              )}
              {e.parse_error && (
                <div>
                  <span className="text-[9px] uppercase tracking-wide text-rose-600">{t("orchPanel.parseError")}</span>
                  <p className="text-[10px] text-rose-600/80">{e.parse_error}</p>
                </div>
              )}
              {e.raw_response && (
                <details>
                  <summary className="text-[9px] uppercase tracking-wide text-muted-foreground cursor-pointer">
                    {t("orchPanel.raw")}
                  </summary>
                  <pre className="text-[9px] text-foreground/60 whitespace-pre-wrap break-all bg-muted/40 rounded p-1.5 mt-0.5 max-h-32 overflow-y-auto">
                    {e.raw_response}
                  </pre>
                </details>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
