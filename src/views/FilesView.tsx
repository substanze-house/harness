import { uiText as ui } from '@/lib/ui-locale';
import { useUiLanguage } from '@/lib/use-ui-language';
import { useState } from "react";
import {
  Folder,
  Upload,
  Search,
  ChevronRight,
  Home,
  FileText,
  Image as ImageIcon,
  FileCode,
  Music,
  Film,
  Download,
  Trash2,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useProjects } from "@/stores/website-projects";
import { useMedia, type MediaKind } from "@/stores/media";
import {
  saveToLibrary,
  downloadMediaItem,
  removeFromLibrary,
  type MediaItem,
} from "@/lib/media-library";
import { formatDate } from "@/lib/utils";
import { useNavigate } from "react-router-dom";
import { useT } from "@/lib/i18n";

const KIND_ICON: Record<MediaKind, typeof ImageIcon> = {
  image: ImageIcon,
  audio: Music,
  video: Film,
  file: FileText,
};

function kindFromFile(file: File): { kind: MediaKind; ext: string } {
  const ext = (file.name.split(".").pop() ?? "bin").toLowerCase();
  if (file.type.startsWith("image/")) return { kind: "image", ext };
  if (file.type.startsWith("audio/")) return { kind: "audio", ext };
  if (file.type.startsWith("video/")) return { kind: "video", ext };
  return { kind: "file", ext };
}

