import { useUiLanguage } from '@/lib/use-ui-language';
import { uiText as ui } from '@/lib/ui-locale';
import { useState, useRef } from "react";
import { useHouse } from "@/stores/house";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Palette, Type, FileJson, RotateCcw, Download, Upload, ExternalLink, Copy, Check } from "lucide-react";
import { toast } from "sonner";
import { DEFAULT_HOUSE } from "@/lib/house";
import { useT } from "@/lib/i18n";

/**
 * House editor — live customization of the workspace identity.
 * Users can rename, recolor, retype the app and see it update in real time.
 * The config can be exported to house.json for distribution.
 */
export function HouseEditor() {
  useUiLanguage();
  const { house, patchHouse, resetHouse, exportHouseJson, loadHouseFromJson } = useHouse();
  const [jsonText, setJsonText] = useState("");
  const [copied, setCopied] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const t = useT();

  const onCopy = () => {
    const text = exportHouseJson();
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const onDownload = () => {
    const text = exportHouseJson();
    const blob = new Blob([text], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "house.json";
    a.click();
    URL.revokeObjectURL(url);
    toast.success(t("house.toast.downloaded"));
  };

  const onImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || "");
      if (loadHouseFromJson(text)) {
        toast.success(t("house.toast.loaded"));
      } else {
        toast.error(t("house.toast.invalid"));
      }
    };
    reader.readAsText(f);
  };

  const onImportText = () => {
    if (loadHouseFromJson(jsonText)) {
      toast.success(t("house.toast.loaded"));
      setJsonText("");
    } else {
      toast.error(t("house.toast.invalidJson"));
    }
  };

  const onReset = () => {
    if (confirm(t("house.io.resetConfirm"))) {
      resetHouse();
      toast.success(t("house.toast.reset"));
    }
  };

  return (
    <div className="space-y-4">
      {/* Identity */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Palette className="h-4 w-4 text-brand-400" />
            <CardTitle className="text-base">{t("house.identity.title")}</CardTitle>
          </div>
          <CardDescription>{t("house.identity.desc")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="h-name">{t("house.identity.name")}</Label>
              <Input
                id="h-name"
                value={house.house.name}
                onChange={(e) => patchHouse({ house: { name: e.target.value } })}
                className="mt-1.5"
              />
            </div>
            <div>
              <Label htmlFor="h-icon">{t("house.identity.icon")}</Label>
              <Input
                id="h-icon"
                value={house.house.icon ?? ""}
                onChange={(e) => patchHouse({ house: { icon: e.target.value } })}
                placeholder="▲"
                className="mt-1.5"
              />
            </div>
          </div>
          <div>
            <Label htmlFor="h-tagline">{t("house.identity.tagline")}</Label>
            <Input
              id="h-tagline"
              value={house.house.tagline}
              onChange={(e) => patchHouse({ house: { tagline: e.target.value } })}
              className="mt-1.5"
            />
          </div>
        </CardContent>
      </Card>

      {/* Brand colors */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Palette className="h-4 w-4 text-brand-400" />
            <CardTitle className="text-base">{t("house.color.title")}</CardTitle>
          </div>
          <CardDescription>{t("house.color.desc")}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            <ColorField
              label={t("house.color.primary")}
              value={house.brand.primary}
              onChange={(v) => patchHouse({ brand: { primary: v } })}
            />
            <ColorField
              label={t("house.color.mint")}
              value={house.brand.mint}
              onChange={(v) => patchHouse({ brand: { mint: v } })}
            />
            <ColorField
              label={t("house.color.background")}
              value={house.brand.bg}
              onChange={(v) => patchHouse({ brand: { bg: v } })}
            />
            <ColorField
              label={t("house.color.panel")}
              value={house.brand.panel}
              onChange={(v) => patchHouse({ brand: { panel: v } })}
            />
            <ColorField
              label={t("house.color.text")}
              value={house.brand.text}
              onChange={(v) => patchHouse({ brand: { text: v } })}
            />
            <ColorField
              label={t("house.color.muted")}
              value={house.brand.muted}
              onChange={(v) => patchHouse({ brand: { muted: v } })}
            />
          </div>
        </CardContent>
      </Card>

      {/* Typography */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Type className="h-4 w-4 text-brand-400" />
            <CardTitle className="text-base">{t("house.type.title")}</CardTitle>
          </div>
          <CardDescription>{t("house.type.desc")}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <Label>{t("house.type.display")}</Label>
              <Input
                value={house.fonts.display}
                onChange={(e) => patchHouse({ fonts: { display: e.target.value } })}
                className="mt-1.5"
              />
            </div>
            <div>
              <Label>{t("house.type.body")}</Label>
              <Input
                value={house.fonts.body}
                onChange={(e) => patchHouse({ fonts: { body: e.target.value } })}
                className="mt-1.5"
              />
            </div>
            <div>
              <Label>{t("house.type.mono")}</Label>
              <Input
                value={house.fonts.mono}
                onChange={(e) => patchHouse({ fonts: { mono: e.target.value } })}
                className="mt-1.5"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Copy */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <FileJson className="h-4 w-4 text-brand-400" />
            <CardTitle className="text-base">{t("house.welcome.title")}</CardTitle>
          </div>
          <CardDescription>{t("house.welcome.desc")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div>
            <Label>{t("house.welcome.headline")}</Label>
            <Input
              value={house.copy.welcomeTitle}
              onChange={(e) => patchHouse({ copy: { welcomeTitle: e.target.value } })}
              className="mt-1.5"
            />
          </div>
          <div>
            <Label>{t("house.welcome.highlight")}</Label>
            <Input
              value={house.copy.welcomeHighlight}
              onChange={(e) => patchHouse({ copy: { welcomeHighlight: e.target.value } })}
              className="mt-1.5"
            />
          </div>
          <div>
            <Label>{t("house.welcome.subtitle")}</Label>
            <Textarea
              value={house.copy.welcomeSubtitle}
              onChange={(e) => patchHouse({ copy: { welcomeSubtitle: e.target.value } })}
              className="mt-1.5 text-sm"
              rows={2}
            />
          </div>
        </CardContent>
      </Card>

      {/* Import / Export / Reset */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <FileJson className="h-4 w-4 text-brand-400" />
            <CardTitle className="text-base">{t("house.io.title")}</CardTitle>
          </div>
          <CardDescription>
            {t("house.io.desc")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Button onClick={onDownload} size="sm" className="gap-1.5">
              <Download className="h-3.5 w-3.5" />
              {t("house.io.download")}
            </Button>
            <Button
              onClick={() => fileRef.current?.click()}
              variant="outline"
              size="sm"
              className="gap-1.5"
            >
              <Upload className="h-3.5 w-3.5" />
              {t("house.io.load")}
            </Button>
            <Button onClick={onCopy} variant="outline" size="sm" className="gap-1.5">
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? t("common.copied") : t("common.copy")}
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept=".json"
              className="hidden"
              onChange={onImport}
            />
            <Button onClick={onReset} variant="ghost" size="sm" className="gap-1.5 text-txt-muted ml-auto">
              <RotateCcw className="h-3.5 w-3.5" />
              {t("house.io.reset")}
            </Button>
          </div>

          <details className="text-xs">
            <summary className="cursor-pointer text-txt-muted font-mono uppercase tracking-wider text-[10px] mb-1.5">
              {t("house.io.pasteJson")}
            </summary>
            <Textarea
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              placeholder='{"house": {"name": "my house"}}'
              className="font-mono text-xs"
              rows={5}
            />
            <Button onClick={onImportText} size="sm" className="mt-2">
              {t("common.apply")}
            </Button>
          </details>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("house.share.title")}</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-txt-muted space-y-2">
          <p>
            {t("house.share.steps")}
          </p>
          <p>
            {t("house.share.desc")}
          </p>
          <a
            href="https://github.com/depadualab/minimax-house#make-your-own-house"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-brand-400 hover:underline text-xs font-mono"
          >
            <ExternalLink className="h-3 w-3" />
            {t("house.share.docs")}
          </a>
        </CardContent>
      </Card>
    </div>
  );
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  useUiLanguage();
  return (
    <div>
      <Label className="text-xs">{label}</Label>
      <div className="flex items-center gap-1.5 mt-1.5">
        <input
          type="color"
          value={normalizeColor(value)}
          onChange={(e) => onChange(e.target.value)}
          className="h-8 w-8 rounded border border-line bg-transparent cursor-pointer"
        />
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="font-mono text-xs flex-1"
        />
      </div>
    </div>
  );
}

function normalizeColor(v: string): string {
  // Accepts #hex or hsl(h s% l%). For color input, convert to hex if possible.
  if (v.startsWith("#")) return v;
  const m = v.match(/hsl\((\d+)\s+(\d+)%\s+(\d+)%\)/);
  if (m) {
    const h = +m[1] / 360;
    const s = +m[2] / 100;
    const l = +m[3] / 100;
    const a = s * Math.min(l, 1 - l);
    const f = (n: number) => {
      const k = (n + h * 12) % 12;
      const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
      return Math.round(255 * c)
        .toString(16)
        .padStart(2, "0");
    };
    return `#${f(0)}${f(8)}${f(4)}`;
  }
  return "#000000";
}
