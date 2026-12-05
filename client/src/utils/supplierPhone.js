import {
  getCountries,
  getCountryCallingCode,
  isValidPhoneNumber,
  parsePhoneNumber,
} from 'libphonenumber-js';

const countryNames = new Intl.DisplayNames(['en'], { type: 'region' });

export const PHONE_COUNTRIES = getCountries()
  .map((code) => ({
    code,
    name: countryNames.of(code) || code,
    callingCode: getCountryCallingCode(code),
  }))
  .sort((left, right) => left.name.localeCompare(right.name));

export function getSupplierPhoneError(phone, country) {
  if (!phone) return '';
  if (!/^\d+$/.test(phone)) return 'Enter the phone number using digits only.';
  if (phone.startsWith('0')) return 'Phone number must not start with 0.';
  if (!country) return 'Choose the country for this phone number.';
  if (!isValidPhoneNumber(phone, country)) {
    return 'Enter a valid phone number for the selected country.';
  }
  return '';
}

export function formatSupplierPhone(phone, country) {
  if (!phone) return '';
  if (!country) return phone;

  try {
    return parsePhoneNumber(phone, country).formatInternational();
  } catch {
    return phone;
  }
}
