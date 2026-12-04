/** Format-only Nepal address checks. These do not geocode or prove a place exists. */

export const STREET_ERROR = "Enter a street with a house or plot number (at least 8 characters).";
export const LANDMARK_ERROR = "Enter a landmark of at least 5 letters, or leave it blank.";
export const CITY_ERROR = "Choose a Nepal city from the list.";
export const WARD_ERROR = "Choose a ward from 1 to 32.";
export const ADDRESS_NAME_ERROR = "Enter the full name for this address.";
export const GEO_ERROR = "Turn on location and try again. We could not read a valid pin.";
export const GEO_NEPAL_ERROR = "The pin must be inside Nepal.";

export const NEPAL_CITIES = [
  "Amargadhi",
  "Baglung",
  "Banepa",
  "Bardibas",
  "Belbari",
  "Bhadrapur",
  "Bhaktapur",
  "Bharatpur",
  "Bhimdatta",
  "Bhojpur",
  "Bidur",
  "Biratnagar",
  "Birendranagar",
  "Birgunj",
  "Birtamod",
  "Budhanilkantha",
  "Butwal",
  "Byas",
  "Chandragiri",
  "Changunarayan",
  "Dakshinkali",
  "Damak",
  "Dhangadhi",
  "Dhankuta",
  "Dharan",
  "Dhulikhel",
  "Dipayal Silgadhi",
  "Gaur",
  "Ghorahi",
  "Godawari",
  "Gokarneshwor",
  "Hetauda",
  "Ilam",
  "Inaruwa",
  "Itahari",
  "Jaleshwor",
  "Janakpur",
  "Jitpursimara",
  "Kageshwori Manohara",
  "Kalaiya",
  "Kapilvastu",
  "Kathmandu",
  "Kirtipur",
  "Kohalpur",
  "Lahan",
  "Lalitpur",
  "Lamahi",
  "Madhyapur Thimi",
  "Mahalaxmi",
  "Malangwa",
  "Mechinagar",
  "Nagarjun",
  "Nepalgunj",
  "Panauti",
  "Phidim",
  "Pokhara",
  "Putalibazar",
  "Rajbiraj",
  "Shankharapur",
  "Siddharthanagar",
  "Sindhuli",
  "Siraha",
  "Suryabinayak",
  "Tarakeshwor",
  "Tansen",
  "Tikapur",
  "Tokha",
  "Triyuga",
  "Tulsipur",
  "Urlabari",
  "Waling",
] as const;

export const NEPAL_WARDS = Array.from({ length: 32 }, (_, i) => String(i + 1));

