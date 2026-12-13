import type { Mock } from 'vitest';
/**
 * Tests for user service API functions
 * Path: src/services/users/api.ts
 *
 * Coverage focuses on:
 * - User lookup by IDs and emails (used in team management, review assignment)
 * - Current user ID retrieval (heavily used across the app for permission checks)
 * - User info and contact management (used in profile and contact forms)
 */

import {
  findTeamInvitableUserByEmail,
  getUserDetail,
  getUserEmailByUserIds,
  getUserId,
  getUserIdByEmail,
  getUserInfoByEmail,
  getUsersByIds,
  updateUserContact,
} from '@/services/users/api';

vi.mock('@/services/supabase', () => ({
  supabase: {
    from: vi.fn(),
    auth: {
      getSession: vi.fn(),
    },
    functions: {
      invoke: vi.fn(),
    },
    rpc: vi.fn(),
  },
}));

vi.mock('@/services/auth', () => ({
  getCurrentUser: vi.fn(),
}));

const {
  supabase: {
    from: mockFrom,
    auth: { getSession: mockAuthGetSession },
    functions: { invoke: mockFunctionsInvoke },
    rpc: mockRpc,
  },
} = await vi.importMock<any>('@/services/supabase');

const { getCurrentUser: mockGetCurrentUser } = await vi.importMock<any>('@/services/auth');

