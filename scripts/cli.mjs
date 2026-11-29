#!/usr/bin/env node
// SUBSTANZE CLI — chat por terminal sobre el motor local (OpenAI-compatible).
// Estética inspirada en Hermes Agent: skins conmutables, banner sutil, ANSI truecolor.
//
// Uso:
//   node scripts/cli.mjs                      # REPL interactivo
//   node scripts/cli.mjs --prompt "hola"      # una pregunta y salir
//   node scripts/cli.mjs --model <id>         # elegir modelo
//   node scripts/cli.mjs --theme <tema>       # elegir skin (violet|gold|mint|ocean|ember|mono)
// Env: SUBSTANZE_ENGINE_URL · SUBSTANZE_CLI_MODEL · NO_COLOR

import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ENGINE_EXE = path.join(HERE, "..", "engine", "bin", "llama-server.exe");
const ENGINE_MODEL = path.join(HERE, "..", "engine", "models", "deepseek-r1-7b-q4km.gguf");

const arg = (flag, fallback) => {
  const eq = process.argv.find((a) => a.startsWith(flag + "="));
  if (eq) return eq.slice(flag.length + 1);
  const i = process.argv.indexOf(flag);
  if (i !== -1 && process.argv[i + 1] && !process.argv[i + 1].startsWith("-")) return process.argv[i + 1];
  return fallback;
};

// ---------------- Skins (paletas) ----------------
// Hermes Agent: 12 acentos en HSL(68% sat, 58% lum) + mono (estudiado con REA).
const hslHex = (h, s, l) => {
  s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const to = (n) => Math.round(f(n) * 255).toString(16).padStart(2, "0");
  return `#${to(0)}${to(8)}${to(4)}`;
};
const HUE_NAMES = {
  violet: 258, gold: 45, mint: 150, ocean: 200, ember: 25, rose: 340,
  sky: 210, lime: 90, cyan: 180, magenta: 300, coral: 12, sand: 35,
};
const buildPalette = (hue) => ({
  accent: hslHex(hue, 68, 58),
  soft: hslHex(hue, 68, 72),
  muted: "#8b8b9b",
  dim: "#55555f",
  ok: hslHex(150, 55, 52),
  warn: hslHex(38, 90, 55),
});
const PALETTES = Object.fromEntries(Object.entries(HUE_NAMES).map(([n, h]) => [n, buildPalette(h)]));
PALETTES.mono = { accent: "", soft: "", muted: "", dim: "", ok: "", warn: "" };

const CONFIG = path.join(os.homedir(), ".substanze-cli.json");
const loadPaletteName = () => {
  try { return JSON.parse(fs.readFileSync(CONFIG, "utf8")).palette; } catch { return null; }
};
const savePalette = (name) => {
  try { fs.mkdirSync(path.dirname(CONFIG), { recursive: true }); fs.writeFileSync(CONFIG, JSON.stringify({ palette: name })); } catch {}
};

let palette = PALETTES[arg("--theme", process.env.SUBSTANZE_CLI_THEME || loadPaletteName() || "violet")] ? arg("--theme", process.env.SUBSTANZE_CLI_THEME || loadPaletteName() || "violet") : "violet";
let model = arg("--model", process.env.SUBSTANZE_CLI_MODEL || "deepseek-r1");
const once = arg("--prompt", "");
const showReasoning = process.argv.includes("--reasoning");
const base = (process.env.SUBSTANZE_ENGINE_URL || "http://127.0.0.1:8090/v1").replace(/\/+$/, "");

// ---------------- Color ANSI ----------------
const useColor = () => !process.env.NO_COLOR && process.env.TERM !== "dumb" && process.stdout.isTTY;
const hexRgb = (hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
const c = (hex, s) => {
  if (!hex || !useColor()) return s;
  const [r, g, b] = hexRgb(hex);
  return `\x1b[38;2;${r};${g};${b}m${s}\x1b[0m`;
};
const cb = (hex, s) => {
  if (!hex || !useColor()) return s;
  const [r, g, b] = hexRgb(hex);
  return `\x1b[1;38;2;${r};${g};${b}m${s}\x1b[0m`;
};
const dim = (s) => (useColor() ? `\x1b[2m${s}\x1b[0m` : s);
const italic = (s) => (useColor() ? `\x1b[3m${s}\x1b[0m` : s);

const P = () => PALETTES[palette] ?? PALETTES.violet;

// ---------------- Banner ----------------
function banner() {
  const p = P();
  const width = Math.min(process.stdout.columns ? process.stdout.columns - 2 : 60, 60);
  console.log("");
  console.log("  " + cb(p.accent, "SUBSTANZE") + " " + cb(p.soft, "HOUSE"));
  console.log("  " + dim(italic("never lost context")));
  console.log("  " + dim("─".repeat(width)));
  console.log("");
}

// ---------------- Motor ----------------
async function health() {
  try {
    const r = await fetch(base.replace(/\/v1$/, "") + "/health", { signal: AbortSignal.timeout(3000) });
    return r.ok;
  } catch { return false; }
}

async function waitHealth(timeoutMs = 90000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await health()) return true;
    await new Promise((r) => setTimeout(r, 800));
  }
  return false;
}

