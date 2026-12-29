// Focused debug: inspect what the walk screen actually renders (online + offline).
import { chromium } from "playwright-core";

const BASE = process.env.E2E_BASE_URL || "http://127.0.0.1:4173";
const TRAIL = "old-ahmedabad-heritage-walk";

const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({ viewport: { width: 412, height: 900 } });
const page = await context.newPage();

const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push("PAGEERROR: " + String(e)));

async function inspect(label) {
  console.log(`\n===== ${label} =====`);
  const walkScreen = await page.locator(".walk-screen").count();
  console.log(".walk-screen count:", walkScreen);
  const stopNum = await page.locator(".walk-stop-num").count();
  console.log(".walk-stop-num count:", stopNum);
  const mainHtml = await page.locator(".walk-main").first().innerHTML().catch(() => "(no .walk-main)");
  console.log(".walk-main HTML (first 600 chars):\n", mainHtml.slice(0, 600));
  const bodyText = await page.locator("body").innerText().catch(() => "");
  console.log("BODY TEXT (first 300):\n", bodyText.slice(0, 300));
}

try {
  // ONLINE: load walk screen directly (fetches manifest from API).
  await page.goto(`${BASE}/trails/${TRAIL}/walk`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1500);
  await inspect("ONLINE walk screen");
  await page.screenshot({ path: "tests/e2e/walk-online.png", fullPage: false });

  // Check IndexedDB download state.
  const idbInfo = await page.evaluate(() => {
    return new Promise((resolve) => {
      const req = indexedDB.open("aheritage");
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction("downloads", "readonly");
        const store = tx.objectStore("downloads");
        const getAll = store.getAll();
        getAll.onsuccess = () => {
          resolve({
            downloads: getAll.result.map((d) => ({
              trailSlug: d.trailSlug, version: d.version, status: d.status,
              assetCount: d.assetCount, totalBytes: d.totalBytes,
              stops: d.manifest?.stops?.length ?? null,
            })),
          });
        };
        getAll.onerror = () => resolve({ error: "getAll failed" });
      };
      req.onerror = () => resolve({ error: "open failed" });
    });
  });
  console.log("\nIndexedDB 'downloads' store:", JSON.stringify(idbInfo, null, 2));

  // OFFLINE: reload walk screen.
  await context.setOffline(true);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);
  await inspect("OFFLINE walk screen (after reload)");
  await page.screenshot({ path: "tests/e2e/walk-offline.png", fullPage: false });

  console.log("\nConsole/page errors:", errors.length ? errors.slice(0, 8) : "none");
} catch (err) {
  console.log("Debug script threw:", err instanceof Error ? err.message : String(err));
} finally {
  await browser.close();
}