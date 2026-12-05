const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  getInventoryOptimization,
} = require("../src/utils/inventoryOptimization");

test("inventory optimization applies review stock and estimates reducible carrying cost", () => {
  const result = getInventoryOptimization({
    item: { quantity: 100, unitCost: 2 },
    reorderPoint: {
      status: "ready",
      safetyStock: 10,
      reviewSafetyStock: 20,
      recommendedReorderPoint: 25,
      forecastDailyDemand: 1,
    },
  });

  assert.equal(result.minimumStock, 10);
  assert.equal(result.targetStock, 25);
  assert.equal(result.maximumStock, 65);
  assert.equal(result.reducibleQuantity, 35);
  assert.equal(result.currentInventoryValue, 200);
  assert.equal(result.annualCarryingCostEstimate, 50);
  assert.equal(result.reducibleInventoryValue, 70);
  assert.equal(result.reducibleAnnualCarryingCostEstimate, 17.5);
});

test("inventory optimization withholds stock-reduction advice until history is sufficient", () => {
  const result = getInventoryOptimization({
    item: { quantity: 100, unitCost: 2 },
    reorderPoint: { status: "insufficient-history" },
  });

  assert.equal(result.currentInventoryValue, 200);
  assert.equal(result.annualCarryingCostEstimate, 50);
  assert.equal(result.maximumStock, null);
  assert.equal(result.reducibleInventoryValue, null);
});
