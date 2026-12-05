const {
  getCountries,
  isValidPhoneNumber,
} = require("libphonenumber-js");

const validCountries = new Set(getCountries());

const getSupplierPhoneError = (phone, country) => {
  if (!phone) return "";
  if (typeof phone !== "string" || !/^\d+$/.test(phone)) {
    return "Enter the phone number using digits only.";
  }
  if (phone.startsWith("0")) {
    return "Phone number must not start with 0.";
  }
  if (!country || !validCountries.has(country)) {
    return "Choose the country for this phone number.";
  }
  if (!isValidPhoneNumber(phone, country)) {
    return "Enter a valid phone number for the selected country.";
  }
  return "";
};

module.exports = getSupplierPhoneError;
