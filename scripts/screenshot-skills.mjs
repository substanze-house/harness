import { chromium } from "playwright";
import * as fs from "fs";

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
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Aurora Studio — Design that moves</title>
  <meta name="description" content="Independent design studio crafting brands, websites, and digital products for teams who care about the details.">
  <meta property="og:title" content="Aurora Studio">
  <meta property="og:description" content="Independent design studio.">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="./styles.css">
</head>
<body>
  <main>
    <span class="eyebrow">Independent design studio · 2026</span>
    <h1>Design that<br><em>moves.</em></h1>
    <p>We craft brands, websites, and digital products for teams who care about the details.</p>
    <a class="cta" href="#work">See selected work →</a>
  </main>
  <script type="module" src="./main.js"></script>
</body>
</html>`;
  const css = `:root {
  --bg: #04060c;
  --fg: #f5f5f7;
  --accent: #2e7dff;
  --muted: #6b6b76;
}
* { box-sizing: border-box; margin: 0; padding: 0; }
body {
  font-family: 'Inter', system-ui, sans-serif;
  background: var(--bg);
  color: var(--fg);
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 2rem;
}
main { max-width: 56rem; }
.eyebrow {
  display: inline-block;
  font-size: .8rem;
  letter-spacing: .12em;
  text-transform: uppercase;
  color: var(--muted);
  margin-bottom: 2rem;
}
h1 {
  font-size: clamp(3rem, 8vw, 7rem);
  font-weight: 800;
  letter-spacing: -.03em;
  line-height: .95;
  background: linear-gradient(180deg, #fff 0%, #a78bfa 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  margin-bottom: 1.5rem;
}
h1 em { font-style: italic; font-weight: 400; }
p { color: var(--muted); max-width: 32rem; font-size: 1.05rem; margin-bottom: 2rem; }
.cta {
  display: inline-block;
  padding: .9rem 1.5rem;
  border: 1px solid var(--accent);
  border-radius: 999px;
  color: var(--fg);
  text-decoration: none;
  transition: all .25s ease;
}
.cta:hover { background: var(--accent); color: #0a0a0f; }
@media (max-width: 640px) {
  body { padding: 1.5rem; }
  h1 { font-size: clamp(2.5rem, 12vw, 4rem); }
}`;
  const seed = {
    state: {
      projects: [
        {
          id: "p1",
          name: "Aurora Studio",
          description: "Design studio landing — modern, minimal, with a soft gradient hero.",
          type: "agency", style: "modern", status: "demo",
          brief: "Independent design studio. Modern, considered, with a soft gradient hero.",
          files: [
            { path: "index.html", language: "html", content: html },
            { path: "styles.css", language: "css", content: css },
            { path: "main.js", language: "js", content: "console.log('aurora-studio ready');" },
          ],
          createdAt: now - 86400000*3, updatedAt: now - 3600000, deployments: [],
          tags: ["demo", "studio"], starred: true,
        },
      ],
      activeId: "p1",
    },
    version: 0,
  };
  localStorage.setItem("mavis-projects", JSON.stringify(seed));
  localStorage.setItem("mavis-settings", JSON.stringify({
    state: { apiKeys: { MiniMax: "mnm-demo" }, theme: "dark", defaultModel: "MiniMax/M3" },
    version: 0,
  }));
});

// 1. Skills tab on project detail
await page.goto("http://localhost:4173/websites/p1");
await page.waitForTimeout(2000);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(500);
await page.click('button[role="tab"]:has-text("Skills")');
await page.waitForTimeout(800);
// Click "Run impeccable"
await page.click('button:has-text("Run impeccable")');
await page.waitForTimeout(6000); // wait for all 7 skills
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(500);
await page.screenshot({ path: "/workspace/mavis-desktop/screenshots/14-project-skills.png" });
console.log("✓ 14-project-skills");

// 2. Welcome with skills section (scrolled)
await page.goto("http://localhost:4173/");
await page.waitForTimeout(2000);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(500);
const scrollable = await page.$("div.overflow-y-auto");
if (scrollable) {
  await scrollable.evaluate((el) => el.scrollTo(0, 1100));
  await page.waitForTimeout(1500);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  await page.screenshot({ path: "/workspace/mavis-desktop/screenshots/15-welcome-skills.png" });
  console.log("✓ 15-welcome-skills");
}

await browser.close();
