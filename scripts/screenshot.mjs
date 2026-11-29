import { chromium } from "playwright";
import * as fs from "fs";
import * as path from "path";

const OUT = "/workspace/mavis-desktop/screenshots";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  headless: true,
  executablePath: "/root/.cache/ms-playwright/chromium-1223/chrome-linux/chrome",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 2,
});
const page = await context.newPage();

await page.goto("http://localhost:4173");
await page.evaluate(() => {
  const now = Date.now();
  const seed = {
    state: {
      projects: [
        {
          id: "p1",
          name: "Aurora Studio",
          description: "Design studio landing — modern, minimal, with a soft gradient hero.",
          type: "agency", style: "modern", status: "demo",
          brief: "A design studio website with a bold hero, services grid, selected work, and a contact CTA.",
          files: [
            { path: "index.html", language: "html", content: `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Aurora Studio</title><link rel="stylesheet" href="./styles.css"></head>
<body><main class="hero"><span class="eyebrow">Independent design studio · 2026</span><h1>Design that<br/><em>moves.</em></h1><p>We craft brands, websites, and digital products for teams who care about the details.</p><a class="cta" href="#work">See selected work →</a></main></body>
</html>` },
            { path: "styles.css", language: "css", content: `:root { --bg: #0a0a0f; --fg: #f5f5f7; --accent: #a78bfa; --muted: #6b6b76; }
* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: 'Inter', system-ui, sans-serif; background: var(--bg); color: var(--fg); min-height: 100vh; display: grid; place-items: center; padding: 2rem; }
.hero { max-width: 56rem; }
.eyebrow { display: inline-block; font-size: .8rem; letter-spacing: .12em; text-transform: uppercase; color: var(--muted); margin-bottom: 2rem; }
h1 { font-size: clamp(3rem, 8vw, 7rem); font-weight: 800; letter-spacing: -.03em; line-height: .95; background: linear-gradient(180deg, #fff 0%, #a78bfa 100%); -webkit-background-clip: text; background-clip: text; color: transparent; }
h1 em { font-style: italic; font-weight: 400; }
p { color: var(--muted); max-width: 32rem; margin-top: 1.5rem; font-size: 1.05rem; }
.cta { display: inline-block; margin-top: 2.5rem; padding: .9rem 1.5rem; border: 1px solid var(--accent); border-radius: 999px; color: var(--fg); text-decoration: none; }
` },
          ],
          createdAt: now - 86400000 * 3, updatedAt: now - 3600000, deployments: [],
          tags: ["demo", "studio"], starred: true,
        },
        {
          id: "p2", name: "Halcyon Coffee", description: "Single-page site for a small specialty roaster.",
          type: "ecommerce", style: "editorial", status: "live", brief: "Roastery site with origin story, three coffees, and a contact strip.",
          files: [{ path: "index.html", language: "html", content: "<!-- index -->" }],
          createdAt: now - 86400000 * 10, updatedAt: now - 86400000 * 2,
          deployments: [{ id: "d1", url: "https://halcyon-coffee.mavis.lab/preview", status: "live", createdAt: now - 86400000 * 2 }],
          tags: ["coffee", "live"],
        },
        {
          id: "p3", name: "Northwind SaaS", description: "Marketing site for a B2B analytics product.",
          type: "saas", style: "bold", status: "in-progress", brief: "B2B SaaS site — hero, features, pricing, social proof, CTA.",
          files: [{ path: "index.html", language: "html", content: "<!-- index -->" }],
          createdAt: now - 86400000, updatedAt: now - 7200000, deployments: [], tags: ["saas"],
        },
        {
          id: "p4", name: "Vera — Personal", description: "Editorial personal site for a writer.",
          type: "personal", style: "editorial", status: "draft", brief: "Personal site, long-form essays, books, contact.",
          files: [{ path: "index.html", language: "html", content: "<!-- index -->" }],
          createdAt: now - 3600000, updatedAt: now - 1800000, deployments: [], tags: ["personal"],
        },
      ],
      activeId: "p1",
    },
    version: 0,
  };
  localStorage.setItem("mavis-projects", JSON.stringify(seed));
  localStorage.setItem("mavis-settings", JSON.stringify({
    state: {
      apiKeys: { MiniMax: "mnm-demo" },
      theme: "dark", defaultModel: "MiniMax/M3",
      autoSave: true, sendOnEnter: true, showTimestamps: true, streamingEnabled: true,
    },
    version: 0,
  }));
});

const shot = async (url, name, action) => {
  await page.goto("http://localhost:4173" + url);
  await page.waitForTimeout(1500);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  if (action) {
    await action();
    await page.waitForTimeout(1500);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(500);
  }
  await page.screenshot({ path: path.join(OUT, name + ".png"), fullPage: false });
  console.log("✓", name);
};

await shot("/", "01-welcome");
await shot("/websites", "02-websites");
await shot("/websites/p1", "03-project-code");
await shot("/websites/p1", "04-project-preview", async () => {
  await page.click('button[role="tab"]:has-text("Preview")');
});
await shot("/websites/p1", "05-project-deploy", async () => {
  await page.click('button[role="tab"]:has-text("Deploy")');
});
// Simulate a successful deploy for the deploy screenshot
await page.evaluate(() => {
  const stored = JSON.parse(localStorage.getItem("mavis-projects") ?? "{}");
  const p = stored.state?.projects?.find((x) => x.id === "p1");
  if (p) {
    p.deployments = [
      { id: "d1", url: "https://aurora-studio.mavis.lab/preview", status: "live", createdAt: Date.now() - 3600000 },
      { id: "d2", url: "", status: "building", createdAt: Date.now() },
    ];
    p.status = "live";
    localStorage.setItem("mavis-projects", JSON.stringify(stored));
  }
});
await page.reload();
await page.waitForTimeout(800);
await page.click('button[role="tab"]:has-text("Deploy")');
await page.waitForTimeout(800);
await page.screenshot({ path: path.join(OUT, "05b-project-deployed.png"), fullPage: false });
console.log("✓ 05b-project-deployed");

await shot("/chat", "06-chat");
await shot("/images", "07-images");
await shot("/videos", "08-videos");
await shot("/audio", "09-audio");
await shot("/files", "10-files");
await shot("/settings", "11-settings");

await browser.close();
console.log("done.");
