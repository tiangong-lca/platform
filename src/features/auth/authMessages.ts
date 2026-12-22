import {
  getWeakPasswordErrorMessage,
  type FormatMessageFn,
  type PasswordStrengthLevel,
} from '@/services/auth/passwordPolicy';

export function getPasswordLoginErrorMessage(
  errorCode: string | undefined,
  formatMessage: FormatMessageFn,
): string {
  switch (errorCode) {
    case 'invalid_credentials':
      return formatMessage({
        id: 'pages.login.passwordLogin.errorMessage',
        defaultMessage: 'Incorrect username/password',
      });
    case 'email_not_confirmed':
      return formatMessage({
        id: 'pages.login.passwordLogin.emailNotConfirmed',
        defaultMessage: 'Confirm your email before signing in.',
      });
    case 'over_request_rate_limit':
      return formatMessage({
        id: 'pages.login.passwordLogin.rateLimited',
        defaultMessage: 'Too many login attempts. Wait a moment and try again.',
      });
    default:
      return formatMessage({
        id: 'pages.login.failure',
        defaultMessage: 'Login failed, please try again!',
      });
  }
}

export function getSignUpErrorMessage(
  errorCode: string | undefined,
  weakPasswordReasons: string[] | undefined,
  formatMessage: FormatMessageFn,
): string {
  switch (errorCode) {
    case 'weak_password':
      return getWeakPasswordErrorMessage(weakPasswordReasons, formatMessage);
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return formatMessage({
        id: 'pages.login.signUp.rateLimited',
        defaultMessage: 'Too many sign-up attempts. Wait a moment and try again.',
      });
    case 'email_address_invalid':
      return formatMessage({
        id: 'pages.login.signUp.invalidEmail',
        defaultMessage:
          'This email address is invalid or not supported. Please check and try again.',
      });
    default:
      return formatMessage({
        id: 'pages.login.signUp.errorMessage',
        defaultMessage: 'Validation email failed to send.',
      });
  }
}

export function getResetPasswordErrorMessage(
  errorCode: string | undefined,
  weakPasswordReasons: string[] | undefined,
  formatMessage: FormatMessageFn,
): string {
  switch (errorCode) {
    case 'weak_password':
      return getWeakPasswordErrorMessage(weakPasswordReasons, formatMessage);
    case 'recovery_session_missing':
      return formatMessage({
        id: 'pages.login.passwordReset.sessionUnavailable',
        defaultMessage: 'This password reset link is invalid or has expired. Request a new link.',
      });
    case 'over_request_rate_limit':
      return formatMessage({
        id: 'pages.login.passwordLogin.rateLimited',
        defaultMessage: 'Too many login attempts. Wait a moment and try again.',
      });
    default:
      return formatMessage({
        id: 'pages.login.password.reset.failure',
        defaultMessage: 'Password reset failed, please try again.',
      });
  }
}

export function getPasswordStrengthLabel(
  level: PasswordStrengthLevel,
  formatMessage: FormatMessageFn,
): string {
  if (level === 'strong') {
    return formatMessage({
      id: 'pages.login.password.strengthStrong',
      defaultMessage: 'Strength: Strong',
    });
  }
  if (level === 'medium') {
    return formatMessage({
      id: 'pages.login.password.strengthMedium',
      defaultMessage: 'Strength: Medium',
    });
  }
  return formatMessage({
    id: 'pages.login.password.strengthWeak',
    defaultMessage: 'Strength: Weak',
  });
}