describe('Users API service (src/services/users/api.ts)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRpc.mockImplementation(async (name: string, args: Record<string, any> = {}) => {
      if (name === 'qry_identity_get_visible_users') {
        return mockFrom('users')
          .select('id, raw_user_meta_data->email,raw_user_meta_data->display_name')
          .in('id', args.p_user_ids);
      }
      if (name === 'qry_system_find_member_candidate_by_email') {
        const result = await mockFrom('users')
          .select('id')
          .eq('raw_user_meta_data->>email', args.p_email)
          .single();
        return { ...result, data: result.data ? [result.data] : [] };
      }
      if (name === 'qry_review_find_member_candidate_by_email') {
        const result = await mockFrom('users')
          .select('id, raw_user_meta_data, contact')
          .eq('raw_user_meta_data->>email', args.p_email)
          .single();
        return {
          ...result,
          data: result.data
            ? [
                {
                  id: result.data.id,
                  email: result.data.raw_user_meta_data?.email,
                  display_name: result.data.raw_user_meta_data?.display_name,
                  contact: result.data.contact,
                },
              ]
            : [],
        };
      }
      if (name === 'qry_identity_get_mine') {
        const user = await mockGetCurrentUser();
        const result = await mockFrom('users').select('contact').eq('id', user?.userid).single();
        return { ...result, data: result.data ? [{ contact: result.data.contact }] : [] };
      }
      return { data: null, error: null };
    });
  });

  describe('getUsersByIds', () => {
    it('fetches user details for multiple user IDs', async () => {
      const mockUsers = [
        { id: 'user-1', email: 'user1@example.com', display_name: 'User One' },
        { id: 'user-2', email: 'user2@example.com', display_name: 'User Two' },
      ];

      const mockSelect = vi.fn().mockReturnThis();
      const mockIn = vi.fn().mockResolvedValue({ data: mockUsers, error: null });

      (mockFrom as Mock).mockReturnValue({
        select: mockSelect.mockReturnValue({
          in: mockIn,
        }),
      });

      const result = await getUsersByIds(['user-1', 'user-2']);

      expect(mockFrom).toHaveBeenCalledWith('users');
      expect(mockSelect).toHaveBeenCalledWith(
        'id, raw_user_meta_data->email,raw_user_meta_data->display_name',
      );
      expect(mockIn).toHaveBeenCalledWith('id', ['user-1', 'user-2']);
      expect(result).toEqual(mockUsers);
    });

    it('returns null when an error occurs', async () => {
      const mockSelect = vi.fn().mockReturnThis();
      const mockIn = vi.fn().mockResolvedValue({ data: null, error: { message: 'DB error' } });

      (mockFrom as Mock).mockReturnValue({
        select: mockSelect.mockReturnValue({
          in: mockIn,
        }),
      });

      const result = await getUsersByIds(['user-1']);

      expect(result).toBeNull();
    });

    it('handles exceptions gracefully', async () => {
      (mockFrom as Mock).mockImplementation(() => {
        throw new Error('Connection error');
      });

      const result = await getUsersByIds(['user-1']);

      expect(result).toBeNull();
    });
  });

  describe('getUserIdByEmail', () => {
    it('finds a user ID by email address', async () => {
      const mockSelect = vi.fn().mockReturnThis();
      const mockEq = vi.fn().mockReturnThis();
      const mockSingle = vi.fn().mockResolvedValue({ data: { id: 'user-123' }, error: null });

      (mockFrom as Mock).mockReturnValue({
        select: mockSelect.mockReturnValue({
          eq: mockEq.mockReturnValue({
            single: mockSingle,
          }),
        }),
      });

      const result = await getUserIdByEmail('user@example.com');

      expect(mockFrom).toHaveBeenCalledWith('users');
      expect(mockSelect).toHaveBeenCalledWith('id');
      expect(mockEq).toHaveBeenCalledWith('raw_user_meta_data->>email', 'user@example.com');
      expect(result).toBe('user-123');
    });

    it('returns null when user is not found', async () => {
      const mockSelect = vi.fn().mockReturnThis();
      const mockEq = vi.fn().mockReturnThis();
      const mockSingle = vi.fn().mockResolvedValue({ data: null, error: { message: 'Not found' } });

      (mockFrom as Mock).mockReturnValue({
        select: mockSelect.mockReturnValue({
          eq: mockEq.mockReturnValue({
            single: mockSingle,
          }),
        }),
      });

      const result = await getUserIdByEmail('notfound@example.com');

      expect(result).toBeNull();
    });
  });

  describe('findTeamInvitableUserByEmail', () => {
    it('resolves an invitable user through the controlled RPC', async () => {
      mockRpc.mockResolvedValue({
        data: {
          ok: true,
          data: {
            id: 'user-123',
            email: 'user@example.com',
            display_name: 'User',
          },
        },
        error: null,
      });

      const result = await findTeamInvitableUserByEmail('team-id', 'user@example.com');

      expect(mockRpc).toHaveBeenCalledWith('qry_team_find_invitable_user_by_email', {
        p_team_id: 'team-id',
        p_email: 'user@example.com',
      });
      expect(result).toEqual({
        data: {
          id: 'user-123',
          email: 'user@example.com',
          displayName: 'User',
        },
        error: null,
      });
    });

    it('resolves legacy direct RPC user payloads', async () => {
      mockRpc.mockResolvedValue({
        data: {
          user_id: 'user-456',
          email: 'legacy@example.com',
          displayName: 'Legacy User',
        },
        error: null,
      });

      const result = await findTeamInvitableUserByEmail('team-id', 'legacy@example.com');

      expect(result).toEqual({
        data: {
          id: 'user-456',
          email: 'legacy@example.com',
          displayName: 'Legacy User',
        },
        error: null,
      });
    });

    it('returns structured RPC failures without falling back to public.users lookup', async () => {
      mockRpc.mockResolvedValue({
        data: {
          ok: false,
          code: 'USER_ALREADY_IN_TEAM',
          message: 'already in team',
        },
        error: null,
      });

      const result = await findTeamInvitableUserByEmail('team-id', 'user@example.com');

      expect(result).toEqual({
        data: null,
        error: {
          ok: false,
          code: 'USER_ALREADY_IN_TEAM',
          message: 'already in team',
        },
      });
      expect(mockFrom).not.toHaveBeenCalled();
    });

    it('passes through Supabase RPC transport errors', async () => {
      mockRpc.mockResolvedValue({
        data: null,
        error: {
          code: 'PGRST500',
          message: 'RPC failed',
        },
      });

      const result = await findTeamInvitableUserByEmail('team-id', 'user@example.com');

      expect(result).toEqual({
        data: null,
        error: {
          code: 'PGRST500',
          message: 'RPC failed',
        },
      });
    });

    it('returns not-found when the RPC success payload has no user id', async () => {
      mockRpc.mockResolvedValue({
        data: {
          ok: true,
          data: {
            email: 'missing-id@example.com',
          },
        },
        error: null,
      });

      const result = await findTeamInvitableUserByEmail('team-id', 'missing-id@example.com');

      expect(result).toEqual({
        data: null,
        error: {
          code: 'USER_NOT_FOUND',
          message: 'No registered user was found for this email',
        },
      });
    });

    it('normalizes thrown RPC lookup errors', async () => {
      const thrown = { code: 'RPC_THROWN' };
      mockRpc.mockRejectedValue(thrown);

      const result = await findTeamInvitableUserByEmail('team-id', 'user@example.com');

      expect(result).toEqual({
        data: null,
        error: {
          code: 'RPC_THROWN',
          message: 'Failed to look up invitee',
          details: thrown,
        },
      });
    });
  });

  describe('getUserEmailByUserIds', () => {
    it('retrieves email addresses for given user IDs', async () => {
      const mockData = [
        { id: 'user-1', email: 'user1@example.com' },
        { id: 'user-2', email: 'user2@example.com' },
      ];

      const mockSelect = vi.fn().mockReturnThis();
      const mockIn = vi.fn().mockResolvedValue({ data: mockData, error: null });

      (mockFrom as Mock).mockReturnValue({
        select: mockSelect.mockReturnValue({
          in: mockIn,
        }),
      });

      const result = await getUserEmailByUserIds(['user-1', 'user-2']);

      expect(result).toEqual(mockData);
    });

    it('returns empty array when data is null', async () => {
      const mockSelect = vi.fn().mockReturnThis();
      const mockIn = vi.fn().mockResolvedValue({ data: null, error: null });

      (mockFrom as Mock).mockReturnValue({
        select: mockSelect.mockReturnValue({
          in: mockIn,
        }),
      });

      const result = await getUserEmailByUserIds(['user-1']);

      expect(result).toEqual([]);
    });
  });

  describe('getUserId', () => {
    it('extracts user ID from current user session', async () => {
      mockGetCurrentUser.mockResolvedValue({
        userid: 'current-user-id',
        name: 'Current User',
        email: 'current@example.com',
        role: 'member',
      } as any);

      const result = await getUserId();

      expect(mockGetCurrentUser).toHaveBeenCalledTimes(1);
      expect(result).toBe('current-user-id');
    });

    it('returns empty string when no user is logged in', async () => {
      mockGetCurrentUser.mockResolvedValue(null);

      const result = await getUserId();

      expect(result).toBe('');
    });

    it('returns empty string when userid is undefined', async () => {
      mockGetCurrentUser.mockResolvedValue({
        name: 'User',
        email: 'user@example.com',
        role: 'guest',
      } as any);

      const result = await getUserId();

      expect(result).toBe('');
    });
  });

  describe('getUserInfoByEmail', () => {
    it('returns a structured not-found result when the facade returns no candidate', async () => {
      mockRpc.mockResolvedValueOnce({ data: [], error: null });

      const result = await getUserInfoByEmail('missing@example.com');

      expect(result).toEqual({
        user: null,
        contact: null,
        success: false,
        error: expect.any(Error),
      });
    });

    it('fetches user info including contact details', async () => {
      const mockUserData = {
        id: 'user-123',
        raw_user_meta_data: { email: 'user@example.com', display_name: 'User' },
        contact: { phone: '123-456-7890' },
      };

      const mockSelect = vi.fn().mockReturnThis();
      const mockEq = vi.fn().mockReturnThis();
      const mockSingle = vi.fn().mockResolvedValue({ data: mockUserData, error: null });

      (mockFrom as Mock).mockReturnValue({
        select: mockSelect.mockReturnValue({
          eq: mockEq.mockReturnValue({
            single: mockSingle,
          }),
        }),
      });

      const result = await getUserInfoByEmail('user@example.com');

      expect(result).toEqual({
        user: mockUserData,
        contact: { phone: '123-456-7890' },
        success: true,
      });
    });

    it('returns null contact when user has no contact info', async () => {
      const mockUserData = {
        id: 'user-123',
        raw_user_meta_data: { email: 'user@example.com' },
        contact: null,
      };

      const mockSelect = vi.fn().mockReturnThis();
      const mockEq = vi.fn().mockReturnThis();
      const mockSingle = vi.fn().mockResolvedValue({ data: mockUserData, error: null });

      (mockFrom as Mock).mockReturnValue({
        select: mockSelect.mockReturnValue({
          eq: mockEq.mockReturnValue({
            single: mockSingle,
          }),
        }),
      });

      const result = await getUserInfoByEmail('user@example.com');

      expect(result).toEqual({
        user: mockUserData,
        contact: null,
        success: true,
      });
    });

    it('returns error when user lookup fails', async () => {
      const mockError = { message: 'User not found' };
      const mockSelect = vi.fn().mockReturnThis();
      const mockEq = vi.fn().mockReturnThis();
      const mockSingle = vi.fn().mockResolvedValue({ data: null, error: mockError });

      (mockFrom as Mock).mockReturnValue({
        select: mockSelect.mockReturnValue({
          eq: mockEq.mockReturnValue({
            single: mockSingle,
          }),
        }),
      });

      const result = await getUserInfoByEmail('notfound@example.com');

      expect(result).toEqual({
        user: null,
        contact: null,
        success: false,
        error: mockError,
      });
    });
  });

  describe('updateUserContact', () => {
    it('updates user contact info via edge function', async () => {
      const mockSession = {
        data: { session: { access_token: 'test-token' } },
      };
      const mockResult = { data: { success: true }, error: null };

      mockAuthGetSession.mockResolvedValue(mockSession);
      mockFunctionsInvoke.mockResolvedValue(mockResult);

      const contactInfo = { phone: '123-456-7890', address: '123 Main St' };
      const result = await updateUserContact('user-123', contactInfo);

      expect(mockAuthGetSession).toHaveBeenCalledTimes(1);
      expect(mockFunctionsInvoke).toHaveBeenCalledWith('app_user_update_contact', {
        headers: {
          Authorization: 'Bearer test-token',
        },
        body: { userId: 'user-123', contact: contactInfo },
        region: 'us-east-1',
      });
      expect(result).toEqual(mockResult);
    });

    it('returns empty result when session is not available', async () => {
      mockAuthGetSession.mockResolvedValue({ data: { session: null } });

      const result = await updateUserContact('user-123', { phone: '123' });

      expect(mockFunctionsInvoke).not.toHaveBeenCalled();
      expect(result).toEqual({});
    });

    it('falls back to an empty bearer token when the session has no access token', async () => {
      mockAuthGetSession.mockResolvedValue({ data: { session: {} } });
      mockFunctionsInvoke.mockResolvedValue({ data: { success: true }, error: null });

      await updateUserContact('user-456', { phone: '456' });

      expect(mockFunctionsInvoke).toHaveBeenCalledWith('app_user_update_contact', {
        headers: {
          Authorization: 'Bearer ',
        },
        body: { userId: 'user-456', contact: { phone: '456' } },
        region: 'us-east-1',
      });
    });
  });

  describe('getUserDetail', () => {
    it('returns null data when the identity facade has no current-user row', async () => {
      mockRpc.mockResolvedValueOnce({ data: [], error: null });

      await expect(getUserDetail()).resolves.toEqual({ data: null, error: null });
    });

    it('fetches contact details for the current user', async () => {
      mockGetCurrentUser.mockResolvedValue({
        userid: 'current-user-id',
        name: 'Current User',
        email: 'current@example.com',
        role: 'member',
      } as any);

      const mockContact = { phone: '123-456-7890' };
      const mockSelect = vi.fn().mockReturnThis();
      const mockEq = vi.fn().mockReturnThis();
      const mockSingle = vi.fn().mockResolvedValue({ data: { contact: mockContact }, error: null });

      (mockFrom as Mock).mockReturnValue({
        select: mockSelect.mockReturnValue({
          eq: mockEq.mockReturnValue({
            single: mockSingle,
          }),
        }),
      });

      const result = await getUserDetail();

      expect(mockFrom).toHaveBeenCalledWith('users');
      expect(mockSelect).toHaveBeenCalledWith('contact');
      expect(mockEq).toHaveBeenCalledWith('id', 'current-user-id');
      expect(result).toEqual({ data: { contact: mockContact }, error: null });
    });
  });
});
