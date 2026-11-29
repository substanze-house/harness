import { uiText as ui } from '@/lib/ui-locale';
import { useUiLanguage } from '@/lib/use-ui-language';
import { describeSelection } from '@/lib/model-selection';
import { selectionHealth } from '@/stores/connection-health';
import { useConnectionHealth } from '@/stores/connection-health';
import { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useSettings } from "@/stores/settings";
import { useChat } from "@/stores/chat";
import { useProjects } from "@/stores/website-projects";
import { useEngine } from "@/stores/engine";
import { isModelReady } from "@/lib/ai-client";
import { findModel } from "@/lib/model-catalog";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";

/**
 * Lab status bar — SUBSTANZE.
 * Left:  operational state · model · engine · deploys · chats
 * Right: clock · version
 *
 * Todo lo que se muestra es estado real: nada de colas sintéticas.
 */
export function StatusBar() {
  useUiLanguage();
  const navigate = useNavigate();
  const [time, setTime] = useState(new Date());
  const { defaultModel, orchestratorModel, customModels, connections } = useSettings();
  const { pathname } = useLocation();
  const { conversations, activeId } = useChat();
  const selectedModel = pathname.startsWith("/orchestrator") ? orchestratorModel : pathname.startsWith("/chat") ? conversations.find(c => c.id === activeId)?.model ?? defaultModel : defaultModel;
  const route = describeSelection(selectedModel);
  const modelLabel = route.concrete ? `${route.provider} · ${route.modelName}` : "Proveedor y modelo sin elegir";
  const { projects } = useProjects();
  const engineStatus = useEngine((s) => s.status);
  // Reactivo al store de settings; hasApiKey() cubre las keys del keys-file/env.
  useConnectionHealth();
  const connectionHealth = selectionHealth(selectedModel);
  const aiConfigured = connectionHealth.status === "ready" || connectionHealth.status === "catalog-ok";

  useEffect(() => {
    const t = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const deployCount = projects.filter((p) =>
    p.deployments.some((d) => d.status === "live")
  ).length;

  return (
    <div className="h-7 border-t border-line bg-bg-base/80 backdrop-blur-md flex items-center justify-between px-3 text-[10px] font-mono uppercase tracking-[0.14em] text-txt-dim select-none shrink-0 relative overflow-hidden">
      {/* faint scan line */}
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-brand-500/40 to-transparent" />

      {/* LEFT: status indicators */}
      <div className="flex items-center gap-3 relative z-10">
        {/* Operational pill — verde solo si hay IA configurada/lista */}
        {aiConfigured ? (
          <span className="flex items-center gap-1.5 text-txt">
            <span className="relative flex items-center justify-center h-1.5 w-1.5">
              <span className="absolute inset-0 rounded-full bg-mint-500 animate-ping opacity-50" />
              <span className="relative h-1.5 w-1.5 rounded-full bg-mint-500" />
            </span>
            <span className="text-mint-400">{connectionHealth.status === "ready" ? ui("respuesta confirmada") : ui("proveedor accesible")}</span>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => navigate("/settings")}
            className="flex items-center gap-1.5 text-amber-400 hover:text-amber-300 transition-colors"
            title={ui("Configure an AI provider")}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
            {connectionHealth.status === "error" ? ui("error de conexión") : route.configured && route.concrete ? ui("sin comprobar") : ui("configurar IA")}
          </button>
        )}

        <Sep />

        {/* Model */}
        <span className="flex items-center gap-1.5">
          <span className="text-txt-dim">{ui("model")}</span>
          <span className="text-txt font-semibold">{modelLabel}</span>
        </span>

        {/* Local engine (solo cuando está activo o arrancando) */}
        {(engineStatus === "running" || engineStatus === "starting") && (
          <>
            <Sep />
            <span
              className={cn(
                "flex items-center gap-1.5",
                engineStatus === "running" ? "text-mint-400" : "text-amber-400"
              )}
            >
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  engineStatus === "running" ? "bg-mint-500" : "bg-amber-500 animate-pulse"
                )}
              />
              {engineStatus === "running" ? ui("engine on") : ui("engine…")}
            </span>
          </>
        )}

        <Sep />

        {/* Live deploys */}
        <span className="flex items-center gap-1.5">
          <span className="text-txt-dim">↑</span>
          <span className="text-txt tabular-nums">{deployCount}</span>
          <span className="text-txt-dim">{ui("live")}</span>
        </span>

        <Sep />

        {/* Convos */}
        <span className="flex items-center gap-1.5">
          <span className="text-txt-dim">{ui("chats")}</span>
          <span className="text-txt tabular-nums">{conversations.length}</span>
        </span>
      </div>

      {/* RIGHT: time + version */}
      <div className="flex items-center gap-3 relative z-10">
        <AnimatePresence mode="wait">
          <motion.span
            key={time.getSeconds()}
            initial={{ opacity: 0, y: -2 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 2 }}
            transition={{ duration: 0.15 }}
            className="text-txt font-semibold tabular-nums"
          >
            {time.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
          </motion.span>
        </AnimatePresence>
        <Sep />
        <span className="text-txt">{ui("SUBSTANZE")}</span>
        <span className="text-txt-dim">v0.1.0</span>
        <span className="text-txt-dim/60">·</span>
        <a
          href="https://depadualab.com"
          target="_blank"
          rel="noopener noreferrer"
          className="text-txt-dim hover:text-brand-400 transition-colors"
        >
          by depadualab.com
        </a>
        {!aiConfigured && (
          <>
            <Sep />
            <button
              type="button"
              onClick={() => navigate("/settings")}
              className="text-amber-400 font-semibold hover:text-amber-300 transition-colors"
              title={ui("Configure an AI provider")}
            >
              {connectionHealth.status === "error" ? ui("revisar conexión") : ui("sin verificar")}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function Sep() {
  useUiLanguage();
  return <span className="text-line-strong select-none">·</span>;
}
