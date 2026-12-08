// One-off research script: use the installed headless browser to try to
// reach sources a plain HTTP fetch was blocked from (403), to verify or
// relabel the pedestrian-fatality figures in Bengaluru_safety_data.json.
import { chromium } from "playwright";

const urls = process.argv.slice(2);
if (urls.length === 0) {
  console.log("usage: node research_sources.mjs <url> [url...]");
  process.exit(1);
}

const browser = await chromium.launch();
for (const url of urls) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  console.log(`\n=== ${url} ===`);
  try {
    const resp = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 25000 });
    console.log("status:", resp?.status());
    await page.waitForTimeout(1500);
    const title = await page.title();
    console.log("title:", title);
    const text = await page.evaluate(() => document.body?.innerText || "");
    console.log("text length:", text.length);
    console.log(text.slice(0, 6000));
  } catch (e) {
    console.log("ERROR:", e.message);
  }
  await page.close();
}
await browser.close();
