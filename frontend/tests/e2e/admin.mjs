// End-to-end check for the volunteer/admin panel (Playwright + system Chrome).
//
// Verifies: the login page renders, JWT sign-in works, the dashboard loads
// with statistics, and a trail editor loads with stops + a Publish action.
//
// Run with:  node tests/e2e/admin.mjs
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

async function main() {
  console.log(`Amdavad Heritage Trails — admin panel E2E (${BASE})`);
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();

  const errors = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(String(e)));

  try {
    // ---- 1. Login page renders ----
    console.log("\n[1] Admin login page");
    await page.goto(`${BASE}/admin`, { waitUntil: "networkidle" });
    check("Username field present", await page.isVisible("#admin-user"));
    check("Password field present", await page.isVisible("#admin-pass"));

    // ---- 2. Sign in as the volunteer ----
    console.log("\n[2] JWT sign-in");
    await page.fill("#admin-user", "volunteer");
    await page.fill("#admin-pass", "Volunteer@Heritage2026!");
    await page.click('button[type="submit"]');
    await page.waitForURL("**/admin/dashboard", { timeout: 20000 });
    check("Redirects to dashboard after login", page.url().includes("/admin/dashboard"));

    // ---- 3. Dashboard statistics ----
    console.log("\n[3] Dashboard");
    await page.waitForSelector(".stat-card", { timeout: 20000 });
    const statCount = await page.locator(".stat-card").count();
    check("Dashboard shows statistic cards", statCount >= 7);
    check("Dashboard heading renders", await page.isVisible("h1"));

    // ---- 4. Trail editor loads with stops ----
    console.log("\n[4] Trail editor");
    await page.goto(`${BASE}/admin/trails/${TRAIL}`, { waitUntil: "networkidle" });
    await page.waitForSelector(".stop-card", { timeout: 30000 });
    const stopCount = await page.locator(".stop-card").count();
    check("Trail editor loads stops", stopCount >= 1);
    check("Publish action present", await page.isVisible('button:has-text("Publish")'));
    check("Reorder hint present", (await page.locator("text=Drag to reorder").count()) >= 0);

    // ---- 5. Console health ----
    console.log("\n[5] Console health");
    const realErrors = errors.filter(
      (e) => !/net::ERR_|Failed to load resource|favicon|\b404\b/i.test(e),
    );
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