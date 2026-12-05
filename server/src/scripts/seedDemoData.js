require("dotenv").config({ path: require("path").resolve(__dirname, "../../.env") });

const mongoose = require("mongoose");
const InventoryItem = require("../models/InventoryItem");
const StockMovement = require("../models/StockMovement");
const Supplier = require("../models/Supplier");

const DAY_MS = 86_400_000;
const image = (photoId) =>
  `https://images.unsplash.com/${photoId}?auto=format&fit=crop&w=320&h=240&q=80`;
const daysAgo = (days, now) => new Date(now.getTime() - days * DAY_MS);
const roundQuantity = (value) => Math.round(value * 100) / 100;

const DEMAND_BASE_BY_CATEGORY = {
  "Coffee Beans": 2,
  Dairy: 4,
  Syrups: 1.5,
  Bakery: 6,
  Packaging: 4,
  Cleaning: 0.5,
};

const DEMAND_PATTERNS = [
  [1, 1, 1.4, 1.8],
  [1, 2.2, 0.8, 0.4],
  [1, 1, 0.5, 0.5],
];

const supplierSeeds = [
  {
    name: "Demo - Mountain Roast Roasters",
    category: "Coffee Beans",
    leadTime: 3,
    imageUrl: image("photo-1559056199-641a0ac8b55e"),
    contactPerson: "Avery Bennett",
    email: "avery@mountainroast.example.invalid",
    phone: "2025550101",
    phoneCountry: "US",
  },
  {
    name: "Demo - Meadow Dairy",
    category: "Dairy",
    leadTime: 2,
    imageUrl: image("photo-1550583724-b2692b85b150"),
    contactPerson: "Casey Rivera",
    email: "casey@meadowdairy.example.invalid",
    phone: "2025550102",
    phoneCountry: "US",
  },
  {
    name: "Demo - Oven & Grain Bakery",
    category: "Bakery",
    leadTime: 1,
    imageUrl: image("photo-1509440159596-0249088772ff"),
    contactPerson: "Jordan Lee",
    email: "jordan@ovengrain.example.invalid",
    phone: "2025550103",
    phoneCountry: "US",
  },
  {
    name: "Demo - Sweet Bar Syrups",
    category: "Syrups",
    leadTime: 5,
    imageUrl: image("photo-1517701550927-30cf4ba1dba5"),
    contactPerson: "Taylor Morgan",
    email: "taylor@sweetbar.example.invalid",
    phone: "2025550104",
    phoneCountry: "US",
  },
  {
    name: "Demo - GreenCup Packaging",
    category: "Packaging",
    leadTime: 4,
    imageUrl: image("photo-1517701550927-30cf4ba1dba5"),
    contactPerson: "Robin Wells",
    email: "robin@greencup.example.invalid",
    phone: "2025550105",
    phoneCountry: "US",
  },
  {
    name: "Demo - Clean Bench Supply",
    category: "Cleaning",
    leadTime: 3,
    imageUrl: image("photo-1563453392212-326f5e854473"),
    contactPerson: "Morgan Reed",
    email: "morgan@cleanbench.example.invalid",
    phone: "2025550106",
    phoneCountry: "US",
  },
];

