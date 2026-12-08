import { chromium } from "playwright";
import path from "node:path";

const url = process.argv[2] || "http://localhost:5174";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(url, { waitUntil: "load", timeout: 30000 });
await page.waitForSelector("canvas", { timeout: 15000 });
await page.waitForFunction(() => window.__ssMap?.isStyleLoaded?.(), { timeout: 15000 });
await page.waitForTimeout(800);

await page.getByRole("button", { name: "Sources" }).click();
await page.waitForTimeout(300);
const text = await page.locator(".sources-list").textContent();
console.log("sources list:", text.replace(/\s+/g, " "));
const link = await page.locator(".sources-list a").first().getAttribute("href");
console.log("first source link:", link);
await page.screenshot({ path: path.resolve(import.meta.dirname, "../../verification/07_sources_panel.png") });
await browser.close();
