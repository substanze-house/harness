import { uiText as ui } from '@/lib/ui-locale';
import { useUiLanguage } from '@/lib/use-ui-language';
import { useState } from "react";
import { Play, RefreshCw, Loader2, CheckCircle2, AlertTriangle, XCircle, Info, Sparkles } from "lucide-react";
import { useProjects } from "@/stores/website-projects";
import { runSkill, runAllSkills, SKILL_LIST, SKILL_META, type SkillId, type SkillResult } from "@/lib/skills";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";

interface Props {
  projectId: string;
  onLog?: (msg: string, level?: "info" | "ok" | "warn" | "err") => void;
}

/**
 * Skills panel — runs the audits on the project files.
 * - Click a skill to run it
 * - "Impeccable" runs all of them and aggregates
 * - Score gauges, issues list, mono log-style readout
 */
export function SkillsPanel({ projectId, onLog }: Props) {
  useUiLanguage();
  const { projects, setSkillResult } = useProjects();
  const project = projects.find((p) => p.id === projectId);
  const [running, setRunning] = useState<Set<SkillId>>(new Set());
  const [activeSkill, setActiveSkill] = useState<SkillId | null>(null);

  if (!project) return null;

  const skills = project.skills ?? {};

  const runOne = async (id: SkillId) => {
    setRunning((r) => new Set([...r, id]));
    onLog?.(`skill.${SKILL_META[id].shortName}`, "info");
    try {
      const result = await runSkill(id, project);
      setSkillResult(projectId, id, result);
      const issues = result.issues.length;
      onLog?.(
        `${SKILL_META[id].shortName} · score ${result.score} · ${issues} ${issues === 1 ? "issue" : "issues"} · ${result.durationMs}ms`,
        result.status === "fail" ? "err" : result.status === "warn" ? "warn" : "ok"
      );
      if (id === "impeccable") {
        toast.success(`Impeccable · ${result.score}/100`);
      }
      setActiveSkill(id);
    } finally {
      setRunning((r) => {
        const next = new Set(r);
        next.delete(id);
        return next;
      });
    }
  };

  const runImpeccable = async () => {
    setRunning(new Set(SKILL_LIST));
    onLog?.("impeccable · running all skills", "info");
    try {
      const all = await runAllSkills(project);
      for (const r of all) setSkillResult(projectId, r.id, r);
      const impeccable = all.find((r) => r.id === "impeccable")!;
      onLog?.(
        `impeccable · score ${impeccable.score}/100 · ${impeccable.issues.length} total issues · ${impeccable.durationMs}ms`,
        impeccable.status === "fail" ? "err" : impeccable.status === "warn" ? "warn" : "ok"
      );
      toast.success(`Impeccable · ${impeccable.score}/100`);
      setActiveSkill("impeccable");
    } finally {
      setRunning(new Set());
    }
  };

  const hasAny = Object.keys(skills).length > 0;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-[10px] font-mono font-semibold uppercase tracking-[0.22em] text-txt-dim">
            {ui("/ skills")}</h2>
          {project.lastSkillRun && (
            <p className="text-[10px] font-mono text-txt-dim mt-0.5">
              {ui("last run ·")}{new Date(project.lastSkillRun).toLocaleTimeString("en-GB")}
            </p>
          )}
        </div>
        <Button
          onClick={runImpeccable}
          disabled={running.size > 0}
          size="sm"
          variant="gradient"
          className="h-7 gap-1.5 font-display"
        >
          {running.size > 0 ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <Sparkles className="h-3 w-3" />
          )}
          {ui("Run impeccable")}</Button>
      </div>

      {/* Skill grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
        {SKILL_LIST.map((id) => {
          const meta = SKILL_META[id];
          const result = skills[id];
          const isRunning = running.has(id);
          const isImpeccable = id === "impeccable";
          return (
            <button
              key={id}
              onClick={() => runOne(id)}
              disabled={running.size > 0}
              className={cn(
                "group relative flex flex-col items-start p-3 rounded-md border text-left transition-all",
                isImpeccable && "border-brand-500/30 bg-brand-500/[0.04]",
                !isImpeccable && "border-line bg-bg-panel/40",
                "hover:border-brand-500/40 hover:bg-bg-elev",
                activeSkill === id && "ring-1 ring-brand-500/40",
                running.size > 0 && !isRunning && "opacity-40"
              )}
            >
              <div className="flex items-start justify-between w-full mb-2">
                <span className="text-[9px] font-mono uppercase tracking-[0.18em] text-txt-dim">
                  {meta.shortName}
                </span>
                {isRunning ? (
                  <Loader2 className="h-3.5 w-3.5 text-brand-400 animate-spin" />
                ) : result ? (
                  <SkillStatusIcon status={result.status} />
                ) : (
                  <Play className="h-3 w-3 text-txt-dim group-hover:text-brand-400 transition-colors" />
                )}
              </div>

              <div className="flex items-baseline gap-1.5 mb-1">
                <span className="text-2xl font-display font-bold tabular-nums">
                  {result?.score ?? "—"}
                </span>
                {result && (
                  <span className="text-[10px] font-mono text-txt-dim">/100</span>
                )}
                {isImpeccable && (
                  <span className="text-[9px] font-mono uppercase tracking-wider text-brand-400 ml-auto">
                    {ui("master")}</span>
                )}
              </div>

              <div className="text-[11px] font-medium text-foreground leading-tight">
                {ui(meta.name)}
              </div>
              <div className="text-[10px] text-txt-dim line-clamp-1 mt-0.5">
                {ui(meta.description)}
              </div>

              {/* Score bar */}
              {result && (
                <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-line overflow-hidden rounded-b-md">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${result.score}%` }}
                    transition={{ duration: 0.6, ease: "easeOut" }}
                    className={cn(
                      "h-full",
                      result.status === "pass" && "bg-mint-500",
                      result.status === "warn" && "bg-amber-500",
                      result.status === "fail" && "bg-rose-500"
                    )}
                  />
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Detail panel for active skill */}
      <AnimatePresence mode="wait">
        {activeSkill && skills[activeSkill] && (
          <SkillDetail
            key={activeSkill}
            result={skills[activeSkill]!}
            onClose={() => setActiveSkill(null)}
            onRerun={() => runOne(activeSkill)}
            running={running.has(activeSkill)}
          />
        )}
      </AnimatePresence>

      {!hasAny && running.size === 0 && (
        <div className="rounded-md border border-dashed border-line p-6 text-center">
          <Sparkles className="h-5 w-5 text-brand-400 mx-auto mb-2" />
          <div className="text-sm font-display font-medium">{ui("No skills run yet")}</div>
          <p className="text-xs text-txt-muted mt-1 max-w-md mx-auto">
            {ui("Hit")}<span className="font-mono text-brand-400">{ui("Run impeccable")}</span> {ui("to audit the whole project, or click any individual skill to check one area.")}</p>
        </div>
      )}
    </div>
  );
}