const itemSeeds = [
  {
    name: "Espresso House Blend Beans",
    sku: "DEMO-BEAN-ESP",
    category: "Coffee Beans",
    quantity: 23,
    unit: "kg",
    unitCost: 650,
    reorderLevel: 8,
    supplier: "Demo - Mountain Roast Roasters",
    storageLocation: "Dry storage A1",
    imageUrl: image("photo-1559056199-641a0ac8b55e"),
  },
  {
    name: "Single Origin Arabica Beans",
    sku: "DEMO-BEAN-SO",
    category: "Coffee Beans",
    quantity: 12,
    unit: "kg",
    unitCost: 820,
    reorderLevel: 5,
    supplier: "Demo - Mountain Roast Roasters",
    storageLocation: "Dry storage A1",
    imageUrl: image("photo-1559056199-641a0ac8b55e"),
  },
  {
    name: "Decaf Espresso Beans",
    sku: "DEMO-BEAN-DEC",
    category: "Coffee Beans",
    quantity: 3,
    unit: "kg",
    unitCost: 720,
    reorderLevel: 5,
    supplier: "Demo - Mountain Roast Roasters",
    storageLocation: "Dry storage A1",
    imageUrl: image("photo-1559056199-641a0ac8b55e"),
  },
  {
    name: "Whole Milk",
    sku: "DEMO-DAI-WHM",
    category: "Dairy",
    quantity: 16,
    unit: "L",
    unitCost: 110,
    reorderLevel: 8,
    supplier: "Demo - Meadow Dairy",
    storageLocation: "Cold storage B1",
    imageUrl: image("photo-1550583724-b2692b85b150"),
  },
  {
    name: "Oat Milk",
    sku: "DEMO-DAI-OAT",
    category: "Dairy",
    quantity: 4,
    unit: "L",
    unitCost: 155,
    reorderLevel: 5,
    supplier: "Demo - Meadow Dairy",
    storageLocation: "Cold storage B1",
    imageUrl: image("photo-1550583724-b2692b85b150"),
  },
  {
    name: "Almond Milk",
    sku: "DEMO-DAI-ALM",
    category: "Dairy",
    quantity: 9,
    unit: "L",
    unitCost: 175,
    reorderLevel: 4,
    supplier: "Demo - Meadow Dairy",
    storageLocation: "Cold storage B1",
    imageUrl: image("photo-1550583724-b2692b85b150"),
  },
  {
    name: "Vanilla Syrup",
    sku: "DEMO-SYR-VAN",
    category: "Syrups",
    quantity: 7,
    unit: "bottles",
    unitCost: 290,
    reorderLevel: 3,
    supplier: "Demo - Sweet Bar Syrups",
    storageLocation: "Counter shelf C1",
    imageUrl: image("photo-1517701550927-30cf4ba1dba5"),
  },
  {
    name: "Caramel Syrup",
    sku: "DEMO-SYR-CAR",
    category: "Syrups",
    quantity: 5,
    unit: "bottles",
    unitCost: 285,
    reorderLevel: 3,
    supplier: "Demo - Sweet Bar Syrups",
    storageLocation: "Counter shelf C1",
    imageUrl: image("photo-1517701550927-30cf4ba1dba5"),
  },
  {
    name: "Mocha Sauce",
    sku: "DEMO-SYR-MOC",
    category: "Syrups",
    quantity: 0,
    unit: "bottles",
    unitCost: 320,
    reorderLevel: 2,
    supplier: "Demo - Sweet Bar Syrups",
    storageLocation: "Counter shelf C1",
    imageUrl: image("photo-1517701550927-30cf4ba1dba5"),
  },
  {
    name: "Butter Croissants",
    sku: "DEMO-BAK-CRO",
    category: "Bakery",
    quantity: 15,
    unit: "pieces",
    unitCost: 48,
    reorderLevel: 6,
    supplier: "Demo - Oven & Grain Bakery",
    storageLocation: "Display case D1",
    imageUrl: image("photo-1509440159596-0249088772ff"),
  },
  {
    name: "Blueberry Muffins",
    sku: "DEMO-BAK-MUF",
    category: "Bakery",
    quantity: 8,
    unit: "pieces",
    unitCost: 55,
    reorderLevel: 4,
    supplier: "Demo - Oven & Grain Bakery",
    storageLocation: "Display case D1",
    imageUrl: image("photo-1509440159596-0249088772ff"),
  },
  {
    name: "12 oz Compostable Cups",
    sku: "DEMO-PKG-CUP12",
    category: "Packaging",
    quantity: 10,
    unit: "packs",
    unitCost: 240,
    reorderLevel: 4,
    supplier: "Demo - GreenCup Packaging",
    storageLocation: "Back room E1",
    imageUrl: image("photo-1517701550927-30cf4ba1dba5"),
  },
  {
    name: "16 oz Compostable Cups",
    sku: "DEMO-PKG-CUP16",
    category: "Packaging",
    quantity: 5,
    unit: "packs",
    unitCost: 275,
    reorderLevel: 4,
    supplier: "Demo - GreenCup Packaging",
    storageLocation: "Back room E1",
    imageUrl: image("photo-1517701550927-30cf4ba1dba5"),
  },
  {
    name: "Takeaway Cup Lids",
    sku: "DEMO-PKG-LID",
    category: "Packaging",
    quantity: 3,
    unit: "packs",
    unitCost: 165,
    reorderLevel: 5,
    supplier: "Demo - GreenCup Packaging",
    storageLocation: "Back room E1",
    imageUrl: image("photo-1517701550927-30cf4ba1dba5"),
  },
  {
    name: "Espresso Machine Cleaner",
    sku: "DEMO-CLN-ESP",
    category: "Cleaning",
    quantity: 4,
    unit: "bottles",
    unitCost: 390,
    reorderLevel: 2,
    supplier: "Demo - Clean Bench Supply",
    storageLocation: "Cleaning cabinet F1",
    imageUrl: image("photo-1563453392212-326f5e854473"),
  },
];

