// One-off spot-check for the task-4 tool-polish edits: city snapshot block,
// include-in-budget tooltip, and the plan-report "(2021-23)" label fix.
import { chromium } from "playwright";
import path from "node:path";
import fs from "node:fs";

const url = process.argv[2] || "http://localhost:5174";
const outDir = path.resolve(import.meta.dirname, "../../verification");

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });

await page.goto(url, { waitUntil: "load", timeout: 30000 });
await page.waitForSelector("canvas", { timeout: 15000 });
await page.waitForFunction(() => window.__ssMap?.isStyleLoaded?.(), { timeout: 15000 });
await page.waitForTimeout(1000);

const snapshot = page.locator(".city-snapshot");
console.log("city-snapshot visible:", await snapshot.isVisible());
console.log("city-snapshot text:", (await snapshot.textContent()).replace(/\s+/g, " "));

await page.screenshot({ path: path.join(outDir, "05_city_snapshot.png") });

// Run the optimiser — it opens the plan report itself when done.
await page.getByRole("button", { name: "Run optimiser" }).click();
await page.waitForTimeout(1200);
const reportVisible = await page.locator(".report-card").isVisible();
console.log("plan report visible:", reportVisible);
const sub = await page.locator(".metric.prevented .sub").first().textContent();
console.log("prevented sub-label:", sub);
await page.screenshot({ path: path.join(outDir, "06_plan_report.png") });

console.log("errors:", errors.length);
errors.forEach((e) => console.log(" -", e));
await browser.close();
