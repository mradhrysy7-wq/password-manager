// Client-side cryptographic utilities strictly for password generation and strength evaluation.
// Encryption, decryption, and password hashing are handled exclusively on the Flask backend.

export interface PasswordGeneratorOptions {
  length?: number;
  includeUppercase?: boolean;
  includeLowercase?: boolean;
  includeNumbers?: boolean;
  includeSymbols?: boolean;
}

const UPPERCASE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const LOWERCASE_CHARS = 'abcdefghijklmnopqrstuvwxyz';
const NUMBER_CHARS = '0123456789';
const SYMBOL_CHARS = '!@#$%^&*()_+-=[]{}|;:,.<>?';

/**
 * Returns a cryptographically secure random integer in range [0, max - 1]
 */
export function getSecureRandomInt(max: number): number {
  if (max <= 0) return 0;
  const randomBuffer = new Uint32Array(1);
  const maxSafe = Math.floor(0xffffffff / max) * max;
  let val: number;
  do {
    crypto.getRandomValues(randomBuffer);
    val = randomBuffer[0];
  } while (val >= maxSafe);
  return val % max;
}

/**
 * Generates a cryptographically strong, random password using Web Crypto API
 */
export function generateSecurePassword(options: PasswordGeneratorOptions = {}): string {
  const {
    length = 16,
    includeUppercase = true,
    includeLowercase = true,
    includeNumbers = true,
    includeSymbols = true,
  } = options;

  let charPool = '';
  const guaranteedChars: string[] = [];

  if (includeUppercase) {
    charPool += UPPERCASE_CHARS;
    guaranteedChars.push(UPPERCASE_CHARS[getSecureRandomInt(UPPERCASE_CHARS.length)]);
  }
  if (includeLowercase) {
    charPool += LOWERCASE_CHARS;
    guaranteedChars.push(LOWERCASE_CHARS[getSecureRandomInt(LOWERCASE_CHARS.length)]);
  }
  if (includeNumbers) {
    charPool += NUMBER_CHARS;
    guaranteedChars.push(NUMBER_CHARS[getSecureRandomInt(NUMBER_CHARS.length)]);
  }
  if (includeSymbols) {
    charPool += SYMBOL_CHARS;
    guaranteedChars.push(SYMBOL_CHARS[getSecureRandomInt(SYMBOL_CHARS.length)]);
  }

  if (!charPool) {
    charPool = LOWERCASE_CHARS + NUMBER_CHARS;
    guaranteedChars.push(charPool[getSecureRandomInt(charPool.length)]);
  }

  const remainingLength = Math.max(0, length - guaranteedChars.length);
  const resultChars = [...guaranteedChars];

  for (let i = 0; i < remainingLength; i++) {
    resultChars.push(charPool[getSecureRandomInt(charPool.length)]);
  }

  // Fisher-Yates cryptographically secure shuffle
  for (let i = resultChars.length - 1; i > 0; i--) {
    const j = getSecureRandomInt(i + 1);
    const temp = resultChars[i];
    resultChars[i] = resultChars[j];
    resultChars[j] = temp;
  }

  return resultChars.join('');
}

export interface PasswordStrength {
  score: number;
  label: string;
  color: string;
  percentage: number;
}

/**
 * Evaluates password strength based on length and character diversity
 */
export function calculatePasswordStrength(password: string): PasswordStrength {
  if (!password) {
    return { score: 0, label: 'فارغة', color: 'var(--muted)', percentage: 0 };
  }

  let points = 0;
  if (password.length >= 8) points += 1;
  if (password.length >= 12) points += 1;
  if (password.length >= 16) points += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) points += 1;
  if (/[0-9]/.test(password)) points += 1;
  if (/[^A-Za-z0-9]/.test(password)) points += 1;

  if (points <= 2) {
    return { score: 1, label: 'ضعيفة', color: '#dc2626', percentage: 25 };
  }
  if (points <= 4) {
    return { score: 2, label: 'متوسطة', color: '#f59e0b', percentage: 50 };
  }
  if (points === 5) {
    return { score: 3, label: 'قوية', color: '#3b82f6', percentage: 75 };
  }
  return { score: 4, label: 'قوية جداً 🛡️', color: '#16a34a', percentage: 100 };
}

/**
 * Checks whether a stored password is older than 6 months (180 days)
 */
export function checkPasswordAge(dateString?: string): {
  isOlderThan6Months: boolean;
  ageDays: number;
  ageMonths: number;
  formattedDate: string;
} {
  if (!dateString) {
    return { isOlderThan6Months: false, ageDays: 0, ageMonths: 0, formattedDate: 'غير محدد' };
  }
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) {
    return { isOlderThan6Months: false, ageDays: 0, ageMonths: 0, formattedDate: 'غير محدد' };
  }
  const ageDays = Math.max(0, Math.floor((Date.now() - date.getTime()) / (1000 * 60 * 60 * 24)));
  const ageMonths = Math.max(0, Math.floor(ageDays / 30));
  return {
    isOlderThan6Months: ageDays >= 180,
    ageDays,
    ageMonths,
    formattedDate: date.toLocaleDateString('ar-EG', { year: 'numeric', month: 'long', day: 'numeric' }),
  };
}
