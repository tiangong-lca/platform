import {
  addTeam,
  addTeamMemberApi,
  editTeamMessage,
  getAllTableTeams,
  getTeamById,
  getTeamMembersApi,
  getTeamMessageApi,
  getTeams,
  getTeamsByKeyword,
  getUnrankedTeams,
  updateSort,
  updateTeamRank,
} from '@/services/teams/api';

vi.mock('@/services/supabase', () => ({
  supabase: {
    from: vi.fn(),
    rpc: vi.fn(),
    auth: {
      getSession: vi.fn(),
    },
    functions: {
      invoke: vi.fn(),
    },
  },
}));

vi.mock('@/services/roles/api', () => ({
  getTeamRoles: vi.fn(),
  getUserIdsByTeamIds: vi.fn(),
}));

vi.mock('@/services/users/api', () => ({
  getUserEmailByUserIds: vi.fn(),
  findTeamInvitableUserByEmail: vi.fn(),
}));

const { supabase } = await vi.importMock<any>('@/services/supabase');
const { getTeamRoles, getUserIdsByTeamIds } = await vi.importMock<any>('@/services/roles/api');
const { findTeamInvitableUserByEmail, getUserEmailByUserIds } =
  await vi.importMock<any>('@/services/users/api');

const createQueryBuilder = (
  resolvedValue: {
    count?: number | null;
    data?: any;
    error?: any;
  } = {},
) => {
  const builder: any = {
    count: resolvedValue.count,
    data: resolvedValue.data,
    error: resolvedValue.error ?? null,
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    gt: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    or: vi.fn().mockReturnThis(),
    range: vi.fn().mockReturnThis(),
    then: (resolve: any, reject?: any) =>
      Promise.resolve({
        data: resolvedValue.data,
        error: resolvedValue.error ?? null,
        count: resolvedValue.count,
      }).then(resolve, reject),
  };

  return builder;
};

const createTeamsQueryBuilder = createQueryBuilder;

