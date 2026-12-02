/**
 * Tests for authentication API functions
 * Path: src/services/auth/api.ts
 *
 * Coverage focuses on:
 * - Current user resolution from Supabase claims (used by initial state & account pages)
 * - Login / signup flows triggered from the login page
 * - Notification timestamp updates invoked from notification components
 * - Magic link, logout, and reauthentication handling
 */

import {
  getCurrentUser,
  getFreshUserMetadata,
  login,
  logout,
  reauthenticate,
  sendMagicLink,
  signUp,
  updateDataNotificationTime,
  updateIssueNotificationTime,
  updateTeamNotificationTime,
} from '@/services/auth/api';
import { supabase } from '@/services/supabase';
import { bindLcaTaskCenterOwner } from '@/services/lca/taskCenter';
import { bindDataProductTaskCenterOwner } from '@/services/dataProducts/taskCenter';
import { bindTidasPackageTaskCenterOwner } from '@/services/tidasPackage/taskCenter';

jest.mock('@/services/supabase', () => ({
  supabase: {
    auth: {
      getClaims: jest.fn(),
      signInWithPassword: jest.fn(),
      signOut: jest.fn(),
      signInWithOtp: jest.fn(),
      signUp: jest.fn(),
      reauthenticate: jest.fn(),
      updateUser: jest.fn(),
      getUser: jest.fn(),
    },
  },
}));

jest.mock('@/services/lca/taskCenter', () => ({ bindLcaTaskCenterOwner: jest.fn() }));
jest.mock('@/services/dataProducts/taskCenter', () => ({
  bindDataProductTaskCenterOwner: jest.fn(),
}));
jest.mock('@/services/tidasPackage/taskCenter', () => ({
  bindTidasPackageTaskCenterOwner: jest.fn(),
}));

const authMock = (
  supabase as unknown as {
    auth: {
      getClaims: jest.Mock;
      signInWithPassword: jest.Mock;
      signOut: jest.Mock;
      signInWithOtp: jest.Mock;
      signUp: jest.Mock;
      reauthenticate: jest.Mock;
      updateUser: jest.Mock;
      getUser: jest.Mock;
    };
  }
).auth;

