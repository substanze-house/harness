import { chromium } from "playwright";

const browser = await chromium.launch({
  headless: true,
  executablePath: "/root/.cache/ms-playwright/chromium-1223/chrome-linux/chrome",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();

await page.goto("http://localhost:4173");
await page.waitForTimeout(3000);

const fonts = await page.evaluate(async () => {
  await document.fonts.ready;
  const loaded = [];
  for (const f of document.fonts.values()) {
    if (f.status === "loaded") loaded.push(`${f.family} ${f.weight} ${f.style}`);
  }
  const h1 = document.querySelector("h1");
  return {
    loaded,
    h1FontFamily: h1 ? getComputedStyle(h1).fontFamily : null,
  };
});

console.log(JSON.stringify(fonts, null, 2));
await browser.close();