const createDemoMovements = ({ item, supplier, index, now }) => {
  const baseDemand = DEMAND_BASE_BY_CATEGORY[item.category] || 1;
  const demandPattern = DEMAND_PATTERNS[index % DEMAND_PATTERNS.length];
  const usageAmounts = demandPattern.map((multiplier) =>
    roundQuantity(baseDemand * multiplier)
  );
  const totalUsage = roundQuantity(usageAmounts.reduce((total, amount) => total + amount, 0));
  const totalReceipts = roundQuantity(totalUsage + item.quantity);
  const firstReceipt = roundQuantity(totalReceipts * 0.45);
  const secondReceipt = roundQuantity(totalReceipts * 0.35);
  const receiptAmounts = [
    firstReceipt,
    secondReceipt,
    roundQuantity(totalReceipts - firstReceipt - secondReceipt),
  ];
  const supplierLeadTime = Number.isFinite(supplier.leadTime) ? supplier.leadTime : 5;
  const leadTimeOffsets = [-1, 1, 3];
  const receiptDaysAgo = [110, 100, 90];
  const receiptMovements = receiptAmounts.map((amount, movementIndex) => {
    const occurredAt = daysAgo(receiptDaysAgo[movementIndex], now);
    const actualLeadTimeDays = Math.max(
      1,
      supplierLeadTime + leadTimeOffsets[movementIndex]
    );

    return {
      demoSeedKey: `DEMO-HISTORY-${item.sku}-receipt-${movementIndex + 1}`,
      itemId: item._id,
      supplierId: supplier._id,
      type: "receipt",
      quantityDelta: amount,
      occurredAt,
      orderedAt: new Date(occurredAt.getTime() - actualLeadTimeDays * DAY_MS),
      actualLeadTimeDays,
      createdBy: null,
      isDemoData: true,
    };
  });
  const consumptionMovements = usageAmounts.map((amount, movementIndex) => ({
    demoSeedKey: `DEMO-HISTORY-${item.sku}-consumption-${movementIndex + 1}`,
    itemId: item._id,
    supplierId: supplier._id,
    type: "consumption",
    quantityDelta: -amount,
    occurredAt: daysAgo([75, 55, 25, 5][movementIndex], now),
    createdBy: null,
    isDemoData: true,
  }));

  return [...receiptMovements, ...consumptionMovements];
};

