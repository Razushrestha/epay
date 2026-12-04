import assert from "node:assert/strict";
import test from "node:test";
import {
  CITY_ERROR,
  GEO_NEPAL_ERROR,
  STREET_ERROR,
  WARD_ERROR,
  addressFormatError,
  canonicalizeCity,
  canonicalizeWard,
  googleMapsUrl,
  parseGeoPoint,
  placeFromNominatim,
} from "./nepal-address.mjs";

test("accepts a Nepal street, city, and ward without an external lookup", () => {
  assert.equal(
    addressFormatError({
      fullName: "Raju Shrestha",
      line1: "12 Thamel Marg",
      line2: "Near Garden",
      city: "kathmandu",
      region: "Ward 5",
    }),
    "",
  );
  assert.equal(canonicalizeCity("kathmandu"), "Kathmandu");
  assert.equal(canonicalizeWard("Ward 5"), "5");
});

test("rejects free-typed city, province as ward, and street without a number", () => {
  assert.equal(addressFormatError({ fullName: "A", line1: "12 Thamel Marg", city: "Gotham", region: "5" }), CITY_ERROR);
  assert.equal(addressFormatError({ fullName: "A", line1: "12 Thamel Marg", city: "Kathmandu", region: "Bagmati" }), WARD_ERROR);
  assert.equal(addressFormatError({ fullName: "A", line1: "Thamel", city: "Kathmandu", region: "5" }), STREET_ERROR);
});

test("accepts a Nepal GPS pin and rejects a pin outside Nepal", () => {
  const pin = parseGeoPoint(27.7172, 85.324, 12);
  assert.equal(pin.ok, true);
  assert.equal(pin.value.latitude, 27.7172);
  assert.equal(parseGeoPoint(40.7, -74.0).error, GEO_NEPAL_ERROR);
  assert.equal(googleMapsUrl(27.7172, 85.324), "https://www.google.com/maps?q=27.7172,85.324");
});

test("fills street and Kathmandu city from an OpenStreetMap place", () => {
  const place = placeFromNominatim({
    display_name: "12 Thamel Marg, Kathmandu, Nepal",
    address: {
      house_number: "12",
      road: "Thamel Marg",
      city: "Kathmandu Metropolitan City",
      suburb: "Ward 5",
      amenity: "Garden Cafe",
    },
  });
  assert.equal(place.line1, "12 Thamel Marg");
  assert.equal(place.city, "Kathmandu");
  assert.equal(place.region, "5");
  assert.equal(place.line2, "Garden Cafe");
  const fromDistrict = placeFromNominatim({
    address: { road: "Kholagaal Marg", city_district: "Kathmandu-02" },
  });
  assert.equal(fromDistrict.city, "Kathmandu");
  assert.equal(fromDistrict.region, "2");
  const fromDisplay = placeFromNominatim({
    display_name: "Lal Darbar Marg, Kathmandu-01, Kathmandu Metropolitan City, Nepal",
    address: { road: "Lal Darbar Marg" },
  });
  assert.equal(fromDisplay.city, "Kathmandu");
  assert.equal(fromDisplay.region, "1");
});
