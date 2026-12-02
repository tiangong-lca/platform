/**
 * Tests for password-related authentication helpers
 * Path: src/services/auth/password.ts
 *
 * Covered behaviours mirror account settings and password reset flows:
 * - Validating the current password before allowing updates
 * - Updating a password after OTP reset
 * - Sending the password reset email with the expected redirect
 */

import { changePassword, forgotPasswordSendEmail, setPassword } from '@/services/auth/password';
import { completePasswordRecovery, getPasswordRecoveryUser } from '@/services/auth/recovery';
import { supabase } from '@/services/supabase';

jest.mock('@/services/supabase', () => ({
  supabase: {
    auth: {
      signInWithPassword: jest.fn(),
      updateUser: jest.fn(),
      resetPasswordForEmail: jest.fn(),
      signOut: jest.fn(),
    },
  },
}));

jest.mock('@/services/auth/recovery', () => ({
  completePasswordRecovery: jest.fn(),
  getPasswordRecoveryUser: jest.fn(),
}));

const authMock = (
  supabase as unknown as {
    auth: {
      signInWithPassword: jest.Mock;
      updateUser: jest.Mock;
      resetPasswordForEmail: jest.Mock;
      signOut: jest.Mock;
    };
  }
).auth;

describe('Auth password helpers (src/services/auth/password.ts)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (getPasswordRecoveryUser as jest.Mock).mockResolvedValue({
      userid: 'recovery-user',
      role: 'member',
    });
    authMock.signOut.mockResolvedValue({ error: null });
  });

  describe('changePassword', () => {
    it('verifies the current password then updates it via Supabase', async () => {
      authMock.signInWithPassword.mockResolvedValueOnce({
        data: { user: { role: 'member' } },
        error: null,
      });
      authMock.updateUser.mockResolvedValueOnce({ error: null });

      const result = await changePassword({
        email: 'user@example.com',
        currentPassword: 'CurrentPass1!',
        confirmNewPassword: 'NewPass2@',
        type: 'changePassword',
      });

      expect(authMock.signInWithPassword).toHaveBeenCalledWith({
        email: 'user@example.com',
        password: 'CurrentPass1!',
      });
      expect(authMock.updateUser).toHaveBeenCalledWith({
        email: 'user@example.com',
        password: 'NewPass2@',
      });
      expect(result).toEqual({ status: 'ok', type: 'changePassword', currentAuthority: 'member' });
    });

    it('returns an error when Supabase cannot update the user', async () => {
      authMock.signInWithPassword.mockResolvedValueOnce({
        data: { user: { role: 'member' } },
        error: null,
      });
      authMock.updateUser.mockResolvedValueOnce({ error: { message: 'User does not exist' } });

      const result = await changePassword({
        email: 'user@example.com',
        currentPassword: 'CurrentPass1!',
        confirmNewPassword: 'NewPass2@',
        type: 'changePassword',
      });

      expect(result).toEqual({
        status: 'error',
        message: 'User not found',
        type: 'changePassword',
        currentAuthority: 'guest',
      });
    });

    it('propagates structured weak_password metadata when updateUser rejects the password', async () => {
      authMock.signInWithPassword.mockResolvedValueOnce({
        data: { user: { role: 'member' } },
        error: null,
      });
      authMock.updateUser.mockResolvedValueOnce({
        error: {
          code: 'weak_password',
          status: 422,
          message: 'Password is known to be weak and easy to guess, please choose a different one.',
          reasons: ['pwned'],
        },
      });

      const result = await changePassword({
        email: 'user@example.com',
        currentPassword: 'CurrentPass1!',
        confirmNewPassword: 'NewPass2@',
        type: 'changePassword',
      });

      expect(result).toEqual({
        status: 'error',
        type: 'changePassword',
        currentAuthority: 'guest',
        errorCode: 'weak_password',
        errorStatus: 422,
        weakPasswordReasons: ['pwned'],
      });
    });

    it('returns a password incorrect error when credentials are invalid', async () => {
      authMock.signInWithPassword.mockResolvedValueOnce({
        data: { user: null },
        error: { message: 'Invalid login credentials' },
      });

      const result = await changePassword({
        email: 'user@example.com',
        currentPassword: 'WrongPass!',
        confirmNewPassword: 'NewPass2@',
        type: 'changePassword',
      });

      expect(authMock.updateUser).not.toHaveBeenCalled();
      expect(result).toEqual({
        status: 'error',
        message: 'Password incorrect',
        type: 'changePassword',
        currentAuthority: 'guest',
      });
    });

    it('falls back to empty password fields when change-password inputs are missing', async () => {
      authMock.signInWithPassword.mockResolvedValueOnce({
        data: { user: { role: 'member' } },
        error: null,
      });
      authMock.updateUser.mockResolvedValueOnce({ error: null });

      const result = await changePassword({
        email: undefined,
        currentPassword: undefined,
        confirmNewPassword: undefined,
        type: 'changePassword',
      });

      expect(authMock.signInWithPassword).toHaveBeenCalledWith({
        email: '',
        password: '',
      });
      expect(authMock.updateUser).toHaveBeenCalledWith({
        email: '',
        password: '',
      });
      expect(result).toEqual({ status: 'ok', type: 'changePassword', currentAuthority: 'member' });
    });
  });

  describe('setPassword', () => {
    it('updates the password after a reset flow', async () => {
      authMock.updateUser.mockResolvedValueOnce({
        data: { user: { role: 'member' } },
        error: null,
      });

      const result = await setPassword({
        email: 'user@example.com',
        confirmNewPassword: 'ResetPass3#',
        type: 'reset',
      });

      expect(authMock.updateUser).toHaveBeenCalledWith({
        password: 'ResetPass3#',
      });
      expect(completePasswordRecovery).toHaveBeenCalledTimes(1);
      expect(authMock.signOut).toHaveBeenCalledWith({ scope: 'local' });
      expect(result).toEqual({ status: 'ok', type: 'reset', currentAuthority: 'guest' });
    });

    it('returns stable Supabase error metadata without exposing the provider message', async () => {
      authMock.updateUser.mockResolvedValueOnce({
        data: null,
        error: { message: 'Token invalid', code: 'same_password', status: 422 },
      });

      const result = await setPassword({
        email: 'user@example.com',
        confirmNewPassword: 'ResetPass3#',
        type: 'reset',
      });

      expect(result).toEqual({
        status: 'error',
        type: 'reset',
        currentAuthority: 'guest',
        errorCode: 'same_password',
        errorStatus: 422,
      });
      expect(completePasswordRecovery).not.toHaveBeenCalled();
      expect(authMock.signOut).not.toHaveBeenCalled();
    });

    it('propagates weak_password reasons when password reset fails password policy', async () => {
      authMock.updateUser.mockResolvedValueOnce({
        data: null,
        error: {
          message: 'Password is known to be weak and easy to guess, please choose a different one.',
          code: 'weak_password',
          status: 422,
          reasons: ['pwned'],
        },
      });

      const result = await setPassword({
        email: 'user@example.com',
        confirmNewPassword: '1234Qwe!',
        type: 'reset',
      });

      expect(result).toEqual({
        status: 'error',
        type: 'reset',
        currentAuthority: 'guest',
        errorCode: 'weak_password',
        errorStatus: 422,
        weakPasswordReasons: ['pwned'],
      });
      expect(completePasswordRecovery).not.toHaveBeenCalled();
      expect(authMock.signOut).not.toHaveBeenCalled();
    });

    it('falls back to an empty password when the payload is incomplete', async () => {
      authMock.updateUser.mockResolvedValueOnce({
        data: { user: { role: 'member' } },
        error: null,
      });

      const result = await setPassword({
        email: undefined,
        confirmNewPassword: undefined,
        type: 'reset',
      });

      expect(authMock.updateUser).toHaveBeenCalledWith({
        password: '',
      });
      expect(result).toEqual({ status: 'ok', type: 'reset', currentAuthority: 'guest' });
    });

    it('rejects ordinary sessions that were not established by password recovery', async () => {
      (getPasswordRecoveryUser as jest.Mock).mockResolvedValueOnce(null);

      const result = await setPassword({ confirmNewPassword: 'ResetPass3#', type: 'reset' });

      expect(authMock.updateUser).not.toHaveBeenCalled();
      expect(result).toEqual({
        status: 'error',
        type: 'reset',
        currentAuthority: 'guest',
        errorCode: 'recovery_session_missing',
      });
    });
  });

  describe('forgotPasswordSendEmail', () => {
    it('requests Supabase to send the reset email with the expected redirect URL', async () => {
      authMock.resetPasswordForEmail.mockResolvedValueOnce({ error: null });

      const result = await forgotPasswordSendEmail({
        email: 'user@example.com',
        type: 'forgot',
      });

      expect(authMock.resetPasswordForEmail).toHaveBeenCalledWith('user@example.com', {
        redirectTo: 'http://localhost:8000/',
      });
      expect(result).toEqual({ status: 'ok', type: 'forgot', currentAuthority: 'guest' });
    });

    it('returns error details when Supabase cannot send the email', async () => {
      authMock.resetPasswordForEmail.mockResolvedValueOnce({
        error: { message: 'User not found', code: 'over_email_send_rate_limit', status: 429 },
      });

      const result = await forgotPasswordSendEmail({
        email: 'missing@example.com',
        type: 'forgot',
      });

      expect(result).toEqual({
        status: 'error',
        type: 'forgot',
        currentAuthority: 'guest',
        errorCode: 'over_email_send_rate_limit',
        errorStatus: 429,
      });
    });

    it('falls back to an empty email when the forgot-password payload omits it', async () => {
      authMock.resetPasswordForEmail.mockResolvedValueOnce({ error: null });

      const result = await forgotPasswordSendEmail({
        email: undefined,
        type: 'forgot',
      });

      expect(authMock.resetPasswordForEmail).toHaveBeenCalledWith('', {
        redirectTo: 'http://localhost:8000/',
      });
      expect(result).toEqual({ status: 'ok', type: 'forgot', currentAuthority: 'guest' });
    });
  });
});
