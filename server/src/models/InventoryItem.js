const mongoose = require("mongoose");
const isValidImageUrl = require("../utils/imageUrl");

const inventoryItemSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    imageUrl: {
      type: String,
      default: "",
      trim: true,
      maxlength: 2048,
      validate: {
        validator: isValidImageUrl,
        message: "Inventory image URL must be a valid HTTPS address.",
      },
    },
    isDemoData: {
      type: Boolean,
      default: false,
    },
    sku: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    category: {
      type: String,
      required: true,
      trim: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: 0,
    },
    unit: {
      type: String,
      required: true,
      trim: true,
    },
    unitCost: {
      type: Number,
      required: true,
      min: 0,
    },
    reorderLevel: {
      type: Number,
      required: true,
      min: 0,
    },
    serviceLevel: {
      type: Number,
      enum: [0.9, 0.95, 0.98, 0.99],
      default: 0.95,
    },
    supplier: {
      type: String,
      default: "",
      trim: true,
    },
    supplierId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Supplier",
      default: null,
      index: true,
    },
    storageLocation: {
      type: String,
      default: "",
      trim: true,
    },
    lastRestocked: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("InventoryItem", inventoryItemSchema);
