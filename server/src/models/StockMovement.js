const mongoose = require("mongoose");

const stockMovementSchema = new mongoose.Schema(
  {
    itemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "InventoryItem",
      required: true,
    },
    supplierId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Supplier",
      default: null,
    },
    type: {
      type: String,
      enum: ["consumption", "receipt", "adjustment"],
      required: true,
    },
    quantityDelta: {
      type: Number,
      required: true,
      validate: {
        validator: (value) => Number.isFinite(value) && value !== 0,
        message: "Movement quantity must be a non-zero number.",
      },
    },
    occurredAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    orderedAt: {
      type: Date,
      default: null,
    },
    actualLeadTimeDays: {
      type: Number,
      default: null,
      min: 0,
    },
    isDemoData: {
      type: Boolean,
      default: false,
    },
    demoSeedKey: {
      type: String,
      trim: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  { timestamps: true }
);

stockMovementSchema.index({ itemId: 1, type: 1, occurredAt: 1 });
stockMovementSchema.index({ supplierId: 1, type: 1, occurredAt: 1 });
stockMovementSchema.index({ demoSeedKey: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model("StockMovement", stockMovementSchema);
