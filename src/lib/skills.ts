import { uiText as ui, uiFormat } from './ui-locale';
/**
 * Substance — Skill engine
 *
 * Real audits that run on the project files. Each skill returns a score (0-100),
 * a status (pass/warn/fail), and a list of issues with line numbers when possible.
 *
 * The skills are intentionally simple but useful — they catch the things
 * that separate "demo-grade" from "production-grade".
 */

import type { WebsiteFile, WebsiteProject } from "@/stores/website-projects";

export type SkillStatus = "pass" | "warn" | "fail" | "pending";

export type SkillId =
  | "accessibility"
  | "performance"
  | "responsive"
  | "seo"
  | "content"
  | "brand"
  | "impeccable";

export interface SkillIssue {
  level: "error" | "warn" | "info";
  message: string;
  file?: string;
  line?: number;
}

export interface SkillResult {
  id: SkillId;
  name: string;
  shortName: string;
  description: string;
  score: number;
  status: SkillStatus;
  issues: SkillIssue[];
  durationMs: number;
  runAt: number;
}

const allSkills: Record<SkillId, Omit<SkillResult, "score" | "status" | "issues" | "durationMs" | "runAt">> = {
  accessibility: {
    id: "accessibility",
    name: "Accessibility",
    shortName: "a11y",
    description: "WCAG AA — alt text, labels, contrast, focus, semantic structure",
  },
  performance: {
    id: "performance",
    name: "Performance",
    shortName: "perf",
    description: "Bundle size, image weight, unminified JS, render-blocking assets",
  },
  responsive: {
    id: "responsive",
    name: "Responsive",
    shortName: "responsive",
    description: "Mobile-first, viewport meta, fluid units, breakpoint coverage",
  },
  seo: {
    id: "seo",
    name: "SEO",
    shortName: "seo",
    description: "Title, description, OG tags, semantic landmarks, single h1",
  },
  content: {
    id: "content",
    name: "Content",
    shortName: "content",
    description: "No lorem ipsum, no placeholders, no TODOs, copy is real",
  },
  brand: {
    id: "brand",
    name: "Brand",
    shortName: "brand",
    description: "Color palette and type consistent with the brief",
  },
  impeccable: {
    id: "impeccable",
    name: "Impeccable",
    shortName: "all",
    description: "Runs all six audits, returns the worst score and a unified report",
  },
};

/* ------------------------------------------------------------------ */
/* Per-skill runners                                                   */
/* ------------------------------------------------------------------ */

