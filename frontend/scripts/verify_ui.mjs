// One-off Playwright script: drives the real dev server in headless
// Chromium to confirm the detection UI actually renders, not just builds.
// Run: node scripts/verify_ui.mjs <devServerUrl>
import { chromium } from "playwright";
import path from "node:path";
import fs from "node:fs";

const url = process.argv[2] || "http://localhost:5173";
const outDir = path.resolve(import.meta.dirname, "../../verification");
fs.mkdirSync(outDir, { recursive: true });

const consoleErrors = [];
const pageErrors = [];
const report = [];

function log(msg) {
  report.push(msg);
  console.log(msg);
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
page.on("pageerror", (e) => pageErrors.push(String(e)));

try {
  await page.goto(url, { waitUntil: "load", timeout: 30000 });
  // Wait for the map canvas + hotspot layer to actually paint.
  await page.waitForSelector("canvas", { timeout: 15000 });
  await page.waitForFunction(() => window.__ssMap?.isStyleLoaded?.(), { timeout: 15000 });
  await page.waitForTimeout(1200); // tiles/markers settle

  await page.screenshot({ path: path.join(outDir, "01_city_view.png") });
  log("01_city_view.png — city view with map + left panel loaded.");

  // --- (a) map hover popup showing a verdict, over the Veerasandra marker ---
  const box = await page.locator("canvas").first().boundingBox();
  const pixel = await page.evaluate(() => {
    const map = window.__ssMap;
    const feats = map.querySourceFeatures("spots", { sourceLayer: undefined });
    const f = feats.find((x) => x.properties.id === "veer");
    if (!f) return null;
    const p = map.project(f.geometry.coordinates);
    return { x: p.x, y: p.y };
  });
  if (!pixel) {
    log("FAIL: could not locate the 'veer' (Veerasandra) marker via map.querySourceFeatures.");
  } else {
    const x = box.x + pixel.x;
    const y = box.y + pixel.y;
    await page.mouse.move(x - 30, y - 30);
    await page.mouse.move(x, y, { steps: 10 });
    await page.waitForTimeout(400);
    const popup = page.locator(".map-popup");
    const popupVisible = await popup.count() > 0 && await popup.isVisible();
    if (popupVisible) {
      const text = await popup.textContent();
      log(`PASS: map hover popup visible. Text: ${JSON.stringify(text)}`);
      if (!/auto-detected/i.test(text)) {
        log("NOTE: popup did not mention 'auto-detected' — detection line may not be showing for this hotspot.");
      }
    } else {
      log("FAIL: hovered the Veerasandra marker pixel but no .map-popup appeared.");
    }
    await page.screenshot({ path: path.join(outDir, "02_map_hover_popup.png") });
    log("02_map_hover_popup.png saved.");
  }

  // --- (b) location detail panel ---
  await page.getByText("Veerasandra", { exact: false }).first().click();
  await page.waitForTimeout(2200); // flyTo animation
  const detail = page.locator(".detail-pane");
  const detailVisible = await detail.count() > 0 && await detail.isVisible();
  log(detailVisible ? "PASS: location detail panel visible after selecting Veerasandra." : "FAIL: .detail-pane not visible after clicking Veerasandra.");
  if (detailVisible) {
    const badge = page.locator(".detection-badge").first();
    if (await badge.count() > 0) {
      log(`PASS: detection badge present in detail panel: "${(await badge.textContent()).trim()}"`);
    } else {
      log("NOTE: no .detection-badge found in the detail panel (expected one for Veerasandra).");
    }
  }
  await page.screenshot({ path: path.join(outDir, "03_location_detail.png") });
  log("03_location_detail.png saved.");

  // --- (c) Detection proof modal ---
  await page.getByRole("button", { name: "Detection proof" }).click();
  await page.waitForTimeout(400);
  const modal = page.locator(".detection-proof-card");
  const modalVisible = await modal.count() > 0 && await modal.isVisible();
  log(modalVisible ? "PASS: Detection proof modal opened." : "FAIL: .detection-proof-card not visible after clicking the button.");
  if (modalVisible) {
    const cards = page.locator(".detection-card");
    const n = await cards.count();
    log(`Detection proof modal shows ${n} sample cards (expected 4).`);
    const imgs = page.locator(".detection-card img");
    const imgCount = await imgs.count();
    let broken = 0;
    for (let i = 0; i < imgCount; i++) {
      const ok = await imgs.nth(i).evaluate((img) => img.complete && img.naturalWidth > 0);
      if (!ok) broken++;
    }
    log(broken === 0 ? `PASS: all ${imgCount} annotated images loaded.` : `FAIL: ${broken}/${imgCount} annotated images failed to load.`);
  }
  await page.screenshot({ path: path.join(outDir, "04_detection_proof_modal.png") });
  log("04_detection_proof_modal.png saved.");

} catch (e) {
  log(`ERROR during verification run: ${e.stack || e}`);
} finally {
  await browser.close();
}

log(`\nConsole errors captured: ${consoleErrors.length}`);
consoleErrors.forEach((e) => log(`  console.error: ${e}`));
log(`Uncaught page errors captured: ${pageErrors.length}`);
pageErrors.forEach((e) => log(`  pageerror: ${e}`));

fs.writeFileSync(path.join(outDir, "report.txt"), report.join("\n") + "\n");
console.log(`\nWrote screenshots + report.txt to ${outDir}`);
