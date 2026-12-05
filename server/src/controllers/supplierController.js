const mongoose = require("mongoose");
const Supplier = require("../models/Supplier");
const InventoryItem = require("../models/InventoryItem");
const getSupplierPhoneError = require("../utils/supplierPhone");

const supplierFields = [
  "name",
  "imageUrl",
  "contactPerson",
  "email",
  "phone",
  "phoneCountry",
  "category",
  "leadTime",
  "status",
  "notes",
];

const getSupplierFields = (body) => {
  const fields = {};
  for (const field of supplierFields) {
    if (Object.prototype.hasOwnProperty.call(body, field)) {
      fields[field] = body[field];
    }
  }
  return fields;
};

const handleSupplierError = (error, res, next) => {
  if (error.code === 11000) {
    const fields = Object.keys(error.keyPattern || error.keyValue || {});
    const field = fields.length ? ` for ${fields.join(", ")}` : "";
    return res.status(409).json({
      message: `A supplier${field} already exists.`,
    });
  }

  if (error.name === "CastError") {
    return res.status(400).json({
      message: `Invalid supplier value for ${error.path}.`,
    });
  }

  if (error.name === "ValidationError") {
    const message = Object.values(error.errors)
      .map((validationError) => validationError.message)
      .join(" ");
    return res.status(400).json({ message });
  }

  return next(error);
};

const isValidSupplierId = (id, res) => {
  if (mongoose.isValidObjectId(id)) return true;
  res.status(400).json({ message: "Invalid supplier ID." });
  return false;
};

const getSuppliers = async (req, res, next) => {
  try {
    const suppliers = await Supplier.find().sort({ createdAt: -1 });
    res.status(200).json(suppliers);
  } catch (error) {
    next(error);
  }
};

const createSupplier = async (req, res, next) => {
  try {
    const body = req.body || {};
    const fields = getSupplierFields(body);
    const phoneError = getSupplierPhoneError(fields.phone, fields.phoneCountry);
    if (phoneError) return res.status(400).json({ message: phoneError });

    const supplier = await Supplier.create(fields);
    res.status(201).json(supplier);
  } catch (error) {
    handleSupplierError(error, res, next);
  }
};

const updateSupplier = async (req, res, next) => {
  if (!isValidSupplierId(req.params.id, res)) return;

  try {
    const body = req.body || {};
    const fields = getSupplierFields(body);
    const supplier = await Supplier.findById(req.params.id);
    if (!supplier) {
      return res.status(404).json({ message: "Supplier not found." });
    }

    const updatesPhone = Object.prototype.hasOwnProperty.call(fields, "phone")
      || Object.prototype.hasOwnProperty.call(fields, "phoneCountry");
    if (updatesPhone) {
      const phone = Object.prototype.hasOwnProperty.call(fields, "phone")
        ? fields.phone
        : supplier.phone;
      const phoneCountry = Object.prototype.hasOwnProperty.call(fields, "phoneCountry")
        ? fields.phoneCountry
        : supplier.phoneCountry;
      const phoneError = getSupplierPhoneError(phone, phoneCountry);
      if (phoneError) return res.status(400).json({ message: phoneError });
    }

    supplier.set(fields);
    await supplier.save();
    res.status(200).json(supplier);
  } catch (error) {
    handleSupplierError(error, res, next);
  }
};

const deleteSupplier = async (req, res, next) => {
  if (!isValidSupplierId(req.params.id, res)) return;

  try {
    const supplier = await Supplier.findById(req.params.id);
    if (!supplier) {
      return res.status(404).json({ message: "Supplier not found." });
    }

    const linkedItems = await InventoryItem.countDocuments({
      $or: [
        { supplierId: supplier._id },
        { supplierId: null, supplier: supplier.name },
      ],
    });
    if (linkedItems > 0) {
      return res.status(409).json({
        message: `This supplier is used by ${linkedItems} inventory item${linkedItems === 1 ? "" : "s"}. Reassign or remove the supplier from those items before deleting it.`,
      });
    }

    await supplier.deleteOne();
    res.status(200).json({
      message: "Supplier deleted successfully.",
      supplier,
    });
  } catch (error) {
    handleSupplierError(error, res, next);
  }
};

module.exports = {
  getSuppliers,
  createSupplier,
  updateSupplier,
  deleteSupplier,
};
