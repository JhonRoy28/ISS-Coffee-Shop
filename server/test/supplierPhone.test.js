const assert = require("node:assert/strict");
const { test } = require("node:test");
const getSupplierPhoneError = require("../src/utils/supplierPhone");

test("validates phone digits against the selected country without a leading zero", () => {
  assert.equal(getSupplierPhoneError("9171234567", "PH"), "");
  assert.match(getSupplierPhoneError("09171234567", "PH"), /must not start with 0/i);
  assert.match(getSupplierPhoneError("9171234567", ""), /choose the country/i);
  assert.match(getSupplierPhoneError("9171234567", "ZZ"), /choose the country/i);
  assert.match(getSupplierPhoneError("91 7123 4567", "PH"), /digits only/i);
});
