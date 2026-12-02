import {
  extractAuthErrorMeta,
  getPasswordStrength,
  getWeakPasswordErrorMessage,
  PASSWORD_VALIDATION_PATTERN,
} from '@/services/auth/passwordPolicy';

describe('Auth password policy helpers (src/services/auth/passwordPolicy.ts)', () => {
  describe('getPasswordStrength', () => {
    it('returns weak when value is empty, short, or missing required character classes', () => {
      expect(getPasswordStrength()).toBe('weak');
      expect(getPasswordStrength('')).toBe('weak');
      expect(getPasswordStrength('Ab1!')).toBe('weak');
      expect(getPasswordStrength('123456789')).toBe('weak');
      expect(getPasswordStrength('lowercase1!')).toBe('weak');
      expect(getPasswordStrength('UPPERCASE1!')).toBe('weak');
      expect(getPasswordStrength('NoDigitsHere!')).toBe('weak');
      expect(getPasswordStrength('NoSymbols123')).toBe('weak');
    });

    it('returns medium for valid 8 to 11 character passwords matching the policy regex', () => {
      expect(PASSWORD_VALIDATION_PATTERN.test('1234Qwe!')).toBe(true);
      expect(getPasswordStrength('1234Qwe!')).toBe('medium');
      expect(getPasswordStrength('Abcdefg123!')).toBe('medium');
    });

    it('returns strong for valid passwords with at least 12 characters', () => {
      expect(getPasswordStrength('Abcdefgh123!')).toBe('strong');
      expect(getPasswordStrength('Abcdefghijk1!')).toBe('strong');
    });
  });

  describe('extractAuthErrorMeta', () => {
    it('returns an empty object when error is null or undefined', () => {
      expect(extractAuthErrorMeta()).toEqual({});
      expect(extractAuthErrorMeta(null)).toEqual({});
    });

    it('extracts structured weak_password metadata and filters non-string or empty reasons', () => {
      expect(
        extractAuthErrorMeta({
          code: 'weak_password',
          status: 422,
          message: 'Weak password',
          reasons: ['pwned', '', 123, 'characters'],
        }),
      ).toEqual({
        errorCode: 'weak_password',
        errorStatus: 422,
        weakPasswordReasons: ['pwned', 'characters'],
      });
    });

    it('infers weak_password and pwned reason from a 422 HIBP message when code is omitted', () => {
      expect(
        extractAuthErrorMeta({
          status: 422,
          message: 'Password is known to be weak and easy to guess, please choose a different one.',
        }),
      ).toEqual({
        errorCode: 'weak_password',
        errorStatus: 422,
        weakPasswordReasons: ['pwned'],
      });
    });

    it('infers weak_password without pwned reason from a generic 422 weak-password message', () => {
      expect(
        extractAuthErrorMeta({
          status: 422,
          message: 'Password is too weak',
        }),
      ).toEqual({
        errorCode: 'weak_password',
        errorStatus: 422,
      });
    });

    it('preserves explicit code and status without weak-password inference on non-422 errors', () => {
      expect(
        extractAuthErrorMeta({
          code: 'over_email_send_rate_limit',
          status: 429,
          message: 'Rate limit exceeded',
        }),
      ).toEqual({
        errorCode: 'over_email_send_rate_limit',
        errorStatus: 429,
      });
    });

    it('omits empty code and non-numeric status on unstructured errors', () => {
      expect(
        extractAuthErrorMeta({
          message: 'Signup failed',
        }),
      ).toEqual({});
      expect(
        extractAuthErrorMeta({
          status: 422,
          message: 123 as unknown as string,
        }),
      ).toEqual({
        errorStatus: 422,
      });
    });
  });

  describe('getWeakPasswordErrorMessage', () => {
    const formatMessage = ({ defaultMessage }: { id: string; defaultMessage: string }) =>
      defaultMessage;

    it('returns the pwned-password message when pwned is in reasons', () => {
      expect(getWeakPasswordErrorMessage(['pwned'], formatMessage)).toBe(
        'This password is too common or has appeared in a known data breach. Please choose a different password.',
      );
    });

    it('returns the generic weak-password message otherwise', () => {
      expect(getWeakPasswordErrorMessage(['characters'], formatMessage)).toBe(
        'Password strength is insufficient. Please choose a stronger password.',
      );
      expect(getWeakPasswordErrorMessage(undefined, formatMessage)).toBe(
        'Password strength is insufficient. Please choose a stronger password.',
      );
    });
  });
});
