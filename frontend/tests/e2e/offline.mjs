// End-to-end offline test for Amdavad Heritage Trails (Playwright + system Chrome).
//
// Verifies the core requirement: download a trail online, switch to airplane
// mode, and the trail still opens, navigates and shows photos/directions/audio.
//
// Run with:  node tests/e2e/offline.mjs
// Requires:  the Django backend on :8000 and `npm run preview` on :4173.

import { chromium } from "playwright-core";

const BASE = process.env.E2E_BASE_URL || "http://127.0.0.1:4173";
const TRAIL = process.env.E2E_TRAIL || "old-ahmedabad-heritage-walk";

let passed = 0;
let failed = 0;
function check(name, cond) {
  if (cond) {
    passed += 1;
    console.log(`  ✓ ${name}`);
  } else {
    failed += 1;
    console.log(`  ✗ ${name}`);
  }
}

// Polls the app's IndexedDB "downloads" store until the named trail has a
// record with status "complete". Returns true if found within the timeout.
async function pollDownloadComplete(page, trailSlug, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const complete = await page.evaluate((slug) => {
      return new Promise((resolve) => {
        const req = indexedDB.open("aheritage");
        req.onsuccess = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains("downloads")) {
            resolve(false);
            return;
          }
          const tx = db.transaction("downloads", "readonly");
          const getAll = tx.objectStore("downloads").getAll();
          getAll.onsuccess = () => {
            const rec = getAll.result.find((d) => d.trailSlug === slug);
            resolve(!!rec && rec.status === "complete");
          };
          getAll.onerror = () => resolve(false);
        };
        req.onerror = () => resolve(false);
      });
    }, trailSlug);
    if (complete) return true;
    await page.waitForTimeout(1000);
  }
  return false;
}

async function main() {
  console.log(`Amdavad Heritage Trails — E2E offline test (${BASE})`);
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({ viewport: { width: 412, height: 900 } });
  const page = await context.newPage();

  const errors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("pageerror", (err) => errors.push(String(err)));

  try {
    // ---- 1. Online: load the app and verify the visitor UI renders ----
    console.log("\n[1] Online load + visitor UI");
    await page.goto(BASE, { waitUntil: "networkidle" });
    await page.waitForSelector("text=Discover Ahmedabad", { timeout: 15000 });
    check("Homepage renders hero heading", await page.isVisible("text=Discover Ahmedabad"));
    check("Language switcher present", (await page.locator(".lang-switcher button").count()) >= 2);

    // ---- 2. Navigate to a trail and download it ----
    console.log("\n[2] Download trail for offline");
    await page.goto(`${BASE}/trails/${TRAIL}`, { waitUntil: "networkidle" });
    const downloadBtn = page.locator("button", { hasText: "Download for Offline" }).first();
    check("Download button visible", await downloadBtn.isVisible());
    await downloadBtn.click();
    // Wait for the download to ACTUALLY complete by polling the IndexedDB
    // downloads store until this trail's record has status "complete".
    // (Avoids the "Not downloaded" badge substring false-match.)
    const downloadComplete = await pollDownloadComplete(page, TRAIL, 120000);
    check("Trail downloaded successfully (IndexedDB record complete)", downloadComplete);

    // ---- 3. Airplane mode: reload and verify the app shell still loads ----
    console.log("\n[3] Airplane mode — reload app");
    await context.setOffline(true);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector("text=Discover Ahmedabad", { timeout: 20000 });
    check("App shell loads offline", await page.isVisible("text=Discover Ahmedabad"));

    // ---- 4. Open the downloaded trail's walking screen offline ----
    console.log("\n[4] Walk screen offline");
    await page.goto(`${BASE}/trails/${TRAIL}/walk`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".walk-screen", { timeout: 20000 });
    check("Walk screen renders offline", await page.isVisible(".walk-screen"));
    const stopLabel = await page.locator(".walk-stop-num").first().textContent();
    check("Current stop number shown", stopLabel != null && stopLabel.trim().length > 0);

    // ---- 5. Navigate forward and backward offline ----
    console.log("\n[5] Manual navigation offline");
    const nextBtn = page.locator(".walk-nav .nav-btn.primary");
    const prevBtn = page.locator(".walk-nav .nav-btn:not(.primary)");
    const before = await page.locator(".walk-stop-num").first().textContent();
    await nextBtn.click();
    await page.waitForTimeout(400);
    const after = await page.locator(".walk-stop-num").first().textContent();
    check("Next Stop advances", after !== before);
    await prevBtn.click();
    await page.waitForTimeout(400);
    const back = await page.locator(".walk-stop-num").first().textContent();
    check("Previous Stop goes back", back === before);

    // ---- 6. Directions + next photograph shown offline ----
    console.log("\n[6] Directions + next photo offline");
    check("Next Stop directions section present", await page.isVisible("text=Next Stop"));
    check("Next-stop photograph present offline", (await page.locator(".next-photo img").count()) >= 1);

    // ---- 7. Audio player present offline ----
    console.log("\n[7] Audio narration offline");
    check("Audio player present", (await page.locator(".audio-player").count()) >= 1);
    const audioSrc = await page.locator(".audio-player audio").first().getAttribute("src");
    check("Narration audio has a source (blob/local)", audioSrc != null && audioSrc.length > 0);

    // ---- 8. Resume: position restored after offline reload ----
    console.log("\n[8] Resume position offline");
    // Move to a known stop (stop 3), then reload offline and verify it restores.
    await nextBtn.click();
    await page.waitForTimeout(300);
    await nextBtn.click();
    await page.waitForTimeout(300);
    const stopBefore = await page.locator(".walk-stop-num").first().textContent();
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector(".walk-screen", { timeout: 20000 });
    const stopAfter = await page.locator(".walk-stop-num").first().textContent();
    check("Progress restored after offline reload", stopBefore === stopAfter);

    // ---- 9. Gujarati language toggle offline ----
    console.log("\n[9] Bilingual UI offline");
    await page.goto(BASE, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".lang-switcher", { timeout: 15000 });
    await page.locator(".lang-switcher button", { hasText: "ગુ" }).first().click();
    await page.waitForTimeout(300);
    const guHeading = await page.locator("text=અમદાવાદની ધરોહરને જાણો").count();
    check("Gujarati heading renders offline", guHeading >= 1);

    // ---- Console errors ----
    console.log("\n[10] Console health");
    // In airplane mode, network-level failures are EXPECTED (the app is designed
    // to fall back to Cache Storage / IndexedDB). Only flag genuinely unexpected
    // errors: JS exceptions, React errors, etc. — anything that is not a plain
    // network/resource failure.
    const isExpectedOffline = (e) =>
      /net::ERR_/.test(e) || // ERR_INTERNET_DISCONNECTED, ERR_FAILED, etc.
      /Failed to load resource/.test(e) ||
      /favicon/i.test(e) ||
      /\b404\b/.test(e);
    const realErrors = errors.filter((e) => !isExpectedOffline(e));
    check("No unexpected console errors", realErrors.length === 0);
    if (realErrors.length) console.log("    errors:", realErrors.slice(0, 8));
  } catch (err) {
    failed += 1;
    console.log(`  ✗ Test run threw: ${err instanceof Error ? err.message : String(err)}`);
  } finally {
    await browser.close();
  }

  console.log(`\nResult: ${passed} passed, ${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
}

main();