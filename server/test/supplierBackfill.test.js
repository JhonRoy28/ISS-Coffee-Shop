const assert = require("node:assert/strict");
const { test } = require("node:test");
const planSupplierBackfill = require("../src/utils/supplierBackfill");

test("backfill links only a unique supplier-name match and preserves legacy text", () => {
  const supplierId = "supplier-1";
  const plan = planSupplierBackfill(
    [{ _id: supplierId, name: "  Local Roaster " }],
    [{ _id: "item-1", supplier: "local roaster", supplierId: null }]
  );

  assert.equal(plan.operations.length, 1);
  assert.deepEqual(plan.operations[0].updateOne.update, {
    $set: { supplierId },
  });
  assert.deepEqual(plan.operations[0].updateOne.filter, {
    _id: "item-1",
    supplierId: null,
  });
  assert.equal(plan.ambiguous, 0);
  assert.equal(plan.unmatched, 0);
});

test("backfill skips ambiguous, unmatched, blank, and already-linked items", () => {
  const plan = planSupplierBackfill(
    [
      { _id: "supplier-1", name: "Local Roaster" },
      { _id: "supplier-2", name: " local roaster " },
    ],
    [
      { _id: "item-1", supplier: "Local Roaster" },
      { _id: "item-2", supplier: "Unknown Supplier" },
      { _id: "item-3", supplier: "" },
      { _id: "item-4", supplier: "Local Roaster", supplierId: "already-linked" },
    ]
  );

  assert.equal(plan.operations.length, 0);
  assert.equal(plan.ambiguous, 1);
  assert.equal(plan.unmatched, 1);
});
