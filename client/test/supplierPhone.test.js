import assert from 'node:assert/strict';
import test from 'node:test';
import { formatSupplierPhone, getSupplierPhoneError, PHONE_COUNTRIES } from '../src/utils/supplierPhone.js';
import { isDemoSupplierEmail, isGmailAddress } from '../src/utils/supplierValidation.js';

test('phone country options include calling codes and the Philippines', () => {
  const philippines = PHONE_COUNTRIES.find(({ code }) => code === 'PH');
  assert.ok(philippines);
  assert.equal(philippines.callingCode, '63');
});

test('phone validation requires a country, digits, and no leading zero', () => {
  assert.match(getSupplierPhoneError('09171234567', 'PH'), /must not start with 0/i);
  assert.match(getSupplierPhoneError('9171234567', ''), /choose the country/i);
  assert.match(getSupplierPhoneError('9171234567', 'PH'), /^$/);
  assert.match(getSupplierPhoneError('91 7123 4567', 'PH'), /digits only/i);
});

test('supplier phone formatting includes its international calling code', () => {
  assert.match(formatSupplierPhone('9171234567', 'PH'), /^\+63\b/);
});

test('supplier email accepts only Gmail addresses when supplied', () => {
  assert.equal(isGmailAddress('team@gmail.com'), true);
  assert.equal(isGmailAddress('team@outlook.com'), false);
  assert.equal(isGmailAddress(''), false);
});

test('reserved .invalid supplier addresses are only recognized as demo addresses', () => {
  assert.equal(isDemoSupplierEmail('orders@supplier.example.invalid'), true);
  assert.equal(isDemoSupplierEmail('orders@gmail.com'), false);
  assert.equal(isGmailAddress('orders@supplier.example.invalid'), false);
});
