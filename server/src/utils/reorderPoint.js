const { REVIEW_PERIOD_DAYS } = require("./inventoryOptimization");

const DAY_MS = 86_400_000;
const DEMAND_WINDOW_DAYS = 90;
const LEAD_TIME_WINDOW_DAYS = 365;
const SERVICE_LEVEL_Z = {
  0.9: 1.2816,
  0.95: 1.6449,
  0.98: 2.0537,
  0.99: 2.3263,
};

const startOfUtcDay = (date) => Date.UTC(
  date.getUTCFullYear(),
  date.getUTCMonth(),
  date.getUTCDate()
);

const getSampleStats = (values) => {
  if (!values.length) return { mean: 0, standardDeviation: 0 };
  const mean = values.reduce((total, value) => total + value, 0) / values.length;
  const variance = values.length > 1
    ? values.reduce((total, value) => total + (value - mean) ** 2, 0) / (values.length - 1)
    : 0;
  return { mean, standardDeviation: Math.sqrt(variance) };
};

const roundQuantity = (value) => Math.round(value * 100) / 100;

const getDemandTrend = (dailyDemand) => {
  if (dailyDemand.length < 60) {
    return { label: "insufficient-history", changePercent: null };
  }

  const prior = getSampleStats(dailyDemand.slice(-60, -30)).mean;
  const recent = getSampleStats(dailyDemand.slice(-30)).mean;
  if (prior === 0) {
    return {
      label: recent > 0 ? "rising" : "stable",
      changePercent: recent > 0 ? null : 0,
    };
  }

  const changePercent = ((recent - prior) / prior) * 100;
  return {
    label: changePercent > 10 ? "rising" : changePercent < -10 ? "falling" : "stable",
    changePercent: roundQuantity(changePercent),
  };
};

const getReorderPoint = ({
  item,
  movements,
  leadTimeMovements = [],
  supplierLeadTimeDays = null,
  reviewPeriodDays = REVIEW_PERIOD_DAYS,
  now = new Date(),
}) => {
  const demandStart = startOfUtcDay(new Date(now.getTime() - (DEMAND_WINDOW_DAYS - 1) * DAY_MS));
  const itemCreatedAt = item.createdAt ? new Date(item.createdAt) : new Date(demandStart);
  const historyStart = Math.max(demandStart, startOfUtcDay(itemCreatedAt));
  const recordedConsumption = movements.filter((movement) => (
    movement.type === "consumption"
    && movement.quantityDelta < 0
    && new Date(movement.occurredAt) >= new Date(historyStart)
    && new Date(movement.occurredAt) <= now
  ));
  const firstUsageDay = recordedConsumption.reduce((earliest, movement) => {
    const movementDay = startOfUtcDay(new Date(movement.occurredAt));
    return earliest === null ? movementDay : Math.min(earliest, movementDay);
  }, null);
  const observedStart = firstUsageDay === null ? null : Math.max(historyStart, firstUsageDay);
  const observedDays = observedStart === null
    ? 0
    : Math.max(1, Math.floor((startOfUtcDay(now) - observedStart) / DAY_MS) + 1);
  const dailyDemand = Array(observedDays).fill(0);
  const consumptionMovements = recordedConsumption.filter((movement) => (
    observedStart !== null && new Date(movement.occurredAt) >= new Date(observedStart)
  ));

  for (const movement of consumptionMovements) {
    const day = Math.floor((startOfUtcDay(new Date(movement.occurredAt)) - observedStart) / DAY_MS);
    if (day >= 0 && day < dailyDemand.length) {
      dailyDemand[day] += -movement.quantityDelta;
    }
  }

  const demandStats = getSampleStats(dailyDemand);
  const recentDailyDemand = dailyDemand.slice(-Math.min(30, dailyDemand.length));
  const forecastDailyDemand = getSampleStats(recentDailyDemand).mean;
  const demandTrend = getDemandTrend(dailyDemand);
  const leadTimeObservations = leadTimeMovements
    .filter((movement) => (
      movement.type === "receipt"
      && Number.isFinite(movement.actualLeadTimeDays)
      && movement.actualLeadTimeDays >= 0
      && new Date(movement.occurredAt) >= new Date(now.getTime() - LEAD_TIME_WINDOW_DAYS * DAY_MS)
      && new Date(movement.occurredAt) <= now
    ))
    .map((movement) => movement.actualLeadTimeDays);
  const leadTimeStats = getSampleStats(leadTimeObservations);
  const leadTimeDays = Number.isFinite(supplierLeadTimeDays) && supplierLeadTimeDays !== null
    ? supplierLeadTimeDays
    : leadTimeStats.mean;
  const insufficientReasons = [];

  if (observedDays < 30 || consumptionMovements.length < 2) {
    insufficientReasons.push("Record at least 30 calendar days of stock usage with two or more usage entries.");
  }
  if (leadTimeObservations.length < 2) {
    insufficientReasons.push("Record at least two completed deliveries to measure lead-time variability.");
  }

  const result = {
    status: insufficientReasons.length ? "insufficient-history" : "ready",
    insufficientReasons,
    observedDays,
    usageEntries: consumptionMovements.length,
    deliveryEntries: leadTimeObservations.length,
    averageDailyDemand: roundQuantity(demandStats.mean),
    forecastDailyDemand: roundQuantity(forecastDailyDemand),
    demandStandardDeviation: roundQuantity(demandStats.standardDeviation),
    averageObservedLeadTimeDays: roundQuantity(leadTimeStats.mean),
    leadTimeDays: roundQuantity(leadTimeDays),
    leadTimeStandardDeviationDays: roundQuantity(leadTimeStats.standardDeviation),
    demandTrend,
    currentReorderPoint: item.reorderLevel,
    serviceLevel: item.serviceLevel ?? 0.95,
    safetyStock: null,
    reviewSafetyStock: null,
    recommendedReorderPoint: null,
    adjustment: null,
    risk: "insufficient-history",
  };

  if (insufficientReasons.length) return result;

  const z = SERVICE_LEVEL_Z[result.serviceLevel] || SERVICE_LEVEL_Z[0.95];
  const demandVarianceDuringLeadTime = (
    leadTimeDays * demandStats.standardDeviation ** 2
    + forecastDailyDemand ** 2 * leadTimeStats.standardDeviation ** 2
  );
  const safetyStock = z * Math.sqrt(Math.max(0, demandVarianceDuringLeadTime));
  const demandVarianceDuringReviewHorizon = (
    (leadTimeDays + reviewPeriodDays) * demandStats.standardDeviation ** 2
    + forecastDailyDemand ** 2 * leadTimeStats.standardDeviation ** 2
  );
  const reviewSafetyStock = z * Math.sqrt(Math.max(0, demandVarianceDuringReviewHorizon));
  const recommendedReorderPoint = roundQuantity(
    forecastDailyDemand * leadTimeDays + safetyStock
  );
  const difference = roundQuantity(recommendedReorderPoint - item.reorderLevel);
  const risk = item.reorderLevel > recommendedReorderPoint * 1.25
    ? "excess-inventory"
    : item.reorderLevel < recommendedReorderPoint * 0.8
      ? "stockout-risk"
      : "aligned";

  return {
    ...result,
    safetyStock: roundQuantity(safetyStock),
    reviewSafetyStock: roundQuantity(reviewSafetyStock),
    recommendedReorderPoint,
    adjustment: difference,
    risk,
  };
};

module.exports = {
  getReorderPoint,
};
