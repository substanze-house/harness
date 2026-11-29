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
  const seed = {
    state: {
      projects: [
        { id: "p1", name: "Aurora Studio", description: "Design studio landing", type: "agency", style: "modern", status: "demo", brief: "...", files: [{ path: "index.html", content: "" }], createdAt: now - 86400000*3, updatedAt: now - 3600000, deployments: [], tags: ["demo"] },
        { id: "p2", name: "Halcyon Coffee", description: "Roastery site", type: "ecommerce", style: "editorial", status: "live", brief: "...", files: [], createdAt: now - 86400000*10, updatedAt: now - 86400000*2, deployments: [{ id: "d1", url: "https://halcyon.mavis.lab", status: "live", createdAt: now - 86400000*2 }], tags: ["coffee"] },
        { id: "p3", name: "Northwind SaaS", description: "B2B analytics", type: "saas", style: "bold", status: "in-progress", brief: "...", files: [], createdAt: now - 86400000, updatedAt: now - 7200000, deployments: [], tags: ["saas"] },
        { id: "p4", name: "Vera — Personal", description: "Editorial writer", type: "personal", style: "editorial", status: "draft", brief: "...", files: [], createdAt: now - 3600000, updatedAt: now - 1800000, deployments: [], tags: ["personal"] },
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

await page.goto("http://localhost:4173/");
await page.waitForTimeout(2000);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(1000);

// Scroll down to show the bottom (cap-rows + log)
await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
await page.waitForTimeout(2500);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(500);
await page.screenshot({ path: "/workspace/mavis-desktop/screenshots/12-welcome-bottom.png" });
console.log("✓ 12-welcome-bottom");

// Also scroll to mid
await page.evaluate(() => window.scrollTo(0, 600));
await page.waitForTimeout(2500);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(500);
await page.screenshot({ path: "/workspace/mavis-desktop/screenshots/13-welcome-mid.png" });
console.log("✓ 13-welcome-mid");

await browser.close();
