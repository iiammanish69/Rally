// Reproducible documentation screenshots. Only a fresh, loopback-only device
// database is used. No existing browser profiles, real users or network data.
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const origin = "http://127.0.0.1:5178";
const out = new URL("../docs/screenshots/", import.meta.url);
const server = spawn(process.execPath, ["node_modules/vite/bin/vite.js",
  "--host", "127.0.0.1", "--port", "5178", "--strictPort"], {
  cwd: new URL("..", import.meta.url),
  env: { ...process.env, VITE_SUPABASE_URL: "", VITE_SUPABASE_PUBLISHABLE_KEY: "", VITE_APP_ORIGIN: "" },
  stdio: "inherit",
});
let browser;
try {
  for (let i = 0; i < 60; i++) {
    if (server.exitCode !== null) throw Error("Demo server stopped");
    if (await fetch(origin).then(r => r.ok).catch(() => false)) break;
    if (i === 59) throw Error("Demo server did not start");
    await new Promise(r => setTimeout(r, 500));
  }
  await mkdir(out, { recursive: true });
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ["--no-sandbox"],
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 960 },
    deviceScaleFactor: 1,
    reducedMotion: "reduce",
    serviceWorkers: "block",
    timezoneId: "Asia/Kolkata",
  });
  await context.route("**/*", route => {
    if (route.request().url().startsWith(origin + "/")) return route.continue();
    return route.abort();
  });
  const page = await context.newPage();
  page.on("pageerror", error => console.error("Browser:", error.message));
  await page.goto(origin);
  await page.getByRole("heading", { name: "Dashboard" }).waitFor({ timeout: 60_000 });
  await page.getByText("This device only", { exact: true }).first().waitFor();
  // Seed real local database operations rather than mock component props.
  await page.evaluate(async () => {
    const { local } = await import("/src/local.ts");
    const [club] = await local("clubs", null, {});
    const call = (op, p) => local(op, club.id, p);
    const uuid = () => crypto.randomUUID();
    await call("settings", { name: "RALLY Demo Club", timezone: "Asia/Kolkata", public: false });
    const teams = [];
    for (const [name, color, initials, roster] of [
      ["North Court", "#3761a3", "NC", ["Alex Demo", "Sam Demo"]],
      ["Baseline Club", "#ba5c35", "BC", ["Casey Demo", "Taylor Demo"]],
      ["Lime Aces", "#829e25", "LA", ["Jordan Demo", "Morgan Demo"]],
    ]) {
      const members = [];
      for (const name of roster) {
        const id = uuid();
        await call("player", { id, name });
        members.push(id);
      }
      const id = uuid();
      await call("team", { id, name, color, initials, members });
      teams.push({ id, members });
    }
    const games = [[0, 1, 21, 17], [1, 2, 19, 21],
      [0, 2, 21, 14], [1, 0, 21, 19], [2, 1, 22, 20],
      [0, 2, 21, 16], [1, 2, 17, 21], [0, 1, 21, 12]];
    for (let i = 0; i < games.length; i++) {
      const [a, b, x, y] = games[i];
      await call("save", { id: uuid(), mutation: uuid(), a: teams[a].id,
        b: teams[b].id, pa: [teams[a].members[0]], pb: [teams[b].members[0]],
        format: "Singles", standard: true, best: false, games: [[x, y]],
        played: new Date(Date.now() - (games.length-i)*10*60000).toISOString(),
        court: "Demo Court" });
    }
  });
  await page.reload();
  await page.getByRole("heading", { name: "Dashboard" }).waitFor({ timeout: 60_000 });
  await page.getByText("RALLY Demo Club", { exact: true }).first().waitFor();
  const dateRange = page.getByRole("combobox", { name: "Date range" });
  await dateRange.selectOption("All time");
  await page.evaluate(() => document.fonts.ready);
  await page.getByText("North Court", { exact: true }).first().waitFor();
  await page.screenshot({ path: new URL("dashboard.png", out).pathname, fullPage: true, animations: "disabled" });

  await page.getByRole("link", { name: "Rankings", exact: true }).first().click();
  await page.getByRole("heading", { name: "Rankings" }).waitFor();
  await page.getByText("North Court", { exact: true }).first().waitFor();
  await page.screenshot({ path: new URL("rankings.png", out).pathname, fullPage: true, animations: "disabled" });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(origin + "/#/record");
  await page.getByRole("heading", { name: "Record match", exact: false }).waitFor({ timeout: 60_000 });
  await page.locator("label").filter({ hasText: /^Team A/ }).locator("select").selectOption({ label: "North Court" });
  await page.locator("label").filter({ hasText: /^Team B/ }).locator("select").selectOption({ label: "Lime Aces" });
  const participants = page.locator("summary").filter({ hasText: "Participants" });
  await participants.nth(0).click();
  await page.getByRole("button", { name: "Alex Demo", exact: true }).click();
  await participants.nth(0).click();
  await participants.nth(1).click();
  await page.getByRole("button", { name: "Jordan Demo", exact: true }).click();
  await participants.nth(1).click();
  await page.getByLabel("Format", { exact: true }).selectOption("Singles");
  await page.getByLabel("Standard 21").check();
  await page.getByLabel("Game 1 team A").fill("21");
  await page.getByLabel("Game 1 team B").fill("18");
  await page.getByText("North Court won by 3 points").waitFor();
  const save = page.getByRole("button", { name: "Save match", exact: true });
  assert(await save.isEnabled(), "Valid score must be saveable");
  const noOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  assert(noOverflow, "Phone layout must fit the viewport");
  await page.screenshot({ path: new URL("mobile-record.png", out).pathname, fullPage: true, animations: "disabled" });
  await save.click();
  await page.getByRole("heading", { name: "Match saved" }).waitFor();
  await page.reload();
  await page.getByRole("heading", { name: "Record match" }).waitFor();
  const persisted = await page.evaluate(async () => {
    const { local } = await import("/src/local.ts");
    const [club] = await local("clubs", null, {});
    return (await local("read", club.id, {})).matches.length;
  });
  assert.equal(persisted, 9, "Saved result must survive reload");
  console.log("Saved three screenshots and verified a match save and reload.");

} finally {
  await browser?.close();
  server.kill();
}
