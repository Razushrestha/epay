import assert from "node:assert/strict";
import test from "node:test";
import { ticketNumber, withTicketNumber } from "./ticket-number.mjs";

test("formats a support ticket number from the numeric id", () => {
  assert.equal(ticketNumber(42), "TKT-000042");
  assert.equal(withTicketNumber({ id: 7, subject: "Help" }).ticket_number, "TKT-000007");
});
