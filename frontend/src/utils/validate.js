// Booking form rules. The server enforces the same ones (backend/app/services/validate.py).
export const ADULT_AGE = 18;

const ID_RULES = {
  'Aadhaar Card': { re: /^\d{12}$/, max: 12, digits: true, hint: '12 digits', error: 'Aadhaar number must be exactly 12 digits' },
  Passport: { re: /^[A-Z]\d{7}$/, max: 8, hint: 'e.g. P1234567', error: 'Passport number must be 1 letter and 7 digits' },
  'Driving Licence': { re: /^[A-Z]{2}\d{13}$/, max: 15, hint: 'e.g. TS0920190012345', error: 'Licence number must be 2 letters and 13 digits' },
  'Voter ID': { re: /^[A-Z]{3}\d{7}$/, max: 10, hint: 'e.g. ABC1234567', error: 'Voter ID must be 3 letters and 7 digits' },
  'PAN Card': { re: /^[A-Z]{5}\d{4}[A-Z]$/, max: 10, hint: 'e.g. ABCDE1234F', error: 'PAN must look like ABCDE1234F' },
};

export const idRule = (type) => ID_RULES[type] || ID_RULES['Aadhaar Card'];

// ---- what can be typed into each kind of box
export const digits = (v, max) => String(v).replace(/\D/g, '').slice(0, max);
export const letters = (v) => String(v).replace(/[^\p{L}\p{M} .'-]/gu, '').slice(0, 80);
export const idInput = (type, v) => {
  const rule = idRule(type);
  return rule.digits ? digits(v, rule.max) : String(v).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, rule.max);
};

// ---- messages ('' means the value is fine)
export const nameError = (v) => ((String(v).match(/\p{L}/gu) || []).length < 2 || letters(v) !== v ? 'Enter a name using letters only' : '');
export const phoneError = (v) => (/^[6-9]\d{9}$/.test(v) ? '' : '10-digit mobile starting with 6, 7, 8 or 9');
export const emailError = (v, required) => (!v ? (required ? 'Email is required' : '') : /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(v) ? '' : 'Enter a valid email address');
export const idError = (type, number) => (idRule(type).re.test(String(number).replace(/[\s-]/g, '').toUpperCase()) ? '' : idRule(type).error);

const drop = (errors) => Object.fromEntries(Object.entries(errors).filter(([, v]) => v));

/** Primary guest: keys name, phone, email, age, address. */
export function guestErrors(g, { emailRequired = false } = {}) {
  const age = Number(g.age);
  return drop({
    name: nameError(g.name.trim()),
    phone: phoneError(g.phone),
    email: emailError((g.email || '').trim(), emailRequired),
    age: g.age === '' || age < ADULT_AGE ? 'Primary guest must be 18 or older' : age > 100 ? 'Enter a real age (up to 100)' : '',
    address: (g.address || '').trim().length < 3 ? 'Address is required' : '',
  });
}

/** Other guests: keys ag0 (name), ag0age, ag0contact, … and `party` for the head count. */
export function extraGuestErrors(list, adults, children) {
  const errors = {};
  list.forEach((g, i) => {
    errors[`ag${i}`] = nameError(g.name.trim());
    errors[`ag${i}age`] = g.age === '' || g.age == null || Number(g.age) > 100 ? 'Age 0 – 100' : '';
    errors[`ag${i}contact`] = g.contact ? phoneError(g.contact) : '';
  });
  const aged = list.filter((g) => g.age !== '' && g.age != null);
  if (list.length > adults + children - 1) errors.party = 'There are more guest details than guests in this booking';
  else if (aged.filter((g) => Number(g.age) < ADULT_AGE).length > children) errors.party = 'Guests under 18 must be counted as children';
  else if (aged.filter((g) => Number(g.age) >= ADULT_AGE).length > adults - 1) errors.party = 'Guests aged 18 or over must be counted as adults';
  return drop(errors);
}

// ---- accounts (the server enforces the same ones, backend/app/schemas.py)
export const fullNameError = (v) => {
  const name = String(v).trim();
  if (!name) return 'Enter your full name';
  if (nameError(name)) return nameError(name);
  return name.length < 3 ? 'Name must be at least 3 characters' : '';
};
export const newPasswordError = (v) => {
  if (!v) return 'Enter a password';
  if (v.length < 8) return 'Use at least 8 characters';
  if (v.length > 128) return 'Use at most 128 characters';
  return /\p{L}/u.test(v) && /\d/.test(v) ? '' : 'Include at least one letter and one number';
};
export const confirmError = (password, again) => (!again ? 'Type the password again' : password !== again ? 'Passwords do not match' : '');
export const cityError = (v) => (v.trim() && nameError(v.trim()) ? 'Enter a city using letters only' : '');
export const addressError = (v) => (v.trim() && v.trim().length < 3 ? 'Address must be at least 3 characters' : v.length > 300 ? 'Address is too long' : '');
export const firstErrors = (errors) => drop(errors);

// ---- staff & admin forms (the server enforces the same ones, backend/app/schemas.py)
/** Whole number typed into a money / count box: digits only, no decimals or minus signs. */
export const wholeNumber = (v, maxDigits = 7) => digits(v, maxDigits);
/** '' when n is a whole number within [min, max], otherwise a message using `what`. */
export const rangeError = (v, min, max, what = 'Value') => {
  if (v === '' || v == null) return `${what} is required`;
  const n = Number(v);
  if (!Number.isInteger(n)) return `${what} must be a whole number`;
  if (n < min) return `${what} must be at least ${min.toLocaleString('en-IN')}`;
  if (n > max) return `${what} can be at most ${max.toLocaleString('en-IN')}`;
  return '';
};
export const textError = (v, { min = 0, max = 500, what = 'This field', required = min > 0 } = {}) => {
  const t = String(v ?? '').trim();
  if (!t) return required ? `${what} is required` : '';
  if (t.length < min) return `${what} must be at least ${min} characters`;
  return t.length > max ? `${what} can be at most ${max} characters` : '';
};
/** Optional 10-digit mobile (staff accounts). */
export const optionalPhoneError = (v) => (String(v ?? '').trim() ? phoneError(String(v).trim()) : '');
/** Hotel phone: a 10-digit number, optionally written with +91 and spaces (e.g. +91 98765 43210). */
export const hotelPhoneError = (v) => {
  const d = String(v ?? '').replace(/\D/g, '');
  const local = d.length === 12 && d.startsWith('91') ? d.slice(2) : d.length === 11 && d.startsWith('0') ? d.slice(1) : d;
  if (!String(v ?? '').trim()) return 'Phone is required';
  return /^[^a-zA-Z]*$/.test(v) && local.length === 10 ? '' : 'Enter a 10-digit number, e.g. +91 98765 43210';
};
/** Clock time written like 12:00 PM or 11:30 AM. */
export const clockError = (v) => (/^(0?[1-9]|1[0-2]):[0-5]\d\s?(AM|PM)$/i.test(String(v ?? '').trim()) ? '' : 'Use a time like 12:00 PM');
/** Indian GSTIN, e.g. 36ABCDE1234F1Z5 (optional). */
export const gstinError = (v) => (!String(v ?? '').trim() || /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(String(v).trim().toUpperCase()) ? '' : 'GSTIN must look like 36ABCDE1234F1Z5 (15 characters)');
/** Names of things (rooms, services): letters, numbers and simple punctuation. */
export const titleError = (v, what = 'Name', max = 60) => {
  const t = String(v ?? '').trim();
  if (!t) return `${what} is required`;
  if (t.length < 2) return `${what} must be at least 2 characters`;
  if (t.length > max) return `${what} can be at most ${max} characters`;
  return /\p{L}/u.test(t) && /^[\p{L}\p{M}\d .,&'()/+-]+$/u.test(t) ? '' : `${what} can use letters, numbers and . , & ' ( ) / + - only`;
};