export function FilesView() {
  useUiLanguage();
  const t = useT();
  const navigate = useNavigate();
  const { projects } = useProjects();
  const mediaItems = useMedia((s) => s.items);
  const [search, setSearch] = useState("");
  const [kindFilter, setKindFilter] = useState<MediaKind | "all">("all");
  const [uploading, setUploading] = useState(false);

  const filtered = projects.filter((p) => {
    if (!search) return true;
    const s = search.toLowerCase();
    return p.name.toLowerCase().includes(s) || p.description.toLowerCase().includes(s);
  });

  const filteredMedia = mediaItems.filter((m) => {
    if (kindFilter !== "all" && m.kind !== kindFilter) return false;
    if (!search) return true;
    const s = search.toLowerCase();
    return (
      m.title.toLowerCase().includes(s) ||
      (m.prompt ?? "").toLowerCase().includes(s)
    );
  });

  // aggregate file counts
  const totalFiles = projects.reduce((acc, p) => acc + p.files.length, 0);

  return (
    <div className="workspace-page collection-page files-page">
      <div className="collection-heading page-heading">
        <div className="collection-title-row">
          <div>
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <Folder className="h-5 w-5 text-emerald-500" />
              {t("files.title")}
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              {t("files.count", {
                projects: projects.length,
                files: totalFiles + mediaItems.length,
              })}
            </p>
          </div>
          <label className="cursor-pointer">
            <input
              type="file"
              multiple
              className="hidden"
              onChange={async (e) => {
                const files = Array.from(e.target.files ?? []);
                e.target.value = "";
                if (files.length === 0) return;
                setUploading(true);
                let saved = 0;
                for (const f of files) {
                  try {
                    const { kind, ext } = kindFromFile(f);
                    await saveToLibrary({
                      kind,
                      title: f.name,
                      bytes: f,
                      ext,
                      mime: f.type,
                    });
                    saved++;
                  } catch {
                    /* seguimos con el resto */
                  }
                }
                setUploading(false);
                if (saved > 0) toast.success(t("files.uploaded", { n: saved }));
                else toast.error(t("files.uploadFailed"));
              }}
            />
            <Button variant="outline" className="gap-1.5 pointer-events-none">
              {uploading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              {t("files.upload")}
            </Button>
          </label>
        </div>

        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label={ui("Buscar archivos")} placeholder={t("files.search")}
            className="pl-9 h-8 text-sm"
          />
        </div>
      </div>

      <div className="collection-body scrollbar-thin">
        <div className="collection-content space-y-8">
        {/* ---- Librería de medios (generados + subidos) ---- */}
        <section>
          <div className="library-heading mb-3">
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <Home className="h-3 w-3" />
              <ChevronRight className="h-3 w-3" />
              <span className="font-medium text-foreground">{t("files.library")}</span>
            </div>
            <div className="filter-group">
              {(["all", "image", "audio", "video", "file"] as const).map((k) => (
                <button
                  key={k}
                  aria-pressed={kindFilter === k} onClick={() => setKindFilter(k)}
                  className={
                    "px-2 py-0.5 rounded-full text-[10px] font-medium border transition-colors " +
                    (kindFilter === k
                      ? "border-brand-500 bg-brand-500/10 text-foreground"
                      : "border-border text-muted-foreground hover:text-foreground")
                  }
                >
                  {k === "all" ? t("files.all") : t(`files.kind.${k}`)}
                </button>
              ))}
            </div>
          </div>

          {filteredMedia.length === 0 ? (
            <div className="border border-dashed border-border rounded-lg py-10 text-center text-xs text-muted-foreground">
              {t("files.libraryEmpty")}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
              {filteredMedia.map((m) => (
                <MediaRow key={m.id} item={m} t={t} />
              ))}
            </div>
          )}
        </section>

        {/* ---- Proyectos web ---- */}
        <section>
          <div className="flex items-center gap-1 text-xs text-muted-foreground mb-3">
            <Home className="h-3 w-3" />
            <ChevronRight className="h-3 w-3" />
            <span className="font-medium text-foreground">{t("common.projects")}</span>
          </div>

          {filtered.length === 0 ? (
            <div className="text-center py-10 text-muted-foreground text-sm">
              {t("files.noProjects")}
            </div>
          ) : (
            <div className="space-y-2">
              {filtered.map((p) => (
                <Card
                  key={p.id}
                  className="p-4 cursor-pointer hover:border-brand-500/40 transition-all"
                  onClick={() => navigate(`/websites/${p.id}`)}
                >
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-lg bg-gradient-to-br from-emerald-500/20 to-teal-700/20 flex items-center justify-center shrink-0">
                      <Folder className="h-4 w-4 text-emerald-500" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-sm">{p.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {t("files.meta", { n: p.files.length, date: formatDate(p.updatedAt) })}
                      </div>
                    </div>
                    <Badge variant="outline" className="text-[9px]">
                      {p.status}
                    </Badge>
                  </div>

                  {p.files.length > 0 && (
                    <div className="mt-3 pl-[52px] grid grid-cols-1 md:grid-cols-2 gap-1">
                      {p.files.slice(0, 6).map((f) => {
                        const Icon = f.path.endsWith(".html")
                          ? FileCode
                          : f.path.endsWith(".css") || f.path.endsWith(".js")
                          ? FileCode
                          : f.path.match(/\.(png|jpg|jpeg|webp|gif)$/i)
                          ? ImageIcon
                          : FileText;
                        return (
                          <div
                            key={f.path}
                            className="flex items-center gap-1.5 text-[11px] text-muted-foreground font-mono"
                          >
                            <Icon className="h-3 w-3 shrink-0" />
                            <span className="truncate">{f.path}</span>
                          </div>
                        );
                      })}
                      {p.files.length > 6 && (
                        <div className="text-[10px] text-muted-foreground">
                          {t("files.more", { n: p.files.length - 6 })}
                        </div>
                      )}
                    </div>
                  )}
                </Card>
              ))}
            </div>
          )}
        </section>
        </div>
      </div>
    </div>
  );
}

function MediaRow({ item, t }: { item: MediaItem; t: (k: string, v?: any) => string }) {
  useUiLanguage();
  const Icon = KIND_ICON[item.kind];
  return (
    <Card className="media-card p-3 flex items-center gap-3 hover:border-brand-500/40 transition-all group">
      <div className="h-9 w-9 rounded-lg bg-muted flex items-center justify-center shrink-0">
        <Icon className="h-4 w-4 text-brand-500" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="media-title text-sm font-medium truncate" title={item.title}>
          {item.title}
        </div>
        <div className="text-[10px] text-muted-foreground font-mono truncate">
          {t(`files.kind.${item.kind}`)} · {(item.size / 1024).toFixed(0)} KB ·{" "}
          {formatDate(item.createdAt)}
        </div>
      </div>
      <div className="media-actions flex items-center gap-1 shrink-0">
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          title={ui("Descargar")}
          onClick={() => downloadMediaItem(item)}
        >
          <Download className="h-3.5 w-3.5" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 text-muted-foreground hover:text-destructive"
          title={ui("Eliminar")}
          onClick={() => {
            void removeFromLibrary(item);
            toast.success(t("files.removed"));
          }}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>
    </Card>
  );
}
