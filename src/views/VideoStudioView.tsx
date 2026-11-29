import { uiText as ui } from '@/lib/ui-locale';
import { useUiLanguage } from '@/lib/use-ui-language';
import { useState, useRef, useCallback } from "react";
import { Film, Sparkles, Loader2, Play, Download, Clock, AlertCircle, CheckCircle2, Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { useT } from "@/lib/i18n";
import {
  startVideoGeneration,
  pollUntilDone,
  VIDEO_MODELS,
  type VideoModel,
  type VideoGenResult,
} from "@/lib/video-gen";
import { saveToLibrary } from "@/lib/media-library";

interface VideoItem {
  id: string;
  title: string;
  duration: string;
  resolution: string;
  aspect: string;
  model: string;
  status: "starting" | "processing" | "succeeded" | "failed";
  videoUrl?: string;
  thumbnail?: string;
  error?: string;
  createdAt: number;
}

const durations = ["5s", "10s"];
const resolutions = ["768p", "1080p"];

export function VideoStudioView() {
  useUiLanguage();
  const t = useT();
  const [prompt, setPrompt] = useState("");
  const [duration, setDuration] = useState("5s");
  const [resolution, setResolution] = useState("1080p");
  const [aspect, setAspect] = useState<"16:9" | "9:16" | "1:1">("16:9");
  const [model, setModel] = useState<VideoModel>("runway-gen3");
  const [generating, setGenerating] = useState(false);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const onGenerate = async () => {
    if (!prompt.trim() || generating) return;
    setGenerating(true);
    setError(null);

    // Crear el item de video en estado "starting" — aparece en la galería inmediatamente.
    const itemId = `gen-${Date.now()}`;
    const newItem: VideoItem = {
      id: itemId,
      title: prompt.slice(0, 60),
      duration,
      resolution,
      aspect,
      model,
      status: "starting",
      createdAt: Date.now(),
    };
    setVideos((v) => [newItem, ...v]);

    try {
      // 1. Lanzar la generación.
      const { predictionId } = await startVideoGeneration({
        prompt: prompt.trim(),
        model,
        duration: parseInt(duration),
        aspect,
      });

      // Actualizar el item con el predictionId.
      setVideos((v) => v.map((it) => it.id === itemId ? { ...it, id: predictionId } : it));

      // 2. Poll async — el usuario puede seguir usando la app.
      const result = await pollUntilDone(
        predictionId,
        (status: VideoGenResult) => {
          setVideos((v) => v.map((it) =>
            it.id === predictionId || it.id === itemId
              ? { ...it, status: status.status }
              : it
          ));
        }
      );

      // 3. Resultado final.
      if (result.status === "succeeded" && result.videoUrl) {
        setVideos((v) => v.map((it) =>
          it.id === predictionId || it.id === itemId
            ? { ...it, status: "succeeded", videoUrl: result.videoUrl }
            : it
        ));
        toast.success(ui("Video listo"), { description: newItem.title });
        // Persistir a la librería de medios (disco + índice) — sobrevive
        // a la navegación. Best-effort: la sesión ya tiene el video.
        try {
          const res2 = await fetch(result.videoUrl);
          if (res2.ok) {
            const blob = await res2.blob();
            await saveToLibrary({
              kind: "video",
              title: newItem.title,
              bytes: blob,
              ext: "mp4",
              prompt: prompt.trim(),
              mime: blob.type || "video/mp4",
              sourceUrl: result.videoUrl,
            });
          }
        } catch {
          /* sesión sigue teniendo el video */
        }
      } else {
        setVideos((v) => v.map((it) =>
          it.id === predictionId || it.id === itemId
            ? { ...it, status: "failed", error: result.error ?? "Error desconocido" }
            : it
        ));
        toast.error(ui("La generación de video falló"));
      }
    } catch (err: any) {
      const msg = err?.message ?? String(err);
      setError(msg);
      setVideos((v) => v.map((it) =>
        it.id === itemId ? { ...it, status: "failed", error: msg } : it
      ));
    } finally {
      setGenerating(false);
    }
  };

  const togglePlay = useCallback((item: VideoItem) => {
    if (playingId === item.id) {
      videoRef.current?.pause();
      setPlayingId(null);
    } else {
      setPlayingId(item.id);
      // El video element se renderiza condicionalmente, damos un tick.
      setTimeout(() => videoRef.current?.play().catch(() => {}), 50);
    }
  }, [playingId]);

  const downloadVideo = (item: VideoItem) => {
    if (!item.videoUrl) return;
    const a = document.createElement("a");
    a.href = item.videoUrl;
    a.download = `${item.title}.mp4`;
    a.click();
  };

  return (
    <div className="workspace-page studio-page">
        <div className="studio-page-heading page-heading">
          <h1 className="text-lg font-bold flex items-center gap-2">
            <Film className="h-4 w-4 text-violet-500" />
            {t("studio.video.title")}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t("studio.video.desc")}
          </p>
        </div>
      <div className="studio-layout">
      {/* Left panel */}
      <div className="studio-controls">


        <div className="studio-form scrollbar-thin space-y-5">
          {/* Modelo selector */}
          <div>
            <label className="text-xs font-semibold mb-2 block">{ui("Modelo")}</label>
            <div className="space-y-1.5">
              {VIDEO_MODELS.map((m) => (
                <button
                  key={m.id}
                  aria-pressed={model === m.id} onClick={() => setModel(m.id)}
                  className={cn(
                    "studio-model-choice w-full flex items-center justify-between rounded-md border p-2 text-left text-xs transition-colors",
                    model === m.id
                      ? "border-brand-500 bg-brand-500/10"
                      : "border-border hover:border-brand-500/40"
                  )}
                >
                  <span className="font-medium">{m.label}</span>
                  <span className="text-muted-foreground">{m.desc}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold">{t("studio.image.prompt")}</label>
            <Textarea
              aria-label={ui("Descripción para generar")} value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={ui("Slow aerial shot of a coastal highway at golden hour, cars passing, cinematic, anamorphic lens")}
              className="mt-1.5 min-h-[100px] text-sm"
            />
          </div>

          <div>
            <label className="text-xs font-semibold mb-2 block">{t("studio.video.duration")}</label>
            <div className="grid grid-cols-2 gap-1.5">
              {durations.map((d) => (
                <button
                  key={d}
                  aria-pressed={duration === d} onClick={() => setDuration(d)}
                  className={cn(
                    "h-9 rounded-md border text-xs font-medium",
                    duration === d
                      ? "border-brand-500 bg-brand-500/10"
                      : "border-border hover:border-brand-500/40"
                  )}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold mb-2 block">{t("studio.video.resolution")}</label>
            <div className="grid grid-cols-2 gap-1.5">
              {resolutions.map((r) => (
                <button
                  key={r}
                  aria-pressed={resolution === r} onClick={() => setResolution(r)}
                  className={cn(
                    "h-9 rounded-md border text-xs font-medium",
                    resolution === r
                      ? "border-brand-500 bg-brand-500/10"
                      : "border-border hover:border-brand-500/40"
                  )}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold mb-2 block">{t("studio.video.aspect")}</label>
            <div className="grid grid-cols-3 gap-1.5">
              {(["16:9", "9:16", "1:1"] as const).map((a) => (
                <button
                  key={a}
                  aria-pressed={aspect === a} onClick={() => setAspect(a)}
                  className={cn(
                    "h-9 rounded-md border text-xs font-medium",
                    aspect === a
                      ? "border-brand-500 bg-brand-500/10"
                      : "border-border hover:border-brand-500/40"
                  )}
                >
                  {a}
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
                {t("common.rendering")}
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                {t("studio.video.generate")}
              </>
            )}
          </Button>
          <p className="text-[10px] text-muted-foreground mt-2 text-center">
            {ui("La generación tarda 30-90s. Puedes seguir usando la app.")}</p>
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
          <h2 className="text-sm font-semibold">{t("studio.video.yours")}</h2>
          {videos.filter((v) => v.status === "processing" || v.status === "starting").length > 0 && (
            <Badge variant="brand" className="text-[9px] gap-1">
              <Loader2 className="h-2.5 w-2.5 animate-spin" />
              {videos.filter((v) => v.status === "processing" || v.status === "starting").length} {ui("generando")}</Badge>
          )}
        </div>
        <div className="studio-gallery grid grid-cols-1 md:grid-cols-2 gap-3">
          {!videos.length&&<div className="studio-empty">{ui("Aún no hay vídeos. Prepara una descripción y genera tu primer clip.")}</div>}
          {videos.map((v, i) => (
            <motion.div
              key={v.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, delay: i * 0.05 }}
            >
              <Card className="overflow-hidden group hover:border-brand-500/40 transition-all">
                <div className={cn(
                  "bg-muted relative overflow-hidden",
                  v.aspect === "9:16" ? "aspect-[9/16] max-w-[280px] mx-auto" : "aspect-video"
                )}>
                  {/* Video real si está listo */}
                  {v.status === "succeeded" && v.videoUrl && playingId === v.id && (
                    <video
                      ref={videoRef}
                      src={v.videoUrl}
                      className="w-full h-full object-cover"
                      controls
                      autoPlay
                      loop
                    />
                  )}
                  {/* Thumbnail para video listo no reproduciéndose, o samples */}
                  {((v.status === "succeeded" && (v.thumbnail || v.videoUrl) && playingId !== v.id)) && (
                    <>
                      {v.thumbnail && (
                        <img
                          src={v.thumbnail}
                          alt=""
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                      )}
                      {!v.thumbnail && v.videoUrl && (
                        <video src={v.videoUrl} className="w-full h-full object-cover" muted />
                      )}
                    </>
                  )}
                  {/* Loading state */}
                  {(v.status === "starting" || v.status === "processing") && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-muted">
                      <Loader2 className="h-8 w-8 animate-spin text-brand-400 mb-2" />
                      <span className="text-xs text-muted-foreground">
                        {v.status === "starting" ? ui("Encolando...") : ui("Renderizando...")}
                      </span>
                    </div>
                  )}
                  {/* Error state */}
                  {v.status === "failed" && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-rose-500/5">
                      <AlertCircle className="h-8 w-8 text-rose-400 mb-2" />
                      <span className="text-xs text-rose-400 px-4 text-center">{v.error || "Error"}</span>
                    </div>
                  )}
                  {/* Play button overlay */}
                  {v.status === "succeeded" && playingId !== v.id && (
                    <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        onClick={() => togglePlay(v)}
                        className="h-12 w-12 rounded-full bg-white/90 flex items-center justify-center hover:scale-110 transition-transform"
                      >
                        <Play className="h-5 w-5 text-black fill-black ml-0.5" />
                      </button>
                    </div>
                  )}
                  {/* Badges */}
                  <div className="absolute top-2 left-2 flex gap-1">
                    <Badge variant="secondary" className="text-[9px] gap-1 bg-black/60 text-white">
                      <Clock className="h-2.5 w-2.5" />
                      {v.duration}
                    </Badge>
                    <Badge variant="secondary" className="text-[9px] bg-black/60 text-white">
                      {v.model}
                    </Badge>
                  </div>
                  {v.resolution && (
                    <div className="absolute top-2 right-2">
                      <Badge variant="secondary" className="text-[9px] bg-black/60 text-white">
                        {v.resolution}
                      </Badge>
                    </div>
                  )}
                </div>
                <div className="p-3">
                  <div className="text-sm font-medium truncate">{v.title}</div>
                  <div className="flex items-center justify-between mt-2">
                    {v.status === "succeeded" ? (
                      <Badge variant="success" className="text-[9px] gap-1">
                        <CheckCircle2 className="h-2.5 w-2.5" /> {ui("Listo")}</Badge>
                    ) : v.status === "failed" ? (
                      <Badge variant="destructive" className="text-[9px]">{ui("Falló")}</Badge>
                    ) : (
                      <Badge variant="brand" className="text-[9px] gap-1">
                        <Loader2 className="h-2.5 w-2.5 animate-spin" />
                        {v.status === "starting" ? ui("En cola") : ui("Renderizando")}
                      </Badge>
                    )}
                    {v.status === "succeeded" && v.videoUrl && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6"
                        onClick={() => downloadVideo(v)}
                      >
                        <Download className="h-3 w-3" />
                      </Button>
                    )}
                  </div>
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
