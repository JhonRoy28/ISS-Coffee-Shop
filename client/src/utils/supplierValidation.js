export const isGmailAddress = (value) => /^[^\s@]+@gmail\.com$/i.test(value.trim());
export const isDemoSupplierEmail = (value) => /^[^\s@]+@[^\s@]+\.invalid$/i.test(value.trim());
