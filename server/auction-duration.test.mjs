import assert from "node:assert/strict";
import test from "node:test";
import { auctionMinutesFromPayload, legacyAuctionHours } from "./auction-duration.mjs";

test("accepts 1 minute and 5 minute auctions", () => {
  assert.equal(auctionMinutesFromPayload({ auction_duration_minutes: 1 }), 1);
  assert.equal(auctionMinutesFromPayload({ auction_duration_minutes: 5 }), 5);
});

test("custom days and hours still work via minutes", () => {
  assert.equal(auctionMinutesFromPayload({ auction_duration_minutes: 2 * 24 * 60 + 90 }), 2970);
});

test("legacy hour payloads convert to minutes", () => {
  assert.equal(auctionMinutesFromPayload({ auction_duration: 1 }), 60);
  assert.equal(auctionMinutesFromPayload({ auction_duration: 168 }), 10080);
});

test("falls back to stored listing minutes then hours", () => {
  assert.equal(auctionMinutesFromPayload({}, { auction_duration_minutes: 5 }), 5);
  assert.equal(auctionMinutesFromPayload({}, { auction_duration: 24 }), 1440);
});

test("legacy hours column never stores a zero-hour 5 minute auction as 7 days", () => {
  assert.equal(legacyAuctionHours(5), 1);
  assert.equal(legacyAuctionHours(90), 2);
});
