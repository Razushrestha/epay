import assert from "node:assert/strict";
import test from "node:test";
import { BANK_ACCOUNT_ERROR, bankDetailsError, parseBankDetails } from "./bank-details.mjs";

test("accepts structured Nepal bank details", () => {
  assert.equal(
    bankDetailsError({
      holderName: "Raju Shrestha",
      bankName: "NMB Bank",
      accountNumber: "12345678901",
      branch: "Thamel",
    }),
    "",
  );
});

test("rejects a short account number and maps a saved JSON blob", () => {
  assert.equal(bankDetailsError({ holderName: "Raju Shrestha", bankName: "NMB Bank", accountNumber: "123" }), BANK_ACCOUNT_ERROR);
  const parsed = parseBankDetails({ holderName: "Raju Shrestha", bankName: "nmb bank", accountNumber: "12345678901" });
  assert.equal(parsed.bankName, "NMB Bank");
});