describe('teams api task-4 boundaries', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    supabase.rpc.mockReset();
    supabase.auth.getSession.mockResolvedValue({
      data: {
        session: {
          access_token: 'token',
        },
      },
    });
    getUserIdsByTeamIds.mockResolvedValue([]);
    getUserEmailByUserIds.mockResolvedValue([]);
    supabase.rpc.mockImplementation((name: string, args: Record<string, any>) => {
      if (name === 'qry_team_get') {
        return supabase.from('teams').select('*').eq('id', args.p_team_id);
      }
      if (name !== 'qry_team_list') {
        return Promise.resolve({ data: [], error: null });
      }
      let query = args.p_keyword
        ? supabase.from('teams').select('*')
        : supabase.from('teams').select('*', { count: 'exact' });
      if (args.p_keyword) {
        query = query.or(
          `json->title->0->>#text.ilike.%${args.p_keyword}%,json->title->1->>#text.ilike.%${args.p_keyword}%`,
        );
      }
      if (args.p_mode === 'public') query = query.eq('is_public', true);
      if (args.p_mode === 'ranked') query = query.gt('rank', 0);
      if (args.p_mode === 'unranked') query = query.eq('rank', 0);
      query = query.order(args.p_mode === 'unranked' ? 'created_at' : 'rank', {
        ascending: args.p_mode !== 'unranked',
      });
      if (args.p_page_size !== 100) {
        query = query.range(
          (args.p_page - 1) * args.p_page_size,
          args.p_page * args.p_page_size - 1,
        );
      }
      return Promise.resolve(query).then((result: any) => ({
        ...result,
        data: (result.data ?? []).map((row: any, index: number) =>
          index === 0 && (row.total_count === null || row.total_count === undefined)
            ? { ...row, total_count: result.count ?? 0 }
            : row,
        ),
      }));
    });
  });

  it('returns null when command routing lacks a session', async () => {
    supabase.auth.getSession.mockResolvedValueOnce({
      data: {
        session: null,
      },
    });

    const result = await updateTeamRank('team-id', 9);

    expect(result).toBeNull();
    expect(supabase.functions.invoke).not.toHaveBeenCalled();
  });

  it('loads ranked teams ordered by rank', async () => {
    const queryBuilder = createQueryBuilder({
      data: [{ id: 'team-1', rank: 1, total_count: '137' }],
    });
    supabase.from.mockReturnValueOnce(queryBuilder);

    const result = await getTeams();

    expect(supabase.from).toHaveBeenCalledWith('teams');
    expect(queryBuilder.gt).toHaveBeenCalledWith('rank', 0);
    expect(queryBuilder.order).toHaveBeenCalledWith('rank', { ascending: true });
    expect(result).toEqual({
      data: [{ id: 'team-1', rank: 1 }],
      total: 137,
      success: true,
    });
  });

  it.each([undefined, 'invalid', 0])(
    'does not infer a global team count from invalid metadata (%s)',
    async (total_count) => {
      supabase.rpc.mockResolvedValueOnce({ data: [{ id: 'one', total_count }], error: null });
      await expect(getTeams()).resolves.toMatchObject({
        success: true,
        total: null,
        data: [{ id: 'one' }],
      });
    },
  );

  it('reports a ranked-team query error instead of treating it as an empty success', async () => {
    const queryBuilder = createQueryBuilder({
      data: null,
      error: { message: 'teams unavailable' },
    });
    supabase.from.mockReturnValueOnce(queryBuilder);

    await expect(getTeams()).resolves.toEqual({
      data: [],
      total: null,
      success: false,
    });
  });

  it('searches teams by keyword and reports failures', async () => {
    const successBuilder = createQueryBuilder({
      data: [{ id: 'team-2' }],
      error: null,
    });
    const failureBuilder = createQueryBuilder({
      data: null,
      error: { message: 'boom' },
    });
    supabase.from.mockReturnValueOnce(successBuilder).mockReturnValueOnce(failureBuilder);

    const successResult = await getTeamsByKeyword('alpha');
    const failureResult = await getTeamsByKeyword('beta');

    expect(successBuilder.or).toHaveBeenCalledWith(
      'json->title->0->>#text.ilike.%alpha%,json->title->1->>#text.ilike.%alpha%',
    );
    expect(successResult).toEqual({
      data: [{ id: 'team-2' }],
      success: true,
      total: 0,
    });
    expect(failureResult).toEqual({
      data: [],
      success: false,
      total: 0,
    });
  });

  it('applies table visibility filters to keyword search when a table type is provided', async () => {
    const joinTeamBuilder = createQueryBuilder({
      data: [{ id: 'team-public' }],
      error: null,
    });
    const manageSystemBuilder = createQueryBuilder({
      data: [{ id: 'team-ranked' }],
      error: null,
    });
    supabase.from.mockReturnValueOnce(joinTeamBuilder).mockReturnValueOnce(manageSystemBuilder);

    await getTeamsByKeyword('public', 'joinTeam');
    await getTeamsByKeyword('ranked', 'manageSystem');

    expect(joinTeamBuilder.eq).toHaveBeenCalledWith('is_public', true);
    expect(joinTeamBuilder.gt).not.toHaveBeenCalled();
    expect(manageSystemBuilder.gt).toHaveBeenCalledWith('rank', 0);
    expect(manageSystemBuilder.eq).not.toHaveBeenCalled();
  });

  it('loads join-team table rows and enriches owner email', async () => {
    const teams = [
      { id: 'team-1', json: { title: 'Team One' }, rank: 1, is_public: true },
      { id: 'team-2', json: { title: 'Team Two' }, rank: 2, is_public: true },
    ];
    const queryBuilder = createQueryBuilder({
      data: teams,
      count: 2,
    });
    supabase.from.mockReturnValueOnce(queryBuilder);
    getUserIdsByTeamIds.mockResolvedValueOnce([
      { team_id: 'team-1', user_id: 'owner-1', role: 'owner' },
      { team_id: 'team-2', user_id: 'member-2', role: 'member' },
    ]);
    getUserEmailByUserIds.mockResolvedValueOnce([
      { id: 'owner-1', email: 'owner-1@example.com' },
      { id: 'member-2', email: 'member-2@example.com' },
    ]);

    const result = await getAllTableTeams({ current: 1, pageSize: 10 }, 'joinTeam');

    expect(queryBuilder.eq).toHaveBeenCalledWith('is_public', true);
    expect(getUserIdsByTeamIds).toHaveBeenCalledWith(['team-1', 'team-2']);
    expect(getUserEmailByUserIds).toHaveBeenCalledWith(['owner-1', 'member-2']);
    expect(result).toEqual({
      data: [
        {
          id: 'team-1',
          json: { title: 'Team One' },
          rank: 1,
          is_public: true,
          user_id: 'owner-1',
          ownerEmail: 'owner-1@example.com',
        },
        {
          id: 'team-2',
          json: { title: 'Team Two' },
          rank: 2,
          is_public: true,
        },
      ],
      success: true,
      total: 2,
    });
  });

  it('loads manage-system table rows and returns a failure payload when lookup throws', async () => {
    const queryBuilder = createQueryBuilder({
      data: [{ id: 'team-3', rank: 3 }],
      count: 1,
    });
    supabase.from.mockReturnValueOnce(queryBuilder).mockImplementationOnce(() => {
      throw new Error('query failed');
    });
    getUserIdsByTeamIds.mockResolvedValueOnce([]);
    getUserEmailByUserIds.mockResolvedValueOnce([]);

    const successResult = await getAllTableTeams({ current: 2, pageSize: 5 }, 'manageSystem');
    const failureResult = await getAllTableTeams({ current: 1, pageSize: 10 }, 'joinTeam');

    expect(queryBuilder.gt).toHaveBeenCalledWith('rank', 0);
    expect(successResult).toEqual({
      data: [{ id: 'team-3', rank: 3 }],
      success: true,
      total: 1,
    });
    expect(failureResult).toEqual({
      data: [],
      success: false,
      total: 0,
    });
  });

  it('routes updateTeamRank to admin_team_set_rank', async () => {
    supabase.functions.invoke.mockResolvedValue({ data: { ok: true }, error: null });

    await updateTeamRank('team-id', 9);

    expect(supabase.functions.invoke).toHaveBeenCalledWith(
      'admin_team_set_rank',
      expect.objectContaining({
        body: { teamId: 'team-id', rank: 9 },
      }),
    );
  });

  it('returns null from updateTeamRank when the current session is missing', async () => {
    supabase.auth.getSession.mockResolvedValueOnce({
      data: {
        session: null,
      },
    });

    const result = await updateTeamRank('team-id', 9);

    expect(result).toBeNull();
    expect(supabase.functions.invoke).not.toHaveBeenCalled();
  });

  it('routes editTeamMessage to profile command and optional rank command', async () => {
    supabase.functions.invoke.mockResolvedValue({ data: { ok: true }, error: null });

    await editTeamMessage('team-id', { title: 'T' }, 3, true);

    expect(supabase.functions.invoke).toHaveBeenNthCalledWith(
      1,
      'app_team_update_profile',
      expect.objectContaining({
        body: { teamId: 'team-id', json: { title: 'T' }, isPublic: true },
      }),
    );
    expect(supabase.functions.invoke).toHaveBeenNthCalledWith(
      2,
      'admin_team_set_rank',
      expect.objectContaining({
        body: { teamId: 'team-id', rank: 3 },
      }),
    );
  });

  it('routes updateSort through admin_team_set_rank for every team rank change', async () => {
    supabase.functions.invoke.mockResolvedValue({ data: { ok: true }, error: null });

    const result = await updateSort([
      { id: 'team-1', rank: 1 },
      { id: 'team-2', rank: 2 },
    ]);

    expect(supabase.functions.invoke).toHaveBeenNthCalledWith(
      1,
      'admin_team_set_rank',
      expect.objectContaining({
        body: { teamId: 'team-1', rank: 1 },
      }),
    );
    expect(supabase.functions.invoke).toHaveBeenNthCalledWith(
      2,
      'admin_team_set_rank',
      expect.objectContaining({
        body: { teamId: 'team-2', rank: 2 },
      }),
    );
    expect(result).toEqual({
      data: [{ ok: true }, { ok: true }],
      error: null,
    });
  });

  it('stops updateSort when a rank command fails', async () => {
    supabase.functions.invoke
      .mockResolvedValueOnce({ data: { ok: true }, error: null })
      .mockResolvedValueOnce({
        data: { ok: false, code: 'FORBIDDEN', message: 'forbidden' },
        error: null,
      });

    const result = await updateSort([
      { id: 'team-1', rank: 1 },
      { id: 'team-2', rank: 2 },
      { id: 'team-3', rank: 3 },
    ]);

    expect(supabase.functions.invoke).toHaveBeenCalledTimes(2);
    expect(result).toEqual({
      data: null,
      error: {
        ok: false,
        code: 'FORBIDDEN',
        message: 'forbidden',
      },
    });
  });

  it('routes addTeam to app_team_create and surfaces command payload errors', async () => {
    supabase.functions.invoke
      .mockResolvedValueOnce({ data: { ok: true }, error: null })
      .mockResolvedValueOnce({
        data: {
          ok: false,
          code: 'TEAM_EXISTS',
          message: 'already exists',
        },
        error: null,
      });

    const successError = await addTeam('team-id', { title: 'T' }, 1, true);
    const commandError = await addTeam('team-id', { title: 'T' }, 1, true);

    expect(supabase.functions.invoke).toHaveBeenNthCalledWith(
      1,
      'app_team_create',
      expect.objectContaining({
        body: { teamId: 'team-id', json: { title: 'T' }, rank: 1, isPublic: true },
      }),
    );
    expect(successError).toBeNull();
    expect(commandError).toEqual({
      ok: false,
      code: 'TEAM_EXISTS',
      message: 'already exists',
    });
  });

  it('returns getTeamById results and short-circuits empty ids', async () => {
    const queryBuilder = createQueryBuilder({
      data: [{ id: 'team-id', json: { title: 'Team' }, rank: 8 }],
    });
    supabase.from.mockReturnValueOnce(queryBuilder);

    const emptyIdResult = await getTeamById('');
    const queryResult = await getTeamById('team-id');

    expect(emptyIdResult).toEqual({
      data: [],
      success: false,
    });
    expect(queryBuilder.eq).toHaveBeenCalledWith('id', 'team-id');
    expect(queryResult).toEqual({
      data: [{ id: 'team-id', json: { title: 'Team' }, rank: 8 }],
      success: true,
    });
  });

  it('returns profile-only updates and surfaces profile or rank errors', async () => {
    supabase.functions.invoke
      .mockResolvedValueOnce({
        data: {
          ok: false,
          code: 'FORBIDDEN',
          message: 'forbidden',
        },
        error: null,
      })
      .mockResolvedValueOnce({
        data: { ok: true, stage: 'profile' },
        error: null,
      })
      .mockResolvedValueOnce({
        data: { ok: true, stage: 'profile' },
        error: null,
      })
      .mockResolvedValueOnce({
        data: {
          ok: false,
          code: 'RANK_FORBIDDEN',
          message: 'rank forbidden',
        },
        error: null,
      });

    const profileError = await editTeamMessage('team-id', { title: 'T1' });
    const profileOnly = await editTeamMessage('team-id', { title: 'T2' });
    const rankError = await editTeamMessage('team-id', { title: 'T3' }, 7, false);

    expect(profileError).toEqual({
      error: {
        ok: false,
        code: 'FORBIDDEN',
        message: 'forbidden',
      },
    });
    expect(profileOnly).toEqual({ ok: true, stage: 'profile' });
    expect(rankError).toEqual({
      error: {
        ok: false,
        code: 'RANK_FORBIDDEN',
        message: 'rank forbidden',
      },
    });
  });

  it('loads raw team message rows by id', async () => {
    const queryBuilder = createQueryBuilder({
      data: [{ id: 'team-id', title: 'Team' }],
      error: null,
    });
    supabase.from.mockReturnValueOnce(queryBuilder);

    const result = await getTeamMessageApi('team-id');

    expect(queryBuilder.eq).toHaveBeenCalledWith('id', 'team-id');
    expect(result).toEqual({
      data: [{ id: 'team-id', title: 'Team' }],
      error: null,
    });
  });

  it('returns direct command errors from addTeam', async () => {
    supabase.functions.invoke.mockResolvedValueOnce({
      data: null,
      error: { message: 'create failed' },
    });

    const result = await addTeam('team-id', { title: 'T' }, 1, true);

    expect(result).toEqual({ message: 'create failed' });
  });

  it('maps getTeamMembersApi from query rpc rows without extra user joins', async () => {
    getTeamRoles.mockResolvedValue({
      error: null,
      data: [
        {
          user_id: 'u1',
          team_id: 'team-id',
          role: 'member',
          email: 'u1@example.com',
          display_name: 'U1',
        },
      ],
    });

    const result = await getTeamMembersApi(
      { current: 1, pageSize: 10 },
      { created_at: 'descend' } as any,
      'team-id',
    );

    expect(getTeamRoles).toHaveBeenCalled();
    expect(result).toEqual({
      success: true,
      data: [
        {
          user_id: 'u1',
          team_id: 'team-id',
          role: 'member',
          email: 'u1@example.com',
          display_name: 'U1',
        },
      ],
    });
  });

  it('returns failure results when member-role lookups fail or throw', async () => {
    getTeamRoles.mockResolvedValueOnce({
      error: { message: 'rpc failed' },
      data: null,
    });
    getTeamRoles.mockRejectedValueOnce(new Error('unexpected'));

    const failedResult = await getTeamMembersApi(
      { current: 1, pageSize: 10 },
      { created_at: 'descend' } as any,
      'team-id',
    );
    const thrownResult = await getTeamMembersApi(
      { current: 1, pageSize: 10 },
      { created_at: 'descend' } as any,
      'team-id',
    );

    expect(failedResult).toEqual({
      success: false,
      data: null,
    });
    expect(thrownResult).toEqual({
      success: false,
      data: null,
    });
  });

  it('adds team member via admin_team_change_member_role command', async () => {
    findTeamInvitableUserByEmail.mockResolvedValue({ data: { id: 'user-id' }, error: null });
    supabase.functions.invoke.mockResolvedValue({ data: { ok: true }, error: null });

    const result = await addTeamMemberApi('team-id', 'u@example.com');

    expect(supabase.functions.invoke).toHaveBeenCalledWith(
      'admin_team_change_member_role',
      expect.objectContaining({
        body: { teamId: 'team-id', userId: 'user-id', role: 'is_invited', action: 'set' },
      }),
    );
    expect(result).toEqual({ error: null });
  });

  it('returns exists when command indicates duplicate', async () => {
    findTeamInvitableUserByEmail.mockResolvedValue({ data: { id: 'user-id' }, error: null });
    supabase.functions.invoke.mockResolvedValue({
      data: { ok: false, code: 'ROLE_ALREADY_EXISTS', message: 'already exists' },
      error: null,
    });

    const result = await addTeamMemberApi('team-id', 'u@example.com');

    expect(result).toEqual({
      error: { ok: false, code: 'ROLE_ALREADY_EXISTS', message: 'exists' },
    });
  });

  it('returns raw command errors when addTeamMemberApi fails for other reasons', async () => {
    findTeamInvitableUserByEmail.mockResolvedValueOnce({ data: { id: 'user-id' }, error: null });
    supabase.functions.invoke.mockResolvedValueOnce({
      data: {
        ok: false,
        code: 'FORBIDDEN',
        message: 'forbidden',
      },
      error: null,
    });

    const result = await addTeamMemberApi('team-id', 'u@example.com');

    expect(result).toEqual({
      error: {
        ok: false,
        code: 'FORBIDDEN',
        message: 'forbidden',
      },
    });
  });

  it('returns notRegistered when email has no user', async () => {
    findTeamInvitableUserByEmail.mockResolvedValue({
      data: null,
      error: { code: 'USER_NOT_FOUND', message: 'missing' },
    });

    const result = await addTeamMemberApi('team-id', 'unknown@example.com');

    expect(result).toEqual({
      error: {
        code: 'USER_NOT_FOUND',
        message: 'notRegistered',
      },
    });
    expect(supabase.functions.invoke).not.toHaveBeenCalled();
  });

  it('returns notRegistered when invite lookup succeeds without a user id', async () => {
    findTeamInvitableUserByEmail.mockResolvedValue({
      data: { email: 'missing-id@example.com' },
      error: null,
    });

    const result = await addTeamMemberApi('team-id', 'missing-id@example.com');

    expect(result).toEqual({
      error: {
        message: 'notRegistered',
      },
    });
    expect(supabase.functions.invoke).not.toHaveBeenCalled();
  });

  it('returns the raw command error when adding a team member fails for another reason', async () => {
    findTeamInvitableUserByEmail.mockResolvedValueOnce({ data: { id: 'user-id' }, error: null });
    supabase.functions.invoke.mockResolvedValueOnce({
      data: { ok: false, code: 'FORBIDDEN', message: 'forbidden' },
      error: null,
    });

    const result = await addTeamMemberApi('team-id', 'u@example.com');

    expect(result).toEqual({
      error: {
        ok: false,
        code: 'FORBIDDEN',
        message: 'forbidden',
      },
    });
  });

  it('maps controlled invite lookup states to modal-friendly messages', async () => {
    findTeamInvitableUserByEmail
      .mockResolvedValueOnce({
        data: null,
        error: { code: 'USER_ALREADY_IN_TEAM', message: 'already active elsewhere' },
      })
      .mockResolvedValueOnce({
        data: null,
        error: { code: 'USER_ALREADY_INVITED_TO_TEAM', message: 'already invited elsewhere' },
      })
      .mockResolvedValueOnce({
        data: null,
        error: { code: 'FORBIDDEN', message: 'forbidden' },
      });

    await expect(addTeamMemberApi('team-id', 'member@example.com')).resolves.toEqual({
      error: { code: 'USER_ALREADY_IN_TEAM', message: 'alreadyInTeam' },
    });
    await expect(addTeamMemberApi('team-id', 'invited@example.com')).resolves.toEqual({
      error: { code: 'USER_ALREADY_INVITED_TO_TEAM', message: 'alreadyInvitedToTeam' },
    });
    await expect(addTeamMemberApi('team-id', 'blocked@example.com')).resolves.toEqual({
      error: { code: 'FORBIDDEN', message: 'forbidden' },
    });

    expect(supabase.functions.invoke).not.toHaveBeenCalled();
  });

  it('loads ranked teams and falls back to an empty list when the query payload is null', async () => {
    const builder = createTeamsQueryBuilder({ data: null });
    supabase.from.mockReturnValueOnce(builder);

    const result = await getTeams();

    expect(supabase.from).toHaveBeenCalledWith('teams');
    expect(builder.select).toHaveBeenCalled();
    expect(builder.gt).toHaveBeenCalledWith('rank', 0);
    expect(builder.order).toHaveBeenCalledWith('rank', { ascending: true });
    expect(result).toEqual({
      data: [],
      total: 0,
      success: true,
    });
  });

  it('searches teams by keyword and returns failure when the query reports an error', async () => {
    const successBuilder = createTeamsQueryBuilder({
      data: [{ id: 'team-1' }],
      error: null,
    });
    supabase.from.mockReturnValueOnce(successBuilder);

    const success = await getTeamsByKeyword('hello');

    expect(successBuilder.select).toHaveBeenCalledWith('*');
    expect(successBuilder.or).toHaveBeenCalledWith(
      'json->title->0->>#text.ilike.%hello%,json->title->1->>#text.ilike.%hello%',
    );
    expect(success).toEqual({
      data: [{ id: 'team-1' }],
      success: true,
      total: 0,
    });

    const errorBuilder = createTeamsQueryBuilder({
      data: null,
      error: new Error('query failed'),
    });
    supabase.from.mockReturnValueOnce(errorBuilder);

    const failure = await getTeamsByKeyword('hello');

    expect(failure).toEqual({
      data: [],
      success: false,
      total: 0,
    });
  });

  it('maps join-team rows with owner ids and owner emails', async () => {
    const builder = createTeamsQueryBuilder({
      count: 2,
      data: [
        { id: 'team-1', name: 'Team 1' },
        { id: 'team-2', name: 'Team 2' },
      ],
    });
    supabase.from.mockReturnValueOnce(builder);
    getUserIdsByTeamIds.mockResolvedValueOnce([
      { team_id: 'team-1', user_id: 'owner-1', role: 'owner' },
      { team_id: 'team-2', user_id: 'member-2', role: 'member' },
    ]);
    getUserEmailByUserIds.mockResolvedValueOnce([
      { id: 'owner-1', email: 'owner-1@example.com' },
      { id: 'member-2', email: 'member-2@example.com' },
    ]);

    const result = await getAllTableTeams({ current: 2, pageSize: 5 }, 'joinTeam');

    expect(builder.eq).toHaveBeenCalledWith('is_public', true);
    expect(builder.range).toHaveBeenCalledWith(5, 9);
    expect(getUserIdsByTeamIds).toHaveBeenCalledWith(['team-1', 'team-2']);
    expect(getUserEmailByUserIds).toHaveBeenCalledWith(['owner-1', 'member-2']);
    expect(result).toEqual({
      data: [
        { id: 'team-1', name: 'Team 1', ownerEmail: 'owner-1@example.com', user_id: 'owner-1' },
        { id: 'team-2', name: 'Team 2' },
      ],
      success: true,
      total: 2,
    });
  });

  it('maps manage-system rows and filters to ranked teams', async () => {
    const builder = createTeamsQueryBuilder({
      count: null,
      data: [],
    });
    supabase.from.mockReturnValueOnce(builder);

    const result = await getAllTableTeams({ current: 1, pageSize: 10 }, 'manageSystem');

    expect(builder.gt).toHaveBeenCalledWith('rank', 0);
    expect(result).toEqual({
      data: [],
      success: true,
      total: 0,
    });
  });

  it('returns failure when getAllTableTeams throws unexpectedly', async () => {
    supabase.from.mockImplementationOnce(() => {
      throw new Error('boom');
    });

    const result = await getAllTableTeams({ current: 1, pageSize: 10 }, 'joinTeam');

    expect(result).toEqual({
      data: [],
      success: false,
      total: 0,
    });
  });

  it('returns failure immediately when getTeamById receives an empty id', async () => {
    const result = await getTeamById('');

    expect(result).toEqual({
      data: [],
      success: false,
    });
    expect(supabase.from).not.toHaveBeenCalled();
  });

  it('loads a team by id and falls back to an empty array for missing rows', async () => {
    const builder = createTeamsQueryBuilder({ data: null });
    supabase.from.mockReturnValueOnce(builder);

    const result = await getTeamById('team-1');

    expect(builder.eq).toHaveBeenCalledWith('id', 'team-1');
    expect(result).toEqual({
      data: [],
      success: true,
    });
  });

  it('updates team profiles without a rank change and surfaces profile command errors', async () => {
    supabase.functions.invoke
      .mockResolvedValueOnce({ data: { updated: true }, error: null })
      .mockResolvedValueOnce({
        data: { ok: false, code: 'RANK_BLOCKED', message: 'rank blocked' },
        error: null,
      })
      .mockResolvedValueOnce({
        data: { ok: false, code: 'PROFILE_BLOCKED', message: 'profile blocked' },
        error: null,
      });

    const noRankResult = await editTeamMessage('team-id', { title: 'A' });
    const rankErrorResult = await editTeamMessage('team-id', { title: 'B' }, 8);
    const profileErrorResult = await editTeamMessage('team-id', { title: 'C' }, 9, true);

    expect(noRankResult).toEqual({ updated: true });
    expect(rankErrorResult).toEqual({
      error: {
        ok: false,
        code: 'RANK_BLOCKED',
        message: 'rank blocked',
      },
    });
    expect(profileErrorResult).toEqual({
      error: {
        ok: false,
        code: 'PROFILE_BLOCKED',
        message: 'profile blocked',
      },
    });
  });

  it('returns the raw team message query result', async () => {
    const builder = createTeamsQueryBuilder({
      data: [{ id: 'team-1' }],
      error: null,
    });
    supabase.from.mockReturnValueOnce(builder);

    const result = await getTeamMessageApi('team-1');

    expect(builder.select).toHaveBeenCalledWith('*');
    expect(builder.eq).toHaveBeenCalledWith('id', 'team-1');
    expect(result).toEqual(
      expect.objectContaining({
        data: [{ id: 'team-1' }],
        error: null,
      }),
    );
  });

  it('loads unranked teams with owner metadata and falls back cleanly when the query returns no rows', async () => {
    const successBuilder = createTeamsQueryBuilder({
      count: 1,
      data: [{ id: 'team-1', name: 'Team 1' }],
    });
    supabase.from.mockReturnValueOnce(successBuilder);
    getUserIdsByTeamIds.mockResolvedValueOnce([
      { team_id: 'team-1', user_id: 'owner-1', role: 'owner' },
    ]);
    getUserEmailByUserIds.mockResolvedValueOnce([{ id: 'owner-1', email: 'owner@example.com' }]);

    const success = await getUnrankedTeams({ current: 1, pageSize: 10 });

    expect(successBuilder.eq).toHaveBeenCalledWith('rank', 0);
    expect(successBuilder.order).toHaveBeenCalledWith('created_at', { ascending: false });
    expect(success).toEqual({
      data: [{ id: 'team-1', name: 'Team 1', ownerEmail: 'owner@example.com', user_id: 'owner-1' }],
      success: true,
      total: 1,
    });

    const emptyBuilder = createTeamsQueryBuilder({
      count: 0,
      data: [],
    });
    supabase.from.mockReturnValueOnce(emptyBuilder);

    const emptyResult = await getUnrankedTeams({ current: 1, pageSize: 10 });

    expect(emptyResult).toEqual({
      data: [],
      success: true,
      total: 0,
    });
  });

  it('uses an empty bearer token and null command-data fallbacks for sparse team mutations', async () => {
    supabase.auth.getSession.mockResolvedValue({
      data: {
        session: {},
      },
    });
    supabase.functions.invoke
      .mockResolvedValueOnce({ data: { ok: true }, error: null })
      .mockResolvedValueOnce({ data: undefined, error: null });

    await updateTeamRank('team-id', 9);
    const result = await updateSort([{ id: 'team-1', rank: 1 }]);

    expect(supabase.functions.invoke).toHaveBeenNthCalledWith(
      1,
      'admin_team_set_rank',
      expect.objectContaining({
        headers: { Authorization: 'Bearer ' },
        body: { teamId: 'team-id', rank: 9 },
      }),
    );
    expect(result).toEqual({
      data: [null],
      error: null,
    });
  });

  it('uses sparse fallback rows for keyword and table queries with default pagination', async () => {
    const keywordBuilder = createTeamsQueryBuilder({ data: undefined });
    const tableBuilder = createTeamsQueryBuilder({
      count: undefined,
      data: [{ id: 'team-1', json: {} }],
    });
    const emptyTableBuilder = createTeamsQueryBuilder({
      count: undefined,
      data: undefined,
    });
    supabase.from
      .mockReturnValueOnce(keywordBuilder)
      .mockReturnValueOnce(tableBuilder)
      .mockReturnValueOnce(emptyTableBuilder);

    const keywordResult = await getTeamsByKeyword('team');
    const tableResult = await getAllTableTeams({} as any, 'joinTeam');
    const emptyTableResult = await getAllTableTeams({} as any, 'joinTeam');

    expect(keywordResult).toEqual({
      data: [],
      success: true,
      total: 0,
    });
    expect(tableBuilder.range).toHaveBeenCalledWith(0, 9);
    expect(tableBuilder.eq).toHaveBeenCalledWith('is_public', true);
    expect(emptyTableBuilder.range).toHaveBeenCalledWith(0, 9);
    expect(emptyTableBuilder.eq).toHaveBeenCalledWith('is_public', true);
    expect(tableResult).toEqual({
      data: [{ id: 'team-1', json: {} }],
      success: true,
      total: 0,
    });
    expect(emptyTableResult).toEqual({
      data: [],
      success: true,
      total: 0,
    });
  });

  it('uses fallback auth, pagination, and empty result branches across team helpers', async () => {
    supabase.auth.getSession.mockResolvedValueOnce({
      data: {
        session: {},
      },
    });
    supabase.functions.invoke.mockResolvedValueOnce({ data: null, error: null });

    const sortResult = await updateSort([{ id: 'team-1', rank: 1 }]);

    expect(supabase.functions.invoke).toHaveBeenCalledWith(
      'admin_team_set_rank',
      expect.objectContaining({
        headers: { Authorization: 'Bearer ' },
      }),
    );
    expect(sortResult).toEqual({
      data: [null],
      error: null,
    });

    const rankedBuilder = createQueryBuilder({
      data: null,
    });
    const keywordBuilder = createQueryBuilder({
      data: null,
      error: null,
    });
    const manageBuilder = createQueryBuilder({
      data: undefined,
      count: undefined,
    });
    const unrankedBuilder = createQueryBuilder({
      data: [{ id: 'team-unranked-2', rank: 0 }],
      count: undefined,
    });
    supabase.from
      .mockReturnValueOnce(rankedBuilder)
      .mockReturnValueOnce(keywordBuilder)
      .mockReturnValueOnce(manageBuilder)
      .mockReturnValueOnce(unrankedBuilder);
    getUserIdsByTeamIds.mockResolvedValueOnce([]);
    getUserEmailByUserIds.mockResolvedValueOnce([]);

    const rankedResult = await getTeams();
    const keywordResult = await getTeamsByKeyword('fallback');
    const manageResult = await getAllTableTeams(
      { current: undefined as any, pageSize: undefined as any } as any,
      'manageSystem',
    );
    const unrankedResult = await getUnrankedTeams({});

    expect(rankedResult).toEqual({ data: [], total: 0, success: true });
    expect(keywordResult).toEqual({ data: [], success: true, total: 0 });
    expect(manageBuilder.range).toHaveBeenCalledWith(0, 9);
    expect(manageResult).toEqual({
      data: [],
      success: true,
      total: 0,
    });
    expect(unrankedBuilder.range).toHaveBeenCalledWith(0, 9);
    expect(unrankedResult).toEqual({
      data: [{ id: 'team-unranked-2', rank: 0 }],
      success: true,
      total: 0,
    });
  });

  it('maps default team-member fields and handles message-only or empty invitation command errors', async () => {
    getTeamRoles.mockResolvedValueOnce({
      error: null,
      data: [
        {
          user_id: 'u-fallback',
          role: 'member',
        },
      ],
    });
    findTeamInvitableUserByEmail
      .mockResolvedValueOnce({ data: { id: 'user-id' }, error: null })
      .mockResolvedValueOnce({ data: { id: 'user-id' }, error: null });
    supabase.functions.invoke
      .mockResolvedValueOnce({
        data: { ok: false, message: 'already exists' },
        error: null,
      })
      .mockResolvedValueOnce({
        data: { ok: false },
        error: null,
      });

    const members = await getTeamMembersApi({} as any, {} as any, 'team-id');
    const existsByMessage = await addTeamMemberApi('team-id', 'u@example.com');
    const rawEmptyError = await addTeamMemberApi('team-id', 'u@example.com');

    expect(members).toEqual({
      success: true,
      data: [
        {
          user_id: 'u-fallback',
          team_id: 'team-id',
          email: '',
          role: 'member',
          display_name: '-',
        },
      ],
    });
    expect(existsByMessage).toEqual({
      error: {
        ok: false,
        message: 'exists',
      },
    });
    expect(rawEmptyError).toEqual({
      error: {
        ok: false,
      },
    });
  });

  it('uses default unranked-team paging and zero totals when count metadata is missing', async () => {
    const builder = createTeamsQueryBuilder({
      count: undefined,
      data: [{ id: 'team-1', name: 'Team 1' }],
    });
    supabase.from.mockReturnValueOnce(builder);
    getUserIdsByTeamIds.mockResolvedValueOnce([]);
    getUserEmailByUserIds.mockResolvedValueOnce([]);

    const result = await getUnrankedTeams({} as any);

    expect(builder.range).toHaveBeenCalledWith(0, 9);
    expect(result).toEqual({
      data: [{ id: 'team-1', name: 'Team 1' }],
      success: true,
      total: 0,
    });
  });

  it('returns rank-command errors from editTeamMessage after the profile update succeeds', async () => {
    supabase.functions.invoke
      .mockResolvedValueOnce({ data: { ok: true }, error: null })
      .mockResolvedValueOnce({ data: null, error: { message: 'rank failed' } });

    const result = await editTeamMessage('team-id', { title: 'Ranked' }, 7);

    expect(result).toEqual({
      error: {
        message: 'rank failed',
      },
    });
  });

  it('maps direct facade owner fields and normalizes null list payloads', async () => {
    supabase.rpc
      .mockResolvedValueOnce({
        data: [
          {
            id: 'team-owned',
            owner_user_id: 'owner-1',
            owner_email: 'owner@example.com',
            total_count: 1,
          },
        ],
        error: null,
      })
      .mockResolvedValueOnce({ data: null, error: null })
      .mockResolvedValueOnce({ data: null, error: null });

    await expect(getTeams()).resolves.toEqual({
      data: [
        {
          id: 'team-owned',
          user_id: 'owner-1',
          ownerEmail: 'owner@example.com',
        },
      ],
      total: 1,
      success: true,
    });
    await expect(getTeams()).resolves.toEqual({ data: [], total: 0, success: true });
    await expect(getTeamsByKeyword('none')).resolves.toEqual({ data: [], success: true, total: 0 });
  });

  it('handles direct facade errors and null payloads for paged team lists', async () => {
    supabase.rpc
      .mockResolvedValueOnce({ data: null, error: { message: 'ranked unavailable' } })
      .mockResolvedValueOnce({ data: null, error: null })
      .mockResolvedValueOnce({ data: null, error: { message: 'unranked unavailable' } })
      .mockResolvedValueOnce({ data: null, error: null });

    await expect(getAllTableTeams({ current: 1, pageSize: 10 }, 'manageSystem')).resolves.toEqual({
      data: [],
      success: false,
      total: 0,
    });
    await expect(getAllTableTeams({ current: 1, pageSize: 10 }, 'joinTeam')).resolves.toEqual({
      data: [],
      success: true,
      total: 0,
    });
    await expect(getUnrankedTeams({ current: 1, pageSize: 10 })).resolves.toEqual({
      data: [],
      success: true,
      total: 0,
    });
    await expect(getUnrankedTeams({ current: 1, pageSize: 10 })).resolves.toEqual({
      data: [],
      success: true,
      total: 0,
    });
  });

  it('preserves a non-zero total from the direct unranked-team facade', async () => {
    supabase.rpc
      .mockResolvedValueOnce({
        data: [{ id: 'team-unranked', rank: 0, total_count: 3 }],
        error: null,
      })
      .mockResolvedValueOnce({
        data: [{ id: 'team-unranked-without-total', rank: 0 }],
        error: null,
      });

    await expect(getUnrankedTeams({ current: 1, pageSize: 10 })).resolves.toEqual({
      data: [{ id: 'team-unranked', rank: 0 }],
      success: true,
      total: 3,
    });
    await expect(getUnrankedTeams({ current: 1, pageSize: 10 })).resolves.toEqual({
      data: [{ id: 'team-unranked-without-total', rank: 0 }],
      success: true,
      total: 0,
    });
  });
  it.each(['joinTeam', 'manageSystem'] as const)(
    'pages keyword results beyond the first 100 with the %s RPC scope and server total',
    async (tableType) => {
      supabase.rpc.mockResolvedValueOnce({
        data: [
          {
            id: 'team-111',
            rank: 400,
            json: {},
            total_count: '123',
            owner_user_id: 'owner',
            owner_email: 'owner@example.invalid',
          },
        ],
        error: null,
      });
      const result = await getTeamsByKeyword('literal%_keyword', tableType, {
        current: 12,
        pageSize: 10,
      });
      expect(supabase.rpc).toHaveBeenCalledWith('qry_team_list', {
        p_mode: tableType === 'joinTeam' ? 'public' : 'ranked',
        p_keyword: 'literal%_keyword',
        p_page: 12,
        p_page_size: 10,
      });
      expect(result).toEqual({
        data: [
          {
            id: 'team-111',
            rank: 400,
            json: {},
            user_id: 'owner',
            ownerEmail: 'owner@example.invalid',
          },
        ],
        success: true,
        total: 123,
      });
      expect(getUserIdsByTeamIds).not.toHaveBeenCalled();
    },
  );
  it('does not dispatch a rank write after cancellation before or during session resolution', async () => {
    await expect(updateSort([{ id: 'one', rank: 20 }], () => false)).resolves.toEqual({
      data: null,
      error: { message: 'Team operation cancelled' },
    });
    expect(supabase.functions.invoke).not.toHaveBeenCalled();
    let current = true;
    let session!: (value: unknown) => void;
    supabase.auth.getSession.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          session = resolve;
        }),
    );
    const pending = updateSort([{ id: 'one', rank: 20 }], () => current);
    current = false;
    session({ data: { session: { access_token: 'owned-token' } } });
    await expect(pending).resolves.toEqual({
      data: null,
      error: { message: 'Team operation cancelled' },
    });
    expect(supabase.functions.invoke).not.toHaveBeenCalled();
  });
  it('stops subsequent rank commands when the read scope changes after one applied update', async () => {
    let current = true;
    supabase.functions.invoke.mockImplementationOnce(async () => {
      current = false;
      return { data: { ok: true }, error: null };
    });
    const result = await updateSort(
      [
        { id: 'one', rank: 40 },
        { id: 'two', rank: 20 },
      ],
      () => current,
    );
    expect(result.error).toEqual({ message: 'Team operation cancelled' });
    expect(supabase.functions.invoke).toHaveBeenCalledOnce();
    expect(supabase.functions.invoke).toHaveBeenCalledWith(
      'admin_team_set_rank',
      expect.objectContaining({ body: { teamId: 'one', rank: 40 } }),
    );
  });
  it('returns an explicit failed keyword page on rejected transport and keeps empty totals exact', async () => {
    supabase.rpc
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ data: null, error: null });
    await expect(
      getTeamsByKeyword('query', 'joinTeam', { current: 4, pageSize: 10 }),
    ).resolves.toEqual({ data: [], total: 0, success: false });
    await expect(getTeamsByKeyword('query', 'joinTeam', {})).resolves.toEqual({
      data: [],
      total: 0,
      success: true,
    });
  });
});
