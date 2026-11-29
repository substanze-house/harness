import { chromium } from "playwright";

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
  // empty projects to land on welcome list
  localStorage.setItem("mavis-projects", JSON.stringify({ state: { projects: [], activeId: null }, version: 0 }));
  localStorage.setItem("mavis-settings", JSON.stringify({
    state: { apiKeys: { MiniMax: "mnm-demo" }, theme: "dark", defaultModel: "MiniMax/M3" },
    version: 0,
  }));
});

// Open the welcome view
await page.goto("http://localhost:4173/");
await page.waitForTimeout(1500);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(500);

// Click "Start a website" — opens wizard (creates project + navigates)
// Actually it goes directly to project. Let me just open the website builder page which should show "New project" CTA
await page.goto("http://localhost:4173/websites");
await page.waitForTimeout(1500);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(500);
await page.screenshot({ path: "/workspace/mavis-desktop/screenshots/16a-websites-empty.png" });
console.log("✓ 16a-websites-empty");

// Now click "New project" CTA on the empty state
await page.click('button:has-text("New project")');
await page.waitForTimeout(1000);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(500);
await page.screenshot({ path: "/workspace/mavis-desktop/screenshots/16-brief-wizard.png" });
console.log("✓ 16-brief-wizard");

await browser.close();
