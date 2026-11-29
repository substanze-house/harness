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
  localStorage.setItem("mavis-projects", JSON.stringify({ state: { projects: [], activeId: null }, version: 0 }));
  localStorage.setItem("mavis-settings", JSON.stringify({ state: { theme: "dark" }, version: 0 }));
});
await page.goto("http://localhost:4173/settings");
await page.waitForTimeout(2500);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(1000);
await page.click('button[role="tab"]:has-text("About")');
await page.waitForTimeout(1500);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(1000);
// Scroll to bottom of settings
await page.evaluate(() => {
  const main = document.querySelector('main') || document.querySelector('[class*="overflow-y-auto"]');
  if (main) main.scrollTo(0, main.scrollHeight);
});
await page.waitForTimeout(1500);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(1000);
await page.screenshot({ path: "/workspace/mavis-desktop/screenshots/21-about-credits.png" });
console.log("✓ 21-about-credits");

await browser.close();
