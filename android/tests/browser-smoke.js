// Run against the generated static build with a clean browser profile. No club credentials.
import { chromium } from "playwright-core";
import { preview } from "vite";
import { strict as assert } from "node:assert";

const origin = "http://127.0.0.1:4186";
const server = await preview({ preview: { host: "127.0.0.1", port: 4186, strictPort: true } });
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true,
    hasTouch: true, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  const dashboard = page.getByRole("heading", { name: "Dashboard" });
  await page.goto(origin);
  await dashboard.waitFor({timeout: 60000});
  await page.getByText("This device only", { exact: true }).first().waitFor();
  // Loopback is a secure context but the deployed app only auto-registers on HTTPS.
  await page.evaluate(async () => {
    await navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" });
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  const cached = await page.evaluate(async () => {
    const key = (await caches.keys()).find(k => k.startsWith("rally-"));
    return (await (await caches.open(key)).keys()).map(r => new URL(r.url).pathname);
  });
  assert(cached.includes("/") && cached.includes("/offline.html"));
  assert(cached.every(path => !path.includes("assetlinks") && !path.includes("/api/")));
  await ctx.setOffline(true);
  await page.reload({waitUntil: "domcontentloaded"});
  await dashboard.waitFor({timeout: 60000});
  await page.getByRole("link", { name: "Rankings", exact: true }).last().click();
  await page.getByRole("heading", { name: "Rankings" }).waitFor();
  await page.goBack();
  await dashboard.waitFor();
  for (const [width,height] of [[390,844],[844,390],[768,1024],[1280,800]]) {
    await page.setViewportSize({width,height});
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      "Dashboard overflow at " + width);
  }
  await page.evaluate(async () => {
    const key = (await caches.keys()).find(k => k.startsWith("rally-"));
    await (await caches.open(key)).delete("/");
  });
  await page.reload({waitUntil: "domcontentloaded"});
  await page.getByRole("heading",{name:"Connection lost"}).waitFor();
  await ctx.setOffline(false);
  await dashboard.waitFor({timeout: 60000});
  console.log("Verified cached startup, offline navigation and back, screen sizes, offline fallback and reconnect.");
} finally {
  await browser?.close();
  await server.close();
}
