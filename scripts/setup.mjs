#!/usr/bin/env node
/**
 * One-shot setup for Windows + pnpm 10/11+ compatibility.
 * Run with: node scripts/setup.mjs
 *
 * This script:
 *   1. Detects pnpm version
 *   2. Ensures pnpm-workspace.yaml is valid
 *   3. Ensures .npmrc allows esbuild builds
 *   4. Downgrades to pnpm 9 if needed (pnpm 11+ broke compat)
 *   5. Runs pnpm install
 */

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { execSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const log = (msg, ok = true) => {
  const icon = ok ? "✓" : "✗";
  const color = ok ? "\x1b[32m" : "\x1b[31m";
  console.log(`${color}${icon}\x1b[0m ${msg}`);
};

const step = (n, msg) => console.log(`\n\x1b[1m[${n}/5]\x1b[0m ${msg}`);

async function main() {
  console.log("\n\x1b[1m\x1b[36m  Substance — setup\x1b[0m\n");

  step(1, "Checking pnpm…");
  let pnpmVersion = "";
  try {
    pnpmVersion = execSync("pnpm --version", { encoding: "utf8" }).trim();
    log(`pnpm ${pnpmVersion} found`, true);
  } catch (e) {
    log("pnpm not found. Install it with: npm install -g pnpm@9", false);
    process.exit(1);
  }

  const major = parseInt(pnpmVersion.split(".")[0], 10);
  if (major >= 10) {
    log(`pnpm ${major} has known build-script issues — downgrading to pnpm 9`, false);
    try {
      execSync("npm install -g pnpm@9", { stdio: "inherit" });
      pnpmVersion = execSync("pnpm --version", { encoding: "utf8" }).trim();
      log(`downgraded to pnpm ${pnpmVersion}`, true);
    } catch (e) {
      log("downgrade failed. Run manually: npm install -g pnpm@9", false);
      process.exit(1);
    }
  }

  step(2, "Validating pnpm-workspace.yaml…");
  const wsPath = join(root, "pnpm-workspace.yaml");
  if (!existsSync(wsPath) || readFileSync(wsPath, "utf8").includes("set this to true")) {
    writeFileSync(wsPath, 'packages:\n  - "."\n');
    log("wrote valid pnpm-workspace.yaml", true);
  } else {
    log("pnpm-workspace.yaml is valid", true);
  }

  step(3, "Validating .npmrc…");
  const npmrcPath = join(root, ".npmrc");
  if (!existsSync(npmrcPath) || !readFileSync(npmrcPath, "utf8").includes("esbuild")) {
    writeFileSync(npmrcPath, "only-built-dependencies[]=esbuild\n");
    log("wrote .npmrc allowing esbuild builds", true);
  } else {
    log(".npmrc is valid", true);
  }

  step(4, "Validating package.json…");
  const pkgPath = join(root, "package.json");
  const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
  if (!pkg.pnpm || !pkg.pnpm.onlyBuiltDependencies?.includes("esbuild")) {
    pkg.pnpm = { onlyBuiltDependencies: ["esbuild"] };
    writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n");
    log("added pnpm.onlyBuiltDependencies to package.json", true);
  } else {
    log("package.json has pnpm.onlyBuiltDependencies", true);
  }

  step(5, "Running pnpm install…");
  const r = spawnSync("pnpm", ["install"], { stdio: "inherit", cwd: root });
  if (r.status !== 0) {
    log("pnpm install failed", false);
    process.exit(1);
  }
  log("pnpm install done", true);

  console.log("\n\x1b[1m\x1b[32m  ✓ setup complete\x1b[0m\n");
  console.log("  Next:  pnpm tauri:dev\n");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