const PLACE_CHARS = /^[A-Za-z0-9][A-Za-z0-9 .,'/#-]{4,79}$/;

function tidyPlace(value: string) {
  return String(value ?? "").trim().replace(/\s+/g, " ");
}

export function canonicalizeCity(value: string) {
  const needle = tidyPlace(value).toLowerCase();
  return NEPAL_CITIES.find((city) => city.toLowerCase() === needle) || "";
}

export function canonicalizeWard(value: string) {
  const digits = String(value ?? "").replace(/\D/g, "");
  if (!digits) return "";
  const n = Number(digits);
  if (n < 1 || n > 32) return "";
  return String(n);
}

export function cityError(value: string) {
  if (!canonicalizeCity(value)) return CITY_ERROR;
  return "";
}

export function wardError(value: string) {
  if (!canonicalizeWard(value)) return WARD_ERROR;
  return "";
}

export function streetError(value: string, opts: { hasPin?: boolean } = {}) {
  const text = tidyPlace(value);
  if (opts.hasPin) {
    if (text.length < 5 || !/\p{L}/u.test(text)) return STREET_ERROR;
    return "";
  }
  if (text.length < 8 || !PLACE_CHARS.test(text)) return STREET_ERROR;
  if (!/[A-Za-z]/.test(text) || !/\d/.test(text)) return STREET_ERROR;
  return "";
}

export function landmarkError(value: string) {
  const text = tidyPlace(value);
  if (!text) return "";
  if (text.length < 5 || !PLACE_CHARS.test(text) || !/[A-Za-z]/.test(text)) return LANDMARK_ERROR;
  return "";
}

export function addressFormatError(fields: {
  fullName?: string;
  line1?: string;
  line2?: string;
  city?: string;
  region?: string;
  latitude?: unknown;
  longitude?: unknown;
}) {
  if (!tidyPlace(fields.fullName ?? "")) return ADDRESS_NAME_ERROR;
  const hasPin = fields.latitude != null && fields.longitude != null && parseGeoPoint(fields.latitude, fields.longitude).ok;
  return (
    streetError(fields.line1 ?? "", { hasPin }) ||
    landmarkError(fields.line2 ?? "") ||
    cityError(fields.city ?? "") ||
    wardError(fields.region ?? "")
  );
}

/** Nepal bounding box. Device GPS only. No maps API. */
const NEPAL_LAT = { min: 26.3, max: 30.55 };
const NEPAL_LNG = { min: 80, max: 88.3 };

export function parseGeoPoint(latitude: unknown, longitude: unknown, accuracy?: unknown) {
  if (latitude == null && longitude == null) {
    return { ok: true as const, value: null, error: "" };
  }
  const lat = Number(latitude);
  const lng = Number(longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return { ok: false as const, value: null, error: GEO_ERROR };
  }
  if (lat < NEPAL_LAT.min || lat > NEPAL_LAT.max || lng < NEPAL_LNG.min || lng > NEPAL_LNG.max) {
    return { ok: false as const, value: null, error: GEO_NEPAL_ERROR };
  }
  const acc = accuracy == null || accuracy === "" ? null : Number(accuracy);
  return {
    ok: true as const,
    value: {
      latitude: Math.round(lat * 1e6) / 1e6,
      longitude: Math.round(lng * 1e6) / 1e6,
      accuracy: Number.isFinite(acc) ? Math.round(Number(acc)) : null,
    },
    error: "",
  };
}

export function googleMapsUrl(latitude: unknown, longitude: unknown) {
  const lat = Number(latitude);
  const lng = Number(longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return "";
  return `https://www.google.com/maps?q=${lat},${lng}`;
}

export function googleMapsSearchUrl(query: unknown) {
  const q = String(query ?? "").trim();
  if (!q) return "";
  return `https://www.google.com/maps?q=${encodeURIComponent(q)}`;
}

export function osmEmbedUrl(latitude: unknown, longitude: unknown, span = 0.012) {
  const lat = Number(latitude);
  const lng = Number(longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return "";
  const d = Math.max(0.004, Number(span) || 0.012);
  const bbox = `${lng - d},${lat - d},${lng + d},${lat + d}`;
  return `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(bbox)}&layer=mapnik&marker=${encodeURIComponent(`${lat},${lng}`)}`;
}

const CITY_ALIASES: Record<string, string> = {
  "काठमाडौँ": "Kathmandu",
  "काठमाडौं": "Kathmandu",
  "काठमाण्डु": "Kathmandu",
  "काठमाडौँ महानगरपालिका": "Kathmandu",
  "ललितपुर": "Lalitpur",
  "भक्तपुर": "Bhaktapur",
  "पोखरा": "Pokhara",
  "विराटनगर": "Biratnagar",
  "वीरगञ्ज": "Birgunj",
  "वीरगंज": "Birgunj",
  "भरतपुर": "Bharatpur",
  "धुलिखेल": "Dhulikhel",
  "कीर्तिपुर": "Kirtipur",
};

function guessCity(value: unknown) {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  const stripped = raw
    .replace(/[-_\s]*\d+$/g, "")
    .replace(/\s+(sub-metropolitan city|metropolitan city|municipality|n\.?p\.?)$/i, "")
    .trim();
  return (
    canonicalizeCity(raw) ||
    canonicalizeCity(stripped) ||
    CITY_ALIASES[raw] ||
    CITY_ALIASES[stripped] ||
    ""
  );
}

function extractCity(...parts: unknown[]) {
  for (const part of parts) {
    const hit = guessCity(part);
    if (hit) return hit;
  }
  const blob = parts.map((part) => String(part ?? "")).join(" ");
  const ranked = [...NEPAL_CITIES].sort((a, b) => b.length - a.length);
  for (const city of ranked) {
    const escaped = city.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`\\b${escaped}\\b`, "i").test(blob)) return city;
  }
  return "";
}

function extractWard(...parts: unknown[]) {
  for (const part of parts) {
    const text = String(part ?? "");
    const labeled = text.match(/\bward\s*(?:no\.?)?\s*(\d{1,2})\b/i);
    if (labeled) {
      const ward = canonicalizeWard(labeled[1]);
      if (ward) return ward;
    }
    const dashed = text.match(/\b[A-Za-z][A-Za-z .'-]*[- ](\d{1,2})\b/);
    if (dashed) {
      const ward = canonicalizeWard(dashed[1]);
      if (ward) return ward;
    }
    const ward = canonicalizeWard(text);
    if (ward) return ward;
  }
  return "";
}

export function placeFromNominatim(payload: {
  name?: string;
  display_name?: string;
  address?: Record<string, string>;
} | null) {
  const addr = payload?.address && typeof payload.address === "object" ? payload.address : {};
  const fields = Object.values(addr);
  const display = String(payload?.display_name || "");
  const house = String(addr.house_number || "").trim();
  const road = String(
    addr.road || addr.pedestrian || addr.residential || addr.path || addr.footway || addr.neighbourhood || "",
  ).trim();
  let line1 = [house, road].filter(Boolean).join(" ").replace(/\s+/g, " ");
  if (!line1) {
    line1 = String(payload?.name || display)
      .split(",")[0]
      .trim();
  }
  const landmark = String(addr.amenity || addr.tourism || addr.building || addr.shop || addr.office || "").trim();
  return {
    line1,
    line2: landmarkError(landmark) ? "" : landmark,
    city: extractCity(
      addr.city,
      addr.town,
      addr.municipality,
      addr.city_district,
      addr.county,
      addr.village,
      display,
      ...fields,
    ),
    region: extractWard(addr.suburb, addr.quarter, addr.city_district, addr.neighbourhood, display, ...fields),
  };
}
