const REVIEW_PERIOD_DAYS = 30;
const ANNUAL_CARRYING_COST_RATE = 0.25;

const roundQuantity = (value) => Math.round(value * 100) / 100;
const roundCurrency = (value) => Math.round(value * 100) / 100;

const getInventoryOptimization = ({ item, reorderPoint }) => {
  const currentInventoryValue = roundCurrency(item.quantity * item.unitCost);
  const annualCarryingCostEstimate = roundCurrency(
    currentInventoryValue * ANNUAL_CARRYING_COST_RATE
  );

  if (reorderPoint.status !== "ready") {
    return {
      reviewPeriodDays: REVIEW_PERIOD_DAYS,
      minimumStock: null,
      targetStock: null,
      maximumStock: null,
      reducibleQuantity: null,
      reducibleInventoryValue: null,
      annualCarryingCostRate: ANNUAL_CARRYING_COST_RATE,
      currentInventoryValue,
      annualCarryingCostEstimate,
      reducibleAnnualCarryingCostEstimate: null,
    };
  }

  const minimumStock = roundQuantity(reorderPoint.safetyStock);
  const targetStock = reorderPoint.recommendedReorderPoint;
  const maximumStock = roundQuantity(
    targetStock
      + reorderPoint.forecastDailyDemand * REVIEW_PERIOD_DAYS
      + Math.max(0, reorderPoint.reviewSafetyStock - reorderPoint.safetyStock)
  );
  const reducibleQuantity = roundQuantity(Math.max(0, item.quantity - maximumStock));
  const reducibleInventoryValue = roundCurrency(reducibleQuantity * item.unitCost);

  return {
    reviewPeriodDays: REVIEW_PERIOD_DAYS,
    minimumStock,
    targetStock,
    maximumStock,
    reducibleQuantity,
    reducibleInventoryValue,
    annualCarryingCostRate: ANNUAL_CARRYING_COST_RATE,
    currentInventoryValue,
    annualCarryingCostEstimate,
    reducibleAnnualCarryingCostEstimate: roundCurrency(
      reducibleInventoryValue * ANNUAL_CARRYING_COST_RATE
    ),
  };
};

module.exports = {
  ANNUAL_CARRYING_COST_RATE,
  REVIEW_PERIOD_DAYS,
  getInventoryOptimization,
};
