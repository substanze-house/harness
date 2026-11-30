import { useState } from "react";
import { uiText as ui, uiFormat } from "@/lib/ui-locale";
import { useUiLanguage } from "@/lib/use-ui-language";
import { useSettings } from "@/stores/settings";
import { PROVIDERS, allModels, findModel, isAutomaticModel, type ProviderId } from "@/lib/model-catalog";
import { probeProvider } from "@/lib/probe-provider";
import { discoverConnectionModels } from "@/lib/provider-connections";
import { envKeysConStore } from "@/lib/env-keys";
import { resetSeed } from "@/lib/ai-client";
import { getEngineEndpoint } from "@/lib/descriptor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

const LOCAL: ProviderId[] = ["ollama", "engine", "lmstudio", "contexto"];
const RECOMMENDED = new Set<ProviderId>(["openrouter", "deepseek", "engine"]);
const FEATURED: ProviderId[] = [
  "deepseek", "openai", "anthropic", "openrouter", "google", "groq", "mistral",
  "ollama", "engine", "lmstudio", "contexto",
];
const profile = { razonamiento: 3, codigo: 3, escritura: 3, velocidad: 3, coste: 3 };

/** Flujo simplificado: conectar proveedor → probar → modelos → modelo por defecto. */
export function ProvidersSimple() {
  useUiLanguage();
  const s = useSettings();
  const { apiKeys, apiBaseUrls, customModels, defaultModel, setDefaultModel } = s;
  const keys = envKeysConStore(apiKeys);

  const [open, setOpen] = useState<ProviderId | null>(null);
  const [key, setKey] = useState("");
  const [base, setBase] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const configured = (id: ProviderId) => LOCAL.includes(id) || !!keys[PROVIDERS[id].keyField];
  const defaultBase = (id: ProviderId) =>
    id === "engine" ? getEngineEndpoint() || PROVIDERS[id].baseUrl : apiBaseUrls[id] || PROVIDERS[id].baseUrl;

  const options = Array.from(
    new Map(
      allModels(customModels)
        .filter((m) => !isAutomaticModel(m) && configured(m.provider))
        .map((m) => [m.id, m])
    ).values()
  );

  const start = (id: ProviderId) => {
    setOpen(id);
    setKey(apiKeys[PROVIDERS[id].keyField] ?? "");
    setBase(defaultBase(id));
    setErr("");
    setMsg("");
  };

  async function save() {
    if (!open) return;
    const cfg = PROVIDERS[open];
    const k = key.trim();
    const b = base.trim().replace(/\/+$/, "");
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      const res = await probeProvider(open, k, b);
      if (!res.ok) {
        setErr(res.detail || ui("No se pudo conectar."));
        return;
      }
      if (k) s.setApiKey(cfg.keyField, k);
      if (b && b !== cfg.baseUrl) s.setProviderBaseUrl(open, b);
      resetSeed();
      let added = 0;
      try {
        const ids = await discoverConnectionModels({
          baseUrl: b || cfg.baseUrl,
          wireProtocol: cfg.wireProtocol,
          apiKey: k,
        });
        for (const id of ids) {
          if (isAutomaticModel({ provider: open, modelId: id } as never)) continue;
          const fullId = `${open}/${id}`;
          if (!findModel(fullId, useSettings.getState().customModels)) {
            s.addCustomModel({
              id: fullId, modelId: id, label: id, provider: open,
              tier: "barato", profile: { ...profile }, custom: true, vision: false,
            });
            added++;
          }
        }
      } catch {
        /* el catálogo existente ya sirve */
      }
      const state = useSettings.getState();
      if (!state.defaultModel) {
        const first = allModels(state.customModels).find((m) => m.provider === open && !isAutomaticModel(m));
        if (first) state.setDefaultModel(first.id);
      }
      setMsg(
        added
          ? uiFormat("Conectado. {0} modelos nuevos añadidos.", [added])
          : ui("Conectado. Elige el modelo por defecto arriba.")
      );
      setOpen(null);
      setTimeout(() => setMsg(""), 4000);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const allProviders = (Object.keys(PROVIDERS) as ProviderId[]).filter((id) => id !== "custom") as ProviderId[];
  const featured = FEATURED.filter((id) => allProviders.includes(id));
  const rest = allProviders.filter((id) => !featured.includes(id));

  const renderRow = (id: ProviderId) => {
    const cfg = PROVIDERS[id];
    const isOpen = open === id;
    return (
      <div key={id} className="rounded-xl border border-line">
        <div className="flex items-center gap-3 px-4 py-3">
          <span
            className="h-2 w-2 rounded-full shrink-0"
            style={{ background: configured(id) ? "var(--mint, #34d399)" : "var(--ui-fg-dim)" }}
          />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium flex items-center gap-2">{cfg.label}{RECOMMENDED.has(id) && <Badge variant="success" className="text-[9px]">{ui("Recomendado")}</Badge>}</p>
            <p className="text-xs text-muted-foreground truncate">
              {configured(id) ? ui("Conectado") : ui("Sin configurar")}
              {LOCAL.includes(id) ? ui(" · local") : ""}
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={() => (isOpen ? setOpen(null) : start(id))}>
            {isOpen ? ui("Cerrar") : configured(id) ? ui("Cambiar") : ui("Conectar")}
          </Button>
        </div>
        {isOpen && (
          <div className="border-t border-line space-y-3 p-4">
            {!LOCAL.includes(id) && (
              <label className="block space-y-1 text-sm">
                {ui("Clave de API")}
                <Input
                  aria-label={ui("Clave de API")}
                  type="password"
                  autoComplete="new-password"
                  value={key}
                  onChange={(e) => setKey(e.target.value)}
                  placeholder="sk-…"
                />
              </label>
            )}
            <label className="block space-y-1 text-sm">
              {ui("Dirección del servicio")}
              <Input
                aria-label={ui("Dirección del servicio")}
                value={base}
                onChange={(e) => setBase(e.target.value)}
                placeholder="https://api.ejemplo.com/v1"
              />
            </label>
            <div className="flex items-center gap-2">
              <Button onClick={save} disabled={busy}>
                {busy ? ui("Comprobando…") : ui("Probar y guardar")}
              </Button>
              {err && <span role="alert" className="text-xs text-red-400">{err}</span>}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{ui("Conectar proveedores")}</CardTitle>
        <CardDescription>
          {ui("Elige un proveedor, pega su clave y pulsa Probar y guardar. Después elige el modelo por defecto.")}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {options.length > 0 && (
          <label className="block space-y-1 text-sm">
            {ui("Modelo por defecto para chats nuevos")}
            <select
              aria-label={ui("Modelo por defecto")}
              className="w-full rounded-md border bg-background p-2"
              value={defaultModel}
              onChange={(e) => setDefaultModel(e.target.value)}
            >
              <option value="">{ui("Sin modelo por defecto")}</option>
              {options.map((m) => (
                <option key={m.id} value={m.id}>
                  {PROVIDERS[m.provider]?.label ?? m.provider} · {m.label}
                </option>
              ))}
            </select>
          </label>
        )}

        <div className="space-y-2">
          {featured.map(renderRow)}
          {rest.length > 0 && (
            <details className="rounded-xl border border-line p-3">
              <summary className="cursor-pointer text-sm">{ui("Más proveedores")}</summary>
              <div className="space-y-2 pt-3">{rest.map(renderRow)}</div>
            </details>
          )}
        </div>

        {msg && <p role="status" className="text-sm text-mint-400">{msg}</p>}
        <p className="text-xs text-muted-foreground">
          {ui("¿No está tu proveedor? Ábrelo en «Avanzado: conexiones y capacidades» y usa «API propia» con su Base URL y clave; sus modelos se descubren solos.")}
        </p>
        {err && !open && <p role="alert" className="text-sm text-red-400">{err}</p>}
      </CardContent>
    </Card>
  );
}
