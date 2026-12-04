import assert from "node:assert/strict";
import test from "node:test";
import { MESSAGE_NUMBERS_ERROR, messageSendError } from "./message-policy.mjs";

test("blocks digits in member messages and allows plain text", () => {
  assert.equal(messageSendError("Is this still available?"), "");
  assert.equal(messageSendError("Call me at 9800000000"), MESSAGE_NUMBERS_ERROR);
  assert.equal(messageSendError("Room 12"), MESSAGE_NUMBERS_ERROR);
  assert.equal(messageSendError(""), "Write a message");
});
