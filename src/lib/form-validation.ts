const phoneFormat = /^\+?(?:\d|\(\d+\))(?:[ -]?(?:\d|\(\d+\)))*$/;
const gstinFormat = /^(?!00)\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[A-Z0-9]$/;
export const MONEY_MAX = '99999999.99';
export const QUANTITY_MAX = '9999999.999999';
export const THRESHOLD_MAX = '99999999.999999';

export function contactError(value: string, optional = false) {
  const phone = value.trim();
  if (optional && !phone) return '';
  const digits = phone.replace(/\D/g, '').length;
  return digits >= 7 && digits <= 15 && phoneFormat.test(phone)
    ? '' : 'Enter a phone number with 7–15 digits, optionally using +, spaces, hyphens or parentheses.';
}

export function gstinError(value: string) {
  const gstin = value.trim().toUpperCase();
  return !gstin || gstinFormat.test(gstin) ? '' : 'Enter a 15-character Indian GSTIN, or leave it blank.';
}

export function plainNumber(value: string, scale: number, integerDigits: number) {
  return new RegExp('^(?:\\d{1,' + integerDigits + '}(?:\\.\\d{1,' + scale + '})?|\\.\\d{1,' + scale + '})$').test(value);
}

export function requiredText(value: string, label: string) {
  return value.trim() ? '' : label + ' is required.';
}
