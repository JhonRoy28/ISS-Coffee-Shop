const InventoryItem = require("../models/InventoryItem");
const StockMovement = require("../models/StockMovement");
const Supplier = require("../models/Supplier");
const { getReorderPoint } = require("../utils/reorderPoint");
const {
  ANNUAL_CARRYING_COST_RATE,
  REVIEW_PERIOD_DAYS,
  getInventoryOptimization,
} = require("../utils/inventoryOptimization");

const LEAD_TIME_HISTORY_DAYS = 365;
const normalizeName = (name) => String(name || "").trim().toLowerCase();

const getReorderRecommendations = async (req, res, next) => {
  try {
    const now = new Date();
    const [items, suppliers] = await Promise.all([
      InventoryItem.find().populate("supplierId", "name leadTime").lean(),
      Supplier.find().select("_id name leadTime").lean(),
    ]);
    const supplierNames = new Map();
    for (const supplier of suppliers) {
      const key = normalizeName(supplier.name);
      const matches = supplierNames.get(key) || [];
      matches.push(supplier);
      supplierNames.set(key, matches);
    }

    const movements = items.length
      ? await StockMovement.find({
        itemId: { $in: items.map((item) => item._id) },
        occurredAt: { $gte: new Date(now.getTime() - LEAD_TIME_HISTORY_DAYS * 86_400_000) },
      }).lean()
      : [];
    const movementsByItem = new Map();
    const leadMovementsBySupplier = new Map();
    for (const movement of movements) {
      const itemKey = movement.itemId.toString();
      const itemMovements = movementsByItem.get(itemKey) || [];
      itemMovements.push(movement);
      movementsByItem.set(itemKey, itemMovements);

      if (movement.type === "receipt" && movement.actualLeadTimeDays !== null) {
        const supplierKey = movement.supplierId?.toString() || `item:${itemKey}`;
        const supplierMovements = leadMovementsBySupplier.get(supplierKey) || [];
        supplierMovements.push(movement);
        leadMovementsBySupplier.set(supplierKey, supplierMovements);
      }
    }

    const recommendations = items.map((item) => {
      let supplier = item.supplierId;
      if (!supplier && item.supplier) {
        const matches = supplierNames.get(normalizeName(item.supplier)) || [];
        if (matches.length === 1) [supplier] = matches;
      }

      const supplierKey = supplier?._id?.toString() || `item:${item._id}`;
      const itemMovements = movementsByItem.get(item._id.toString()) || [];
      const reorderPoint = getReorderPoint({
        item,
        movements: itemMovements,
        leadTimeMovements: leadMovementsBySupplier.get(supplierKey) || [],
        supplierLeadTimeDays: supplier?.leadTime ?? null,
        reviewPeriodDays: REVIEW_PERIOD_DAYS,
        now,
      });

      return {
        item: {
          _id: item._id,
          name: item.name,
          sku: item.sku,
          category: item.category,
          quantity: item.quantity,
          unit: item.unit,
          unitCost: item.unitCost,
          reorderLevel: item.reorderLevel,
          serviceLevel: item.serviceLevel ?? 0.95,
          isDemoData: Boolean(item.isDemoData),
          supplier: supplier?.name || item.supplier || "",
          supplierLeadTimeDays: supplier?.leadTime ?? null,
        },
        ...reorderPoint,
        ...getInventoryOptimization({ item, reorderPoint }),
      };
    });

    res.status(200).json({
      generatedAt: now,
      assumptions: {
        reviewPeriodDays: REVIEW_PERIOD_DAYS,
        annualCarryingCostRate: ANNUAL_CARRYING_COST_RATE,
      },
      recommendations,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getReorderRecommendations,
};
