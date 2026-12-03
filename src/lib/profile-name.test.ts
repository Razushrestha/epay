import assert from "node:assert/strict";
import test from "node:test";
import { profileNamePayload } from "./profile-name";

test("typed first and last names win over a leftover display name", () => {
  assert.deepEqual(
    profileNamePayload({ firstName: "Rajan", lastName: "Shrestha", fullName: "kabzayr" }),
    { firstName: "Rajan", lastName: "Shrestha" },
  );
});

test("falls back to splitting full name when first and last are empty", () => {
  assert.deepEqual(profileNamePayload({ firstName: "", lastName: "", fullName: "Rajan Shrestha" }), {
    firstName: "Rajan",
    lastName: "Shrestha",
  });
});
