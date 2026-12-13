// Planner math: combined reduction, cost, prevented fatalities, and the
// illustrative problem-highlight geometry per hotspot.

export const HIGHLIGHT_BY_INTERVENTION = {
  foot: "footpath",
  signal: "crossing",
  table: "crossing",
  median: "crossing",
  grade: "crossing",
  light: "unlit",
};

// Shared pin/sheet status classification: unsafe / at-risk / safe / funded.
// Funded always reads safe. Where a real detection verdict exists, use it;
// otherwise fall back to the same crash-fatality tiering the pre-redesign
// UI used — never invent a verdict the data doesn't support.
export function statusOf(hotspot, funded) {
  if (funded) return "funded";
  const band = hotspot.detection?.band;
  if (band === "Safe") return "safe";
  if (band === "At-risk") return "at-risk";
  if (band === "Unsafe") return "unsafe";
  return hotspot.crashFatalities >= 11 ? "unsafe" : "at-risk";
}

export function combinedReduction(fundedIds, interventions, cap) {
  const ids = new Set(fundedIds);
  let keep = 1;
  for (const iv of interventions) {
    if (ids.has(iv.id)) keep *= 1 - iv.crashReduction;
  }
  return Math.min(1 - keep, cap);
}

export function costOf(fundedIds, interventions) {
  const ids = new Set(fundedIds);
  return interventions
    .filter((iv) => ids.has(iv.id))
    .reduce((sum, iv) => sum + iv.cost_cr, 0);
}

export function preventedAt(hotspot, fundedIds, interventions, cap) {
  return hotspot.crashFatalities * combinedReduction(fundedIds, interventions, cap);
}

export function resolvedHighlights(fundedIds) {
  const resolved = { footpath: false, crossing: false, unlit: false };
  for (const id of fundedIds) {
    const kind = HIGHLIGHT_BY_INTERVENTION[id];
    if (kind) resolved[kind] = true;
  }
  return resolved;
}

// Greedy best-value allocator: repeatedly funds whichever (hotspot,
// intervention) pair gives the most marginal fatalities prevented per
// rupee, among options that still fit the remaining budget, recomputing
// marginal value each round since combined reduction has diminishing
// returns. Stops when nothing left fits. Works off the risk data in the
// file (crashFatalities counts + FHWA reduction %), not a predictive model.
// crashFatalities is a BTP blackspot crash-fatality count, not confirmed
// pedestrian-specific for every spot — see meta.honesty in the data file.
export function optimiseAllocation(hotspots, interventions, budget, cap) {
  const funded = Object.fromEntries(hotspots.map((h) => [h.id, []]));
  let remaining = budget;

  // Small problem size (hotspots x interventions) — a plain rescan each
  // round is simplest and fast enough; no need for a priority queue.
  for (;;) {
    let best = null;
    for (const h of hotspots) {
      const current = combinedReduction(funded[h.id], interventions, cap);
      for (const iv of interventions) {
        if (funded[h.id].includes(iv.id) || iv.cost_cr > remaining) continue;
        const next = combinedReduction([...funded[h.id], iv.id], interventions, cap);
        const marginal = h.crashFatalities * (next - current);
        const ratio = marginal / iv.cost_cr;
        if (marginal > 0 && (!best || ratio > best.ratio)) {
          best = { hotspotId: h.id, ivId: iv.id, ratio, cost: iv.cost_cr };
        }
      }
    }
    if (!best) break;
    funded[best.hotspotId] = [...funded[best.hotspotId], best.ivId];
    remaining -= best.cost;
  }

  return funded;
}

// Builds the "Recommended plan" report: per funded location, the fixes
// chosen, cost, prevented fatalities and a one-line rationale; plus
// city-wide totals. Pure function of current funding state, so it's always
// in sync with manual toggles or the optimiser.
export function planReport(hotspots, interventions, fundedByHotspot, budget, cap) {
  const byFatalDesc = [...hotspots].sort((a, b) => b.crashFatalities - a.crashFatalities);
  const rankById = Object.fromEntries(byFatalDesc.map((h, i) => [h.id, i + 1]));

  const locations = hotspots
    .map((h) => {
      const fundedIds = fundedByHotspot[h.id] || [];
      if (fundedIds.length === 0) return null;
      const funded = interventions.filter((iv) => fundedIds.includes(iv.id));
      const cost = costOf(fundedIds, interventions);
      const reduction = combinedReduction(fundedIds, interventions, cap);
      const prevented = h.crashFatalities * reduction;
      const rationale =
        `Ranked #${rankById[h.id]} of ${hotspots.length} by fatalities (${h.crashFatalities}) — ` +
        `funds a ${Math.round(reduction * 100)}% risk cut for ₹${cost.toFixed(2)} cr ` +
        `(${(prevented / cost).toFixed(1)} prevented per ₹ cr).`;
      return { hotspot: h, funded, cost, reduction, prevented, rationale };
    })
    .filter(Boolean)
    .sort((a, b) => b.prevented - a.prevented);

  const totalCost = hotspots.reduce((s, h) => s + costOf(fundedByHotspot[h.id] || [], interventions), 0);
  const totalPrevented = hotspots.reduce((s, h) => s + preventedAt(h, fundedByHotspot[h.id] || [], interventions, cap), 0);
  const totalFatal = hotspots.reduce((s, h) => s + h.crashFatalities, 0);

  return {
    locations,
    totals: {
      cost: totalCost,
      budget,
      budgetUsedPct: budget > 0 ? (totalCost / budget) * 100 : 0,
      prevented: totalPrevented,
      totalFatal,
      riskCutPct: totalFatal > 0 ? (totalPrevented / totalFatal) * 100 : 0,
    },
  };
}

// Illustrative overlays only — offsets are fixed, not surveyed geometry.
export function highlightFeatures(hotspot, resolved) {
  const { lat, lon } = hotspot;
  const dLat = 0.00045;
  const dLon = 0.0006;
  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: { kind: "footpath", resolved: resolved.footpath },
        geometry: {
          type: "LineString",
          coordinates: [
            [lon - dLon * 2, lat + dLat],
            [lon + dLon * 2, lat + dLat],
          ],
        },
      },
      {
        type: "Feature",
        properties: { kind: "crossing", resolved: resolved.crossing },
        geometry: { type: "Point", coordinates: [lon, lat] },
      },
      {
        type: "Feature",
        properties: { kind: "unlit", resolved: resolved.unlit },
        geometry: {
          type: "LineString",
          coordinates: [
            [lon - dLon * 2.5, lat - dLat],
            [lon + dLon * 2.5, lat - dLat],
          ],
        },
      },
    ],
  };
}
