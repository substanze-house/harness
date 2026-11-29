import { uiText as ui } from '@/lib/ui-locale';
import { useEffect, useState } from "react";
import { Server, Plus, Loader2, Download, Check, AlertCircle, RefreshCw, ExternalLink, Zap, Brain } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useSettings } from "@/stores/settings";
import {
  detectOllama,
  health,
  pullModel,
  formatBytes,
  getOllamaBase,
  RECOMMENDED_MODELS,
  type OllamaHealth,
  type OllamaModel,
} from "@/lib/ollama";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";
import { useT } from "@/lib/i18n";

/**
 * Ollama panel — local LLM management.
 *
 * - Detects if Ollama is running
 * - Lists installed models
 * - Recommends + pulls new ones
 * - One-click "Use this model" → sets the base URL + model in settings
 *
 * This is the bridge between the app and the local LLM.
 */
export function OllamaPanel() {
  const { apiKeys, setApiKey, defaultModel, setDefaultModel } = useSettings();
  const t = useT();
  const [status, setStatus] = useState<OllamaHealth | null>(null);
  const [checking, setChecking] = useState(true);
  const [pulling, setPulling] = useState<string | null>(null);
  const [pullProgress, setPullProgress] = useState<{ name: string; percent?: number; status?: string } | null>(null);

  const isOllamaSet = !!apiKeys.ollama;

  const refresh = async () => {
    setChecking(true);
    try {
      const h = await health();
      setStatus(h);
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  const onUseModel = (modelName: string) => {
    setApiKey("ollama", "ollama");
    setDefaultModel(modelName);
    toast.success(t("ollama.toast.switched", { model: modelName }));
  };

  const onPull = async (name: string) => {
    setPulling(name);
    setPullProgress({ name, status: "starting" });
    try {
      await pullModel(name, (p) => {
        setPullProgress({
          name,
          status: p.status,
          percent: p.percent,
        });
      });
      toast.success(t("ollama.toast.ready", { model: name }));
      await refresh();
    } catch (e: any) {
      toast.error(t("ollama.toast.pullFailed", { message: e?.message ?? e }));
    } finally {
      setPulling(null);
      setPullProgress(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Status header */}
      <div className="rounded-lg border border-line bg-bg-panel/40 p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2.5">
            <div
              className={cn(
                "h-9 w-9 rounded-md flex items-center justify-center",
                status?.online
                  ? "bg-mint-500/15 text-mint-400"
                  : "bg-amber-500/10 text-amber-400"
              )}
            >
              <Server className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-display font-semibold">{t("ollama.title")}</div>
              <div className="text-[10px] font-mono uppercase tracking-[0.18em] text-txt-dim">
                {t("ollama.subtitle")}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {status?.online && (
              <Badge variant="success" className="text-[9px]">
                <span className="h-1.5 w-1.5 rounded-full bg-mint-500 animate-tick mr-1" />
                {t("ollama.online", { version: status.version ?? "" })}
              </Badge>
            )}
            {status && !status.online && (
              <Badge variant="warning" className="text-[9px]">
                <AlertCircle className="h-2.5 w-2.5 mr-1" />
                {t("ollama.offline")}
              </Badge>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={refresh}
              disabled={checking}
            >
              {checking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            </Button>
          </div>
        </div>

        <div className="text-xs text-txt-muted font-mono">
          {getOllamaBase()}
          {status?.error && <span className="text-rose-400 ml-2">— {status.error}</span>}
        </div>
      </div>

      {/* Offline help */}
      {status && !status.online && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="h-4 w-4 text-amber-500 mt-0.5 shrink-0" />
            <div className="text-sm space-y-2">
              <p className="text-amber-500 font-display font-semibold">{t("ollama.notRunning")}</p>
              <p className="text-txt-muted text-xs">
                {t("ollama.start")}
              </p>
              <pre className="text-xs font-mono bg-bg-base/60 border border-line rounded px-3 py-2 text-txt">
                ollama serve
              </pre>
              <p className="text-txt-muted text-xs">
                {t("ollama.refresh")}{" "}
                <a
                  href="https://ollama.com/download"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-brand-400 hover:underline"
                >
                  ollama.com/download
                  <ExternalLink className="h-3 w-3 inline ml-0.5" />
                </a>
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Installed models */}
      {status?.online && (
        <>
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-[10px] font-mono font-semibold uppercase tracking-[0.22em] text-txt-dim">
                / {t("ollama.installed", { n: status.models?.length ?? 0 })}
              </h3>
              {isOllamaSet && (
                <Badge variant="brand" className="text-[9px] font-mono">
                  <Zap className="h-2.5 w-2.5 mr-1" />
                  {t("ollama.connected", { model: defaultModel })}
                </Badge>
              )}
            </div>

            {status.models && status.models.length > 0 ? (
              <div className="rounded-lg border border-line divide-y divide-line bg-bg-panel/30">
                {status.models.map((m) => (
                  <ModelRow
                    key={m.name}
                    model={m}
                    active={defaultModel === m.name}
                    onUse={() => onUseModel(m.name)}
                  />
                ))}
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-line p-6 text-center">
                <Brain className="h-5 w-5 text-txt-dim mx-auto mb-2" />
                <div className="text-sm font-display font-medium">{t("ollama.noModels")}</div>
                <p className="text-xs text-txt-muted mt-1 max-w-sm mx-auto">
                  {t("ollama.noModelsDesc")}
                </p>
              </div>
            )}
          </div>

          {/* Pull progress */}
          <AnimatePresence>
            {pulling && pullProgress && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="rounded-lg border border-brand-500/30 bg-brand-500/5 p-3"
              >
                <div className="flex items-center gap-2 mb-2">
                  <Loader2 className="h-3.5 w-3.5 text-brand-400 animate-spin" />
                  <span className="text-xs font-mono">
                    <span className="text-txt">{pullProgress.status ?? t("ollama.pulling")}</span>{" "}
                    <span className="text-brand-400">{pulling}</span>
                  </span>
                </div>
                {pullProgress.percent != null && (
                  <div className="h-1 rounded-full bg-bg-base overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${pullProgress.percent}%` }}
                      transition={{ duration: 0.4 }}
                      className="h-full bg-gradient-to-r from-brand-500 to-mint-500"
                    />
                  </div>
                )}
                {pullProgress.percent != null && (
                  <p className="text-[10px] font-mono text-txt-dim mt-1.5">
                    {pullProgress.percent}%
                  </p>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Recommendations */}
          <div>
            <h3 className="text-[10px] font-mono font-semibold uppercase tracking-[0.22em] text-txt-dim mb-2">
              / {t("ollama.recommended")}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {RECOMMENDED_MODELS.map((r) => {
                const installed = status.models?.some((m) => m.name === r.name);
                const isPullingThis = pulling === r.name;
                return (
                  <div
                    key={r.name}
                    className="rounded-lg border border-line bg-bg-panel/30 p-3 flex items-start gap-2"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[12px] font-mono font-semibold">{r.name}</span>
                        {installed && (
                          <Check className="h-3 w-3 text-mint-500" />
                        )}
                      </div>
                      <div className="text-[10px] text-txt-dim font-mono mt-0.5">
                        {r.size} · {ui(r.bestFor)}
                      </div>
                      <div className="text-[11px] text-txt-muted mt-1">{ui(r.description)}</div>
                    </div>
                    {installed ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => onUseModel(r.name)}
                        className="h-7 text-[10px] font-mono"
                      >
                        <Zap className="h-3 w-3" />
                        {t("common.use")}
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="default"
                        onClick={() => onPull(r.name)}
                        disabled={pulling !== null}
                        className="h-7 text-[10px] font-mono"
                      >
                        {isPullingThis ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Download className="h-3 w-3" />
                        )}
                        {t("common.pull")}
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Setup hint */}
          <div className="rounded-lg border border-line bg-bg-base/40 p-3 text-xs text-txt-muted">
            <p className="mb-1.5">
              {t("ollama.howItWorks")}
            </p>
            <p>
              {t("ollama.manage")}
            </p>
          </div>
        </>
      )}
    </div>
  );
}

function ModelRow({
  model,
  active,
  onUse,
}: {
  model: OllamaModel;
  active: boolean;
  onUse: () => void;
}) {
  const t = useT();
  return (
    <div className="flex items-center gap-3 px-3 py-2.5">
      <div className="h-7 w-7 rounded-md bg-mint-500/10 border border-mint-500/20 flex items-center justify-center shrink-0">
        <Brain className="h-3.5 w-3.5 text-mint-400" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          <span className="text-[12px] font-mono font-semibold truncate">{model.name}</span>
          {active && (
            <Badge variant="brand" className="text-[8px] font-mono">
              {t("ollama.inUse")}
            </Badge>
          )}
        </div>
        <div className="text-[10px] text-txt-dim font-mono mt-0.5">
          {formatBytes(model.size)}
          {model.details?.parameter_size && ` · ${model.details.parameter_size}`}
          {model.details?.quantization_level && ` · ${model.details.quantization_level}`}
        </div>
      </div>
      <Button
        size="sm"
        variant={active ? "default" : "outline"}
        onClick={onUse}
        className="h-7 text-[10px] font-mono"
      >
        {active ? (
          <>
            <Check className="h-3 w-3" />
            {t("ollama.inUse")}
          </>
        ) : (
          <>
            <Zap className="h-3 w-3" />
            {t("common.use")}
          </>
        )}
      </Button>
    </div>
  );
}
