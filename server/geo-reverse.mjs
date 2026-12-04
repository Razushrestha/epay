import { parseGeoPoint, placeFromNominatim } from "./nepal-address.mjs";

const cache = new Map();
const CACHE_MS = 6 * 60 * 60 * 1000;

function cacheKey(lat, lng) {
  return `${Number(lat).toFixed(4)},${Number(lng).toFixed(4)}`;
}

export async function searchNominatim(query) {
  const q = String(query || "")
    .replace(/\s+/g, " ")
    .trim();
  if (q.length < 3) return { ok: false };
  const key = `q:${q.toLowerCase()}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;

  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "1");
  url.searchParams.set("countrycodes", "np");
  url.searchParams.set("q", q);
  try {
    const res = await fetch(url, {
      headers: {
        Accept: "application/json",
        "Accept-Language": "en",
        "User-Agent": "MeroAuction/1.0 (https://meroauction.com; address-autofill)",
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return { ok: false };
    const rows = await res.json();
    const geo = parseGeoPoint(rows?.[0]?.lat, rows?.[0]?.lon);
    const value =
      geo.ok && geo.value
        ? { ok: true, latitude: geo.value.latitude, longitude: geo.value.longitude }
        : { ok: false };
    cache.set(key, { at: Date.now(), value });
    return value;
  } catch {
    return { ok: false };
  }
}

export async function reverseNominatim(latitude, longitude) {
  const geo = parseGeoPoint(latitude, longitude);
  if (!geo.ok || !geo.value) return { ok: false, error: geo.error || "Turn on location and try again." };
  const key = cacheKey(geo.value.latitude, geo.value.longitude);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return { ok: true, place: hit.place };

  async function lookup(zoom) {
    const url = new URL("https://nominatim.openstreetmap.org/reverse");
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("lat", String(geo.value.latitude));
    url.searchParams.set("lon", String(geo.value.longitude));
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("zoom", String(zoom));
    const res = await fetch(url, {
      headers: {
        Accept: "application/json",
        "Accept-Language": "en",
        "User-Agent": "MeroAuction/1.0 (https://meroauction.com; address-autofill)",
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    return res.json();
  }

  const fine = await lookup(18);
  let wide = null;
  const finePlace = placeFromNominatim(fine);
  if (!finePlace.city || !finePlace.region) {
    await new Promise((resolve) => setTimeout(resolve, 1100));
    wide = await lookup(14);
  }
  const widePlace = placeFromNominatim(wide);
  const place = {
    line1: finePlace.line1 || widePlace.line1,
    line2: finePlace.line2 || widePlace.line2,
    city: finePlace.city || widePlace.city,
    region: finePlace.region || widePlace.region,
  };
  if (!place.line1) return { ok: false, error: "Could not read a street for this pin." };
  cache.set(key, { at: Date.now(), place });
  return { ok: true, place };
}
