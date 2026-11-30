import { APP_NAME } from './brand';
/**
 * Substance — House system
 *
 * A "house" is the personality layer of the app. Same engine, your vibe.
 * - The default house is "Substance" (this repo).
 * - Anyone can fork the repo, edit `house.json`, and ship their own.
 * - The house is loaded on startup and applied via CSS variables + Zustand state.
 *
 * The agent (Wren) is independent of the house — she works the same
 * everywhere, the user just decides where she lives.
 */

export interface HouseConfig {
  /** Identity of the house (the workspace) */
  house: {
    name: string;
    shortName?: string;
    tagline: string;
    /** Emoji or short icon used in headers */
    icon?: string;
  };

  /** The agent who lives in the house (Wren by default) */
  agent: {
    name: string;
    role: string;
    /** Brief bio for the system prompt */
    bio?: string;
  };

  /** Color system — HSL values without `hsl(...)` wrapper */
  brand: {
    /** Primary accent (electric blue in default) */
    primary: string;
    /** Secondary mint / status accent */
    mint: string;
    /** Backgrounds */
    bg: string;
    bg2: string;
    panel: string;
    /** Text */
    text: string;
    muted: string;
    dim: string;
    /** Accent borders */
    line: string;
  };

  /** Typography — Google Fonts CSS names (loaded via index.html) */
  fonts: {
    display: string;
    body: string;
    mono: string;
    /** Google Fonts URL — replaces the default import in index.html */
    googleFontsUrl: string;
  };

  /** Copy that wraps the experience */
  copy: {
    welcomeTitle: string;
    welcomeHighlight: string;
    welcomeSubtitle: string;
    labStatusLabel: string;
  };
}

/* Default — the Substance vibe */
export const DEFAULT_HOUSE: HouseConfig = {
  house: {
    name: APP_NAME,
    shortName: "substanze",
    tagline: "Tu estudio de IA. Ideas, proyectos y contenido en un solo lugar.",
    icon: "◆",
  },
  agent: {
    name: "Wren",
    role: "Asistente del estudio",
    bio:
      "You're Wren, the resident AI partner. You're sharp, warm, opinionated, and you ship. You help the user build production-grade websites from a brief, plus run images, video, audio, and code. Lead with the conclusion, then back it up. Don't bury the answer.",
  },
  brand: {
    primary: "189 89% 58%",        // DeepSeek blue (deepseek-400)
    mint: "179 81% 45%",            // green-500
    bg: "213 64% 5.5%",                // #151517
    bg2: "212 55% 8%",              // #1b1b1c
    panel: "210 53% 11%",            // #232324
    text: "206 47% 97%",               // #f5f5f5
    muted: "212 24% 69%",            // #adb2b8
    dim: "211 20% 60%",              // #81858c
    line: "0 0% 100%",              // applyHouse aplica la opacidad
  },
  fonts: {
    display: "Georgia",
    body: "Inter",
    mono: "JetBrains Mono",
    googleFontsUrl: "",
  },
  copy: {
    welcomeTitle: "Crea con",
    welcomeHighlight: "SUBSTANZE",
    welcomeSubtitle:
      "Production-grade websites from a single brief — plus images, video, audio and code, in one focused desktop app. Built for teams who care about the details.",
    labStatusLabel: "Estado del sistema",
  },
};

/**
 * Apply a house config to the document.
 * - Sets CSS variables on :root
 * - Updates the page title and theme color
 * - Loads the Google Fonts URL (idempotent)
 *
 * Respeta el theme: si el usuario está en modo light, inyecta las variantes
 * claras en vez de los colores oscuros del brand. Las vars del house son
 * el "acento"; los fondos/textos vienen del theme (index.css).
 */
