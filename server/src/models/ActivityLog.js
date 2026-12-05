const mongoose = require("mongoose");

const activityLogSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    username: {
      type: String,
      required: true,
      trim: true,
      maxlength: 254,
    },
    role: {
      type: String,
      enum: ["admin", "staff"],
      default: null,
    },
    action: {
      type: String,
      enum: ["login", "logout", "failed_login"],
      required: true,
    },
    timestamp: {
      type: Date,
      default: Date.now,
      required: true,
    },
    ipAddress: {
      type: String,
      maxlength: 128,
    },
    userAgent: {
      type: String,
      maxlength: 512,
    },
  },
  { versionKey: false }
);

activityLogSchema.index({ timestamp: -1 });
activityLogSchema.index({ role: 1, action: 1, timestamp: -1 });
activityLogSchema.index({ username: 1 });

module.exports = mongoose.model("ActivityLog", activityLogSchema);
