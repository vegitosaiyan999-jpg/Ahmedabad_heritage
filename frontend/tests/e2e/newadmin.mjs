// Quick smoke check for the new admin Readiness + Authors pages.
import { chromium } from "playwright-core";

const BASE = "http://127.0.0.1:4173";
const results = [];
const check = (name, ok) => results.push({ name, ok });

const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage();
const errors = [];
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});

// Log in as admin (seeded credentials are set via the seed command).
await page.goto(`${BASE}/admin/login`);
await page.fill('input[type="text"], input[name="username"]', "admin");
await page.fill('input[type="password"]', process.env.ADMIN_PW || "Admin@Heritage2026!");
await page.click('button[type="submit"]');
await page.waitForURL(/\/admin\/dashboard/);
check("Admin login redirects to dashboard", page.url().includes("/admin/dashboard"));

// Readiness page.
await page.goto(`${BASE}/admin/readiness`);
await page.waitForSelector("h1");
const readinessTitle = await page.textContent("h1");
check("Readiness page renders heading", /Readiness/i.test(readinessTitle || ""));
const readinessCards = await page.locator(".card").count();
check("Readiness page shows item cards", readinessCards >= 6);

// Authors page.
await page.goto(`${BASE}/admin/authors`);
await page.waitForSelector("h1");
const authorsTitle = await page.textContent("h1");
check("Authors page renders heading", /Authors/i.test(authorsTitle || ""));
const roleSelects = await page.locator("select").count();
check("Authors page shows role controls", roleSelects >= 2);

const unexpected = errors.filter((e) => !/net::ERR_|Failed to load resource/.test(e));
check("No unexpected console errors", unexpected.length === 0);

await browser.close();

let pass = 0;
for (const r of results) {
  console.log(`  ${r.ok ? "✓" : "✗"} ${r.name}`);
  if (r.ok) pass++;
}
console.log(`\nNew admin pages: ${pass}/${results.length} passed`);
process.exit(pass === results.length ? 0 : 1);