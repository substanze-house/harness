import { uiText as ui } from '@/lib/ui-locale';
import { useUiLanguage } from '@/lib/use-ui-language';
import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type { ProjectType, ProjectStyle } from "@/stores/website-projects";
import { ArrowLeft, ArrowRight, Sparkles, Rocket } from "lucide-react";

interface Props {
  onClose: () => void;
  onCreate: (data: {
    name: string;
    type: ProjectType;
    style: ProjectStyle;
    brief: string;
    description: string;
  }) => void;
}

const types: { id: ProjectType; label: string; emoji: string; desc: string }[] = [
  { id: "landing", label: "Landing page", emoji: "🚀", desc: "One-page conversion site" },
  { id: "portfolio", label: "Portfolio", emoji: "🖼️", desc: "Show your work" },
  { id: "saas", label: "SaaS / product", emoji: "⚡", desc: "Marketing site for software" },
  { id: "agency", label: "Agency / studio", emoji: "✨", desc: "Showcase + services" },
  { id: "ecommerce", label: "E-commerce", emoji: "🛍️", desc: "Store / product page" },
  { id: "blog", label: "Blog / publication", emoji: "📝", desc: "Editorial / long-form" },
  { id: "restaurant", label: "Restaurant / venue", emoji: "🍽️", desc: "Hospitality" },
  { id: "event", label: "Event / launch", emoji: "🎟️", desc: "One-time, hype-driven" },
  { id: "personal", label: "Personal site", emoji: "👤", desc: "About-me + presence" },
];

const styles: { id: ProjectStyle; label: string; desc: string; palette: string[] }[] = [
  { id: "modern", label: "Modern", desc: "Clean, confident, current", palette: ["#0a0a0f", "#a78bfa", "#f5f5f7"] },
  { id: "minimal", label: "Minimal", desc: "Maximum restraint", palette: ["#fafafa", "#0a0a0a", "#e5e5e5"] },
  { id: "bold", label: "Bold", desc: "Big type, big color", palette: ["#000", "#ff3d00", "#ffd400"] },
  { id: "editorial", label: "Editorial", desc: "Magazine-grade typography", palette: ["#1a1a1a", "#fef8e8", "#c9302c"] },
  { id: "playful", label: "Playful", desc: "Friendly, energetic", palette: ["#fff0f5", "#ff6b9d", "#7c3aed"] },
  { id: "corporate", label: "Corporate", desc: "Trustworthy, conservative", palette: ["#0a2540", "#1a73e8", "#e8f0fe"] },
  { id: "luxury", label: "Luxury", desc: "Quiet, premium, refined", palette: ["#0a0a0a", "#c8a96a", "#1c1c1c"] },
];

