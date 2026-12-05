import assert from "node:assert/strict";
import test from "node:test";
import { categorySubtreeSql, liveCatalogSql, statusClause } from "./m2-listings.mjs";
import { auctionMinutesFromPayload } from "./auction-duration.mjs";

test("catalog browse includes pending listings so they show on every device", () => {
  const sql = liveCatalogSql();
  assert.match(sql, /moderation_status IN \('approved', 'pending'\)/);
  assert.doesNotMatch(sql, /moderation_status = 'approved'/);
  assert.match(sql, /format IN \('auction', 'both'\)/);
  assert.equal(statusClause(false), sql);
});

test("completed browse is sold or ended only", () => {
  assert.equal(statusClause(true), `l.status IN ('sold', 'ended')`);
});

test("category browse includes child categories without nested-set columns", () => {
  const sql = categorySubtreeSql("c", "$3");
  assert.match(sql, /WITH RECURSIVE cat_tree/);
  assert.match(sql, /child\.parent_id = cat_tree\.id/);
  assert.match(sql, /\$3::int/);
  assert.doesNotMatch(sql, /lft/);
});

test("a 5 minute auction is stored as 5 minutes not 7 days", () => {
  assert.equal(auctionMinutesFromPayload({ auction_duration_minutes: 5 }), 5);
  assert.notEqual(auctionMinutesFromPayload({ auction_duration_minutes: 5 }), 10080);
});
