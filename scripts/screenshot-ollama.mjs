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

// Mock Ollama being online by intercepting the health check
await page.route("**/api/version", async (route) => {
  await route.fulfill({ status: 200, body: JSON.stringify({ version: "0.5.7" }) });
});
await page.route("**/api/tags", async (route) => {
  await route.fulfill({ status: 200, body: JSON.stringify({
    models: [
      { name: "llama3.2:3b", size: 2_000_000_000, modified_at: "2026-07-20T10:00:00Z", digest: "sha256:abc", details: { parameter_size: "3.2B", quantization_level: "Q4_K_M" } },
      { name: "qwen2.5-coder:7b", size: 4_700_000_000, modified_at: "2026-07-22T10:00:00Z", digest: "sha256:def", details: { parameter_size: "7.6B", quantization_level: "Q4_K_M" } },
      { name: "deepseek-r1:8b", size: 4_900_000_000, modified_at: "2026-07-25T10:00:00Z", digest: "sha256:ghi", details: { parameter_size: "8.2B", quantization_level: "Q4_K_M" } },
    ]
  })});
});

await page.goto("http://localhost:4173/settings");
await page.waitForTimeout(2000);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(500);
await page.click('button[role="tab"]:has-text("API keys")');
await page.waitForTimeout(1500);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(500);
await page.evaluate(() => {
  const main = document.querySelector('.overflow-y-auto');
  if (main) main.scrollTo(0, main.scrollHeight);
});
await page.waitForTimeout(1500);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(500);
await page.screenshot({ path: "/workspace/mavis-desktop/screenshots/22-ollama-panel.png" });
console.log("✓ 22-ollama-panel");

await browser.close();
