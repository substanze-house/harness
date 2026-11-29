import { uiText as ui } from '@/lib/ui-locale';
import { useUiLanguage } from '@/lib/use-ui-language';
import { useEffect, useMemo, useState } from "react";
import { Image as ImageIcon, Sparkles, Download, Loader2, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";
import { useT } from "@/lib/i18n";
import { generateImage } from "@/lib/image-gen";
import { useMedia } from "@/stores/media";
import {
  saveToLibrary,
  downloadMediaItem,
  mediaObjectUrl,
  type MediaItem,
} from "@/lib/media-library";

const aspects = [
  { id: "1:1", label: "Square", w: 1, h: 1 },
  { id: "16:9", label: "Wide", w: 16, h: 9 },
  { id: "9:16", label: "Tall", w: 9, h: 16 },
  { id: "4:3", label: "Photo", w: 4, h: 3 },
  { id: "3:2", label: "Classic", w: 3, h: 2 },
];

const styles = ["Photorealistic", "Editorial", "Illustration", "3D Render", "Anime", "Oil Paint"];

export function ImageStudioView() {
  useUiLanguage();
  const t = useT();
  const [prompt, setPrompt] = useState("");
  const [aspect, setAspect] = useState("1:1");
  const [style, setStyle] = useState("Photorealistic");
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // La galería vive en la librería de medios (disco + índice): persiste.
  const mediaItems = useMedia((s) => s.items);
  const images = useMemo(() => mediaItems.filter(i => i.kind === "image"), [mediaItems]);
  const [urls, setUrls] = useState<Record<string, string>>({});

  // Resolver object URLs (disco → blob) para pintar; revoca al salir para
  // no acumular blobs en memoria.
  useEffect(() => {
    let alive = true;
    let created: string[] = [];
    Promise.all(
      images.map(async (it) => {
        try {
          return [it.id, await mediaObjectUrl(it)] as const;
        } catch {
          return [it.id, ""] as const;
        }
      })
    ).then((entries) => {
      if (!alive) {
        for (const [, u] of entries) {
          if (u.startsWith("blob:")) URL.revokeObjectURL(u);
        }
        return;
      }
      created = entries.map(([, u]) => u);
      setUrls(Object.fromEntries(entries));
    });
    return () => {
      alive = false;
      for (const u of created) {
        if (u.startsWith("blob:")) URL.revokeObjectURL(u);
      }
    };
  }, [images]);

  const onGenerate = async () => {
    if (!prompt.trim() || generating) return;
    setGenerating(true);
    setError(null);
    try {
      const result = await generateImage({
        prompt: prompt.trim(),
        aspect: aspect as "1:1" | "16:9" | "9:16",
        style,
      });
      // Persistir en la librería (disco + índice) — sobrevive navegación.
      const res = await fetch(result.url);
      if (!res.ok) throw new Error(`Descarga de imagen ${res.status}`);
      const blob = await res.blob();
      await saveToLibrary({
        kind: "image",
        title: prompt.trim().slice(0, 60),
        bytes: blob,
        ext: "png",
        prompt: result.revisedPrompt ?? prompt.trim(),
        mime: blob.type || "image/png",
        sourceUrl: result.url,
      });
    } catch (err: any) {
      setError(err?.message ?? String(err));
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="workspace-page studio-page">
        <div className="studio-page-heading page-heading">
          <h1 className="text-lg font-bold flex items-center gap-2">
            <ImageIcon className="h-4 w-4 text-rose-500" />
            {t("studio.image.title")}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t("studio.image.desc")}
          </p>
        </div>
      <div className="studio-layout">
      {/* Left: prompt panel */}
      <div className="studio-controls">


        <div className="studio-form scrollbar-thin space-y-5">
          <div>
            <label className="text-xs font-semibold">{t("studio.image.prompt")}</label>
            <Textarea
              aria-label={ui("Descripción para generar")} value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={ui("A small ceramic vase on a concrete shelf, late afternoon light from a side window, editorial still life, 35mm film grain")}
              className="mt-1.5 min-h-[120px] text-sm"
            />
            <button
              onClick={() =>
                setPrompt(
                  "A small ceramic vase on a concrete shelf, late afternoon light from a side window, editorial still life, 35mm film grain"
                )
              }
              className="text-[10px] text-brand-500 hover:underline mt-1"
            >
              {t("studio.image.useSample")}
            </button>
          </div>

          <div>
            <label className="text-xs font-semibold mb-2 block">{t("studio.image.aspect")}</label>
            <div className="grid grid-cols-5 gap-1.5">
              {aspects.map((a) => (
                <button
                  key={a.id}
                  aria-pressed={aspect === a.id} onClick={() => setAspect(a.id)}
                  className={cn(
                    "flex flex-col items-center gap-1 p-2 rounded-md border text-[10px] transition-all",
                    aspect === a.id
                      ? "border-brand-500 bg-brand-500/10"
                      : "border-border hover:border-brand-500/40"
                  )}
                >
                  <div
                    className="bg-current opacity-60 rounded-sm"
                    style={{
                      width: `${Math.min(20, (a.w / Math.max(a.w, a.h)) * 20)}px`,
                      height: `${Math.min(20, (a.h / Math.max(a.w, a.h)) * 20)}px`,
                    }}
                  />
                  {ui(a.label)}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold mb-2 block">{t("studio.image.style")}</label>
            <div className="flex flex-wrap gap-1.5">
              {styles.map((s) => (
                <button
                  key={s}
                  aria-pressed={style === s} onClick={() => setStyle(s)}
                  className={cn(
                    "px-2.5 h-7 rounded-md text-xs font-medium border transition-all",
                    style === s
                      ? "border-brand-500 bg-brand-500/10"
                      : "border-border hover:border-brand-500/40"
                  )}
                >
                  {ui(s)}
                </button>
              ))}
            </div>
          </div>

        </div>

        <div className="studio-actions">
          <Button
            onClick={onGenerate}
            disabled={!prompt.trim() || generating}
            variant="default"
            className="app-primary w-full gap-2"
          >
            {generating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                {t("common.generating")}
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                {t("studio.image.generate")}
              </>
            )}
          </Button>
          {error && (
            <div role="alert" className="studio-error mt-3 flex items-start gap-2 text-xs text-rose-400 bg-rose-500/5 border border-rose-500/20 rounded-md p-2.5">
              <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>
      </div>

      {/* Right: gallery */}
      <div className="studio-results scrollbar-thin">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold">{t("studio.image.gallery")}</h2>
          <Badge variant="outline" className="text-[10px]">
            {t("studio.image.images", { n: images.length })}
          </Badge>
        </div>
        <div className="studio-gallery grid grid-cols-2 gap-3">
          {images.length === 0 && (
            <div className="studio-empty col-span-2 border border-dashed border-border rounded-lg p-12 text-center text-xs text-muted-foreground">
              {t("studio.image.noImages")}
            </div>
          )}
          {images.map((r, i) => (
            <motion.div
              key={r.id}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.2, delay: i * 0.05 }}
            >
              <Card className="overflow-hidden group cursor-pointer hover:border-brand-500/40">
                <div className="aspect-square bg-muted relative overflow-hidden">
                  {urls[r.id] ? (
                    <img
                      src={urls[r.id]}
                      alt={r.prompt ?? r.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/0 to-transparent opacity-0 group-hover:opacity-100 transition-opacity">
                    <div className="absolute bottom-2 left-2 right-2 flex items-center gap-1.5">
                      <Button
                        size="icon"
                        variant="secondary"
                        className="h-7 w-7"
                        onClick={() => downloadMediaItem(r)}
                        title={ui("Download PNG")}
                      >
                        <Download className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </div>
                <div className="p-2.5 text-[11px] text-muted-foreground line-clamp-2">
                  {r.prompt ?? r.title}
                </div>
              </Card>
            </motion.div>
          ))}
        </div>
      </div>
      </div>
    </div>
  );
}
