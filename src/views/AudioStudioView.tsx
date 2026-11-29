import { uiText as ui } from '@/lib/ui-locale';
import { useUiLanguage } from '@/lib/use-ui-language';
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Music, Mic, Play, Pause, Download, Sparkles, Loader2, Volume2, KeyRound, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";
import { useT } from "@/lib/i18n";
import {
  OPENAI_VOICES,
  listElevenLabsVoices,
  resolveTtsProvider,
  hasReplicateKey,
  generateSpeech,
  startMusicGeneration,
  pollMusicUntilDone,
  fetchAudioAsObjectUrl,
  type TtsVoice,
} from "@/lib/audio-gen";
import { saveToLibrary } from "@/lib/media-library";

interface Track {
  id: number;
  title: string;
  kind: "music" | "speech";
  url: string; // object URL local
  meta: string; // "10s · MusicGen" | "elevenlabs · Alloy"
}

export function AudioStudioView() {
  useUiLanguage();
  const t = useT();
  const navigate = useNavigate();
  const [tab, setTab] = useState<"music" | "tts">("music");
  const [musicPrompt, setMusicPrompt] = useState("");
  const [duration, setDuration] = useState(10);
  const [ttsText, setTtsText] = useState(
    ui("Bienvenido a SUBSTANZE. Tu estudio de inteligencia artificial para dar forma a tus ideas.")
  );
  const [voices, setVoices] = useState<TtsVoice[]>(OPENAI_VOICES);
  const [voice, setVoice] = useState<TtsVoice>(OPENAI_VOICES[0]);
  const [loadingVoices, setLoadingVoices] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [playing, setPlaying] = useState<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const ttsProvider = resolveTtsProvider();
  const musicReady = hasReplicateKey();

  // Voces reales: ElevenLabs lista las de la cuenta; OpenAI son estáticas.
  useEffect(() => {
    let cancelled = false;
    if (ttsProvider === "elevenlabs") {
      setLoadingVoices(true);
      listElevenLabsVoices()
        .then((vs) => {
          if (cancelled || vs.length === 0) return;
          setVoices(vs);
          setVoice(vs[0]);
        })
        .catch((e) => {
          if (!cancelled) setError(String(e?.message ?? e));
        })
        .finally(() => {
          if (!cancelled) setLoadingVoices(false);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [ttsProvider]);

  const onGenerateMusic = async () => {
    if (!musicPrompt.trim() || generating) return;
    setGenerating(true);
    setError(null);
    try {
      const { predictionId } = await startMusicGeneration({
        prompt: musicPrompt.trim(),
        durationSec: duration,
      });
      const done = await pollMusicUntilDone(predictionId, () => {});
      if (done.status === "failed" || !done.audioUrl) {
        throw new Error(done.error || "La generación de música falló.");
      }
      const url = await fetchAudioAsObjectUrl(done.audioUrl);
      setTracks((ts) => [
        {
          id: Date.now(),
          title: musicPrompt.trim().slice(0, 60),
          kind: "music",
          url,
          meta: `${duration}s · MusicGen`,
        },
        ...ts,
      ]);
      // Persistir en la librería de medios (best-effort).
      try {
        const blob = await (await fetch(url)).blob();
        await saveToLibrary({
          kind: "audio",
          title: musicPrompt.trim().slice(0, 60),
          bytes: blob,
          ext: "mp3",
          prompt: musicPrompt.trim(),
          mime: "audio/mpeg",
        });
      } catch {
        /* la sesión sigue teniendo la pista */
      }
    } catch (err: any) {
      setError(String(err?.message ?? err));
    } finally {
      setGenerating(false);
    }
  };

  const onSynthesize = async () => {
    if (!ttsText.trim() || generating) return;
    setGenerating(true);
    setError(null);
    try {
      const res = await generateSpeech({ text: ttsText.trim(), voice });
      setTracks((ts) => [
        {
          id: Date.now(),
          title: ttsText.trim().slice(0, 60),
          kind: "speech",
          url: res.url,
          meta: `${res.provider} · ${voice.name}`,
        },
        ...ts,
      ]);
      // Persistir en la librería de medios (best-effort).
      try {
        const blob = await (await fetch(res.url)).blob();
        await saveToLibrary({
          kind: "audio",
          title: ttsText.trim().slice(0, 60),
          bytes: blob,
          ext: "mp3",
          prompt: ttsText.trim(),
          mime: "audio/mpeg",
        });
      } catch {
        /* la sesión sigue teniendo la pista */
      }
    } catch (err: any) {
      setError(String(err?.message ?? err));
    } finally {
      setGenerating(false);
    }
  };

  const onPlay = (tr: Track) => {
    if (playing === tr.id) {
      audioRef.current?.pause();
      setPlaying(null);
      return;
    }
    if (!audioRef.current) audioRef.current = new Audio();
    audioRef.current.src = tr.url;
    audioRef.current.onended = () => setPlaying(null);
    audioRef.current.play().catch((e) => setError(String(e?.message ?? e)));
    setPlaying(tr.id);
  };

  const onDownload = (tr: Track) => {
    const a = document.createElement("a");
    a.href = tr.url;
    a.download = `${tr.title.replace(/[^\w\- áéíóúñÁÉÍÓÚÑ]/g, "").trim().slice(0, 40) || "track"}.mp3`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  return (
    <div className="workspace-page studio-page">
        <div className="studio-page-heading page-heading">
          <h1 className="text-lg font-bold flex items-center gap-2">
            <Music className="h-4 w-4 text-amber-500" />
            {t("studio.audio.title")}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">{t("studio.audio.desc")}</p>
        </div>
      <div className="studio-layout">
      {/* Left */}
      <div className="studio-controls">


        <div className="studio-form scrollbar-thin">
          <Tabs value={tab} onValueChange={(v) => setTab(v as "music" | "tts")}>
            <TabsList className="w-full">
              <TabsTrigger value="music" className="flex-1 gap-1">
                <Music className="h-3 w-3" /> {t("studio.audio.music")}
              </TabsTrigger>
              <TabsTrigger value="tts" className="flex-1 gap-1">
                <Mic className="h-3 w-3" /> {t("studio.audio.voice")}
              </TabsTrigger>
            </TabsList>

            <TabsContent value="music" className="mt-4 space-y-4">
              {!musicReady ? (
                <NeedKeyCard
                  title={t("studio.audio.needKeyTitle")}
                  body={t("studio.audio.needKeyMusic")}
                  onSettings={() => navigate("/settings")}
                  settingsLabel={t("welcome.openSettings")}
                />
              ) : (
                <>
                  <div>
                    <label className="text-xs font-semibold">{t("studio.audio.style")}</label>
                    <Textarea
                      aria-label={ui("Descripción de la música")} value={musicPrompt}
                      onChange={(e) => setMusicPrompt(e.target.value)}
                      placeholder={ui("Upbeat lo-fi hip hop, jazzy piano chords, vinyl crackle, perfect for a study session")}
                      className="mt-1.5 min-h-[100px] text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold block mb-1.5">
                      {t("studio.audio.duration")}
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[10, 20, 30].map((d) => (
                        <button
                          key={d}
                          aria-pressed={duration === d} onClick={() => setDuration(d)}
                          className={cn(
                            "h-9 rounded-md border text-xs font-medium transition-all",
                            duration === d
                              ? "border-brand-500 bg-brand-500/10"
                              : "border-border hover:border-brand-500/40"
                          )}
                        >
                          {d}s
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                    <span>MusicGen · Replicate</span>
                    <span>{ui("Instrumental")}</span>
                  </div>
                </>
              )}
            </TabsContent>

            <TabsContent value="tts" className="mt-4 space-y-4">
              {ttsProvider === null ? (
                <NeedKeyCard
                  title={t("studio.audio.needKeyTitle")}
                  body={t("studio.audio.needKeyTts")}
                  onSettings={() => navigate("/settings")}
                  settingsLabel={t("welcome.openSettings")}
                />
              ) : (
                <>
                  <div>
                    <label className="text-xs font-semibold">{t("studio.audio.text")}</label>
                    <Textarea
                      aria-label={ui("Texto para voz")} value={ttsText}
                      onChange={(e) => setTtsText(e.target.value)}
                      className="mt-1.5 min-h-[120px] text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold mb-1.5 block">
                      {t("studio.audio.voice2")}
                      <span className="ml-1.5 text-[10px] font-normal text-muted-foreground">
                        {loadingVoices
                          ? "…"
                          : voices[0]?.provider === "elevenlabs"
                            ? "ElevenLabs"
                            : "OpenAI"}
                      </span>
                    </label>
                    <div className="grid grid-cols-2 gap-1.5 max-h-[200px] overflow-y-auto scrollbar-thin">
                      {voices.map((v) => (
                        <button
                          key={`${v.provider}:${v.id}`}
                          aria-pressed={voice.id === v.id && voice.provider === v.provider} onClick={() => setVoice(v)}
                          className={cn(
                            "flex flex-col items-start p-2 rounded-md border text-left transition-all",
                            voice.id === v.id && voice.provider === v.provider
                              ? "border-brand-500 bg-brand-500/10"
                              : "border-border hover:border-brand-500/40"
                          )}
                        >
                          <span className="text-[11px] font-medium">{v.name}</span>
                          <span className="text-[9px] text-muted-foreground truncate max-w-full">
                            {v.id}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </TabsContent>
          </Tabs>
        </div>

        <div className="studio-actions">
          {tab === "music" ? (
            <Button
              onClick={onGenerateMusic}
              disabled={!musicPrompt.trim() || generating || !musicReady}
              variant="default"
              className="app-primary w-full gap-2"
            >
              {generating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {t("common.composing")}
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  {t("studio.image.generate")}
                </>
              )}
            </Button>
          ) : (
            <Button
              onClick={onSynthesize}
              disabled={!ttsText.trim() || generating || ttsProvider === null || loadingVoices}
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
                  <Volume2 className="h-4 w-4" />
                  {t("studio.audio.synthesize")}
                </>
              )}
            </Button>
          )}
          {error && (
            <div role="alert" className="studio-error mt-3 flex items-start gap-2 text-xs text-rose-400 bg-rose-500/5 border border-rose-500/20 rounded-md p-2.5">
              <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
              <span className="break-words">{error}</span>
            </div>
          )}
        </div>
      </div>

      {/* Right */}
      <div className="studio-results scrollbar-thin">
        <h2 className="text-sm font-semibold mb-4">{t("studio.audio.yourTracks")}</h2>
        {tracks.length === 0 ? (
          <div className="studio-empty border border-dashed border-border rounded-lg p-10 text-center text-xs text-muted-foreground">
            {t("studio.audio.noTracks")}
          </div>
        ) : (
          <div className="space-y-2">
            {tracks.map((tr, i) => (
              <motion.div
                key={tr.id}
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.2, delay: i * 0.05 }}
              >
                <Card className="p-3 flex items-center gap-3 hover:border-brand-500/40 transition-all group">
                  <button
                    onClick={() => onPlay(tr)}
                    className={cn(
                      "h-10 w-10 rounded-full flex items-center justify-center shrink-0 transition-colors",
                      playing === tr.id
                        ? "bg-brand-500 text-white"
                        : "bg-muted group-hover:bg-brand-500 group-hover:text-white"
                    )}
                  >
                    {playing === tr.id ? (
                      <Pause className="h-4 w-4 fill-current" />
                    ) : (
                      <Play className="h-4 w-4 fill-current ml-0.5" />
                    )}
                  </button>
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-sm truncate">{tr.title}</div>
                    <div className="text-[11px] text-muted-foreground truncate">{tr.meta}</div>
                  </div>
                  <Badge variant="outline" className="text-[10px] shrink-0">
                    {tr.kind === "music" ? t("studio.audio.music") : t("studio.audio.speech")}
                  </Badge>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 shrink-0"
                    onClick={() => onDownload(tr)}
                    title={ui("Download mp3")}
                  >
                    <Download className="h-3.5 w-3.5" />
                  </Button>
                </Card>
              </motion.div>
            ))}
          </div>
        )}
      </div>
      </div>
    </div>
  );
}

function NeedKeyCard({
  title,
  body,
  onSettings,
  settingsLabel,
}: {
  title: string;
  body: string;
  onSettings: () => void;
  settingsLabel: string;
}) {
  useUiLanguage();
  return (
    <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/5 flex items-start gap-3">
      <KeyRound className="h-4 w-4 text-amber-500 mt-0.5 shrink-0" />
      <div className="flex-1">
        <div className="text-xs font-semibold text-amber-500 mb-0.5">{title}</div>
        <p className="text-[11px] text-muted-foreground leading-relaxed mb-2">{body}</p>
        <Button variant="outline" size="sm" className="h-7 text-xs" onClick={onSettings}>
          {settingsLabel}
        </Button>
      </div>
    </div>
  );
}
