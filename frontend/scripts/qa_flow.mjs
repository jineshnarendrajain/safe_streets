// Demo test flow runner (prds/_test.md) — drives the live (or local) build
// with Playwright/Chromium at 1920x1080, asserting DOM state AND the map's
// own GeoJSON source (not just pixels), and samples actual rendered pixel
// colors to verify pins are vivid, not dark. Prints a pass/fail table.
//
// Usage: BASE_URL=https://your-deploy.vercel.app node scripts/qa_flow.mjs
// Defaults to http://localhost:5174 if BASE_URL is unset.
import { chromium } from "playwright";
import zlib from "zlib";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { costOf, preventedAt, optimiseAllocation } from "../src/lib/plan.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const data = JSON.parse(fs.readFileSync(path.join(ROOT, "src/data/Bengaluru_safety_data.json"), "utf8"));

const BASE_URL = process.env.BASE_URL || "http://localhost:5174";
const QA_URL = BASE_URL + (BASE_URL.includes("?") ? "&" : "?") + "qa=1";
const QA_DIR = path.join(ROOT, "qa");
fs.mkdirSync(QA_DIR, { recursive: true });

const results = [];
const consoleErrors = [];
const pageErrors = [];

function record(step, name, pass, detail) {
  results.push({ step, name, pass, detail });
  const mark = pass ? "PASS" : "FAIL";
  console.log(`[${mark}] ${step}. ${name}${detail ? " — " + detail : ""}`);
}

function assert(step, name, cond, detail) {
  record(step, name, !!cond, detail);
  return !!cond;
}

// ---- minimal PNG decoder (truecolor+alpha, 8-bit, non-interlaced — what
// Chromium's screenshot() produces) so we can sample real rendered pixel
// colors without a third-party image library. ----
function decodePNG(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error("not a PNG");
  let offset = 8;
  let width, height, bitDepth, colorType, interlace;
  const idatChunks = [];
  while (offset < buf.length) {
    const len = buf.readUInt32BE(offset);
    const type = buf.toString("ascii", offset + 4, offset + 8);
    const dataStart = offset + 8;
    if (type === "IHDR") {
      width = buf.readUInt32BE(dataStart);
      height = buf.readUInt32BE(dataStart + 4);
      bitDepth = buf.readUInt8(dataStart + 8);
      colorType = buf.readUInt8(dataStart + 9);
      interlace = buf.readUInt8(dataStart + 12);
    } else if (type === "IDAT") {
      idatChunks.push(buf.subarray(dataStart, dataStart + len));
    } else if (type === "IEND") {
      break;
    }
    offset = dataStart + len + 4;
  }
  if (bitDepth !== 8 || (colorType !== 6 && colorType !== 2) || interlace !== 0) {
    throw new Error(`unsupported PNG format bitDepth=${bitDepth} colorType=${colorType} interlace=${interlace}`);
  }
  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const out = Buffer.alloc(height * stride);
  let rawOff = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[rawOff];
    rawOff += 1;
    for (let x = 0; x < stride; x++) {
      const filt = raw[rawOff + x];
      const a = x >= bpp ? out[y * stride + x - bpp] : 0;
      const b = y > 0 ? out[(y - 1) * stride + x] : 0;
      const c = y > 0 && x >= bpp ? out[(y - 1) * stride + x - bpp] : 0;
      let recon;
      switch (filter) {
        case 0: recon = filt; break;
        case 1: recon = filt + a; break;
        case 2: recon = filt + b; break;
        case 3: recon = filt + Math.floor((a + b) / 2); break;
        case 4: {
          const p = a + b - c;
          const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
          const pr = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
          recon = filt + pr;
          break;
        }
        default: throw new Error(`bad filter type ${filter}`);
      }
      out[y * stride + x] = recon & 0xff;
    }
    rawOff += stride;
  }
  return {
    width,
    height,
    getPixel(x, y) {
      const i = (y * width + x) * bpp;
      return [out[i], out[i + 1], out[i + 2], bpp === 4 ? out[i + 3] : 255];
    },
  };
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function colorDist([r1, g1, b1], [r2, g2, b2]) {
  return Math.sqrt((r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2);
}

const STATUS_HEX = { unsafe: "#E35728", "at-risk": "#D98A1E", safe: "#15976A", funded: "#15976A" };

async function samplePinColor(page, lon, lat) {
  const { x, y, rectX, rectY } = await page.evaluate(([lon, lat]) => {
    const map = window.__ssMap;
    const p = map.project([lon, lat]);
    const canvas = map.getCanvas();
    const rect = canvas.getBoundingClientRect();
    return { x: p.x, y: p.y, rectX: rect.left, rectY: rect.top };
  }, [lon, lat]);
  const px = rectX + x;
  const py = rectY + y;
  // A wide clip around the projected point, scanned for whichever pixel
  // best matches one of the known status colors — robust to a few px of
  // misalignment between map.project()'s CSS-pixel space and the
  // screenshot's own pixel grid, and to antialiasing/stroke fringes,
  // without masking a genuinely dark/muddy render (a bad render has no
  // pixel anywhere in the patch close to the target hue).
  const clipSize = 40;
  const buf = await page.screenshot({
    clip: { x: px - clipSize / 2, y: py - clipSize / 2, width: clipSize, height: clipSize },
  });
  const img = decodePNG(buf);
  return img;
}

function bestMatchInPatch(img, targetRgb) {
  let best = null;
  let bestDist = Infinity;
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      const p = img.getPixel(x, y);
      const d = colorDist(p, targetRgb);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
  }
  return { rgb: best, dist: bestDist };
}

