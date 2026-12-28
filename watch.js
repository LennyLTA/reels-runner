import fs from "node:fs";
import { chromium } from "playwright";

const args = process.argv.slice(2);
function getArg(name, fallback) {
  const idx = args.indexOf(name);
  return idx !== -1 && args[idx + 1] ? args[idx + 1] : fallback;
}

const minutes = Number(getArg("--minutes", "270"));
const shard = getArg("--shard", "1");
const shortcode = getArg("--shortcode", process.env.SHORTCODE || "");

const PROXY_SOURCES = [
  "https://raw.githubusercontent.com/monosans/proxy-list/main/proxies/http.txt",
  "https://raw.githubusercontent.com/TheSpeedX/PROXY-List/master/http.txt",
];

const USER_AGENTS = [
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1",
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
];

async function fetchProxies() {
  const set = new Set();
  for (const src of PROXY_SOURCES) {
    try {
      const res = await fetch(src, { signal: AbortSignal.timeout(10000) });
      if (!res.ok) continue;
      const body = await res.text();
      for (const line of body.split("\n")) {
        const p = line.trim();
        if (/^\d+\.\d+\.\d+\.\d+:\d+$/.test(p)) set.add(`http://${p}`);
      }
    } catch {
      // Quelle überspringen
    }
  }
  return [...set];
}

async function run() {
  if (!shortcode) {
    throw new Error("Kein Shortcode übergeben (--shortcode oder SHORTCODE).");
  }

  const deadline = Date.now() + minutes * 60 * 1000;
  let sent = 0;
  let failed = 0;

  let proxies = await fetchProxies();
  console.log(`[Shard ${shard}] Proxies geladen: ${proxies.length}`);

  const targetUrl = `https://www.instagram.com/reel/${shortcode}/`;

  while (Date.now() < deadline) {
    if (proxies.length === 0) {
      proxies = await fetchProxies();
      if (proxies.length === 0) {
        await new Promise((r) => setTimeout(r, 15000));
        continue;
      }
    }

    const proxy = proxies[Math.floor(Math.random() * proxies.length)];
    const ua = USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];

    let browser;
    try {
      browser = await chromium.launch({
        headless: true,
        proxy: { server: proxy },
      });

      const context = await browser.newContext({
        userAgent: ua,
        viewport: { width: 390, height: 844 },
      });
      const page = await context.newPage();
      page.setDefaultTimeout(20000);

      await page.goto(targetUrl, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(6000 + Math.floor(Math.random() * 4000));
      await page.mouse.wheel(0, 300);
      await page.waitForTimeout(2000);

      sent += 1;
      await context.close();
    } catch {
      failed += 1;
      proxies = proxies.filter((p) => p !== proxy);
    } finally {
      if (browser) {
        await browser.close().catch(() => {});
      }
    }
  }

  console.log(`[Shard ${shard}] Fertig. sent=${sent}, failed=${failed}`);

  if (process.env.GITHUB_ENV) {
    fs.appendFileSync(
      process.env.GITHUB_ENV,
      `VIEWS_SENT=${sent}\nVIEWS_FAILED=${failed}\n`
    );
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
