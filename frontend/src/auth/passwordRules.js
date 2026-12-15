import { COMMON_PASSWORDS } from '../../../shared/commonPasswords.js';

// The client mirrors backend/src/services/passwordService.js. The server enforces every rule;
// this module exists so the user hears about a problem before the request is sent.

export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 128;

const COMMON_NOTICE =
  'This password is on a list of commonly used passwords. Try something longer or less guessable.';
const EMAIL_NOTICE = 'Keep your email address out of your password.';

export function normalise(value) {
  return String(value ?? '').normalize('NFKC');
}

function localPart(email) {
  return String(email ?? '')
    .split('@')[0]
    .toLowerCase();
}

export function emailError(email) {
  const value = String(email ?? '').trim();
  if (!value) return 'Enter your email address.';
  if (value.length > 200) return 'That email address is too long.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return 'Enter a valid email address.';
  return '';
}

export function nameError(name) {
  const value = String(name ?? '').trim();
  if (!value) return 'Enter your full name.';
  if (value.length < 2) return 'Use at least 2 characters.';
  if (value.length > 120) return 'Keep your name under 120 characters.';
  return '';
}

export function passwordError(password) {
  const value = normalise(password);
  if (!value) return 'Enter a password.';
  if (value.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters.`;
  if (value.length > PASSWORD_MAX) return `Use no more than ${PASSWORD_MAX} characters.`;
  return '';
}

// The two cases the user is told about the moment they happen, not on blur: a common password
// and one that contains their email name. Both block submit and read as calm amber, not red.
export function passwordNotice(password, email = '') {
  const value = normalise(password).toLowerCase();
  if (!value) return '';
  if (COMMON_PASSWORDS.has(value)) return COMMON_NOTICE;
  const local = localPart(email);
  if (local.length >= 3 && value.includes(local)) return EMAIL_NOTICE;
  return '';
}

export function passwordStrength(password, email = '') {
  const value = normalise(password);
  if (!value) return { score: 0, label: 'Enter a password' };
  if (passwordNotice(value, email)) return { score: 1, label: 'Too easy to guess' };

  let score = 1;
  if (value.length >= PASSWORD_MIN) score += 1;
  if (value.length >= 16) score += 1;
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score += 1;
  if (/\d/.test(value) && /[^A-Za-z0-9]/.test(value)) score += 1;

  const capped = Math.min(4, score);
  return { score: capped, label: ['', 'Weak', 'Fair', 'Good', 'Strong'][capped] };
}

export function passwordChecklist(password, email = '') {
  const value = normalise(password);
  return [
    {
      key: 'length',
      label: `At least ${PASSWORD_MIN} characters`,
      ok: value.length >= PASSWORD_MIN,
    },
    {
      key: 'common',
      label: 'Not a commonly used password',
      ok: !COMMON_PASSWORDS.has(value.toLowerCase()),
    },
    {
      key: 'email',
      label: "Doesn't contain your email name",
      ok: passwordNotice(value, email) !== EMAIL_NOTICE,
    },
  ];
}
