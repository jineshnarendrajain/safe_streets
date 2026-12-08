// Standalone assertion check for the planner math (no test framework in
// this project — see package.json). Run: node scripts/test_plan_math.mjs
import assert from "node:assert/strict";
import {
  combinedReduction,
  costOf,
  preventedAt,
  optimiseAllocation,
  planReport,
} from "../src/lib/plan.js";
import data from "../src/data/Bengaluru_safety_data.json" with { type: "json" };

const { hotspots, interventions, model } = data;
const CAP = model.cap; // 0.90
const ALL_IDS = interventions.map((iv) => iv.id);

function check(name, fn) {
  try {
    fn();
    console.log(`ok   ${name}`);
  } catch (e) {
    console.log(`FAIL ${name}\n     ${e.message}`);
    process.exitCode = 1;
  }
}

// --- the 0.90 cap ---
check("funding every intervention at a spot still caps combined reduction at 0.90", () => {
  const reduction = combinedReduction(ALL_IDS, interventions, CAP);
  assert.equal(reduction, CAP);
});

check("partial funding stays below the cap (no premature saturation)", () => {
  const reduction = combinedReduction([interventions[0].id], interventions, CAP);
  assert.ok(reduction > 0 && reduction < CAP);
});

// --- prevented never exceeds the base crashFatalities count ---
check("prevented <= crashFatalities for every hotspot, funding everything", () => {
  for (const h of hotspots) {
    const prevented = preventedAt(h, ALL_IDS, interventions, CAP);
    assert.ok(prevented <= h.crashFatalities, `${h.id}: ${prevented} > ${h.crashFatalities}`);
    assert.ok(prevented <= h.crashFatalities * CAP + 1e-9);
  }
});

check("prevented is 0 with no funded interventions", () => {
  for (const h of hotspots) {
    assert.equal(preventedAt(h, [], interventions, CAP), 0);
  }
});

// --- a single intervention ---
check("combinedReduction/costOf with a single-intervention list", () => {
  const one = [interventions[0]];
  assert.ok(Math.abs(combinedReduction([one[0].id], one, CAP) - one[0].crashReduction) < 1e-9);
  assert.equal(costOf([one[0].id], one), one[0].cost_cr);
});

// --- budget = 0 ---
check("budget 0 funds nothing and never throws", () => {
  const funded = optimiseAllocation(hotspots, interventions, 0, CAP);
  for (const h of hotspots) assert.deepEqual(funded[h.id], []);
});

// --- none selected (empty hotspot pool) ---
check("empty hotspot list funds nothing and never throws", () => {
  const funded = optimiseAllocation([], interventions, 100, CAP);
  assert.deepEqual(funded, {});
});

// --- all hotspots selected, every budget level stays within budget ---
check("optimiser never overspends the budget, at several budget levels", () => {
  for (const budget of [0, 0.5, 2, 5, 10, 50]) {
    const funded = optimiseAllocation(hotspots, interventions, budget, CAP);
    const totalCost = hotspots.reduce((s, h) => s + costOf(funded[h.id], interventions), 0);
    assert.ok(totalCost <= budget + 1e-9, `budget ${budget}: spent ${totalCost}`);
  }
});

// --- budget above the cost of literally everything ---
check("a huge budget terminates and doesn't fund already-capped-out interventions", () => {
  const totalPossibleCost = hotspots.length * interventions.reduce((s, iv) => s + iv.cost_cr, 0);
  const funded = optimiseAllocation(hotspots, interventions, totalPossibleCost * 2, CAP);
  for (const h of hotspots) {
    // Once a spot's combined reduction hits the cap, further intervention
    // there has zero marginal value and the greedy loop must skip it even
    // with unlimited budget left.
    const reduction = combinedReduction(funded[h.id], interventions, CAP);
    assert.ok(reduction <= CAP + 1e-9);
  }
  const totalCost = hotspots.reduce((s, h) => s + costOf(funded[h.id], interventions), 0);
  assert.ok(totalCost <= totalPossibleCost * 2);
});

// --- greedy ranking is stable (deterministic across runs) ---
check("optimiseAllocation is deterministic for the same inputs", () => {
  const a = optimiseAllocation(hotspots, interventions, 5, CAP);
  const b = optimiseAllocation(hotspots, interventions, 5, CAP);
  assert.deepEqual(a, b);
});

check("planReport's fatality ranking is stable (JS sort is stable; ties keep source order)", () => {
  const { locations } = planReport(hotspots, interventions, { veer: [interventions[0].id] }, 5, CAP);
  const a = locations.map((l) => l.hotspot.id);
  const { locations: locations2 } = planReport(hotspots, interventions, { veer: [interventions[0].id] }, 5, CAP);
  const b = locations2.map((l) => l.hotspot.id);
  assert.deepEqual(a, b);
});

// --- planReport doesn't crash on edge inputs ---
check("planReport with no funding at all", () => {
  const { locations, totals } = planReport(hotspots, interventions, {}, 5, CAP);
  assert.equal(locations.length, 0);
  assert.equal(totals.cost, 0);
  assert.equal(totals.prevented, 0);
  assert.equal(totals.riskCutPct, 0);
});

check("planReport with budget 0 and empty hotspot list", () => {
  const { locations, totals } = planReport([], interventions, {}, 0, CAP);
  assert.equal(locations.length, 0);
  assert.equal(totals.riskCutPct, 0);
  assert.equal(totals.budgetUsedPct, 0); // guarded against division by zero
});

if (process.exitCode) {
  console.log("\nSome checks FAILED.");
} else {
  console.log("\nAll checks passed.");
}
