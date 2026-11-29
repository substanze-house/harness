# Substance — Build guide

## What you have

A production-quality Tauri 2 + React 18 desktop app, ready to be built into a Windows installer.

## What's wired

- **Chat** — streaming AI conversation, Markdown rendering with code blocks
- **Website Builder** (hero) — project wizard, file tree, live preview, AI site editor, one-click deploy
- **Image Studio** — generate, browse, refine
- **Video Studio** — generate, browse
- **Audio Studio** — music + voice synthesis (TTS)
- **Files** — local project library
- **Settings** — API keys, preferences, export/import, dark/light theme

## Run in dev mode (Windows)

Prereqs: Node 20+, Rust (https://rustup.rs), pnpm (`npm i -g pnpm`)

```powershell
cd mavis-desktop
pnpm install
pnpm tauri:dev
```

A native window will open with hot-reload.

## Build the .msi / .exe

```powershell
pnpm tauri:build
```

Output:
- `src-tauri/target/release/bundle/msi/Substance_0.1.0_x64_en-US.msi`
- `src-tauri/target/release/bundle/nsis/Substance_0.1.0_x64-setup.exe`

Both are real, signed-by-default (well, unsigned — Windows will SmartScreen-prompt on first run; click "More info" → "Run anyway").

## First run inside the app

1. **Settings → API keys** — paste your MiniMax key (Plan Max, prefix `mnm-…`)
2. Click **New website** in the sidebar → walk the 4-step brief
3. Use the AI assistant on the right to iterate ("make the hero punchier", "add a contact form", etc.)
4. Hit **Deploy** when you're happy

In **demo mode** (no key), the AI streams rich canned responses so you can feel the full UX.

## File map

```
mavis-desktop/
├── src/                          # React frontend
│   ├── components/
│   │   ├── ui/                   # shadcn primitives
│   │   ├── layout/               # Sidebar, TopBar, StatusBar
│   │   ├── chat/                 # message bubble / markdown
│   │   └── website-builder/      # ProjectDetail, NewProjectDialog
│   ├── views/                    # top-level pages
│   ├── stores/                   # Zustand state (chat, projects, settings)
│   ├── lib/                      # ai-client, prompts, utils
│   ├── App.tsx                   # router
│   └── main.tsx
├── src-tauri/                    # Rust shell
│   ├── src/lib.rs                # commands, plugin registration
│   ├── tauri.conf.json           # window + bundle config
│   ├── capabilities/default.json # permissions
│   └── icons/                    # brand icons (built via Python)
├── package.json
├── vite.config.ts
├── tailwind.config.js
└── README.md
```

## Stack

- **Tauri 2.1** — native shell, ~10MB binary
- **React 18.3** + **TypeScript 5.6**
- **Vite 6** — dev server / build
- **Tailwind 3.4** + **shadcn/ui**
- **Framer Motion** — animations
- **Zustand 5** — state with localStorage persistence
- **React Router 6** — routing
- **Radix UI** — accessible primitives
- **lucide-react** — icons
- **sonner** — toasts

## API integration

The app talks to any OpenAI-compatible endpoint. Default: `https://api.MiniMax.com/v1`.

- Streaming responses (SSE)
- Function calling for file edits (Website Builder)
- Demo mode when no key is set

## Brand

The product is called **Substance** (Wren = the agent, the house = the workspace).

- Bundle identifier: `com.MiniMax.mavis-lab`
- Window title: "Substance"
- Accent color: violet (`#a78bfa` → `#6d28d9`)
- Type: Inter (sans), JetBrains Mono (mono)

## If you want to customize

- **Colors** — `tailwind.config.js` → `theme.extend.colors.brand`
- **Window size** — `src-tauri/tauri.conf.json` → `app.windows[0]`
- **AI prompts** — `src/lib/prompts.ts`
- **Demo responses** — `src/lib/ai-client.ts` → `demoSamples`

## License

Internal.
