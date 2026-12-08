// UI robustness pass: click through map popup -> detail panel -> Detection
// proof modal -> budget run -> plan report, at desktop AND mobile widths.
// Reports console errors, overflow, and dead/broken citation links.
import { chromium } from "playwright";
import path from "node:path";
import fs from "node:fs";

const url = process.argv[2] || "http://localhost:5174";
const outDir = path.resolve(import.meta.dirname, "../../verification");
fs.mkdirSync(outDir, { recursive: true });

const VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
  mobile: { width: 390, height: 844 }, // iPhone 14-ish
};

async function checkOverflow(page) {
  return page.evaluate(() => {
    const de = document.documentElement;
    return {
      scrollWidth: de.scrollWidth,
      clientWidth: de.clientWidth,
      overflowsX: de.scrollWidth > de.clientWidth + 1,
    };
  });
}

async function checkLinks(page) {
  const hrefs = await page.locator("a[href]").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
  const bad = hrefs.filter((h) => !h || h === "#" || h.trim() === "");
  return { count: hrefs.length, bad };
}

async function run(mode) {
  const report = [];
  const log = (m) => { report.push(m); console.log(`[${mode}] ${m}`); };
  const consoleErrors = [];
  const pageErrors = [];

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: VIEWPORTS[mode] });
  page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
  page.on("pageerror", (e) => pageErrors.push(String(e)));

  try {
    await page.goto(url, { waitUntil: "load", timeout: 30000 });
    await page.waitForSelector("canvas", { timeout: 15000 });
    await page.waitForFunction(() => window.__ssMap?.isStyleLoaded?.(), { timeout: 15000 });
    await page.waitForTimeout(1000);

    let ov = await checkOverflow(page);
    log(`city view overflow: scrollWidth=${ov.scrollWidth} clientWidth=${ov.clientWidth} overflowsX=${ov.overflowsX}`);
    await page.screenshot({ path: path.join(outDir, `resp_${mode}_01_city.png`), fullPage: false });

    // header controls reachable / not dead
    for (const name of ["Legend", "Detection proof", "Sources"]) {
      const btn = page.getByRole("button", { name, exact: true });
      const visible = (await btn.count()) > 0 && (await btn.first().isVisible());
      log(`header button "${name}" visible: ${visible}`);
    }

    // map hover popup
    const box = await page.locator("canvas").first().boundingBox();
    const pixel = await page.evaluate(() => {
      const map = window.__ssMap;
      const f = map.querySourceFeatures("spots", {}).find((x) => x.properties.id === "veer");
      if (!f) return null;
      const p = map.project(f.geometry.coordinates);
      return { x: p.x, y: p.y };
    });
    if (pixel && box) {
      await page.mouse.move(box.x + pixel.x - 20, box.y + pixel.y - 20);
      await page.mouse.move(box.x + pixel.x, box.y + pixel.y, { steps: 10 });
      await page.waitForTimeout(400);
      const popupVisible = (await page.locator(".map-popup").count()) > 0;
      log(`map hover popup visible: ${popupVisible}`);
      await page.screenshot({ path: path.join(outDir, `resp_${mode}_02_popup.png`) });
    } else {
      log("FAIL: could not locate the Veerasandra marker to hover");
    }

    // location detail panel
    await page.getByText("Veerasandra", { exact: false }).first().click();
    await page.waitForTimeout(2200);
    const detailVisible = await page.locator(".detail-pane").isVisible().catch(() => false);
    log(`location detail panel visible: ${detailVisible}`);
    ov = await checkOverflow(page);
    log(`detail-panel-open overflow: overflowsX=${ov.overflowsX} (scrollWidth=${ov.scrollWidth} clientWidth=${ov.clientWidth})`);
    await page.screenshot({ path: path.join(outDir, `resp_${mode}_03_detail.png`) });

    // Detection proof modal
    const dpBtn = page.getByRole("button", { name: "Detection proof" });
    if (await dpBtn.isVisible()) {
      await dpBtn.click();
      await page.waitForTimeout(500);
      const modalVisible = await page.locator(".detection-proof-card").isVisible().catch(() => false);
      log(`Detection proof modal visible: ${modalVisible}`);
      await page.screenshot({ path: path.join(outDir, `resp_${mode}_04_detection_modal.png`) });
      await page.locator(".report-close").first().click().catch(() => {});
      await page.waitForTimeout(300);
    } else {
      log("Detection proof button not visible/clickable (can't open modal)");
    }

    // budget run -> plan report
    const runBtn = page.getByRole("button", { name: "Run optimiser" });
    if (await runBtn.isVisible()) {
      await runBtn.click();
      await page.waitForTimeout(1200);
      const reportVisible = await page.locator(".report-card").isVisible().catch(() => false);
      log(`plan report visible after Run optimiser: ${reportVisible}`);
      if (reportVisible) {
        const links = await checkLinks(page.locator(".report-card"));
        log(`plan report citation links: ${links.count} total, ${links.bad.length} broken/empty`);
      }
      await page.screenshot({ path: path.join(outDir, `resp_${mode}_05_plan_report.png`) });
    } else {
      log("Run optimiser button not visible/clickable");
    }

    // Sources panel link check
    await page.locator(".report-close").first().click().catch(() => {});
    await page.waitForTimeout(300);
    const srcBtn = page.getByRole("button", { name: "Sources", exact: true });
    if (await srcBtn.isVisible()) {
      await srcBtn.click();
      await page.waitForTimeout(300);
      const links = await checkLinks(page.locator(".sources-card"));
      log(`Sources panel links: ${links.count} total, ${links.bad.length} broken/empty`);
      ov = await checkOverflow(page);
      log(`sources-panel-open overflow: overflowsX=${ov.overflowsX}`);
      await page.screenshot({ path: path.join(outDir, `resp_${mode}_06_sources.png`) });
    }
  } catch (e) {
    log(`ERROR: ${e.stack || e}`);
  } finally {
    await browser.close();
  }

  log(`console errors: ${consoleErrors.length}`);
  consoleErrors.forEach((e) => log(`  console.error: ${e}`));
  log(`page errors: ${pageErrors.length}`);
  pageErrors.forEach((e) => log(`  pageerror: ${e}`));

  fs.writeFileSync(path.join(outDir, `resp_${mode}_report.txt`), report.join("\n") + "\n");
}

for (const mode of Object.keys(VIEWPORTS)) {
  await run(mode);
}
