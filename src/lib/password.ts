export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

const COMMON_WEAK_SUBSTRINGS = [
  'password',
  '12345678',
  'qwerty123',
  'pano1234',
] as const;

export interface PasswordRuleChecks {
  minLength: boolean;
  hasUppercase: boolean;
  hasLowercase: boolean;
  hasNumber: boolean;
}

export function getPasswordRuleChecks(password: string): PasswordRuleChecks {
  return {
    minLength: password.length >= PASSWORD_MIN_LENGTH && password.length <= PASSWORD_MAX_LENGTH,
    hasUppercase: /[A-Z]/.test(password),
    hasLowercase: /[a-z]/.test(password),
    hasNumber: /[0-9]/.test(password),
  };
}

export function validatePasswordStrength(password: string, email?: string): string | null {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`;
  }
  if (password.length > PASSWORD_MAX_LENGTH) {
    return `Password must be ${PASSWORD_MAX_LENGTH} characters or fewer.`;
  }

  const checks = getPasswordRuleChecks(password);
  if (!checks.hasUppercase) {
    return 'Include at least one uppercase letter (A–Z).';
  }
  if (!checks.hasLowercase) {
    return 'Include at least one lowercase letter (a–z).';
  }
  if (!checks.hasNumber) {
    return 'Include at least one number (0–9).';
  }

  const lowerPassword = password.toLowerCase();
  if (COMMON_WEAK_SUBSTRINGS.some((weak) => lowerPassword.includes(weak))) {
    return 'Choose a less predictable password.';
  }

  const trimmedEmail = (email ?? '').trim().toLowerCase();
  if (trimmedEmail) {
    const localPart = trimmedEmail.split('@')[0] ?? '';
    if (
      lowerPassword.includes(trimmedEmail) ||
      (localPart.length >= 3 && lowerPassword.includes(localPart))
    ) {
      return 'Password cannot contain your email address.';
    }
  }

  return null;
}