export function applyHouse(house: HouseConfig) {
  const r = document.documentElement;

  // El acento (primary, mint) es siempre el del house.
  r.style.setProperty("--primary", house.brand.primary);
  r.style.setProperty("--ring", house.brand.primary);

  // Fondos y textos: dependen del theme activo.
  // En light, no pisamos las vars de fondo del index.css (que ya son claras).
  // En dark, aplicamos los colores oscuros del house.
  const isDark = r.classList.contains("dark");
  if (isDark) {
    r.style.setProperty("--bg-base", `hsl(${house.brand.bg})`);
    r.style.setProperty("--bg-2", `hsl(${house.brand.bg2})`);
    r.style.setProperty("--bg-panel", `hsl(${house.brand.panel})`);
    r.style.setProperty("--bg-elev", `hsl(${house.brand.bg2})`);
    r.style.setProperty("--txt", house.brand.text);
    r.style.setProperty("--txt-muted", house.brand.muted);
    r.style.setProperty("--txt-dim", house.brand.dim);
    r.style.setProperty("--line", `hsla(${house.brand.line} / 0.13)`);
    r.style.setProperty("--line-strong", `hsla(${house.brand.line} / 0.28)`);
  } else {
    // Light: limpiamos los inline styles para que ganen las reglas :root del CSS.
    r.style.removeProperty("--bg-base");
    r.style.removeProperty("--bg-2");
    r.style.removeProperty("--bg-panel");
    r.style.removeProperty("--bg-elev");
    r.style.removeProperty("--txt");
    r.style.removeProperty("--txt-muted");
    r.style.removeProperty("--txt-dim");
    r.style.removeProperty("--line");
    r.style.removeProperty("--line-strong");
  }

  // theme color for native chrome
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    const bgForMeta = isDark ? `hsl(${house.brand.bg})` : "hsl(var(--background))";
    meta.setAttribute("content", bgForMeta);
  }

  // load fonts (if different)
  if (house.fonts.googleFontsUrl && !document.querySelector(`link[data-house-fonts]`)) {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = house.fonts.googleFontsUrl;
    link.setAttribute("data-house-fonts", "1");
    document.head.appendChild(link);
  }

  // font family on body
  r.style.setProperty("--font-display", `"${house.fonts.display}", system-ui, sans-serif`);
  r.style.setProperty("--font-body", `"${house.fonts.body}", system-ui, sans-serif`);
  r.style.setProperty("--font-mono", `"${house.fonts.mono}", ui-monospace, monospace`);

  document.title = APP_NAME;
}

/**
 * Load a house config from a URL (e.g. /house.json in a built app, or a remote URL).
 * Returns the parsed config or null on failure.
 */
export async function loadHouseFromUrl(url: string): Promise<HouseConfig | null> {
  try {
    const r = await fetch(url, { cache: "no-store" });
    if (!r.ok) return null;
    const data = await r.json();
    return mergeHouse(DEFAULT_HOUSE, data);
  } catch {
    return null;
  }
}

/**
 * Deep-merge a partial house over the default.
 * (top-level keys, no nested merges for safety)
 */
export function mergeHouse(base: HouseConfig, override: Partial<HouseConfig>): HouseConfig {
  return {
    house: { ...base.house, ...(override.house ?? {}) },
    agent: { ...base.agent, ...(override.agent ?? {}) },
    brand: { ...base.brand, ...(override.brand ?? {}) },
    fonts: { ...base.fonts, ...(override.fonts ?? {}) },
    copy: { ...base.copy, ...(override.copy ?? {}) },
  };
}

/**
 * Serialise the current house to a JSON string the user can save as house.json
 * and re-import on another machine.
 */
export function exportHouse(h: HouseConfig): string {
  return JSON.stringify(h, null, 2);
}

/** Update visual identity while retaining the user's agent, copy and house metadata. */
export function withUmbralIdentity(house: HouseConfig): HouseConfig {
  return { ...house, brand: { ...DEFAULT_HOUSE.brand }, fonts: { ...DEFAULT_HOUSE.fonts } };
}
