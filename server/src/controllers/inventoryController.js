const mongoose = require("mongoose");
const InventoryItem = require("../models/InventoryItem");
const StockMovement = require("../models/StockMovement");
const Supplier = require("../models/Supplier");

const itemFields = [
  "name",
  "imageUrl",
  "sku",
  "category",
  "quantity",
  "unit",
  "unitCost",
  "reorderLevel",
  "serviceLevel",
  "supplier",
  "storageLocation",
  "lastRestocked",
];

const getItemFields = (body) => {
  const fields = {};
  for (const field of itemFields) {
    if (Object.prototype.hasOwnProperty.call(body, field)) {
      fields[field] = body[field];
    }
  }
  return fields;
};

const applySupplierReference = async (body, fields, res) => {
  if (Object.prototype.hasOwnProperty.call(body, "supplierId")) {
    if (!body.supplierId) {
      fields.supplierId = null;
      fields.supplier = "";
      return true;
    }

    if (!mongoose.isValidObjectId(body.supplierId)) {
      res.status(400).json({ message: "Invalid supplier ID." });
      return false;
    }

    const supplier = await Supplier.findById(body.supplierId).select("name");
    if (!supplier) {
      res.status(404).json({ message: "Supplier not found." });
      return false;
    }

    fields.supplierId = supplier._id;
    fields.supplier = supplier.name;
  } else if (Object.prototype.hasOwnProperty.call(body, "supplier")) {
    fields.supplierId = null;
  }

  return true;
};

// GET: Retrieve all inventory items
const getItems = async (req, res, next) => {
  try {
    const items = await InventoryItem.find()
      .populate("supplierId", "name")
      .sort({ createdAt: -1 });
    res.status(200).json(items);
  } catch (error) {
    next(error);
  }
};

// POST: Add a new inventory item
const createItem = async (req, res, next) => {
  try {
    const body = req.body && typeof req.body === "object" && !Array.isArray(req.body)
      ? req.body
      : {};
    const fields = getItemFields(body);
    if (!(await applySupplierReference(body, fields, res))) return;

    const newItem = await InventoryItem.create(fields);
    await newItem.populate("supplierId", "name");
    res.status(201).json(newItem);
  } catch (error) {
    next(error);
  }
};

// PUT: Update an inventory item
const updateItem = async (req, res, next) => {
  let session;
  try {
    const body = req.body && typeof req.body === "object" && !Array.isArray(req.body)
      ? req.body
      : {};
    const fields = getItemFields(body);
    if (!(await applySupplierReference(body, fields, res))) return;

    let updatedItem;
    if (Object.prototype.hasOwnProperty.call(fields, "quantity")) {
      session = await mongoose.startSession();
      await session.withTransaction(async () => {
        updatedItem = await InventoryItem.findById(req.params.id).session(session);
        if (!updatedItem) return;

        const previousQuantity = updatedItem.quantity;
        updatedItem.set(fields);
        await updatedItem.save({ session });
        if (updatedItem.quantity !== previousQuantity) {
          await StockMovement.create([{
            itemId: updatedItem._id,
            supplierId: updatedItem.supplierId,
            type: "adjustment",
            quantityDelta: updatedItem.quantity - previousQuantity,
            createdBy: req.user._id,
          }], { session });
        }
      });
    } else {
      updatedItem = await InventoryItem.findById(req.params.id);
      if (updatedItem) {
        updatedItem.set(fields);
        await updatedItem.save();
      }
    }

    if (!updatedItem) {
      return res.status(404).json({ message: "Inventory item not found." });
    }

    await updatedItem.populate("supplierId", "name");
    res.status(200).json(updatedItem);
  } catch (error) {
    next(error);
  } finally {
    if (session) await session.endSession();
  }
};

const recordMovement = async (req, res, next) => {
  let session;
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid inventory item ID." });
    }

    const { type } = req.body || {};
    const quantity = Number(req.body?.quantity);
    if (!["consumption", "receipt"].includes(type)) {
      return res.status(400).json({ message: "Choose usage or receipt as the movement type." });
    }
    if (!Number.isFinite(quantity) || quantity <= 0) {
      return res.status(400).json({ message: "Enter a quantity greater than zero." });
    }

    const occurredAt = type === "receipt"
      ? new Date(req.body.receivedAt || Date.now())
      : new Date(req.body.occurredAt || Date.now());
    if (Number.isNaN(occurredAt.getTime()) || occurredAt > new Date()) {
      return res.status(400).json({ message: "Enter a valid movement date that is not in the future." });
    }

    let orderedAt = null;
    let actualLeadTimeDays = null;
    if (type === "receipt") {
      orderedAt = new Date(req.body.orderedAt);
      if (Number.isNaN(orderedAt.getTime()) || orderedAt > occurredAt) {
        return res.status(400).json({ message: "Enter a valid order date on or before the receipt date." });
      }
      actualLeadTimeDays = Math.max(
        0,
        Math.round((occurredAt.getTime() - orderedAt.getTime()) / 86_400_000)
      );
    }

    session = await mongoose.startSession();
    let updatedItem;
    let movement;
    await session.withTransaction(async () => {
      updatedItem = await InventoryItem.findById(req.params.id).session(session);
      if (!updatedItem) return;

      const quantityDelta = type === "consumption" ? -quantity : quantity;
      if (updatedItem.quantity + quantityDelta < 0) {
        const error = new Error("Usage quantity cannot exceed the current stock.");
        error.status = 400;
        throw error;
      }
      updatedItem.quantity += quantityDelta;
      if (
        type === "receipt"
        && (!updatedItem.lastRestocked || occurredAt > updatedItem.lastRestocked)
      ) {
        updatedItem.lastRestocked = occurredAt;
      }
      await updatedItem.save({ session });

      [movement] = await StockMovement.create([{
        itemId: updatedItem._id,
        supplierId: updatedItem.supplierId,
        type,
        quantityDelta,
        occurredAt,
        orderedAt,
        actualLeadTimeDays,
        createdBy: req.user._id,
      }], { session });
    });

    if (!updatedItem) {
      return res.status(404).json({ message: "Inventory item not found." });
    }
    await updatedItem.populate("supplierId", "name");
    res.status(201).json({ item: updatedItem, movement });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ message: error.message });
    next(error);
  } finally {
    if (session) await session.endSession();
  }
};

// DELETE: Remove an inventory item
const deleteItem = async (req, res, next) => {
  try {
    const deletedItem = await InventoryItem.findByIdAndDelete(req.params.id);

    if (!deletedItem) {
      return res.status(404).json({ message: "Inventory item not found." });
    }

    res.status(200).json({ message: "Inventory item deleted successfully." });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getItems,
  createItem,
  updateItem,
  deleteItem,
  recordMovement,
};
