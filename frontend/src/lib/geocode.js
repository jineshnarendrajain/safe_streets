// Geocodes each hotspot by name via the Mapbox Geocoding API at startup,
// caching results in localStorage so repeat loads don't re-query. Falls
// back to the seed lat/lon in the data file if geocoding fails or is
// unavailable.

const CACHE_KEY = "ss-geocode-cache-v1";
const BENGALURU_CENTER = "77.59,12.97";

function loadCache() {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY)) || {};
  } catch {
    return {};
  }
}

function saveCache(cache) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    // ignore, caching is best-effort
  }
}

async function geocodeOne(hotspot, token) {
  const query = `${hotspot.name}, ${hotspot.road}, Bengaluru, Karnataka`;
  const url =
    `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(query)}.json` +
    `?access_token=${token}&country=in&proximity=${BENGALURU_CENTER}&limit=1`;

  const res = await fetch(url);
  if (!res.ok) throw new Error(`geocoding failed: ${res.status}`);
  const json = await res.json();
  const [lon, lat] = json.features?.[0]?.center || [];
  if (lat == null || lon == null) throw new Error("no geocoding match");
  return { lat, lon };
}

// Returns { [hotspotId]: { lat, lon } }, geocoded where possible,
// falling back to each hotspot's seed coordinates otherwise.
export async function geocodeHotspots(hotspots, token) {
  const cache = loadCache();
  let cacheChanged = false;

  const results = await Promise.all(
    hotspots.map(async (h) => {
      if (cache[h.id]) return [h.id, cache[h.id]];
      try {
        const coord = await geocodeOne(h, token);
        cache[h.id] = coord;
        cacheChanged = true;
        return [h.id, coord];
      } catch {
        return [h.id, { lat: h.lat, lon: h.lon }];
      }
    })
  );

  if (cacheChanged) saveCache(cache);
  return Object.fromEntries(results);
}