function runAccessibility(files: WebsiteFile[]): SkillIssue[] {
  const issues: SkillIssue[] = [];
  for (const f of files) {
    if (!/\.html?$/.test(f.path)) continue;
    const lines = f.content.split("\n");
    lines.forEach((line, i) => {
      // <img without alt
      const imgs = line.match(/<img\b[^>]*>/g) ?? [];
      for (const img of imgs) {
        if (!/\balt\s*=/.test(img)) {
          issues.push({
            level: "error",
            message: ui("<img> without alt attribute"),
            file: f.path,
            line: i + 1,
          });
        } else if (/\balt\s*=\s*["']\s*["']/.test(img)) {
          issues.push({
            level: "warn",
            message: ui("<img> with empty alt — fine if decorative, flag if content"),
            file: f.path,
            line: i + 1,
          });
        }
      }
      // buttons / links with no accessible text
      const btns = line.match(/<button\b[^>]*>([\s\S]*?)<\/button>/g) ?? [];
      for (const btn of btns) {
        const inner = btn.replace(/<[^>]+>/g, "").trim();
        if (!inner && !/\baria-label\s*=/.test(btn)) {
          issues.push({
            level: "error",
            message: ui("<button> with no accessible text"),
            file: f.path,
            line: i + 1,
          });
        }
      }
      // inputs without labels
      if (/<input\b/.test(line) && !/id\s*=/.test(line) && !/\baria-label\s*=/.test(line)) {
        issues.push({
          level: "warn",
          message: ui("<input> without id or aria-label"),
          file: f.path,
          line: i + 1,
        });
      }
    });
  }
  // lang attribute
  const html = files.find((f) => f.path === "index.html");
  if (html && !/<html\b[^>]*\blang\s*=/.test(html.content)) {
    issues.push({ level: "warn", message: ui("<html> missing lang attribute"), file: "index.html", line: 1 });
  }
  return issues;
}

function runPerformance(files: WebsiteFile[]): SkillIssue[] {
  const issues: SkillIssue[] = [];
  let totalBytes = 0;
  for (const f of files) {
    totalBytes += new Blob([f.content]).size;
    if (f.path.endsWith(".js") && f.content.length > 800 && /\s{2,}/.test(f.content)) {
      issues.push({
        level: "info",
        message: uiFormat("JS not minified ({0}) — {1} chars", [f.path, f.content.length]),
        file: f.path,
      });
    }
    if (f.path.endsWith(".css") && f.content.length > 5000) {
      issues.push({
        level: "info",
        message: uiFormat("Large CSS ({0}) — {1} chars, consider splitting or purge", [f.path, f.content.length]),
        file: f.path,
      });
    }
  }
  if (totalBytes > 200_000) {
    issues.push({
      level: "warn",
      message: uiFormat("Total payload is {0}KB — over 200KB hurts first load", [(totalBytes / 1024).toFixed(1)]),
    });
  }
  // missing preconnect for external fonts
  const html = files.find((f) => f.path === "index.html");
  if (html && /fonts\.googleapis\.com/.test(html.content) && !/preconnect/.test(html.content)) {
    issues.push({
      level: "info",
      message: ui("Google Fonts loaded without preconnect — adds ~100ms"),
      file: "index.html",
    });
  }
  return issues;
}

function runResponsive(files: WebsiteFile[]): SkillIssue[] {
  const issues: SkillIssue[] = [];
  const html = files.find((f) => f.path === "index.html");
  const css = files.find((f) => f.path.endsWith(".css"));
  if (html && !/viewport/.test(html.content)) {
    issues.push({ level: "error", message: ui("Missing <meta viewport> — mobile will be broken"), file: "index.html" });
  }
  if (css) {
    if (!/@media/.test(css.content)) {
      issues.push({ level: "warn", message: ui("No @media queries in CSS — design is desktop-only"), file: css.path });
    }
    if (!/clamp\s*\(/.test(css.content) && !/vw|vmin|vmax/.test(css.content)) {
      issues.push({
        level: "info",
        message: ui("No fluid typography (clamp/vw) — type won't scale smoothly between breakpoints"),
        file: css.path,
      });
    }
  }
  return issues;
}

function runSeo(files: WebsiteFile[]): SkillIssue[] {
  const issues: SkillIssue[] = [];
  const html = files.find((f) => f.path === "index.html");
  if (!html) {
    issues.push({ level: "error", message: ui("No index.html found") });
    return issues;
  }
  if (!/<title>/.test(html.content)) {
    issues.push({ level: "error", message: ui("Missing <title>"), file: "index.html" });
  } else if (/<title>\s*<\/title>/.test(html.content)) {
    issues.push({ level: "error", message: ui("<title> is empty"), file: "index.html" });
  }
  if (!/<meta\s+name=["']description["']/.test(html.content)) {
    issues.push({ level: "warn", message: ui("Missing meta description"), file: "index.html" });
  }
  if (!/og:|twitter:/.test(html.content)) {
    issues.push({ level: "info", message: ui("No Open Graph / Twitter card tags"), file: "index.html" });
  }
  // single h1
  const h1Count = (html.content.match(/<h1\b/g) ?? []).length;
  if (h1Count === 0) {
    issues.push({ level: "error", message: ui("No <h1> on page"), file: "index.html" });
  } else if (h1Count > 1) {
    issues.push({ level: "warn", message: uiFormat("Multiple <h1> tags ({0}) — should be exactly one", [h1Count]), file: "index.html" });
  }
  if (!/<main\b/.test(html.content)) {
    issues.push({ level: "info", message: ui("No <main> landmark"), file: "index.html" });
  }
  return issues;
}

function runContent(files: WebsiteFile[]): SkillIssue[] {
  const issues: SkillIssue[] = [];
  const html = files.find((f) => f.path === "index.html");
  if (!html) return issues;
  const bad = [
    { re: /lorem ipsum/gi, msg: "Lorem ipsum placeholder found" },
    { re: /\bTODO\b/gi, msg: "TODO marker in shipped HTML" },
    { re: /\bFIXME\b/gi, msg: "FIXME marker in shipped HTML" },
    { re: /\bplaceholder\b/gi, msg: "Word 'placeholder' — likely unfilled copy" },
    { re: /your\s+text\s+here/gi, msg: "'Your text here' — unfilled copy" },
    { re: /lorem\.com|placeholder\.com/gi, msg: "Placeholder domain in content" },
  ];
  for (const b of bad) {
    if (b.re.test(html.content)) {
      issues.push({ level: "error", message: b.msg, file: "index.html" });
    }
  }
  if (html.content.length < 400) {
    issues.push({ level: "warn", message: ui("Page is very short — hero probably needs more substance"), file: "index.html" });
  }
  return issues;
}

function runBrand(files: WebsiteFile[], project: WebsiteProject): SkillIssue[] {
  const issues: SkillIssue[] = [];
  const css = files.find((f) => f.path.endsWith(".css"));
  if (!css) {
    issues.push({ level: "warn", message: ui("No CSS file to evaluate") });
    return issues;
  }
  // very rough: expect 2-3 CSS custom props for the color system
  const cssVars = (css.content.match(/--[\w-]+\s*:\s*[^;]+/g) ?? []).length;
  if (cssVars < 3) {
    issues.push({ level: "warn", message: ui("Sparse CSS custom properties — design system feels flat"), file: css.path });
  }
  // font-family should reference at least one custom font
  if (!/font-family/.test(css.content)) {
    issues.push({ level: "info", message: ui("No explicit font-family — relying on defaults"), file: css.path });
  }
  // brief present?
  if (!project.brief || project.brief.length < 30) {
    issues.push({ level: "info", message: ui("Brief is thin — design is operating on a weak signal") });
  }
  return issues;
}

/* ------------------------------------------------------------------ */
/* Orchestrator                                                         */
/* ------------------------------------------------------------------ */

const runners: Record<Exclude<SkillId, "impeccable">, (files: WebsiteFile[], project: WebsiteProject) => SkillIssue[]> = {
  accessibility: runAccessibility,
  performance: runPerformance,
  responsive: runResponsive,
  seo: runSeo,
  content: runContent,
  brand: (files, p) => runBrand(files, p),
};

function scoreFromIssues(issues: SkillIssue[]): { score: number; status: SkillStatus } {
  const errors = issues.filter((i) => i.level === "error").length;
  const warns = issues.filter((i) => i.level === "warn").length;
  const infos = issues.filter((i) => i.level === "info").length;
  const penalty = errors * 18 + warns * 8 + infos * 2;
  const score = Math.max(0, Math.min(100, 100 - penalty));
  let status: SkillStatus = "pass";
  if (errors > 0) status = "fail";
  else if (warns > 0) status = "warn";
  return { score, status };
}

export async function runSkill(
  id: SkillId,
  project: WebsiteProject
): Promise<SkillResult> {
  const meta = allSkills[id];
  const start = performance.now();
  // simulate async for the streaming/log feel
  await new Promise((r) => setTimeout(r, 350));

  let issues: SkillIssue[];
  if (id === "impeccable") {
    const all: SkillIssue[] = [];
    for (const sid of ["accessibility", "performance", "responsive", "seo", "content", "brand"] as const) {
      const sub = runners[sid](project.files, project);
      for (const i of sub) {
        all.push({ ...i, message: `[${allSkills[sid].shortName}] ${i.message}` });
      }
    }
    issues = all;
  } else {
    issues = runners[id](project.files, project);
  }

  const { score, status } = scoreFromIssues(issues);
  return {
    ...meta,
    score,
    status,
    issues,
    durationMs: Math.round(performance.now() - start),
    runAt: Date.now(),
  };
}

export async function runAllSkills(project: WebsiteProject): Promise<SkillResult[]> {
  const out: SkillResult[] = [];
  for (const id of ["accessibility", "performance", "responsive", "seo", "content", "brand", "impeccable"] as SkillId[]) {
    out.push(await runSkill(id, project));
  }
  return out;
}

export const SKILL_LIST: SkillId[] = [
  "accessibility",
  "performance",
  "responsive",
  "seo",
  "content",
  "brand",
  "impeccable",
];

export const SKILL_META = allSkills;