export function NewProjectDialog({ onClose, onCreate }: Props) {
  useUiLanguage();
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [type, setType] = useState<ProjectType>("landing");
  const [style, setStyle] = useState<ProjectStyle>("modern");
  const [brief, setBrief] = useState("");
  const [description, setDescription] = useState("");

  const canNext =
    (step === 0 && name.trim().length > 0) ||
    (step === 1 && type) ||
    (step === 2 && style) ||
    step === 3;

  const next = () => {
    if (step < 3) setStep(step + 1);
    else {
      onCreate({ name, type, style, brief, description: description || brief.slice(0, 100) });
    }
  };
  const back = () => setStep(Math.max(0, step - 1));

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="workspace-dialog studio-project-dialog max-w-2xl">
        <DialogHeader>
          <div className="flex items-center gap-2 mb-1">
            <div className="studio-dialog-mark">
              <Sparkles className="h-4 w-4 text-white" />
            </div>
            <div>
              <DialogTitle>{ui("New website project")}</DialogTitle>
              <DialogDescription className="font-mono text-[10px] uppercase tracking-[0.18em]">
                {String(step + 1).padStart(2, "0")} {ui("/ 04 — let's get the brief right.")}</DialogDescription>
            </div>
          </div>
          {/* Progress — numbered steps */}
          <div className="grid grid-cols-4 gap-1.5 mt-4">
            {[
              { n: "01", label: "name" },
              { n: "02", label: "type" },
              { n: "03", label: "style" },
              { n: "04", label: "brief" },
            ].map((s, i) => (
              <div
                key={i}
                className={cn(
                  "h-1 rounded-full transition-colors",
                  i <= step ? "bg-brand-500" : "bg-muted"
                )}
              />
            ))}
          </div>
          <div className="grid grid-cols-4 gap-1.5 mt-1.5 font-mono text-[9px] uppercase tracking-[0.18em]">
            {[
              { n: "01", label: "name" },
              { n: "02", label: "type" },
              { n: "03", label: "style" },
              { n: "04", label: "brief" },
            ].map((s, i) => (
              <span
                key={i}
                className={cn(
                  "transition-colors",
                  i === step
                    ? "text-brand-400 font-semibold"
                    : i < step
                    ? "text-txt-muted"
                    : "text-txt-dim"
                )}
              >
                {s.n} {ui(s.label)}
              </span>
            ))}
          </div>
        </DialogHeader>

        <div className="min-h-[320px] py-2">
          {step === 0 && (
            <div className="space-y-4">
              <div>
                <Label htmlFor="name">{ui("Project name")}</Label>
                <Input
                  id="name"
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={ui("e.g. Aurora Studio website")}
                  className="mt-1.5"
                />
                <p className="text-xs text-muted-foreground mt-1.5">
                  {ui("Internal name. You can rename it anytime.")}</p>
              </div>
              <div>
                <Label htmlFor="desc">{ui("Short description (optional)")}</Label>
                <Input
                  id="desc"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={ui("One line: what is this site for?")}
                  className="mt-1.5"
                />
              </div>
            </div>
          )}

          {step === 1 && (
            <div>
              <Label>{ui("What kind of site?")}</Label>
              <p className="text-xs text-muted-foreground mt-1 mb-3">
                {ui("Pick the closest. We'll tune the structure from there.")}</p>
              <div className="grid grid-cols-3 gap-2">
                {types.map((t) => (
                  <button
                    key={t.id}
                    aria-pressed={type === t.id} onClick={() => setType(t.id)}
                    className={cn(
                      "flex flex-col items-start p-3 rounded-lg border text-left transition-all",
                      type === t.id
                        ? "border-brand-500 bg-brand-500/10"
                        : "border-border hover:border-brand-500/40"
                    )}
                  >
                    <span className="text-xl mb-1">{t.emoji}</span>
                    <span className="text-xs font-semibold">{ui(t.label)}</span>
                    <span className="text-[10px] text-muted-foreground">{ui(t.desc)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 2 && (
            <div>
              <Label>{ui("Visual style")}</Label>
              <p className="text-xs text-muted-foreground mt-1 mb-3">
                {ui("This sets the tone — typography, color, motion.")}</p>
              <div className="grid grid-cols-2 gap-2">
                {styles.map((s) => (
                  <button
                    key={s.id}
                    aria-pressed={style === s.id} onClick={() => setStyle(s.id)}
                    className={cn(
                      "flex items-start gap-3 p-3 rounded-lg border text-left transition-all",
                      style === s.id
                        ? "border-brand-500 bg-brand-500/10"
                        : "border-border hover:border-brand-500/40"
                    )}
                  >
                    <div className="flex gap-0.5 mt-0.5">
                      {s.palette.map((c, i) => (
                        <span
                          key={i}
                          className="h-4 w-4 rounded-sm first:rounded-l-sm last:rounded-r-sm border border-white/10"
                          style={{ background: c }}
                        />
                      ))}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold">{ui(s.label)}</div>
                      <div className="text-[10px] text-muted-foreground">{ui(s.desc)}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div>
                <Label>{ui("The brief")}</Label>
                <p className="text-xs text-muted-foreground mt-1 mb-2">
                  {ui("Be as concrete as you can. Audience, what the site changes for them, the one thing it MUST do. Don't worry about being perfect — Wren will sharpen it.")}</p>
                <Textarea
                  value={brief}
                  onChange={(e) => setBrief(e.target.value)}
                  placeholder={ui("e.g. A website for a small design studio. Mostly to get inbound leads from agencies. They want to feel like a serious, considered partner — not flashy. Hero should establish the vibe, then 3-4 case studies, then contact.")}
                  className="min-h-[160px] text-sm"
                  autoFocus
                />
                <div className="flex items-center justify-between text-[10px] text-muted-foreground mt-1.5">
                  <span>{brief.length} {ui("chars · don't worry about being perfect")}</span>
                  <button
                    onClick={() =>
                      setBrief(
                        "A website for [CLIENT]. Audience: [WHO]. Goal: [WHAT IT MUST DO]. Tone: [HOW IT SHOULD FEEL]. Must include: [SECTIONS]. Reference: [LINKS OR VIBES]."
                      )
                    }
                    className="text-brand-500 hover:underline"
                  >
                    {ui("Insert template")}</button>
                </div>
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="flex-row justify-between sm:justify-between">
          <Button variant="ghost" onClick={back} disabled={step === 0} className="gap-1">
            <ArrowLeft className="h-3.5 w-3.5" />
            {ui("Back")}</Button>
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose}>
              {ui("Cancel")}</Button>
            <Button variant="default" onClick={next} disabled={!canNext} className="gap-1">
              {step === 3 ? (
                <>
                  <Rocket className="h-3.5 w-3.5" />
                  {ui("Create project")}</>
              ) : (
                <>
                  {ui("Next")}<ArrowRight className="h-3.5 w-3.5" />
                </>
              )}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
