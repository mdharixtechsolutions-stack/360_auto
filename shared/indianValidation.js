export const INDIAN_STATES = [
  { code: 'AP', name: 'Andhra Pradesh' },
  { code: 'AR', name: 'Arunachal Pradesh' },
  { code: 'AS', name: 'Assam' },
  { code: 'BR', name: 'Bihar' },
  { code: 'CG', name: 'Chhattisgarh' },
  { code: 'GA', name: 'Goa' },
  { code: 'GJ', name: 'Gujarat' },
  { code: 'HR', name: 'Haryana' },
  { code: 'HP', name: 'Himachal Pradesh' },
  { code: 'JH', name: 'Jharkhand' },
  { code: 'KA', name: 'Karnataka' },
  { code: 'KL', name: 'Kerala' },
  { code: 'MP', name: 'Madhya Pradesh' },
  { code: 'MH', name: 'Maharashtra' },
  { code: 'MN', name: 'Manipur' },
  { code: 'ML', name: 'Meghalaya' },
  { code: 'MZ', name: 'Mizoram' },
  { code: 'NL', name: 'Nagaland' },
  { code: 'OD', name: 'Odisha' },
  { code: 'PB', name: 'Punjab' },
  { code: 'RJ', name: 'Rajasthan' },
  { code: 'SK', name: 'Sikkim' },
  { code: 'TN', name: 'Tamil Nadu' },
  { code: 'TS', name: 'Telangana' },
  { code: 'TR', name: 'Tripura' },
  { code: 'UP', name: 'Uttar Pradesh' },
  { code: 'UK', name: 'Uttarakhand' },
  { code: 'WB', name: 'West Bengal' },
  { code: 'AN', name: 'Andaman and Nicobar Islands' },
  { code: 'CH', name: 'Chandigarh' },
  { code: 'DH', name: 'Dadra and Nagar Haveli and Daman and Diu' },
  { code: 'DL', name: 'Delhi' },
  { code: 'JK', name: 'Jammu and Kashmir' },
  { code: 'LA', name: 'Ladakh' },
  { code: 'LD', name: 'Lakshadweep' },
  { code: 'PY', name: 'Puducherry' },
];

export const STATE_REGISTRATION_FORMATS = Object.fromEntries(
  INDIAN_STATES.map(({ code, name }) => [code, { name, pattern: `${code}-##-AAA-####` }]),
);

export function normalizeIndianMobile(value) {
  const digits = String(value ?? '').replace(/\D/g, '');
  return digits.length === 10 ? digits : '';
}

export function validateIndianMobile(value, { required = false } = {}) {
  const text = String(value ?? '').trim();
  if (!text) return required ? 'Mobile number is required.' : '';
  return /^[6-9]\d{9}$/.test(text)
    ? ''
    : 'Enter a valid 10-digit Indian mobile number starting with 6–9.';
}

export function normalizeAadhaar(value) {
  return String(value ?? '').replace(/\D/g, '').slice(0, 12);
}

export function formatAadhaar(value) {
  const digits = normalizeAadhaar(value);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ').trim();
}

export function validateAadhaar(value) {
  const text = String(value ?? '').trim();
  if (!text) return '';
  return /^\d{12}$/.test(text.replace(/\D/g, ''))
    ? ''
    : 'Aadhaar must contain exactly 12 digits.';
}

export function normalizePan(value) {
  return String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
}

export function validatePan(value) {
  const text = String(value ?? '').trim();
  if (!text) return '';
  return /^[A-Z]{5}\d{4}[A-Z]$/.test(normalizePan(text))
    ? ''
    : 'PAN must use the format ABCDE1234F.';
}

export function formatVehicleRegistration(value) {
  const normalized = String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const match = normalized.match(/^([A-Z]{2})(\d{1,2})([A-Z]{0,3})(\d{0,4})$/);
  if (!match) return String(value ?? '').toUpperCase().replace(/\s+/g, ' ').trim();
  return [match[1], match[2], match[3], match[4]].filter(Boolean).join('-');
}

export function validateVehicleRegistration(value, configuredFormats = STATE_REGISTRATION_FORMATS) {
  const formatted = formatVehicleRegistration(value);
  if (!formatted) return '';
  const code = formatted.slice(0, 2);
  const formats = { ...STATE_REGISTRATION_FORMATS, ...(configuredFormats || {}) };
  if (!Object.prototype.hasOwnProperty.call(formats, code)) {
    return 'Choose a valid Indian state or union-territory registration prefix.';
  }
  if (!/^[A-Z]{2}-\d{1,2}-(?:[A-Z]{1,3}-)?\d{1,4}$/.test(formatted)) {
    return 'Use a registration such as TN-09-AB-1234 or TN-09-1234.';
  }
  return '';
}
