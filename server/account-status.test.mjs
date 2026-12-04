import assert from "node:assert/strict";
import test from "node:test";
import { isBlockedAccountStatus, standingKind, statusForAction } from "./account-status.mjs";

test("blocked statuses cover inactive, blacklist, and under review", () => {
  assert.equal(isBlockedAccountStatus("active"), false);
  assert.equal(isBlockedAccountStatus("pending"), false);
  assert.equal(isBlockedAccountStatus("inactive"), true);
  assert.equal(isBlockedAccountStatus("blacklisted"), true);
  assert.equal(isBlockedAccountStatus("under_review"), true);
  assert.equal(isBlockedAccountStatus("restricted"), true);
  assert.equal(isBlockedAccountStatus("suspended"), true);
});

test("admin actions map to distinct stored statuses", () => {
  assert.equal(statusForAction("restore"), "active");
  assert.equal(statusForAction("inactive"), "inactive");
  assert.equal(statusForAction("blacklist"), "blacklisted");
  assert.equal(statusForAction("under_review"), "under_review");
  assert.equal(standingKind("blacklist"), "Blacklist");
  assert.equal(standingKind("under_review"), "Under review");
  assert.equal(standingKind("inactive"), "Inactive");
});
