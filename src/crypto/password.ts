import type { PasswordStrength } from '../types/vault';
import { assertWebCryptoAvailable } from './utils';

const LOWER = 'abcdefghijkmnopqrstuvwxyz';
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const DIGITS = '23456789';
const SYMBOLS = '!@#$%^&*()-_=+[]{}.,?~';
const FULL_CHARSET = LOWER + UPPER + DIGITS + SYMBOLS;

export const MIN_GENERATED_LENGTH = 16;
export const DEFAULT_GENERATED_LENGTH = 24;
export const MAX_GENERATED_LENGTH = 64;

/**
 * Uniform random integer in [0, maxExclusive) using rejection sampling
 * with crypto.getRandomValues() to avoid modulo bias.
 */
function secureRandomInt(maxExclusive: number): number {
  if (maxExclusive <= 0 || maxExclusive > 0x100000000) {
    throw new RangeError('maxExclusive must be between 1 and 2^32');
  }
  const c = assertWebCryptoAvailable();
  const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
  const buf = new Uint32Array(1);
  let value: number;
  do {
    c.getRandomValues(buf);
    value = buf[0];
  } while (value >= limit);
  return value % maxExclusive;
}

/**
 * Fisher-Yates shuffle using CSPRNG.
 */
function secureShuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = secureRandomInt(i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Generates a high-entropy password containing guaranteed uppercase, lowercase,
 * digits, and symbols with unambiguous visual readability.
 */
export function generateStrongPassword(length: number = DEFAULT_GENERATED_LENGTH): string {
  const safeLength = Math.max(MIN_GENERATED_LENGTH, Math.min(MAX_GENERATED_LENGTH, Math.floor(length)));
  const chars: string[] = [
    LOWER[secureRandomInt(LOWER.length)],
    UPPER[secureRandomInt(UPPER.length)],
    DIGITS[secureRandomInt(DIGITS.length)],
    SYMBOLS[secureRandomInt(SYMBOLS.length)],
  ];

  while (chars.length < safeLength) {
    chars.push(FULL_CHARSET[secureRandomInt(FULL_CHARSET.length)]);
  }

  return secureShuffle(chars).join('');
}

/**
 * Estimates password strength and entropy bits for user feedback.
 */
export function analyzePasswordStrength(password: string): PasswordStrength {
  const length = password.length;
  const hasLower = /[a-z]/.test(password);
  const hasUpper = /[A-Z]/.test(password);
  const hasDigit = /\d/.test(password);
  const hasSymbol = /[^a-zA-Z0-9\s]/.test(password);
  const hasSpace = /\s/.test(password);

  let poolSize = 0;
  if (hasLower) poolSize += 26;
  if (hasUpper) poolSize += 26;
  if (hasDigit) poolSize += 10;
  if (hasSymbol) poolSize += 32;
  if (hasSpace) poolSize += 1;

  const uniqueChars = new Set(password).size;
  const diversityFactor = length > 0 ? Math.min(1, uniqueChars / Math.min(length, 16)) : 0;
  const rawEntropy = poolSize > 0 ? length * Math.log2(poolSize) : 0;
  let entropyBits = Math.round(rawEntropy * (0.45 + 0.55 * diversityFactor));

  const warnings: string[] = [];
  if (length === 0) {
    return {
      score: 0,
      label: 'Very Weak',
      entropyBits: 0,
      hasLower,
      hasUpper,
      hasDigit,
      hasSymbol,
      length,
      warnings: ['Enter a password or use auto-generation.'],
    };
  }

  if (length < 12) warnings.push('Use at least 12 characters (16+ recommended).');
  if (!hasUpper || !hasLower) warnings.push('Mix uppercase and lowercase letters.');
  if (!hasDigit) warnings.push('Include numbers.');
  if (!hasSymbol) warnings.push('Include symbols for stronger resistance.');

  if (/(.)\1{2,}/.test(password)) {
    entropyBits = Math.max(0, entropyBits - 12);
    warnings.push('Avoid repeated characters.');
  }
  if (/^(password|123456|qwerty|admin|letmein)/i.test(password)) {
    entropyBits = Math.min(entropyBits, 18);
    warnings.push('Avoid common words or keyboard sequences.');
  }

  let score: number;
  let label: PasswordStrength['label'];
  if (entropyBits < 35) {
    score = 0;
    label = 'Very Weak';
  } else if (entropyBits < 55) {
    score = 1;
    label = 'Weak';
  } else if (entropyBits < 75) {
    score = 2;
    label = 'Fair';
  } else if (entropyBits < 110) {
    score = 3;
    label = 'Strong';
  } else {
    score = 4;
    label = 'Fortress';
  }

  return {
    score,
    label,
    entropyBits,
    hasLower,
    hasUpper,
    hasDigit,
    hasSymbol,
    length,
    warnings,
  };
}
