// Shared app state. Floating components (map, sheet, budget pill, chips)
// all read/write here instead of threading props through App.jsx.
import { create } from "zustand";
import data from "./data/Bengaluru_safety_data.json";
import { optimiseAllocation } from "./lib/plan.js";
import { LIGHT_PRESET } from "./components/Map3D.jsx";

export const useStore = create((set, get) => ({
  // Hotspot coordinates resolved by geocoding at startup (id -> {lat, lon}).
  coords: {},
  setCoords: (coords) => set({ coords }),

  selectedId: null,
  select: (id) => set({ selectedId: id }),

  budget: 5,
  setBudget: (budget) => set({ budget }),

  fundedByHotspot: {},
  toggleIntervention: (hotspotId, ivId) =>
    set((s) => {
      const current = s.fundedByHotspot[hotspotId] || [];
      const next = current.includes(ivId)
        ? current.filter((id) => id !== ivId)
        : [...current, ivId];
      return { fundedByHotspot: { ...s.fundedByHotspot, [hotspotId]: next } };
    }),

  includedIds: new Set(data.hotspots.map((h) => h.id)),
  toggleIncludedOne: (hotspotId) =>
    set((s) => {
      const next = new Set(s.includedIds);
      next.has(hotspotId) ? next.delete(hotspotId) : next.add(hotspotId);
      return { includedIds: next };
    }),
  toggleIncludedAll: (hotspots) =>
    set((s) => {
      const allIncluded = hotspots.every((h) => s.includedIds.has(h.id));
      return { includedIds: allIncluded ? new Set() : new Set(hotspots.map((h) => h.id)) };
    }),

  isOptimising: false,
  runOptimiser: (hotspots) => {
    const { includedIds, budget } = get();
    const pool = hotspots.filter((h) => includedIds.has(h.id));
    if (pool.length === 0) return;
    set({ isOptimising: true });
    setTimeout(() => {
      set({
        fundedByHotspot: optimiseAllocation(pool, data.interventions, budget, data.model.cap),
        isOptimising: false,
        showReport: true,
      });
    }, 600);
  },

  basemap: LIGHT_PRESET,
  setBasemap: (basemap) => set({ basemap }),

  legendVisible: true,
  setLegendVisible: (v) => set({ legendVisible: v }),

  infoOpen: false,
  setInfoOpen: (v) => set({ infoOpen: v }),

  detectionOpen: false,
  setDetectionOpen: (v) => set({ detectionOpen: v }),

  showReport: false,
  setShowReport: (v) => set({ showReport: v }),
}));
