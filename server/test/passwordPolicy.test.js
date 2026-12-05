const assert = require("node:assert/strict");
const { test } = require("node:test");
const isValidPassword = require("../src/utils/passwordPolicy");

test("accepts passwords that meet the length and character requirements", () => {
  assert.equal(isValidPassword("Strong-test-password-456"), true);
});

test("rejects passwords missing uppercase, lowercase, or special characters", () => {
  assert.equal(isValidPassword("alllowercase-password"), false);
  assert.equal(isValidPassword("ALLUPPERCASE-PASSWORD"), false);
  assert.equal(isValidPassword("NoSpecialCharacter123"), false);
});

test("rejects passwords outside the allowed length", () => {
  assert.equal(isValidPassword("Aa!short"), false);
  assert.equal(isValidPassword(`Aa!${"x".repeat(126)}`), false);
  assert.equal(isValidPassword(null), false);
});
