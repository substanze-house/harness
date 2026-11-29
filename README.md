# Substance

> An open-source AI studio you can download, fork, and make your own. Pick a name, pick a color, pick a vibe — same engine, your house.

Built by [depadualab.com](https://depadualab.com) as the default house. Yours can be anything.

![Welcome](screenshots/01-welcome.png)

---

## What is a "house"?

A **house** is the personality layer of the app. It controls:

- **Identity** — name, icon, tagline
- **Brand** — colors, accent, backgrounds
- **Typography** — display, body, mono (any Google Font)
- **Copy** — headlines, welcome message
- **Agent** — name, role, system-prompt bio

The **engine stays the same**: streaming chat, website builder with live preview, 7-skill audit system, image / video / audio studios, file library, settings. What changes is the vibe.

**Default house: `Substance`** — the one in this repo.
**Other houses are forks.** Ship your own. Share the JSON.

---

## Features

- 💬 **Chat** — streaming M3 with tool use, file context, markdown
- 🌐 **Website Builder** — brief wizard, file tree, code editor, live preview, AI site editor, one-click deploy
- 🛠 **Impeccable skill** — runs 6 audits (a11y, perf, responsive, seo, content, brand) and gives a 0-100 score with file:line issues
- 🖼 **Image Studio** · 🎬 **Video Studio** · 🎵 **Audio Studio** · 📁 **Files** · ⚙️ **Settings**
- 🏠 **House editor** — live customization in Settings → House, export to `house.json`
- 🟢 **Lab status panel** — sidebar ticker: model, queue, sync, live deploys, tokens
- 📡 **Live system log** — synthetic stream of build / deploy / fs events

---

## Quick start

### Windows

Prereqs: Node 20+, Rust (https://rustup.rs), pnpm (`npm i -g pnpm`)

```powershell
git clone https://github.com/depadualab/minimax-house.git
cd minimax-house
pnpm install
pnpm tauri:dev          # dev mode
pnpm tauri:build        # production .msi + nsis .exe
```

Installer ends up at:
- `src-tauri/target/release/bundle/msi/Substance_0.1.0_x64_en-US.msi`
- `src-tauri/target/release/bundle/nsis/Substance_0.1.0_x64-setup.exe`

### macOS / Linux

Same commands. Tauri picks up the host target. The binary comes out at `src-tauri/target/release/bundle/`.

---

## Make your own house

### Option 1: live editor (no fork needed)

1. Open the app → **Settings → House**
2. Change name, colors, fonts, copy, agent
3. **Download** → `house.json`
4. Share it. Anyone can drop it in their install.

### Option 2: fork and bake in

1. Fork this repo
2. Edit the default `house` in `src/lib/house.ts`
3. (Optional) Replace the favicon, the brand icon, the system log entries — anything in `src/`
4. (Optional) Add a `house.json` file with your own preset
5. Build, ship, name it whatever

### Option 3: minimal patch

Open `src/lib/house.ts`, change `DEFAULT_HOUSE` to whatever you want, rebuild. Five minutes to a different app:

```ts
export const DEFAULT_HOUSE: HouseConfig = {
  house: {
    name: "your house",
    icon: "✦",
    tagline: "An AI studio you made yourself.",
  },
  brand: {
    primary: "16 90% 55%",   // ← your accent
    mint:    "45 100% 60%",
    bg:      "240 30% 6%",
    text:    "0 0% 98%",
    ...
  },
  fonts: {
    display: "Bricolage Grotesque",
    body:    "Inter",
    mono:    "JetBrains Mono",
    googleFontsUrl: "https://fonts.googleapis.com/css2?family=..."
  },
  copy: {
    welcomeTitle: "Your AI studio",
    welcomeHighlight: "made your way.",
    welcomeSubtitle: "Your tagline here.",
  },
  agent: {
    name: "your-agent",
    role: "studio partner",
    bio: "You're... (your custom system prompt here)",
  },
};
```

---

## Architecture

```
src/
├── components/
│   ├── ui/                  # shadcn primitives
│   ├── layout/              # Sidebar, TopBar, StatusBar
│   ├── chat/                # message bubble / markdown
│   ├── website-builder/     # ProjectDetail, NewProjectDialog, SkillsPanel
│   └── house/               # HouseEditor (customization)
├── views/                   # top-level pages
├── stores/                  # Zustand: chat, projects, settings, house
├── lib/                     # ai-client, prompts, skills, house
└── App.tsx                  # router

src-tauri/                   # Tauri 2 shell
├── tauri.conf.json
└── capabilities/
```

**House config flow:**

1. `house.json` (or `DEFAULT_HOUSE` in `src/lib/house.ts`)
2. Loaded into the `useHouse` Zustand store on startup
3. `applyHouse()` writes CSS custom properties on `:root`
4. Every Tailwind class that uses `hsl(var(--primary))` etc. updates live

**Skill system** (`src/lib/skills.ts`):

- 6 individual audits: accessibility, performance, responsive, seo, content, brand
- 1 master: `impeccable` — runs all 6, returns the worst score + unified report
- All audits are real checks against the project files (line numbers included)
- Score = 100 - (errors × 18 + warns × 8 + info × 2)

---

## Stack

- **Tauri 2.1** — native shell, ~10MB binary
- **React 18.3** + **TypeScript 5.6**
- **Vite 6**
- **Tailwind 3.4** + shadcn/ui
- **Zustand 5** with localStorage persistence
- **React Router 6**
- **Radix UI** primitives
- **lucide-react** icons
- **Framer Motion** for micro-interactions

---

## API integration

The app talks to any OpenAI-compatible endpoint. Default: `https://api.MiniMax.com/v1`.

- Streaming responses (SSE)
- Tool calls for file edits
- Demo mode (rich canned responses) when no key is set

Add your key in **Settings → API keys**.

### Local models with Ollama

Ollama is first-class. No API key, no data leaves your machine.

1. Install: https://ollama.com/download
2. Run: `ollama serve` (in another terminal)
3. In the app, **Settings → API keys → Local · Ollama** → click **Pull** on any model you want
4. Click **Use** — done

Recommended starter models:

| Model | Size | Best for |
|---|---|---|
| `llama3.2:3b` | 2.0 GB | general, fast on any laptop |
| `qwen2.5-coder:7b` | 4.7 GB | code |
| `deepseek-r1:8b` | 4.9 GB | reasoning / thinking |
| `mistral-small:24b` | 14 GB | multilingual, balanced |
| `llava:13b` | 8.0 GB | vision (image + text) |

The app talks to Ollama at `http://localhost:11434/v1` (standard OpenAI-compatible path). You don't need to type the URL anywhere.

---

## Community houses

People are making houses. If you ship one, open a PR to add it here:

- `Substance` (default) — black + white + violet, diamond mark
- `your-house` — your brand, your colors, your voice

---

## Why open source

Three reasons:

1. **Houses are personal.** What I want from an AI studio is different from what you want. A config file is the cheapest way to let a thousand flowers bloom.
2. **Visibility is a feature.** The lab gets seen by the people who build their own house on top of it. If you ship a house, the lab rides along.
3. **Code ages better in the open.** Bugs, audits, ideas — better with a community.

---

## License

MIT. Do whatever you want. Attribution appreciated but not required.

If you ship a house, tag `@depadualab` — we want to see what you make.

---

## Credits

- **Concept + build:** [depadualab.com](https://depadualab.com)
- **M3 / MiniMax API:** MiniMax
- **Default house vibe:** depadualab.com design language
- **Engine:** open-source (Tauri, React, Tailwind, shadcn/ui)
