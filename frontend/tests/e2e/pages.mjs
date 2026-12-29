// Smoke check: every visitor + admin route renders without a fatal error and
// without unexpected API 404s. Complements the offline + admin E2E suites.
//
// Run with:  node tests/e2e/pages.mjs

import { chromium } from "playwright-core";

const BASE = process.env.E2E_BASE_URL || "http://127.0.0.1:4173";

const ROUTES = [
  ["/", "Home"],
  ["/trails", "Trails"],
  ["/trails/old-ahmedabad-heritage-walk", "Trail detail"],
  ["/landmarks", "Landmarks"],
  ["/landmarks/jhulta-minara", "Landmark detail"],
  ["/trails/old-ahmedabad-heritage-walk/walk", "Walking experience"],
  ["/downloads", "Offline downloads"],
  ["/about", "About"],
  ["/search", "Search"],
  ["/admin/login", "Admin login"],
];

let passed = 0;
let failed = 0;
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage();

const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("response", (res) => {
  if (res.status() >= 400 && res.url().includes("/api/")) {
    errors.push(`HTTP ${res.status()} ${res.url()}`);
  }
});

console.log(`Amdavad Heritage Trails — page smoke check (${BASE})\n`);
for (const [route, name] of ROUTES) {
  errors.length = 0;
  await page.goto(BASE + route, { waitUntil: "networkidle" });
  await page.waitForTimeout(700);
  const text = (await page.locator("body").innerText()).trim();
  const rendered = text.length > 20 && !/^Something went wrong\.?$/.test(text);
  const clean = errors.length === 0;
  if (rendered && clean) {
    passed += 1;
    console.log(`  ✓ ${name}  (${route})`);
  } else {
    failed += 1;
    console.log(
      `  ✗ ${name}  (${route}) — ${text.length} chars, errors: ${JSON.stringify(errors.slice(0, 3))}`,
    );
  }
}

await browser.close();
console.log(`\nPages: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);