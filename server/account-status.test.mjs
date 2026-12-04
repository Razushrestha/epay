import assert from "node:assert/strict";
import test from "node:test";
import { isBlockedAccountStatus, standingActionError, standingKind, statusForAction } from "./account-status.mjs";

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

test("admin cannot blacklist or restrict their own account", () => {
  const admin = { id: 7, public_id: "aaa", is_staff: true };
  assert.equal(standingActionError("blacklist", admin, { id: 7, public_id: "aaa" }), "You cannot blacklist your own account.");
  assert.equal(standingActionError("restrict", admin, { id: 7, public_id: "aaa" }), "You cannot apply this standing action to your own account.");
  assert.equal(standingActionError("restore", admin, { id: 7, public_id: "aaa" }), null);
  assert.equal(standingActionError("blacklist", admin, { id: 8, public_id: "bbb", is_staff: false }), null);
  assert.equal(standingActionError("blacklist", admin, { id: 9, public_id: "ccc", is_staff: true }), "You cannot blacklist a staff account.");
});
