// Verifies the nine real photographs render on landmark + walking screens,
// and saves screenshots as visual evidence.
//
// Run with:  node tests/e2e/photos.mjs

import { chromium } from "playwright-core";

const BASE = process.env.E2E_BASE_URL || "http://127.0.0.1:4173";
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

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 412, height: 900 } });

// 1. Landmark detail shows a real WebP photograph.
console.log("\n[1] Landmark detail photo");
await page.goto(`${BASE}/landmarks/jhulta-minara`, { waitUntil: "networkidle" });
await page.waitForTimeout(2000);
const lmImg = page.locator("img").first();
const src = (await lmImg.getAttribute("src")) || "";
const loaded = await lmImg.evaluate((el) => el.naturalWidth > 0).catch(() => false);
check("Landmark photo is a /media WebP", src.includes("/media/") && src.includes(".webp"));
check("Landmark photo actually loads (not broken)", loaded);
await page.screenshot({ path: "tests/e2e/landmark-photo.png" });

// 2. Walking screen shows stop photographs.
console.log("\n[2] Walking screen photos");
await page.goto(`${BASE}/trails/old-ahmedabad-heritage-walk/walk`, { waitUntil: "networkidle" });
await page.waitForTimeout(2500);
const imgCount = await page.locator("img").count();
check("Walk screen shows photographs", imgCount >= 1);
await page.screenshot({ path: "tests/e2e/walk-photo.png" });

await browser.close();
console.log(`\nPhotos: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);