const mongoose = require("mongoose");
const { getCountries } = require("libphonenumber-js");
const getSupplierPhoneError = require("../utils/supplierPhone");

const phoneCountries = getCountries();

const supplierSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Enter a supplier name."],
      trim: true,
    },
    contactPerson: {
      type: String,
      default: "",
      trim: true,
    },
    email: {
      type: String,
      default: "",
      trim: true,
      validate: {
        validator: (value) => !value || /^[^\s@]+@gmail\.com$/i.test(value),
        message: "Enter a valid Gmail address ending in @gmail.com.",
      },
    },
    phone: {
      type: String,
      default: "",
      trim: true,
      validate: {
        validator: function (value) {
          return !value || !this.phoneCountry || !getSupplierPhoneError(value, this.phoneCountry);
        },
        message: "Enter a valid phone number without a leading zero.",
      },
    },
    phoneCountry: {
      type: String,
      default: "",
      uppercase: true,
      enum: ["", ...phoneCountries],
    },
    category: {
      type: String,
      default: "",
      trim: true,
    },
    leadTime: {
      type: Number,
      default: null,
      min: [0, "Lead time must be zero or greater."],
      set: (value) => value === "" ? null : value,
    },
    status: {
      type: String,
      enum: ["active", "inactive"],
      default: "active",
      trim: true,
    },
    notes: {
      type: String,
      default: "",
      trim: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Supplier", supplierSchema);