/** Arranca el motor local (llama-server) si no responde. */
async function ensureEngine() {
  if (await health()) return true;
  if (!fs.existsSync(ENGINE_EXE) || !fs.existsSync(ENGINE_MODEL)) return false;
  process.stdout.write(dim("arrancando motor local…"));
  const child = spawn(
    ENGINE_EXE,
    ["-m", ENGINE_MODEL, "-c", "8192", "-ngl", "99", "--jinja", "--alias", "deepseek-r1", "--host", "127.0.0.1", "--port", "8090"],
    { cwd: path.dirname(ENGINE_EXE), stdio: "ignore", windowsHide: true, detached: true }
  );
  child.on("error", () => {});
  child.unref();
  const ok = await waitHealth();
  process.stdout.write("\n");
  return ok;
}

const history = [];
let system = "";

async function ask(text) {
  const p = P();
  history.push({ role: "user", content: text });
  const messages = [...(system ? [{ role: "system", content: system }] : []), ...history.slice(-20)];
  const res = await fetch(base + "/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model, messages, stream: true, temperature: 0.3, max_tokens: 2048 }),
  });
  if (!res.ok) {
    const b = await res.text().catch(() => "");
    throw new Error(`HTTP ${res.status}: ${b.slice(0, 300)}`);
  }
  let full = "";
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  process.stdout.write("\n");
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split("\n");
    buf = lines.pop() ?? "";
    for (const line of lines) {
      const s = line.trim();
      if (!s.startsWith("data:")) continue;
      const d = s.slice(5).trim();
      if (!d || d === "[DONE]") continue;
      try {
        const j = JSON.parse(d);
        const delta = j.choices?.[0]?.delta ?? {};
        if (showReasoning && delta.reasoning_content) process.stdout.write(dim(c(p.muted, delta.reasoning_content)));
        if (delta.content) { process.stdout.write(delta.content); full += delta.content; }
      } catch { /* trozo parcial */ }
    }
  }
  process.stdout.write("\n");
  history.push({ role: "assistant", content: full });
}

// ---------------- REPL ----------------
async function repl() {
  const p = P();
  const rl = readline.createInterface({ input, output });
  rl.setPrompt(c(p.accent, "› "));
  while (true) {
    const line = await rl.question(rl.getPrompt());
    const t = line.trim();
    if (!t) continue;
    if (t === "/quit" || t === "/exit") break;
    if (t === "/clear") { history.length = 0; system = ""; console.log(dim("historial y system prompt limpiados")); continue; }
    if (t === "/help") {
      console.log(dim("/model <id>   cambia el modelo\n/system <texto>  fija el system prompt\n/theme [tema]  cambia la skin (12 acentos + mono)\n/clear  limpia el historial\n/quit  salir"));
      continue;
    }
    if (t === "/theme") { console.log("temas: " + Object.keys(PALETTES).map((k) => (k === palette ? cb(P().accent, k) : k)).join(" · ")); continue; }
    if (t.startsWith("/theme ")) {
      const name = t.slice(7).trim();
      if (PALETTES[name]) { palette = name; savePalette(name); rl.setPrompt(c(P().accent, "› ")); console.log("tema -> " + name); }
      else console.log("temas disponibles: " + Object.keys(PALETTES).join(", "));
      continue;
    }
    if (t.startsWith("/model ")) { const m = t.slice(7).trim(); if (m) { model = m; console.log(dim("modelo -> " + m)); } continue; }
    if (t.startsWith("/system ")) { system = t.slice(8).trim(); console.log(dim("system prompt fijado")); continue; }
    try { await ask(t); } catch (e) { console.error(c(P().warn, "Error: ") + e.message); }
  }
  rl.close();
}

async function main() {
  if (!(await health()) && !(await ensureEngine())) {
    console.error(c(P().warn, `No hay motor local y no pude arrancarlo (${base.replace(/\/v1$/, "")}).`));
    process.exit(1);
  }
  if (once) { await ask(once); return; }
  banner();
  console.log(dim("Escribe para chatear. /help para ver los comandos."));
  await repl();
}

main().catch((e) => { console.error(e); process.exit(1); });