function SkillDetail({
  result,
  onClose,
  onRerun,
  running,
}: {
  result: SkillResult;
  onClose: () => void;
  onRerun: () => void;
  running: boolean;
}) {
  useUiLanguage();
  const errors = result.issues.filter((i) => i.level === "error").length;
  const warns = result.issues.filter((i) => i.level === "warn").length;
  const infos = result.issues.filter((i) => i.level === "info").length;

  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 4 }}
      transition={{ duration: 0.18 }}
      className="rounded-md border border-line bg-bg-panel/60 p-4"
    >
      <div className="flex items-start justify-between mb-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-txt-dim">
              {ui("result")}</span>
            <span className="text-sm font-display font-semibold">{ui(result.name)}</span>
            <SkillStatusIcon status={result.status} />
          </div>
          <p className="text-[10px] font-mono text-txt-dim mt-1">
            {ui("score")}<span className="text-txt font-semibold">{result.score}/100</span>
            {" · "} {ui("ran in")}<span className="text-txt">{result.durationMs}ms</span>
            {" · "} {new Date(result.runAt).toLocaleTimeString("en-GB")}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={onRerun}
            disabled={running}
            className="h-7 px-2 gap-1 text-xs"
          >
            {running ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
            {ui("rerun")}</Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={onClose}
            className="h-7 px-2 text-xs"
          >
            {ui("close")}</Button>
        </div>
      </div>

      {/* Issue summary */}
      <div className="flex items-center gap-3 text-[10px] font-mono uppercase tracking-wider mb-3">
        <span className="flex items-center gap-1 text-rose-400">
          <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
          {errors} {ui("errors")}</span>
        <span className="flex items-center gap-1 text-amber-400">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
          {warns} {ui("warnings")}</span>
        <span className="flex items-center gap-1 text-txt-dim">
          <span className="h-1.5 w-1.5 rounded-full bg-txt-dim" />
          {infos} {ui("info")}</span>
      </div>

      {/* Issues list */}
      {result.issues.length === 0 ? (
        <div className="rounded-md bg-mint-500/10 border border-mint-500/30 p-3 text-sm text-mint-400 font-display flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4" />
          {ui("No issues. Clean run.")}</div>
      ) : (
        <div className="space-y-1 max-h-64 overflow-y-auto scrollbar-thin">
          {result.issues.map((issue, i) => (
            <div
              key={i}
              className="flex items-start gap-2 px-2.5 py-1.5 rounded-md bg-bg-base/40 border border-line/50 text-xs"
            >
              {issue.level === "error" ? (
                <XCircle className="h-3.5 w-3.5 text-rose-500 mt-0.5 shrink-0" />
              ) : issue.level === "warn" ? (
                <AlertTriangle className="h-3.5 w-3.5 text-amber-500 mt-0.5 shrink-0" />
              ) : (
                <Info className="h-3.5 w-3.5 text-txt-dim mt-0.5 shrink-0" />
              )}
              <div className="flex-1 min-w-0">
                <div className="text-foreground">{ui(issue.message)}</div>
                {issue.file && (
                  <div className="text-[10px] font-mono text-txt-dim mt-0.5">
                    {issue.file}
                    {issue.line ? `:${issue.line}` : ""}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </motion.div>
  );
}

function SkillStatusIcon({ status }: { status: "pass" | "warn" | "fail" | "pending" }) {
  useUiLanguage();
  if (status === "pass") return <CheckCircle2 className="h-3.5 w-3.5 text-mint-500" />;
  if (status === "warn") return <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />;
  if (status === "fail") return <XCircle className="h-3.5 w-3.5 text-rose-500" />;
  return <div className="h-3.5 w-3.5 rounded-full border-2 border-txt-dim" />;
}
