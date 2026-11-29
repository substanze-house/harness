# Install — Windows

## TL;DR (3 commands)

```powershell
cd C:\dev\minimax-house\mavis-desktop
node scripts/setup.mjs
pnpm tauri:dev
```

`setup.mjs` does the boring parts for you (validates pnpm workspace yaml, fixes `.npmrc`, downgrades pnpm if needed, runs install).

## What you need installed first

- **Node 18+** — `node -v` to check. Install: https://nodejs.org
- **Rust** (stable) — `rustc --version` to check. Install: https://rustup.rs
- **Microsoft Visual Studio Build Tools** with "Desktop development with C++" — Tauri needs the MSVC compiler
- **WebView2 runtime** (preinstalled on Windows 10/11 in most cases)

## Common errors and fixes

### "ERR_PNPM_IGNORED_BUILDS" on `pnpm install`

pnpm 10+ blocks build scripts by default. Two fixes:

**Fix A (recommended):** run the setup script — `node scripts/setup.mjs` does this for you.

**Fix B (manual):** make sure `.npmrc` contains `only-built-dependencies[]=esbuild` and `package.json` has:
```json
"pnpm": { "onlyBuiltDependencies": ["esbuild"] }
```

**Fix C (nuclear):** downgrade pnpm — `npm install -g pnpm@9` then `pnpm install`.

### "error: linker `link.exe` not found"

Visual Studio Build Tools not installed, or the C++ workload wasn't selected. Re-run the VS installer and pick "Desktop development with C++".

### "WebView2 loader not found"

WebView2 is missing. Download from Microsoft: https://developer.microsoft.com/microsoft-edge/webview2/

### Tauri window opens but is blank / white

The Vite dev server didn't start in time. Look at the terminal — it should say "App listening on http://localhost:1420" right before the window opens. If not, run `pnpm dev` in another terminal to start the Vite server first, then `pnpm tauri:dev`.

## Manual full setup (if you want to do it step by step)

```powershell
cd C:\dev\minimax-house\mavis-desktop

# 1. Make sure pnpm is on v9 (v10/11 have known issues with esbuild)
npm install -g pnpm@9

# 2. Create .npmrc so esbuild can run its install script
"only-built-dependencies[]=esbuild" | Out-File -Encoding utf8 .npmrc

# 3. pnpm-workspace.yaml must have a packages field
#    (it's already fixed in the latest zip, but in case:)
@"
packages:
  - "."
"@ | Out-File -Encoding utf8 pnpm-workspace.yaml

# 4. Install dependencies
pnpm install

# 5. Run the app
pnpm tauri:dev
```

## If nothing works

1. Delete `node_modules`, `pnpm-lock.yaml`
2. `pnpm install`
3. If still failing, run `node scripts/setup.mjs` which diagnoses and fixes most issues
4. If still failing, copy the error from the terminal and share it
