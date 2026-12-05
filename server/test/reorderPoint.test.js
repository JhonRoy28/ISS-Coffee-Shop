const assert = require("node:assert/strict");
const { test } = require("node:test");
const { getReorderPoint } = require("../src/utils/reorderPoint");

const now = new Date("2026-12-05T12:00:00.000Z");
const item = {
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  reorderLevel: 5,
  serviceLevel: 0.95,
};

const buildHistory = () => {
  const movements = [];
  for (let daysAgo = 59; daysAgo >= 0; daysAgo -= 1) {
    movements.push({
      type: "consumption",
      quantityDelta: daysAgo >= 30 ? -2 : -3,
      occurredAt: new Date(now.getTime() - daysAgo * 86_400_000),
    });
  }
  [4, 6, 5].forEach((actualLeadTimeDays, index) => {
    movements.push({
      type: "receipt",
      quantityDelta: 1,
      actualLeadTimeDays,
      occurredAt: new Date(now.getTime() - (index + 1) * 7 * 86_400_000),
    });
  });
  return movements;
};

test("reorder point uses demand and delivery variability, service level, and recent trend", () => {
  const movements = buildHistory();
  const deliveries = movements.filter((movement) => movement.type === "receipt");
  const recommendation = getReorderPoint({
    item,
    movements,
    leadTimeMovements: deliveries,
    supplierLeadTimeDays: 5,
    now,
  });
  const higherServiceTarget = getReorderPoint({
    item: { ...item, serviceLevel: 0.99 },
    movements,
    leadTimeMovements: deliveries,
    supplierLeadTimeDays: 5,
    now,
  });

  assert.equal(recommendation.status, "ready");
  assert.equal(recommendation.demandTrend.label, "rising");
  assert.equal(recommendation.demandTrend.changePercent, 50);
  assert.ok(recommendation.recommendedReorderPoint > item.reorderLevel);
  assert.ok(recommendation.reviewSafetyStock > recommendation.safetyStock);
  assert.equal(recommendation.risk, "stockout-risk");
  assert.ok(higherServiceTarget.recommendedReorderPoint > recommendation.recommendedReorderPoint);
});

test("reorder point reports insufficient demand and delivery history", () => {
  const recommendation = getReorderPoint({
    item,
    movements: [],
    leadTimeMovements: [],
    supplierLeadTimeDays: 5,
    now,
  });

  assert.equal(recommendation.status, "insufficient-history");
  assert.equal(recommendation.recommendedReorderPoint, null);
  assert.equal(recommendation.insufficientReasons.length, 2);
});

test("excessive current reorder level is flagged for review", () => {
  const movements = buildHistory();
  const recommendation = getReorderPoint({
    item: { ...item, reorderLevel: 100 },
    movements,
    leadTimeMovements: movements.filter((movement) => movement.type === "receipt"),
    supplierLeadTimeDays: 5,
    now,
  });

  assert.equal(recommendation.risk, "excess-inventory");
  assert.ok(recommendation.adjustment < 0);
});
