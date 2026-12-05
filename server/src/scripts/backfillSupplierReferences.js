require("dotenv").config({ path: require("path").resolve(__dirname, "../../.env") });

const mongoose = require("mongoose");
const connectDB = require("../config/db");
const InventoryItem = require("../models/InventoryItem");
const Supplier = require("../models/Supplier");
const planSupplierBackfill = require("../utils/supplierBackfill");

const applyChanges = process.argv.includes("--apply");

const backfillSupplierReferences = async () => {
  await connectDB();
  const [suppliers, items] = await Promise.all([
    Supplier.find().select("_id name").lean(),
    InventoryItem.find({ supplierId: null }).select("_id supplier supplierId").lean(),
  ]);
  const { operations, ambiguous, unmatched } = planSupplierBackfill(suppliers, items);

  console.log(`Unique supplier-name matches: ${operations.length}`);
  console.log(`Ambiguous supplier-name matches skipped: ${ambiguous}`);
  console.log(`Unmatched supplier names skipped: ${unmatched}`);

  if (!applyChanges) {
    console.log("Dry run only. Re-run with --apply to link unambiguous records.");
    return;
  }

  if (operations.length > 0) {
    const result = await InventoryItem.bulkWrite(operations, { ordered: false });
    console.log(`Linked ${result.modifiedCount} inventory items.`);
  } else {
    console.log("No inventory items needed linking.");
  }
};

backfillSupplierReferences()
  .catch((error) => {
    console.error("Supplier-reference backfill failed:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
