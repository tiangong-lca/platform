/**
 * Shared password validation, strength evaluation, and Supabase auth error metadata helpers.
 */
export const PASSWORD_VALIDATION_PATTERN =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?])[a-zA-Z0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]{8,}$/;

export type PasswordStrengthLevel = 'weak' | 'medium' | 'strong';

export function getPasswordStrength(value?: string): PasswordStrengthLevel {
  if (!value || !PASSWORD_VALIDATION_PATTERN.test(value)) {
    return 'weak';
  }
  if (value.length >= 12) {
    return 'strong';
  }
  return 'medium';
}

export type AuthErrorLike = {
  code?: string;
  status?: number;
  message?: string;
  reasons?: unknown;
};

export type AuthErrorMeta = {
  errorCode?: string;
  errorStatus?: number;
  weakPasswordReasons?: string[];
};

export function extractAuthErrorMeta(error?: AuthErrorLike | null): AuthErrorMeta {
  if (!error) {
    return {};
  }

  const message = typeof error.message === 'string' ? error.message : '';
  const reasons = Array.isArray(error.reasons)
    ? error.reasons.filter(
        (reason): reason is string => typeof reason === 'string' && reason.length > 0,
      )
    : [];

  const inferredWeakPassword =
    !error.code && error.status === 422 && /weak|easy to guess/i.test(message);

  const errorCode = error.code || (inferredWeakPassword ? 'weak_password' : undefined);
  const weakPasswordReasons =
    reasons.length > 0
      ? reasons
      : inferredWeakPassword && /easy to guess/i.test(message)
        ? ['pwned']
        : undefined;

  return {
    ...(errorCode ? { errorCode } : {}),
    ...(typeof error.status === 'number' ? { errorStatus: error.status } : {}),
    ...(weakPasswordReasons ? { weakPasswordReasons } : {}),
  };
}

export type FormatMessageFn = (descriptor: { id: string; defaultMessage: string }) => string;

export function getWeakPasswordErrorMessage(
  weakPasswordReasons: string[] | undefined,
  formatMessage: FormatMessageFn,
): string {
  if (weakPasswordReasons?.includes('pwned')) {
    return formatMessage({
      id: 'pages.login.password.weakPasswordPwned',
      defaultMessage:
        'This password is too common or has appeared in a known data breach. Please choose a different password.',
    });
  }
  return formatMessage({
    id: 'pages.login.password.weakPassword',
    defaultMessage: 'Password strength is insufficient. Please choose a stronger password.',
  });
}