const seedDemoData = async () => {
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI must be configured before seeding demo data.");
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("Demo seeding is disabled when NODE_ENV is production.");
  }

  await mongoose.connect(process.env.MONGODB_URI);
  await StockMovement.init();
  const suppliersByName = new Map();
  const demoItems = [];
  let addedSuppliers = 0;
  let skippedSuppliers = 0;
  let updatedSuppliers = 0;
  let addedItems = 0;
  let skippedItems = 0;
  let addedMovements = 0;
  let skippedRealHistoryItems = 0;
  const now = new Date();
  const demoItemCreatedAt = daysAgo(120, now);

  for (const seed of supplierSeeds) {
    let supplier = await Supplier.findOne({ name: seed.name });
    if (supplier) {
      skippedSuppliers += 1;
      const updates = {};
      if (!supplier.isDemoData) updates.isDemoData = true;
      if (!supplier.contactPerson || supplier.contactPerson === "Demo Contact") {
        updates.contactPerson = seed.contactPerson;
      }
      if (!supplier.email) updates.email = seed.email;
      if (!supplier.phone) {
        updates.phone = seed.phone;
        updates.phoneCountry = seed.phoneCountry;
      }
      if (!supplier.imageUrl) updates.imageUrl = seed.imageUrl;
      if (!supplier.notes || supplier.notes === "Demo record. Replace with your actual supplier details.") {
        updates.notes = "Fictional demo contact. Replace these details before live use.";
      }
      if (Object.keys(updates).length) {
        supplier.set(updates);
        await supplier.save();
        updatedSuppliers += 1;
      }
    } else {
      supplier = await Supplier.create({
        ...seed,
        isDemoData: true,
        notes: "Fictional demo contact. Replace these details before live use.",
      });
      addedSuppliers += 1;
    }
    suppliersByName.set(supplier.name, supplier);
  }

  for (const seed of itemSeeds) {
    let item = await InventoryItem.findOne({ sku: seed.sku });
    const supplier = suppliersByName.get(seed.supplier);
    if (!supplier) {
      throw new Error(`Demo supplier was not available for ${seed.sku}.`);
    }

    if (item) {
      skippedItems += 1;
    } else {
      item = await InventoryItem.create({
        ...seed,
        supplierId: supplier._id,
        isDemoData: true,
      });
      addedItems += 1;
    }

    const itemUpdates = {};
    if (!item.isDemoData) itemUpdates.$set = { isDemoData: true };
    if (!item.createdAt || item.createdAt > daysAgo(90, now)) {
      itemUpdates.$min = { createdAt: demoItemCreatedAt };
    }
    if (Object.keys(itemUpdates).length) {
      await InventoryItem.collection.updateOne({ _id: item._id }, itemUpdates);
    }
    demoItems.push({ ...item.toObject(), isDemoData: true });
  }

  for (const [index, item] of demoItems.entries()) {
    const hasRealHistory = await StockMovement.exists({
      itemId: item._id,
      isDemoData: { $ne: true },
    });
    if (hasRealHistory) {
      skippedRealHistoryItems += 1;
      continue;
    }

    const supplier = suppliersByName.get(item.supplier);
    const movements = createDemoMovements({ item, supplier, index, now });
    for (const movement of movements) {
      const result = await StockMovement.updateOne(
        { demoSeedKey: movement.demoSeedKey },
        { $setOnInsert: movement },
        { upsert: true }
      );
      if (result.upsertedCount) addedMovements += 1;
    }
  }

  console.log(
    `Demo seed complete: added ${addedSuppliers} suppliers, ${addedItems} items, and ${addedMovements} `
    + `sample movements; updated ${updatedSuppliers} demo suppliers; skipped ${skippedSuppliers} `
    + `existing suppliers, ${skippedItems} existing SKUs, and real histories for ${skippedRealHistoryItems} items.`
  );
};

seedDemoData()
  .catch((error) => {
    const message = process.env.MONGODB_URI
      ? error.message.split(process.env.MONGODB_URI).join("[configured MongoDB URI]")
      : error.message;
    console.error("Demo data seed failed:", message);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });
