// Phase 8 — position-resume test: 10 application-restart trials.
//
// Each round: open a downloaded trail offline, move to a selected stop, then
// "close and reopen" (page reload — the PWA equivalent of an app restart) and
// verify the selected stop is restored. Reports all ten results.
//
// Note: a browser reload simulates an app restart; a physical-phone trial
// (force-close + relaunch) is a separate real-device check.
//
// Run with:  node tests/e2e/resume.mjs

import { chromium } from "playwright-core";

const BASE = process.env.E2E_BASE_URL || "http://127.0.0.1:4173";
const TRAIL = process.env.E2E_TRAIL || "old-ahmedabad-heritage-walk";
const ROUNDS = 10;

async function readStopNum(page) {
  const txt = await page.locator(".walk-stop-num").first().textContent();
  return parseInt((txt || "").trim(), 10);
}

// Poll IndexedDB until the trail's download record is "complete".
async function waitForDownload(page, slug) {
  const deadline = Date.now() + 120000;
  while (Date.now() < deadline) {
    const complete = await page.evaluate((s) => {
      return new Promise((resolve) => {
        const req = indexedDB.open("aheritage");
        req.onsuccess = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains("downloads")) {
            resolve(false);
            return;
          }
          const getAll = db.transaction("downloads", "readonly").objectStore("downloads").getAll();
          getAll.onsuccess = () => {
            const rec = getAll.result.find((d) => d.trailSlug === s);
            resolve(!!rec && rec.status === "complete");
          };
          getAll.onerror = () => resolve(false);
        };
        req.onerror = () => resolve(false);
      });
    }, slug);
    if (complete) return true;
    await page.waitForTimeout(1000);
  }
  return false;
}

const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({ viewport: { width: 412, height: 900 } });
const page = await context.newPage();

console.log(`Amdavad Heritage Trails — 10-round resume test (${BASE})\n`);

// Download the trail online, then switch to airplane mode.
await page.goto(`${BASE}/trails/${TRAIL}`, { waitUntil: "networkidle" });
await page.click('button:has-text("Download for Offline")');
const downloaded = await waitForDownload(page, TRAIL);
console.log(`Trail downloaded for offline: ${downloaded ? "yes" : "NO"}\n`);
await context.setOffline(true);

let passed = 0;
const results = [];
for (let round = 1; round <= ROUNDS; round++) {
  const target = round + 1; // selected stop: 2, 3, … 11 (avoids the final stop,
  // which legitimately shows the "Trail Completed" screen on restart)
  await page.goto(`${BASE}/trails/${TRAIL}/walk`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".walk-stop-num", { timeout: 20000 });
  await page.waitForTimeout(400);

  // Move to the selected stop with Next / Previous.
  let current = await readStopNum(page);
  let guard = 0;
  while (current !== target && guard < 20) {
    const sel = current < target ? ".walk-nav .nav-btn.primary" : ".walk-nav .nav-btn:not(.primary)";
    await page.click(sel);
    await page.waitForTimeout(250);
    current = await readStopNum(page);
    guard += 1;
  }

  // "Close and reopen" the app (reload) and check the stop is restored.
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector(".walk-stop-num", { timeout: 20000 });
  await page.waitForTimeout(400);
  const restored = await readStopNum(page);
  const ok = restored === target;
  if (ok) passed += 1;
  const line = `  Round ${String(round).padStart(2)}: selected stop ${String(target).padStart(2)} → restored ${String(restored).padStart(2)}  ${ok ? "PASS" : "FAIL"}`;
  results.push(line);
  console.log(line);
}

console.log(`\nResume test result: ${passed}/${ROUNDS} restarts restored the selected stop.`);
await browser.close();
process.exit(passed === ROUNDS ? 0 : 1);