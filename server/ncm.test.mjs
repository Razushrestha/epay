import assert from "node:assert/strict";
import test from "node:test";
import { matchBranch, webhookAuthorized } from "./ncm.mjs";

test("branch match uses city name", () => {
  const branches = [{ name: "POKHARA", code: "POKH1" }, { name: "TINKUNE", code: "TINK1" }];
  assert.equal(matchBranch(branches, "Pokhara"), "POKHARA");
  assert.equal(matchBranch(branches, "Kathmandu"), "");
});

test("webhook token must match the configured secret", () => {
  const prev = process.env.NCM_WEBHOOK_SECRET;
  process.env.NCM_WEBHOOK_SECRET = "ncm-test-secret";
  try {
    assert.equal(webhookAuthorized(new URLSearchParams("token=ncm-test-secret")), true);
    assert.equal(webhookAuthorized(new URLSearchParams("token=wrong")), false);
    assert.equal(webhookAuthorized(new URLSearchParams("")), false);
  } finally {
    if (prev == null) delete process.env.NCM_WEBHOOK_SECRET;
    else process.env.NCM_WEBHOOK_SECRET = prev;
  }
});