describe('Auth API service (src/services/auth/api.ts)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('getCurrentUser', () => {
    it('maps Supabase claims to the Auth.CurrentUser shape used in UI', async () => {
      const claims = {
        email: 'user@example.com',
        sub: 'user-123',
        role: 'member',
        user_metadata: {
          display_name: 'User Example',
          team_id: 'team-456',
          update_data_notification_time: 1700000000000,
          update_issue_notification_time: 1700000500000,
          update_team_notification_time: 1700001000000,
        },
      };
      authMock.getClaims.mockResolvedValueOnce({ data: { claims }, error: null });

      const result = await getCurrentUser();

      expect(authMock.getClaims).toHaveBeenCalledTimes(1);
      expect(result).toEqual({
        name: 'User Example',
        userid: 'user-123',
        teamid: 'team-456',
        email: 'user@example.com',
        role: 'member',
        update_data_notification_time: 1700000000000,
        update_issue_notification_time: 1700000500000,
        update_team_notification_time: 1700001000000,
      });
    });

    it('falls back to email when display name metadata is missing', async () => {
      const claims = {
        email: 'missing-name@example.com',
        sub: 'user-789',
        role: 'guest',
        user_metadata: {},
      };
      authMock.getClaims.mockResolvedValueOnce({ data: { claims }, error: null });

      const result = await getCurrentUser();

      expect(result).toEqual({
        name: 'missing-name@example.com',
        userid: 'user-789',
        teamid: undefined,
        email: 'missing-name@example.com',
        role: 'guest',
        update_data_notification_time: undefined,
        update_issue_notification_time: undefined,
        update_team_notification_time: undefined,
      });
    });

    it('returns null when Supabase does not provide claims (user logged out)', async () => {
      authMock.getClaims.mockResolvedValueOnce({ data: { claims: null }, error: null });

      const result = await getCurrentUser();

      expect(result).toBeNull();
    });
  });

  describe('login', () => {
    it('authenticates with Supabase and propagates the resulting authority', async () => {
      authMock.signInWithPassword.mockResolvedValueOnce({
        data: { user: { role: 'admin' } },
        error: null,
      });

      const result = await login({ email: 'user@example.com', password: 'secret', type: 'login' });

      expect(authMock.signInWithPassword).toHaveBeenCalledWith({
        email: 'user@example.com',
        password: 'secret',
      });
      expect(result).toEqual({ status: 'ok', type: 'login', currentAuthority: 'admin' });
    });

    it('returns an error status when Supabase rejects the credentials', async () => {
      authMock.signInWithPassword.mockResolvedValueOnce({
        data: { user: null },
        error: { message: 'Invalid login credentials', code: 'invalid_credentials', status: 400 },
      });

      const result = await login({ email: 'user@example.com', password: 'wrong', type: 'login' });

      expect(result).toEqual({
        status: 'error',
        type: 'login',
        currentAuthority: 'guest',
        errorCode: 'invalid_credentials',
        errorStatus: 400,
      });
    });

    it('uses empty-string fallback for missing credentials', async () => {
      authMock.signInWithPassword.mockResolvedValueOnce({
        data: { user: { role: 'member' } },
        error: null,
      });

      const result = await login({ type: 'login' } as any);

      expect(authMock.signInWithPassword).toHaveBeenCalledWith({
        email: '',
        password: '',
      });
      expect(result).toEqual({ status: 'ok', type: 'login', currentAuthority: 'member' });
    });
  });

  describe('logout', () => {
    it('delegates to Supabase signOut and returns the underlying error', async () => {
      authMock.signOut.mockResolvedValueOnce({ error: null });

      const result = await logout();

      expect(bindTidasPackageTaskCenterOwner).toHaveBeenCalledWith(null);
      expect(bindLcaTaskCenterOwner).toHaveBeenCalledWith(null);
      expect(bindDataProductTaskCenterOwner).toHaveBeenCalledWith(null);
      expect(authMock.signOut).toHaveBeenCalledTimes(1);
      expect(result).toBeNull();
    });
  });

  describe('sendMagicLink', () => {
    it('requests an OTP login link and reports success', async () => {
      authMock.signInWithOtp.mockResolvedValueOnce({ error: null });

      const result = await sendMagicLink({ email: 'user@example.com', type: 'magic' });

      expect(authMock.signInWithOtp).toHaveBeenCalledWith({ email: 'user@example.com' });
      expect(result).toEqual({ status: 'ok', type: 'magic', currentAuthority: 'guest' });
    });

    it('surfaces Supabase errors to the caller for UI notifications', async () => {
      authMock.signInWithOtp.mockResolvedValueOnce({ error: { message: 'Mailbox unreachable' } });

      const result = await sendMagicLink({ email: 'user@example.com', type: 'magic' });

      expect(result).toEqual({
        status: 'error',
        message: 'Mailbox unreachable',
        type: 'magic',
        currentAuthority: 'guest',
      });
    });

    it('uses empty email fallback for magic link requests', async () => {
      authMock.signInWithOtp.mockResolvedValueOnce({ error: null });

      const result = await sendMagicLink({ type: 'magic' } as any);

      expect(authMock.signInWithOtp).toHaveBeenCalledWith({ email: '' });
      expect(result).toEqual({ status: 'ok', type: 'magic', currentAuthority: 'guest' });
    });
  });

  describe('signUp', () => {
    it('creates an account and returns ok for the registration flow', async () => {
      authMock.signUp.mockResolvedValueOnce({
        data: { user: { role: 'authenticated' } },
        error: null,
      });

      const result = await signUp({
        email: 'user@example.com',
        confirmPassword: 'Password123!',
        type: 'register',
      });

      expect(authMock.signUp).toHaveBeenCalledWith({
        email: 'user@example.com',
        password: 'Password123!',
      });
      expect(result).toEqual({ status: 'ok', type: 'register', currentAuthority: 'guest' });
    });

    it('returns existed when Supabase reports an existing user with empty role', async () => {
      authMock.signUp.mockResolvedValueOnce({
        data: { user: { role: '' } },
        error: null,
      });

      const result = await signUp({
        email: 'user@example.com',
        confirmPassword: 'Password123!',
        type: 'register',
      });

      expect(result).toEqual({ status: 'existed', type: 'register', currentAuthority: 'guest' });
    });

    it('returns error when Supabase does not provide signup data', async () => {
      authMock.signUp.mockResolvedValueOnce({ data: null, error: { message: 'Signup failed' } });

      const result = await signUp({
        email: 'user@example.com',
        confirmPassword: 'Password123!',
        type: 'register',
      });

      expect(result).toEqual({ status: 'error', type: 'register', currentAuthority: 'guest' });
    });

    it('propagates weak_password metadata and reasons when signUp is rejected', async () => {
      authMock.signUp.mockResolvedValueOnce({
        data: { user: null, session: null },
        error: {
          code: 'weak_password',
          status: 422,
          message: 'Password is known to be weak and easy to guess, please choose a different one.',
          reasons: ['pwned'],
        },
      });

      const result = await signUp({
        email: 'user@example.com',
        confirmPassword: 'Password123!',
        type: 'register',
      });

      expect(result).toEqual({
        status: 'error',
        type: 'register',
        currentAuthority: 'guest',
        errorCode: 'weak_password',
        errorStatus: 422,
        weakPasswordReasons: ['pwned'],
      });
    });

    it('infers weak_password and pwned from 422 message when Supabase error code is empty', async () => {
      authMock.signUp.mockResolvedValueOnce({
        data: { user: null, session: null },
        error: {
          status: 422,
          message: 'Password is known to be weak and easy to guess, please choose a different one.',
        },
      });

      const result = await signUp({
        email: 'user@example.com',
        confirmPassword: 'Password123!',
        type: 'register',
      });

      expect(result).toEqual({
        status: 'error',
        type: 'register',
        currentAuthority: 'guest',
        errorCode: 'weak_password',
        errorStatus: 422,
        weakPasswordReasons: ['pwned'],
      });
    });

    it('propagates rate-limit error codes on signUp', async () => {
      authMock.signUp.mockResolvedValueOnce({
        data: { user: null, session: null },
        error: {
          code: 'over_email_send_rate_limit',
          status: 429,
          message: 'Email rate limit exceeded',
        },
      });

      const result = await signUp({
        email: 'user@example.com',
        confirmPassword: 'Password123!',
        type: 'register',
      });

      expect(result).toEqual({
        status: 'error',
        type: 'register',
        currentAuthority: 'guest',
        errorCode: 'over_email_send_rate_limit',
        errorStatus: 429,
      });
    });

    it('uses empty password fallback when confirmPassword is missing', async () => {
      authMock.signUp.mockResolvedValueOnce({
        data: { user: { role: 'authenticated' } },
        error: null,
      });

      const result = await signUp({
        email: 'user@example.com',
        type: 'register',
      } as any);

      expect(authMock.signUp).toHaveBeenCalledWith({
        email: 'user@example.com',
        password: '',
      });
      expect(result).toEqual({ status: 'ok', type: 'register', currentAuthority: 'guest' });
    });

    it('uses empty email fallback when email is missing', async () => {
      authMock.signUp.mockResolvedValueOnce({
        data: { user: { role: 'authenticated' } },
        error: null,
      });

      const result = await signUp({
        confirmPassword: 'Password123!',
        type: 'register',
      } as any);

      expect(authMock.signUp).toHaveBeenCalledWith({
        email: '',
        password: 'Password123!',
      });
      expect(result).toEqual({ status: 'ok', type: 'register', currentAuthority: 'guest' });
    });
  });

  describe('reauthenticate', () => {
    let consoleSpy: jest.SpiedFunction<typeof console.log>;

    beforeEach(() => {
      consoleSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
    });

    afterEach(() => {
      consoleSpy.mockRestore();
    });

    it('returns ok and propagates the refreshed authority', async () => {
      authMock.reauthenticate.mockResolvedValueOnce({
        data: { user: { role: 'member' } },
        error: null,
      });

      const result = await reauthenticate();

      expect(result).toEqual({ status: 'ok', currentAuthority: 'member' });
    });

    it('returns an error result when Supabase reauthentication fails', async () => {
      authMock.reauthenticate.mockResolvedValueOnce({
        data: null,
        error: { message: 'Token expired' },
      });

      const result = await reauthenticate();

      expect(result).toEqual({
        status: 'error',
        message: 'Token expired',
        currentAuthority: 'guest',
      });
    });

    it('falls back to guest authority when role is unavailable', async () => {
      authMock.reauthenticate.mockResolvedValueOnce({
        data: { user: {} },
        error: null,
      });

      const result = await reauthenticate();

      expect(result).toEqual({
        status: 'ok',
        currentAuthority: 'guest',
      });
    });
  });

  describe('updateTeamNotificationTime', () => {
    it('updates the timestamp used by TeamNotification component', async () => {
      const mockTime = new Date('2024-01-01T00:00:00Z');
      jest.useFakeTimers();
      jest.setSystemTime(mockTime);
      authMock.updateUser.mockResolvedValueOnce({ error: null });

      try {
        const result = await updateTeamNotificationTime();

        expect(authMock.updateUser).toHaveBeenCalledWith({
          data: { update_team_notification_time: mockTime.getTime() },
        });
        expect(result).toEqual({ error: null });
      } finally {
        jest.useRealTimers();
      }
    });
  });

  describe('updateDataNotificationTime', () => {
    it('updates the timestamp used by DataNotification component', async () => {
      const mockTime = new Date('2024-01-02T12:34:56Z');
      jest.useFakeTimers();
      jest.setSystemTime(mockTime);
      authMock.updateUser.mockResolvedValueOnce({ error: null });

      try {
        const result = await updateDataNotificationTime();

        expect(authMock.updateUser).toHaveBeenCalledWith({
          data: { update_data_notification_time: mockTime.getTime() },
        });
        expect(result).toEqual({ error: null });
      } finally {
        jest.useRealTimers();
      }
    });
  });

  describe('updateIssueNotificationTime', () => {
    it('updates the timestamp used by IssueNotification component', async () => {
      const mockTime = new Date('2024-01-03T06:07:08Z');
      jest.useFakeTimers();
      jest.setSystemTime(mockTime);
      authMock.updateUser.mockResolvedValueOnce({ error: null });

      try {
        const result = await updateIssueNotificationTime();

        expect(authMock.updateUser).toHaveBeenCalledWith({
          data: { update_issue_notification_time: mockTime.getTime() },
        });
        expect(result).toEqual({ error: null });
      } finally {
        jest.useRealTimers();
      }
    });
  });

  describe('getFreshUserMetadata', () => {
    it('returns null when getUser fails or user is absent', async () => {
      authMock.getUser.mockResolvedValueOnce({
        data: { user: null },
        error: { message: 'expired' },
      });

      const result = await getFreshUserMetadata();

      expect(result).toBeNull();
    });

    it('maps fresh metadata when user exists', async () => {
      authMock.getUser.mockResolvedValueOnce({
        data: {
          user: {
            user_metadata: {
              update_data_notification_time: 111,
              update_issue_notification_time: 333,
              update_team_notification_time: 222,
            },
          },
        },
        error: null,
      });

      const result = await getFreshUserMetadata();

      expect(result).toEqual({
        update_data_notification_time: 111,
        update_issue_notification_time: 333,
        update_team_notification_time: 222,
      });
    });
  });
});
