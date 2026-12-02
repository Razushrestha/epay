import assert from "node:assert/strict";
import test from "node:test";
import { decodeGetpayToken, getpayClientRequestId, getpayOprSecret, sameSecret } from "./getpay.mjs";

test("oprSecret matches the published NCHL test vector", () => {
  const oprKey = "4fa4c6b9-3f91-43e5-9b4f-319f68187ba5";
  const id = "0cc5b1a39f3c4cad864bc1c6a524534f";
  assert.equal(getpayOprSecret(oprKey, id), "FsNmsEdMIM6tH60Wmq7oxfd0kjoK2pxloT35YvHwjOM=");
});

test("decodeGetpayToken accepts JSON and id:oprSecret forms, and restores + from spaces", () => {
  const payload = Buffer.from(JSON.stringify({ id: "abc", oprSecret: "x+y" })).toString("base64");
  const spaced = payload.replace(/\+/g, " ");
  assert.deepEqual(decodeGetpayToken(spaced), { id: "abc", oprSecret: "x+y" });
  const colon = Buffer.from("txn:secretValue").toString("base64");
  assert.deepEqual(decodeGetpayToken(colon), { id: "txn", oprSecret: "secretValue" });
  assert.equal(decodeGetpayToken(""), null);
  assert.equal(decodeGetpayToken("%%%"), null);
});

test("sameSecret is length-safe", () => {
  assert.equal(sameSecret("aa", "aa"), true);
  assert.equal(sameSecret("aa", "bb"), false);
  assert.equal(sameSecret("aa", "a"), false);
});

test("clientRequestId is never empty", () => {
  assert.equal(getpayClientRequestId(41), "mero-41");
});

test("UAT PAP INFO decodes to NCHL test MID/TID", () => {
  const pap = "eyJpbnN0aXR1dGlvbklkIjoiMTI4IiwibWlkIjoiMTAwMDAwMDAxMjM0NTY0IiwidGlkIjoiMTIzMTMxMjMifQ==";
  const decoded = JSON.parse(Buffer.from(pap, "base64").toString("utf8"));
  assert.deepEqual(decoded, { institutionId: "128", mid: "100000001234564", tid: "12313123" });
});
