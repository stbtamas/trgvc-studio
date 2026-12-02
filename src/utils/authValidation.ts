export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  label: 'Too weak' | 'Weak' | 'Fair' | 'Strong' | 'Very strong';
  isAcceptable: boolean;
  checks: {
    minLength: boolean;
    hasMixedCase: boolean;
    hasNumber: boolean;
    hasSymbol: boolean;
  };
}

export interface AuthFormValidationResult {
  ok: boolean;
  error?: string;
  normalizedEmail: string;
  normalizedDisplayName: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeEmailInput(raw: string): string {
  return String(raw || '').trim().toLowerCase();
}

export function isValidEmailAddress(raw: string): boolean {
  const email = normalizeEmailInput(raw);
  if (!email || email.length < 3 || email.length > 254) return false;
  return EMAIL_RE.test(email);
}

export function normalizeDisplayNameInput(raw: string, fallbackEmail?: string): string {
  const cleaned = String(raw || '')
    .replace(/[\x00-\x1f\x7f]/g, '')
    .trim()
    .slice(0, 120);
  if (cleaned) return cleaned;
  const emailPrefix = normalizeEmailInput(fallbackEmail || '').split('@')[0] || '';
  return emailPrefix.slice(0, 60) || 'Studio Creator';
}

/**
 * Evaluates password strength against practical security hygiene rules:
 * requires at least 8 characters plus at least 2 of (mixed case, digit, symbol)
 * or 12+ characters for passphrase-style passwords.
 */
export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const value = String(password || '');
  const minLength = value.length >= 8;
  const hasLower = /[a-z]/.test(value);
  const hasUpper = /[A-Z]/.test(value);
  const hasMixedCase = hasLower && hasUpper;
  const hasNumber = /\d/.test(value);
  const hasSymbol = /[^a-zA-Z0-9]/.test(value);

  const checks = {
    minLength,
    hasMixedCase,
    hasNumber,
    hasSymbol,
  };

  if (!value) {
    return { score: 0, label: 'Too weak', isAcceptable: false, checks };
  }

  let rawScore = 0;
  if (minLength) rawScore += 1;
  if (hasMixedCase) rawScore += 1;
  if (hasNumber) rawScore += 1;
  if (hasSymbol || value.length >= 12) rawScore += 1;

  if (!minLength) {
    return {
      score: value.length >= 4 ? 1 : 0,
      label: value.length >= 4 ? 'Weak' : 'Too weak',
      isAcceptable: false,
      checks,
    };
  }

  const score = Math.min(4, Math.max(1, rawScore)) as 0 | 1 | 2 | 3 | 4;
  const labels: Record<0 | 1 | 2 | 3 | 4, PasswordStrengthResult['label']> = {
    0: 'Too weak',
    1: 'Weak',
    2: 'Fair',
    3: 'Strong',
    4: 'Very strong',
  };

  // Acceptable once 8+ chars AND at least Fair (score >= 2, i.e. mixed case, number, symbol, or 12+ chars)
  const isAcceptable = minLength && score >= 2;
  return {
    score,
    label: labels[score],
    isAcceptable,
    checks,
  };
}

export function validateEmailSignInForm(input: {
  email: string;
  password: string;
}): AuthFormValidationResult {
  const normalizedEmail = normalizeEmailInput(input.email);
  if (!isValidEmailAddress(normalizedEmail)) {
    return {
      ok: false,
      error: 'Enter a valid email address.',
      normalizedEmail,
      normalizedDisplayName: '',
    };
  }
  if (!input.password || input.password.length < 6) {
    return {
      ok: false,
      error: 'Enter your password (at least 6 characters).',
      normalizedEmail,
      normalizedDisplayName: '',
    };
  }
  return {
    ok: true,
    normalizedEmail,
    normalizedDisplayName: '',
  };
}

export function validateEmailRegistrationForm(input: {
  displayName: string;
  email: string;
  password: string;
  confirmPassword: string;
}): AuthFormValidationResult {
  const normalizedEmail = normalizeEmailInput(input.email);
  const normalizedDisplayName = normalizeDisplayNameInput(input.displayName, normalizedEmail);

  if (!isValidEmailAddress(normalizedEmail)) {
    return {
      ok: false,
      error: 'Please enter a valid email address (any email provider is supported).',
      normalizedEmail,
      normalizedDisplayName,
    };
  }

  const strength = evaluatePasswordStrength(input.password);
  if (!strength.checks.minLength) {
    return {
      ok: false,
      error: 'Password must be at least 8 characters long.',
      normalizedEmail,
      normalizedDisplayName,
    };
  }
  if (!strength.isAcceptable) {
    return {
      ok: false,
      error: 'Use a stronger password: add a number, symbol, uppercase letter, or make it 12+ characters.',
      normalizedEmail,
      normalizedDisplayName,
    };
  }

  if (input.password !== input.confirmPassword) {
    return {
      ok: false,
      error: 'Passwords do not match. Please re-enter to confirm.',
      normalizedEmail,
      normalizedDisplayName,
    };
  }

  return {
    ok: true,
    normalizedEmail,
    normalizedDisplayName,
  };
}
