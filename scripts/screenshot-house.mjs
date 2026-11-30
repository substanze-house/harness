import { chromium } from "playwright";
import * as fs from "fs";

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

const seedHouse = (house) => {
  const html = `<!doctype html><html lang="en"></html>`;
  return {
    state: {
      house,
      agent: { name: "Wren", role: "AI studio partner" },
    },
    version: 0,
  };
};

const minimaxHouse = {
  house: {
    name: "Substance",
    shortName: "minimax",
    tagline: "An AI workspace for focused work.",
    icon: "▲",
  },
  brand: {
    primary: "217 100% 58%",
    mint: "160 64% 51%",
    bg: "222 33% 3%",
    bg2: "222 33% 5%",
    panel: "220 33% 7%",
    text: "222 28% 94%",
    muted: "222 11% 60%",
    dim: "222 11% 45%",
    line: "220 35% 28%",
  },
  fonts: { display: "Anybody", body: "Instrument Sans", mono: "Spline Sans Mono", googleFontsUrl: "" },
  copy: {
    welcomeTitle: "A studio that",
    welcomeHighlight: "ships sites from a brief.",
    welcomeSubtitle: "Production-grade websites from a single brief — plus images, video, audio and code, in one focused desktop app.",
    labStatusLabel: "lab.status",
  },
};

const substanzeHouse = {
  house: {
    name: "SubstanzeHouse · lab",
    shortName: "SubstanzeHouse",
    tagline: "AI privada en tu infraestructura.",
    icon: "◐",
  },
  brand: minimaxHouse.brand,
  fonts: minimaxHouse.fonts,
  copy: {
    welcomeTitle: "Cerebro que conoce",
    welcomeHighlight: "tu negocio.",
    welcomeSubtitle: "IA privada en tu red. Diseño e implantación con precio y plazo cerrados.",
    labStatusLabel: "lab.status",
  },
};

const midnightHouse = {
  house: {
    name: "midnight house",
    shortName: "midnight",
    tagline: "A studio that thinks in the dark.",
    icon: "☾",
  },
  brand: {
    primary: "280 90% 65%",
    mint: "180 70% 55%",
    bg: "240 25% 4%",
    bg2: "240 25% 7%",
    panel: "240 22% 10%",
    text: "0 0% 96%",
    muted: "240 8% 60%",
    dim: "240 8% 42%",
    line: "240 30% 25%",
  },
  fonts: { display: "Fraunces", body: "Inter", mono: "JetBrains Mono", googleFontsUrl: "" },
  copy: {
    welcomeTitle: "Built in the",
    welcomeHighlight: "silence of 2am.",
    welcomeSubtitle: "For people who do their best work when nobody's watching.",
    labStatusLabel: "midnight.lab",
  },
};

const setHouse = (h) => {
  return `localStorage.setItem('mavis-house', ${JSON.stringify(JSON.stringify({state:{house:h,agent:{name:"Wren",role:"AI studio partner"}},version:0}))})`;
};

const init = (h) => `
  ${setHouse(h)}
  localStorage.setItem('mavis-projects', JSON.stringify({state:{projects:[],activeId:null},version:0}));
  localStorage.setItem('mavis-settings', JSON.stringify({state:{theme:'dark'},version:0}));
`;

const capture = async (url, name) => {
  await page.goto("http://localhost:4173" + url);
  await page.waitForTimeout(2500);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(2000);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log("✓", name);
};

// 1. Substance (default)
await page.goto("http://localhost:4173");
await page.evaluate(init(minimaxHouse));
await capture("/", "17-minimax-house");

// 2. House editor
await page.goto("http://localhost:4173/settings");
await page.waitForTimeout(2500);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(1000);
await page.click('button[role="tab"]:has-text("House")');
await page.waitForTimeout(1500);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(1000);
await page.screenshot({ path: `${OUT}/18-house-editor.png` });
console.log("✓ 18-house-editor");

// 3. Apply SubstanzeHouse house
await page.evaluate(init(substanzeHouse));
await capture("/", "19-SubstanzeHouse-house");

// 4. Apply midnight house
await page.evaluate(init(midnightHouse));
await capture("/", "20-midnight-house");

await browser.close();