async function getSourceFeatures(page, sourceId) {
  return page.evaluate((sourceId) => {
    const src = window.__ssMap.getSource(sourceId);
    return src && src._data ? src._data.features : [];
  }, sourceId);
}

async function waitForMapIdle(page, ms = 300) {
  await page.waitForTimeout(ms);
}

// The pill's open/closed body is a local toggle (clicking the summary
// flips it), so blindly clicking it is only safe when we know its current
// state. Check first and only click if the slider isn't already showing.
async function ensurePillOpen(page) {
  const alreadyOpen = await page.locator('input[type="range"]').isVisible().catch(() => false);
  if (!alreadyOpen) {
    await page.locator(".budget-pill-summary").click();
    await page.waitForTimeout(200);
  }
}

async function run() {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(String(err)));

  const shot = async (n, label) => {
    await page.screenshot({ path: path.join(QA_DIR, `step-${String(n).padStart(2, "0")}.png`) });
  };

  // ---------------- STEP 0 ----------------
  await page.goto(QA_URL, { waitUntil: "load" });
  await page.waitForSelector(".mapboxgl-canvas", { timeout: 20000 });
  await waitForMapIdle(page, 1500);

  const cityChipText = (await page.locator(".city-chip-text").innerText()).replace(/\s+/g, " ").trim();
  assert(0, "City chip text", cityChipText.includes("Bengaluru") &&
    cityChipText.includes(`${data.cityStats.officialBlackspots} blackspots`) &&
    cityChipText.includes(`${data.cityStats.pedestrianDeaths2023} pedestrian deaths (2023)`),
    cityChipText);

  const hintVisibleEarly = await page.locator(".first-hint").isVisible().catch(() => false);
  assert(0, "First-run hint appears", hintVisibleEarly);

  const legendTexts = await page.locator(".legend-row").allInnerTexts();
  assert(0, "Legend shows unsafe/at-risk/safe", legendTexts.some((t) => /Unsafe/i.test(t)) &&
    legendTexts.some((t) => /At-risk/i.test(t)) && legendTexts.some((t) => /Safe/i.test(t)),
    legendTexts.join(" | "));

  const pillText0 = (await page.locator(".budget-pill-figs").innerText()).replace(/\s+/g, " ").trim();
  assert(0, "Budget pill initial state", pillText0.includes("₹0.0 cr") && pillText0.includes("0.0 prevented") && pillText0.includes("0% risk"),
    pillText0);

  // Every rendered hotspot must sit at (or very near) its curated seed
  // coordinate — not wherever a live geocoder guessed. Catches the
  // Veerasandra-style regression where a geocoder matched the road name
  // and placed a pin 15km away at the wrong junction.
  const spotsFeatures0 = await getSourceFeatures(page, "spots");
  let worstDrift = 0;
  let driftDetail = [];
  for (const f of spotsFeatures0) {
    const seed = data.hotspots.find((h) => h.id === (f.id || f.properties.id));
    if (!seed) continue;
    const [lon, lat] = f.geometry.coordinates;
    const dLon = lon - seed.lon, dLat = lat - seed.lat;
    const kmPerDegLat = 111.32;
    const kmPerDegLon = 111.32 * Math.cos((seed.lat * Math.PI) / 180);
    const km = Math.sqrt((dLat * kmPerDegLat) ** 2 + (dLon * kmPerDegLon) ** 2);
    driftDetail.push(`${seed.id}:${km.toFixed(3)}km`);
    if (km > worstDrift) worstDrift = km;
  }
  assert(0, "Every hotspot renders within 1.5km of its seed coordinate", worstDrift <= 1.5,
    driftDetail.join(", "));
  const unsafeFeat = spotsFeatures0.find((f) => f.properties.status === "unsafe");
  const atRiskFeat = spotsFeatures0.find((f) => f.properties.status === "at-risk");
  if (unsafeFeat) {
    const img = await samplePinColor(page, ...unsafeFeat.geometry.coordinates);
    const { rgb, dist } = bestMatchInPatch(img, hexToRgb(STATUS_HEX.unsafe));
    assert(0, "Unsafe pin is vivid orange (not dark)", dist < 30, `rgb=${rgb} dist=${dist.toFixed(1)}`);
  } else {
    assert(0, "Unsafe pin is vivid orange (not dark)", false, "no unsafe feature found");
  }
  if (atRiskFeat) {
    const img = await samplePinColor(page, ...atRiskFeat.geometry.coordinates);
    const { rgb, dist } = bestMatchInPatch(img, hexToRgb(STATUS_HEX["at-risk"]));
    assert(0, "At-risk pin is vivid amber (not dark)", dist < 30, `rgb=${rgb} dist=${dist.toFixed(1)}`);
  } else {
    assert(0, "At-risk pin is vivid amber (not dark)", false, "no at-risk feature found");
  }
  await shot(0);

  assert(0, "No console errors yet", consoleErrors.length === 0, consoleErrors.join(" | "));

  // wait out the hint fade (5s + 400ms) and confirm it's gone
  await page.waitForTimeout(5700);
  const hintGone = !(await page.locator(".first-hint").isVisible().catch(() => false));
  assert(0, "First-run hint fades away", hintGone);

  // ---------------- STEP 1 ----------------
  const spotsFeatures1 = await getSourceFeatures(page, "spots");
  const hoverTargets = spotsFeatures1.slice(0, 2);
  let hoverOk = true;
  let tooltipOk = true;
  for (const f of hoverTargets) {
    const { x, y } = await page.evaluate(([lon, lat]) => {
      const p = window.__ssMap.project([lon, lat]);
      return { x: p.x, y: p.y };
    }, f.geometry.coordinates);
    const canvasRect = await page.locator(".mapboxgl-canvas").boundingBox();
    await page.mouse.move(canvasRect.x + x, canvasRect.y + y, { steps: 5 });
    await page.waitForTimeout(250);
    const hoverState = await page.evaluate((id) => window.__ssMap.getFeatureState({ source: "spots", id }), f.id);
    if (!hoverState.hover) hoverOk = false;
    const tipVisible = await page.locator(".pin-popup").isVisible().catch(() => false);
    const tipText = tipVisible ? await page.locator(".pin-tip-name").innerText().catch(() => "") : "";
    if (!tipVisible || tipText !== f.properties.name) tooltipOk = false;
  }
  assert(1, "Hovering pins sets hover feature-state", hoverOk);
  assert(1, "Hovering pins shows a matching tooltip", tooltipOk);
  // move far away from any marker and confirm it clears
  await page.mouse.move(50, 50, { steps: 5 });
  await page.waitForTimeout(250);
  const tipGone = !(await page.locator(".pin-popup").isVisible().catch(() => false));
  assert(1, "Tooltip clears on mouse-out", tipGone);
  await shot(1);

  // ---------------- STEP 2 ----------------
  await page.locator('input[placeholder="Search a blackspot or road"]').fill("Veerasandra");
  await page.waitForTimeout(150);
  await page.locator(".search-result-row", { hasText: "Veerasandra" }).click();
  await page.waitForTimeout(2100); // flyTo duration 1800ms + buffer

  const cam2 = await page.evaluate(() => {
    const m = window.__ssMap;
    return { zoom: m.getZoom(), pitch: m.getPitch() };
  });
  assert(2, "Camera flies to ~zoom 16, pitch 60", Math.abs(cam2.zoom - 16) < 0.6 && Math.abs(cam2.pitch - 60) < 6,
    JSON.stringify(cam2));

  const veerSelected = await page.evaluate(() => window.__ssMap.getFeatureState({ source: "spots", id: "veer" }));
  assert(2, "Selected pin gets ring (selected feature-state)", veerSelected.selected === true);

  const sheetVisible = await page.locator(".location-sheet").isVisible();
  assert(2, "Location sheet opens", sheetVisible);
  const sheetHeader = (await page.locator(".sheet-header h2").innerText()).trim();
  assert(2, "Sheet shows location name", sheetHeader.startsWith("Veerasandra"), sheetHeader);
  const sheetSub = (await page.locator(".sheet-sub").innerText()).trim();
  assert(2, "Sheet shows road + division", sheetSub.includes("Hosur Rd") && sheetSub.includes("South"), sheetSub);
  const sheetChip = (await page.locator(".sheet-chip").innerText()).trim();
  assert(2, "Sheet shows detection score chip", sheetChip === "35.5/100", sheetChip);
  const sheetFatal = (await page.locator(".sheet-fatal").innerText()).replace(/\s+/g, " ").trim();
  assert(2, "Sheet shows fatalities (no est. tag)", sheetFatal === "14 fatalities", sheetFatal);
  const criterionBtnCount = await page.locator(".criterion-btn").count();
  assert(2, "Failing-criteria icons shown", criterionBtnCount === 3, `count=${criterionBtnCount}`);
  const honesty2 = (await page.locator(".sheet-honesty").innerText()).trim();
  assert(2, "Honesty caption present", honesty2 === "Indicative problem zones — not a surveyed audit.", honesty2);
  await shot(2);

  // ---------------- STEP 3 ----------------
  await page.locator(".criterion-btn").first().click();
  await page.waitForTimeout(200);
  const cardFix = (await page.locator(".criterion-card-fix").innerText()).trim();
  assert(3, "Criterion card expands to Continuous footpath", cardFix === "Continuous footpath", cardFix);
  const cardFigs = (await page.locator(".criterion-card-figs").innerText()).replace(/\s+/g, " ").trim();
  assert(3, "Card shows -55% and cost", cardFigs.includes("55%") && cardFigs.includes("1.5"), cardFigs);
  const multiText = await page.locator(".criterion-card-multi").innerText().catch(() => null);
  assert(3, 'Card says "Fixes N issues here" for shared fix', multiText === "Fixes 3 issues here", multiText);
  const fundBtnText = (await page.locator(".criterion-fund-btn").innerText()).trim();
  assert(3, "Fund button present", fundBtnText === "Fund this", fundBtnText);
  const highlights3 = await getSourceFeatures(page, "highlights");
  const footpathLine3 = highlights3.find((f) => f.properties.kind === "footpath");
  assert(3, "Problem-zone line present, unresolved (orange)", !!footpathLine3 && footpathLine3.properties.resolved === false);
  await shot(3);

  // ---------------- STEP 4 ----------------
  await page.locator(".criterion-fund-btn").click();
  await page.waitForTimeout(650); // let eased numbers settle
  const fundedBtnText = (await page.locator(".criterion-fund-btn").innerText()).trim();
  assert(4, 'Fund button becomes "✓ Funded — tap to undo"', fundedBtnText === "✓ Funded — tap to undo", fundedBtnText);
  const fundedChecks = await page.locator(".criterion-btn.funded").count();
  assert(4, "All 3 shared criteria show green checks", fundedChecks === 3, `count=${fundedChecks}`);
  const highlights4 = await getSourceFeatures(page, "highlights");
  const footpathLine4 = highlights4.find((f) => f.properties.kind === "footpath");
  assert(4, "Problem line turns green (resolved)", !!footpathLine4 && footpathLine4.properties.resolved === true);

  const spotsAfterFund = await getSourceFeatures(page, "spots");
  const veerFeat = spotsAfterFund.find((f) => f.id === "veer" || f.properties.id === "veer");
  assert(4, "GeoJSON source: veer status is funded", veerFeat && veerFeat.properties.status === "funded",
    veerFeat && veerFeat.properties.status);
  const veerImg = await samplePinColor(page, ...veerFeat.geometry.coordinates);
  const { rgb: veerRgb, dist: veerDist } = bestMatchInPatch(veerImg, hexToRgb(STATUS_HEX.funded));
  assert(4, "Pin renders vivid green (not dark/olive)", veerDist < 30, `rgb=${veerRgb} dist=${veerDist.toFixed(1)}`);

  const expectedFund = { veer: ["foot"] };
  const expCost4 = costOf(expectedFund.veer, data.interventions);
  const expPrev4 = preventedAt(data.hotspots.find((h) => h.id === "veer"), expectedFund.veer, data.interventions, data.model.cap);
  const totalFatal = data.hotspots.reduce((s, h) => s + h.crashFatalities, 0);
  const expRisk4 = Math.round((expPrev4 / totalFatal) * 100);
  const pillText4 = (await page.locator(".budget-pill-figs").innerText()).replace(/\s+/g, " ").trim();
  const expectedPill4 = `₹${expCost4.toFixed(1)} cr · ${expPrev4.toFixed(1)} prevented · ${expRisk4}% risk ↓`;
  assert(4, "Budget pill reflects the fund", pillText4 === expectedPill4, `got "${pillText4}" want "${expectedPill4}"`);
  await shot(4);

  // ---------------- STEP 5 ----------------
  const camBefore5 = await page.evaluate(() => {
    const m = window.__ssMap;
    const c = m.getCenter();
    return { lng: c.lng, lat: c.lat, zoom: m.getZoom(), pitch: m.getPitch() };
  });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  const sheetGone = !(await page.locator(".location-sheet").isVisible().catch(() => false));
  assert(5, "Esc closes the sheet", sheetGone);
  const veerDeselected = await page.evaluate(() => window.__ssMap.getFeatureState({ source: "spots", id: "veer" }));
  assert(5, "Esc clears the selection ring", veerDeselected.selected !== true);
  const camAfter5 = await page.evaluate(() => {
    const m = window.__ssMap;
    const c = m.getCenter();
    return { lng: c.lng, lat: c.lat, zoom: m.getZoom(), pitch: m.getPitch() };
  });
  const camSame = Math.abs(camBefore5.lng - camAfter5.lng) < 0.001 &&
    Math.abs(camBefore5.lat - camAfter5.lat) < 0.001 &&
    Math.abs(camBefore5.zoom - camAfter5.zoom) < 0.05;
  assert(5, "Camera stays put after Esc", camSame, `${JSON.stringify(camBefore5)} vs ${JSON.stringify(camAfter5)}`);
  await shot(5);

  // ---------------- STEP 6 ----------------
  await page.locator('input[placeholder="Search a blackspot or road"]').fill("Summanahalli");
  await page.waitForTimeout(150);
  await page.locator(".search-result-row", { hasText: "Summanahalli" }).click();
  await page.waitForTimeout(2100);
  const summChip = (await page.locator(".sheet-chip").innerText()).trim();
  assert(6, "No-detection spot shows honest status (no invented score)", summChip === "Unsafe", summChip);
  const summFatal = (await page.locator(".sheet-fatal").innerText()).replace(/\s+/g, " ").trim();
  assert(6, "Fatalities shown without est. tag (exact count)", summFatal === "11 fatalities", summFatal);
  const summHint = (await page.locator(".sheet-hint").innerText()).replace(/\s+/g, " ").trim();
  assert(6, "Ranked-fix fallback labelled honestly", summHint.includes("No street-level read for this spot yet") &&
    summHint.includes("not a diagnosed cause"), summHint);

  const skywalkRow = page.locator(".sheet-fix-row", { hasText: "Skywalk" });
  const skywalkClass = await skywalkRow.getAttribute("class");
  assert(6, "Over-budget fix (Skywalk) greyed out/disabled", /disabled/.test(skywalkClass || ""), skywalkClass);

  await page.locator(".sheet-fix-row", { hasText: "Median + refuge island" }).click();
  await page.waitForTimeout(650);
  const summFeatAfter = (await getSourceFeatures(page, "spots")).find((f) => (f.id || f.properties.id) === "summ");
  assert(6, "GeoJSON source: summ status is funded", summFeatAfter && summFeatAfter.properties.status === "funded");
  const summImg = await samplePinColor(page, ...summFeatAfter.geometry.coordinates);
  const { rgb: summRgb, dist: summDist } = bestMatchInPatch(summImg, hexToRgb(STATUS_HEX.funded));
  assert(6, "Summanahalli pin renders vivid green", summDist < 30, `rgb=${summRgb} dist=${summDist.toFixed(1)}`);

  const expFund6 = { veer: ["foot"], summ: ["median"] };
  let expCost6 = 0, expPrev6 = 0;
  for (const [id, ivs] of Object.entries(expFund6)) {
    expCost6 += costOf(ivs, data.interventions);
    expPrev6 += preventedAt(data.hotspots.find((h) => h.id === id), ivs, data.interventions, data.model.cap);
  }
  const expRisk6 = Math.round((expPrev6 / totalFatal) * 100);
  const pillText6 = (await page.locator(".budget-pill-figs").innerText()).replace(/\s+/g, " ").trim();
  const expectedPill6 = `₹${expCost6.toFixed(1)} cr · ${expPrev6.toFixed(1)} prevented · ${expRisk6}% risk ↓`;
  assert(6, "Budget pill updates for both funded spots", pillText6 === expectedPill6, `got "${pillText6}" want "${expectedPill6}"`);
  await shot(6);

  // ---------------- STEP 7 ----------------
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  await page.locator('[aria-label="Return to city view"]').click();
  await page.waitForTimeout(1900);
  const cam7 = await page.evaluate(() => window.__ssMap.getZoom());
  assert(7, "Home control returns to city-scale view", cam7 < 13, `zoom=${cam7}`);
  await shot(7);

  // ---------------- STEP 8 ----------------
  await ensurePillOpen(page);
  const budgetSlider = page.locator('input[type="range"]');
  await budgetSlider.fill("5");
  await page.waitForTimeout(150);
  await page.locator(".budget-auto-btn").click();
  await page.waitForTimeout(1100); // 600ms optimiser delay + settle
  const reportVisible = await page.locator(".report-card").isVisible();
  assert(8, "Plan report opens after auto-allocate", reportVisible);
  const reportHeading = (await page.locator(".report-header h2").innerText()).trim();
  assert(8, 'Report titled "Recommended plan"', reportHeading === "Recommended plan", reportHeading);

  const expectedFunded8 = optimiseAllocation(data.hotspots, data.interventions, 5, data.model.cap);
  let expCost8 = 0, expPrev8 = 0, expLocations8 = 0;
  for (const h of data.hotspots) {
    const ivs = expectedFunded8[h.id] || [];
    if (ivs.length) expLocations8 += 1;
    expCost8 += costOf(ivs, data.interventions);
    expPrev8 += preventedAt(h, ivs, data.interventions, data.model.cap);
  }
  const expRisk8 = Math.round((expPrev8 / totalFatal) * 100);

  const heroNums = await page.locator(".report-hero .num").allInnerTexts();
  assert(8, "Report hero totals match optimiser math", heroNums[0] === String(Math.round(expPrev8)) &&
    heroNums[1] === `₹${expCost8.toFixed(1)}cr` && heroNums[2] === `${expRisk8}%` &&
    heroNums[3] === String(expLocations8), heroNums.join(" | "));

  await page.locator(".report-close").click();
  await page.waitForTimeout(700);
  const reportGone = !(await page.locator(".report-card").isVisible().catch(() => false));
  assert(8, "Report closes", reportGone);

  const spots8 = await getSourceFeatures(page, "spots");
  const allFunded8 = spots8.every((f) => f.properties.status === "funded");
  assert(8, "All pins are funded (green) across the map", allFunded8);

  const pillText8 = (await page.locator(".budget-pill-figs").innerText()).replace(/\s+/g, " ").trim();
  const expectedPill8 = `₹${expCost8.toFixed(1)} cr · ${expPrev8.toFixed(1)} prevented · ${expRisk8}% risk ↓`;
  assert(8, "Budget pill matches report totals", pillText8 === expectedPill8, `got "${pillText8}" want "${expectedPill8}"`);
  await shot(8);

  // ---------------- STEP 9 ----------------
  await ensurePillOpen(page);
  await budgetSlider.fill("0");
  await page.waitForTimeout(700);
  const overClass = await page.locator(".budget-pill").getAttribute("class");
  assert(9, "Pill enters warning state when over budget", /\bover\b/.test(overClass || ""), overClass);
  const warnText = (await page.locator(".budget-warn-text").innerText()).replace(/\s+/g, " ").trim();
  assert(9, "Warning explains cost/budget without auto-unfunding", warnText.includes("Nothing was unfunded automatically") &&
    warnText.includes(`₹${expCost8.toFixed(1)} cr`) && warnText.includes("₹0.0 cr budget"), warnText);

  await budgetSlider.fill("5");
  await page.waitForTimeout(700);
  const overClassAfter = await page.locator(".budget-pill").getAttribute("class");
  assert(9, "Warning clears once budget covers cost again", !/\bover\b/.test(overClassAfter || ""), overClassAfter);
  await shot(9);

  // ---------------- STEP 10 ----------------
  await page.locator('[aria-label="About this data"]').click();
  await page.waitForTimeout(300);
  const honestyItems = await page.locator(".info-honesty li").allInnerTexts();
  const checks = [
    /approximate/i, /est\./i, /FHWA|US/i, /indicative/i, /lives saved/i,
  ];
  const honestyOk = checks.every((re) => honestyItems.some((t) => re.test(t)));
  assert(10, "Honesty notes cover coords/est/effectiveness/cost/prevented caveat", honestyOk, honestyItems.join(" || "));
  const sourceCount = await page.locator(".info-sources li").count();
  assert(10, "Sources list present", sourceCount >= 3, `count=${sourceCount}`);
  await page.locator(".info-close").click();
  await page.waitForTimeout(300);
  const infoGone = !(await page.locator(".info-panel").isVisible().catch(() => false));
  assert(10, "Info panel closes", infoGone);
  await shot(10);

  // ---------------- STEP 11 ----------------
  async function renderedDivisions() {
    return page.evaluate(() => {
      const feats = window.__ssMap.queryRenderedFeatures({ layers: ["spots-core"] });
      return [...new Set(feats.map((f) => f.properties.division))].sort();
    });
  }
  async function renderedCount() {
    return page.evaluate(() => window.__ssMap.queryRenderedFeatures({ layers: ["spots-core"] }).length);
  }

  await page.locator(".chip", { hasText: "North" }).click();
  await page.waitForTimeout(250);
  const northDivs = await renderedDivisions();
  assert(11, 'Filter "North" shows only North pins', northDivs.length === 1 && northDivs[0] === "North", northDivs.join(","));

  await page.locator(".chip", { hasText: "South" }).click();
  await page.waitForTimeout(250);
  const southDivs = await renderedDivisions();
  assert(11, 'Filter "South" shows only South pins', southDivs.length === 1 && southDivs[0] === "South", southDivs.join(","));

  await page.locator(".chip", { hasText: "All" }).click();
  await page.waitForTimeout(250);
  await page.locator(".chip", { hasText: "Unfunded only" }).click();
  await page.waitForTimeout(250);
  const unfundedCount = await renderedCount();
  const expectedUnfunded = data.hotspots.filter((h) => (expectedFunded8[h.id] || []).length === 0).length;
  assert(11, '"Unfunded only" matches actual unfunded count (all funded post auto-allocate ⇒ 0)',
    unfundedCount === expectedUnfunded, `rendered=${unfundedCount} expected=${expectedUnfunded}`);

  await page.locator(".chip", { hasText: "Unfunded only" }).click();
  await page.waitForTimeout(250);
  await page.locator(".chip", { hasText: "All" }).click();
  await page.waitForTimeout(250);
  const allCount = await renderedCount();
  assert(11, '"All" restores every pin', allCount === data.hotspots.length, `rendered=${allCount} total=${data.hotspots.length}`);
  await shot(11);

  // ---------------- STEP 12 (not in video) ----------------
  await page.locator('input[placeholder="Search a blackspot or road"]').fill("Veerasandra");
  await page.waitForTimeout(150);
  await page.locator(".search-result-row", { hasText: "Veerasandra" }).click();
  await page.waitForTimeout(2100);

  await page.setViewportSize({ width: 1024, height: 768 });
  await page.waitForTimeout(400);
  const sheetBox1024 = await page.locator(".location-sheet").boundingBox();
  const pillBox1024 = await page.locator(".budget-pill").boundingBox();
  const noOverlap1024 = sheetBox1024 && pillBox1024 &&
    (pillBox1024.y + pillBox1024.height <= sheetBox1024.y || sheetBox1024.y + sheetBox1024.height <= pillBox1024.y);
  assert(12, "1024×768: sheet and pill don't overlap", noOverlap1024,
    `sheet=${JSON.stringify(sheetBox1024)} pill=${JSON.stringify(pillBox1024)}`);
  await shot("12a");

  await page.setViewportSize({ width: 420, height: 800 });
  await page.waitForTimeout(400);
  const sheetBox420 = await page.locator(".location-sheet").boundingBox();
  const pillBox420 = await page.locator(".budget-pill").boundingBox();
  const sheetFullWidth420 = sheetBox420 && Math.abs(sheetBox420.width - 420) < 10;
  assert(12, "420px wide: sheet goes full-width", sheetFullWidth420, JSON.stringify(sheetBox420));
  const pillAboveSheet420 = sheetBox420 && pillBox420 && pillBox420.y + pillBox420.height <= sheetBox420.y + 4;
  assert(12, "420px wide: pill sits above the sheet, no overlap", pillAboveSheet420,
    `sheet=${JSON.stringify(sheetBox420)} pill=${JSON.stringify(pillBox420)}`);
  await shot("12b");

  // ---------------- GLOBAL CHECKS ----------------
  assert("G", "No console errors across the whole run", consoleErrors.length === 0, consoleErrors.join(" | "));
  assert("G", "No uncaught page errors", pageErrors.length === 0, pageErrors.join(" | "));

  await browser.close();

  // ---------------- REPORT ----------------
  console.log("\n\n=== PASS/FAIL TABLE ===");
  console.log("| Step | Check | Result | Detail |");
  console.log("|---|---|---|---|");
  for (const r of results) {
    console.log(`| ${r.step} | ${r.name} | ${r.pass ? "PASS" : "FAIL"} | ${(r.detail || "").replace(/\|/g, "/")} |`);
  }
  const failCount = results.filter((r) => !r.pass).length;
  console.log(`\n${results.length - failCount}/${results.length} checks passed.`);
  fs.writeFileSync(path.join(QA_DIR, "results.json"), JSON.stringify({ results, consoleErrors, pageErrors }, null, 2));
  process.exit(failCount > 0 ? 1 : 0);
}

run().catch((err) => {
  console.error("QA run crashed:", err);
  process.exit(2);
});
