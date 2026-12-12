import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getAllTableTeams: vi.fn(),
  getTeamsByKeyword: vi.fn(),
  updateSort: vi.fn(),
  updateTeamRank: vi.fn(),
  getTeamMessageApi: vi.fn(),
  editTeamMessage: vi.fn(),
  getUnrankedTeams: vi.fn(),
  addTeamMemberApi: vi.fn(),
  getTeamMembersApi: vi.fn(),
  getUserRoles: vi.fn(),
  createTeamMessage: vi.fn(),
  updateRoleApi: vi.fn(),
  delRoleApi: vi.fn(),
  reInvitedApi: vi.fn(),
  getSystemUserRoleApi: vi.fn(),
  getSystemMembersApi: vi.fn(),
  addSystemMemberApi: vi.fn(),
  getThumbFileUrls: vi.fn(),
  uploadLogoApi: vi.fn(),
  removeLogoApi: vi.fn(),
  getBase64: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  toastWarning: vi.fn(),
  lastDragEnd: null as null | ((event: any) => void),
}));

vi.mock('@dnd-kit/core', () => ({
  closestCenter: vi.fn(),
  DndContext: ({ children, onDragEnd }: any) => {
    mocks.lastDragEnd = onDragEnd;
    return <div data-testid='dnd-context'>{children}</div>;
  },
  KeyboardSensor: vi.fn(),
  PointerSensor: vi.fn(),
  useSensor: vi.fn(),
  useSensors: vi.fn(() => []),
}));

vi.mock('@dnd-kit/sortable', () => ({
  arrayMove: (arr: any[], from: number, to: number) => {
    const next = [...arr];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    return next;
  },
  SortableContext: ({ children }: any) => <>{children}</>,
  sortableKeyboardCoordinates: vi.fn(),
  verticalListSortingStrategy: {},
  useSortable: ({ id }: any) => ({
    attributes: { 'data-sortable-id': id },
    listeners: {},
    setNodeRef: vi.fn(),
    transform: null,
    transition: undefined,
    isDragging: id === 'team-dragging',
  }),
}));

vi.mock('@/services/teams/api', () => ({
  getAllTableTeams: (...args: unknown[]) => mocks.getAllTableTeams(...args),
  getTeamsByKeyword: (...args: unknown[]) => mocks.getTeamsByKeyword(...args),
  updateSort: (...args: unknown[]) => mocks.updateSort(...args),
  updateTeamRank: (...args: unknown[]) => mocks.updateTeamRank(...args),
  getTeamMessageApi: (...args: unknown[]) => mocks.getTeamMessageApi(...args),
  editTeamMessage: (...args: unknown[]) => mocks.editTeamMessage(...args),
  getUnrankedTeams: (...args: unknown[]) => mocks.getUnrankedTeams(...args),
  addTeamMemberApi: (...args: unknown[]) => mocks.addTeamMemberApi(...args),
  getTeamMembersApi: (...args: unknown[]) => mocks.getTeamMembersApi(...args),
}));

vi.mock('@/services/roles/api', () => ({
  getUserRoles: (...args: unknown[]) => mocks.getUserRoles(...args),
  createTeamMessage: (...args: unknown[]) => mocks.createTeamMessage(...args),
  updateRoleApi: (...args: unknown[]) => mocks.updateRoleApi(...args),
  delRoleApi: (...args: unknown[]) => mocks.delRoleApi(...args),
  reInvitedApi: (...args: unknown[]) => mocks.reInvitedApi(...args),
  getSystemUserRoleApi: (...args: unknown[]) => mocks.getSystemUserRoleApi(...args),
  getSystemMembersApi: (...args: unknown[]) => mocks.getSystemMembersApi(...args),
  addSystemMemberApi: (...args: unknown[]) => mocks.addSystemMemberApi(...args),
}));

vi.mock('@/services/supabase/storage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/supabase/storage')>();
  return {
    ...actual,
    getThumbFileUrls: (...args: unknown[]) => mocks.getThumbFileUrls(...args),
    uploadLogoApi: (...args: unknown[]) => mocks.uploadLogoApi(...args),
    removeLogoApi: (...args: unknown[]) => mocks.removeLogoApi(...args),
    getBase64: (...args: unknown[]) => mocks.getBase64(...args),
  };
});

vi.mock('sonner', () => ({
  toast: {
    success: (...args: unknown[]) => mocks.toastSuccess(...args),
    error: (...args: unknown[]) => mocks.toastError(...args),
    warning: (...args: unknown[]) => mocks.toastWarning(...args),
  },
}));

import { AppIntlProvider } from '@/app/providers/AppIntlProvider';
import { ManageSystemPage } from '@/features/manage-system/ManageSystemPage';
import { AllTeamsPanel } from '@/features/teams/AllTeamsPanel';
import {
  AddMemberDialog,
  EMPTY_LOGO_SLOT,
  hasRequiredTeamText,
  TeamEditSheet,
  TeamLogoField,
  TeamViewSheet,
  uploadTeamLogoFile,
} from '@/features/teams/TeamDialogs';
import { TeamsPage } from '@/features/teams/TeamsPage';

const sampleTeams = [
  {
    id: 'team-1',
    rank: 1,
    is_public: true,
    ownerEmail: 'owner1@example.com',
    json: {
      title: [{ '@xml:lang': 'en', '#text': 'Alpha Team' }],
      description: [{ '@xml:lang': 'en', '#text': 'Alpha desc' }],
      lightLogo: '../sys-files/logo/light.png',
      darkLogo: '../sys-files/logo/dark.png',
    },
  },
  {
    id: 'team-dragging',
    rank: 2,
    is_public: false,
    ownerEmail: '',
    json: {
      title: [{ '@xml:lang': 'en', '#text': 'Beta Team' }],
      description: [{ '@xml:lang': 'en', '#text': 'Beta desc' }],
    },
  },
];

describe('Phase 6A Teams, AllTeamsPanel, TeamDialogs & ManageSystemPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.lastDragEnd = null;
    mocks.getAllTableTeams.mockResolvedValue({ data: sampleTeams, success: true, total: 12 });
    mocks.getTeamsByKeyword.mockResolvedValue({ data: [sampleTeams[0]], success: true });
    mocks.updateSort.mockResolvedValue({ data: [], error: null });
    mocks.updateTeamRank.mockResolvedValue({ ok: true });
    mocks.getTeamMessageApi.mockResolvedValue({ data: [sampleTeams[0]], error: null });
    mocks.editTeamMessage.mockResolvedValue({ data: { ok: true }, error: null });
    mocks.getUnrankedTeams.mockResolvedValue({ data: [sampleTeams[1]], success: true, total: 1 });
    mocks.addTeamMemberApi.mockResolvedValue({ error: null });
    mocks.getTeamMembersApi.mockResolvedValue({
      success: true,
      data: [
        {
          team_id: 'team-1',
          user_id: 'u-owner',
          email: 'owner@example.com',
          display_name: 'Owner',
          role: 'owner',
        },
        {
          team_id: 'team-1',
          user_id: 'u-admin',
          email: 'admin@example.com',
          display_name: 'Admin',
          role: 'admin',
        },
        {
          team_id: 'team-1',
          user_id: 'u-member',
          email: 'member@example.com',
          display_name: 'Member',
          role: 'member',
        },
        {
          team_id: 'team-1',
          user_id: 'u-invited',
          email: 'invited@example.com',
          display_name: 'Invited',
          role: 'is_invited',
        },
        {
          team_id: 'team-1',
          user_id: 'u-rejected',
          email: 'rejected@example.com',
          display_name: 'Rejected',
          role: 'rejected',
        },
      ],
    });
    mocks.getUserRoles.mockResolvedValue({
      success: true,
      data: [{ team_id: 'team-1', role: 'owner' }],
    });
    mocks.createTeamMessage.mockResolvedValue(null);
    mocks.updateRoleApi.mockResolvedValue({ error: null });
    mocks.delRoleApi.mockResolvedValue({ error: null });
    mocks.reInvitedApi.mockResolvedValue(null);
    mocks.getSystemUserRoleApi.mockResolvedValue({ user_id: 'sys-1', role: 'owner' });
    mocks.getSystemMembersApi.mockResolvedValue({
      success: true,
      total: 3,
      data: [
        {
          team_id: '00000000-0000-0000-0000-000000000000',
          user_id: 's-owner',
          email: 'sys-owner@example.com',
          display_name: 'SysOwner',
          role: 'owner',
        },
        {
          team_id: '00000000-0000-0000-0000-000000000000',
          user_id: 's-admin',
          email: 'sys-admin@example.com',
          display_name: 'SysAdmin',
          role: 'admin',
        },
        {
          team_id: '00000000-0000-0000-0000-000000000000',
          user_id: 's-member',
          email: 'sys-member@example.com',
          display_name: 'SysMember',
          role: 'member',
        },
      ],
    });
    mocks.addSystemMemberApi.mockResolvedValue({ success: true });
    mocks.getThumbFileUrls.mockResolvedValue([{ status: 'done', thumbUrl: 'blob:thumb' }]);
    mocks.uploadLogoApi.mockResolvedValue({ data: { path: 'logo/new.png' } });
    mocks.removeLogoApi.mockResolvedValue({ data: [], error: null });
    mocks.getBase64.mockResolvedValue('data:image/png;base64,abc');
  });

  it('validates helper functions and TeamLogoField upload/remove/invalid file branches', async () => {
    expect(hasRequiredTeamText(null)).toBe(false);
    expect(hasRequiredTeamText([{}])).toBe(false);
    expect(hasRequiredTeamText([{ '@xml:lang': 'en', '#text': 'Hi' }])).toBe(true);
    expect(hasRequiredTeamText([{ '@xml:lang': 'en', '#text': '  ' }])).toBe(false);

    const fakeIntl = { formatMessage: (d: any) => d.defaultMessage } as any;
    expect(
      await uploadTeamLogoFile(new File(['x'], 'doc.txt', { type: 'text/plain' }), fakeIntl),
    ).toBeNull();
    mocks.uploadLogoApi.mockResolvedValueOnce({ data: {} });
    expect(
      await uploadTeamLogoFile(new File(['x'], 'empty.png', { type: 'image/png' }), fakeIntl),
    ).toBeNull();
    mocks.uploadLogoApi.mockRejectedValueOnce(new Error('upload failed'));
    expect(
      await uploadTeamLogoFile(new File(['x'], 'pic.png', { type: 'image/png' }), fakeIntl),
    ).toBeNull();
    expect(
      await uploadTeamLogoFile(new File(['x'], 'pic.png', { type: 'image/png' }), fakeIntl),
    ).toBe('../sys-files/logo/new.png');

    const onChange = vi.fn();
    const { container, rerender } = render(
      <AppIntlProvider>
        <TeamLogoField
          label='Light Logo'
          value={EMPTY_LOGO_SLOT}
          onChange={onChange}
          required
          error='Required logo'
        />
      </AppIntlProvider>,
    );
    expect(screen.getByText('Required logo')).toBeInTheDocument();
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    // Empty change ignored
    fireEvent.change(fileInput, { target: { files: [] } });
    // Non-image rejected
    fireEvent.change(fileInput, {
      target: { files: [new File(['x'], 'readme.txt', { type: 'text/plain' })] },
    });
    expect(mocks.toastError).toHaveBeenCalledWith('Only image files can be uploaded!');
    // Valid image triggers base64 + onChange
    const pngFile = new File(['x'], 'brand.png', { type: 'image/png' });
    fireEvent.change(fileInput, { target: { files: [pngFile] } });
    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith({
        storedPath: '',
        file: pngFile,
        previewUrl: 'data:image/png;base64,abc',
      }),
    );
    // Preview + Delete button + darkSurface
    rerender(
      <AppIntlProvider>
        <TeamLogoField
          label='Dark Logo'
          value={{ storedPath: 'a', file: null, previewUrl: 'blob:dark' }}
          onChange={onChange}
          darkSurface
        />
      </AppIntlProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Upload/i }));
    fireEvent.click(screen.getByRole('button', { name: /Delete/i }));
    expect(onChange).toHaveBeenCalledWith(EMPTY_LOGO_SLOT);
  });

  it('covers TeamViewSheet, TeamEditSheet, and AddMemberDialog directly', async () => {
    const user = userEvent.setup();

    // TeamViewSheet with empty data + with missing logos and non-public status
    mocks.getTeamMessageApi.mockResolvedValueOnce({ data: [], error: null });
    const viewEmpty = render(
      <AppIntlProvider>
        <TeamViewSheet teamId='t-empty' open onOpenChange={vi.fn()} />
      </AppIntlProvider>,
    );
    expect(await screen.findByText('Not Public Display')).toBeInTheDocument();
    viewEmpty.unmount();

    mocks.getTeamMessageApi.mockResolvedValueOnce({
      data: [
        {
          id: 't-x',
          is_public: false,
          json: {
            title: [{ '@xml:lang': 'en', '#text': '' }],
            description: [{ '@xml:lang': 'en', '#text': '' }],
          },
        },
      ],
      error: null,
    });
    const view1 = render(
      <AppIntlProvider>
        <TeamViewSheet teamId='t-x' open onOpenChange={vi.fn()} />
      </AppIntlProvider>,
    );
    expect(await screen.findByText('Not Public Display')).toBeInTheDocument();
    view1.unmount();

    // TeamViewSheet with done logos + error thumb fallback
    mocks.getThumbFileUrls
      .mockResolvedValueOnce([{ status: 'done', thumbUrl: 'blob:light' }])
      .mockResolvedValueOnce([{ status: 'error' }]);
    const view2 = render(
      <AppIntlProvider>
        <TeamViewSheet teamId='team-1' open onOpenChange={vi.fn()} />
      </AppIntlProvider>,
    );
    expect(await screen.findByAltText('Light Logo')).toHaveAttribute('src', 'blob:light');
    view2.unmount();

    // TeamEditSheet validation, logo upload failure, logo removal, update failure & success
    const onSaved = vi.fn();
    const onEditClose = vi.fn();
    mocks.getTeamMessageApi.mockResolvedValueOnce({
      data: [{ id: 'team-1', is_public: true, json: {} }],
      error: null,
    });
    const editView = render(
      <AppIntlProvider>
        <TeamEditSheet teamId='team-1' open onOpenChange={onEditClose} onSaved={onSaved} />
      </AppIntlProvider>,
    );
    await waitFor(() => expect(screen.getByRole('button', { name: /^Save$/i })).toBeEnabled());

    // Empty title validation
    await user.click(screen.getByRole('button', { name: /^Save$/i }));
    expect(mocks.toastError).toHaveBeenCalledWith('Please input team name!');

    // Fill title -> empty desc validation
    fireEvent.change(document.getElementById('team-edit-title-0')!, {
      target: { value: 'Edited Team' },
    });
    await user.click(screen.getByRole('button', { name: /^Save$/i }));
    expect(mocks.toastError).toHaveBeenCalledWith('Please input team description!');

    // Fill description -> update error -> then success
    fireEvent.change(document.getElementById('team-edit-desc-0')!, {
      target: { value: 'Edited Desc' },
    });
    mocks.editTeamMessage.mockResolvedValueOnce({ data: null });
    await user.click(screen.getByRole('button', { name: /^Save$/i }));
    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to update team information.'),
    );

    mocks.editTeamMessage.mockResolvedValueOnce({ data: { ok: true } });
    await user.click(screen.getByRole('button', { name: /^Save$/i }));
    await waitFor(() => {
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Team updated successfully!');
      expect(onSaved).toHaveBeenCalled();
      expect(onEditClose).toHaveBeenCalledWith(false);
    });
    await user.click(screen.getByRole('button', { name: /^Cancel$/i }));
    editView.unmount();

    // TeamEditSheet with stored logos removed & replaced with uploaded files (including upload fail)
    const editView2 = render(
      <AppIntlProvider>
        <TeamEditSheet teamId='team-1' open onOpenChange={vi.fn()} onSaved={vi.fn()} />
      </AppIntlProvider>,
    );
    await waitFor(() => expect(screen.getAllByRole('button', { name: /Delete/i })).toHaveLength(2));
    // Delete both stored logos -> triggers removeLogoApi on save
    await user.click(screen.getAllByRole('button', { name: /Delete/i })[0]);
    await user.click(screen.getAllByRole('button', { name: /Delete/i })[0]);
    await user.click(screen.getByRole('button', { name: /^Save$/i }));
    await waitFor(() => expect(mocks.removeLogoApi).toHaveBeenCalledTimes(2));

    // Upload new light and dark files; fail light upload, then fail dark upload, then succeed
    const inputs = document.querySelectorAll('input[type="file"]');
    fireEvent.change(inputs[0], {
      target: { files: [new File(['a'], 'l.png', { type: 'image/png' })] },
    });
    fireEvent.change(inputs[1], {
      target: { files: [new File(['b'], 'd.png', { type: 'image/png' })] },
    });
    await waitFor(() => expect(mocks.getBase64).toHaveBeenCalledTimes(2));
    mocks.uploadLogoApi.mockResolvedValueOnce({ data: null });
    await user.click(screen.getByRole('button', { name: /^Save$/i }));
    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to upload team logo.'),
    );
    mocks.uploadLogoApi
      .mockResolvedValueOnce({ data: { path: 'logo/l.png' } })
      .mockResolvedValueOnce({ data: null });
    await user.click(screen.getByRole('button', { name: /^Save$/i }));
    await waitFor(() => expect(mocks.uploadLogoApi).toHaveBeenCalledTimes(3));
    mocks.uploadLogoApi
      .mockResolvedValueOnce({ data: { path: 'logo/l.png' } })
      .mockResolvedValueOnce({ data: { path: 'logo/d.png' } });
    await user.click(screen.getByRole('button', { name: /^Save$/i }));
    await waitFor(() => expect(mocks.editTeamMessage).toHaveBeenCalled());
    editView2.unmount();

    // AddMemberDialog validation + team errors + system errors
    const onMemberSuccess = vi.fn();
    const onMemberClose = vi.fn();
    const addView = render(
      <AppIntlProvider>
        <AddMemberDialog
          open
          onOpenChange={onMemberClose}
          mode='team'
          teamId='team-1'
          onSuccess={onMemberSuccess}
        />
      </AppIntlProvider>,
    );
    const confirmBtn = screen.getByRole('button', { name: /^Confirm$/i });
    await user.click(confirmBtn);
    expect(screen.getByText('Please enter an email address!')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Email/i), { target: { value: 'invalid' } });
    await user.click(confirmBtn);
    expect(screen.getByText('Please enter a valid email address!')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Email/i), { target: { value: 'new@example.com' } });
    mocks.addTeamMemberApi.mockResolvedValueOnce({ error: { message: 'exists' } });
    await user.click(confirmBtn);
    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith('Member already exists in the team!'),
    );

    mocks.addTeamMemberApi.mockResolvedValueOnce({ error: { message: 'unknownCode' } });
    await user.click(confirmBtn);
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('Failed to add member!'));

    mocks.addTeamMemberApi.mockResolvedValueOnce({ error: null });
    await user.click(confirmBtn);
    await waitFor(() => {
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Member added successfully!');
      expect(onMemberSuccess).toHaveBeenCalled();
    });

    // Missing teamId no-op & system errors
    addView.rerender(
      <AppIntlProvider>
        <AddMemberDialog
          open
          onOpenChange={onMemberClose}
          mode='team'
          onSuccess={onMemberSuccess}
        />
      </AppIntlProvider>,
    );
    fireEvent.change(screen.getByLabelText(/Email/i), { target: { value: 'new@example.com' } });
    await user.click(screen.getByRole('button', { name: /^Confirm$/i }));

    addView.rerender(
      <AppIntlProvider>
        <AddMemberDialog
          open
          onOpenChange={onMemberClose}
          mode='system'
          onSuccess={onMemberSuccess}
        />
      </AppIntlProvider>,
    );
    mocks.addSystemMemberApi.mockResolvedValueOnce({ success: false, error: 'notRegistered' });
    await user.click(screen.getByRole('button', { name: /^Confirm$/i }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('User is not registered!'));

    mocks.addSystemMemberApi.mockResolvedValueOnce({ success: false, error: 'other' });
    await user.click(screen.getByRole('button', { name: /^Confirm$/i }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('Failed to add member!'));

    await user.click(screen.getByRole('button', { name: /^Cancel$/i }));
    expect(onMemberClose).toHaveBeenCalledWith(false);
    addView.unmount();
  });

  it('covers AllTeamsPanel search, pagination, drag reorder, save ranks, select teams, view/edit/remove', async () => {
    const user = userEvent.setup();

    // No systemUserRole in manageSystem mode renders empty
    const emptyManage = render(
      <AppIntlProvider>
        <AllTeamsPanel tableType='manageSystem' />
      </AppIntlProvider>,
    );
    expect(screen.getByText('No records found')).toBeInTheDocument();
    emptyManage.unmount();

    // Active manageSystem mode
    render(
      <AppIntlProvider>
        <AllTeamsPanel tableType='manageSystem' systemUserRole='owner' />
      </AppIntlProvider>,
    );
    expect(await screen.findByText('Alpha Team')).toBeInTheDocument();
    expect(screen.getByText('Beta Team')).toBeInTheDocument();

    // Search via Enter + Clear + Refresh + Pagination
    const searchInput = screen.getByLabelText(/Search/i);
    fireEvent.change(searchInput, { target: { value: 'Alpha' } });
    fireEvent.keyDown(searchInput, { key: 'Enter' });
    await waitFor(() =>
      expect(mocks.getTeamsByKeyword).toHaveBeenCalledWith('Alpha', 'manageSystem'),
    );
    await user.click(screen.getByLabelText(/Clear/i));
    await waitFor(() => expect(mocks.getAllTableTeams).toHaveBeenCalledTimes(2));
    await user.click(screen.getByLabelText(/Refresh/i));
    await user.click(screen.getByLabelText('Next page'));
    await waitFor(() =>
      expect(mocks.getAllTableTeams).toHaveBeenLastCalledWith(
        { current: 2, pageSize: 10 },
        'manageSystem',
      ),
    );
    await user.click(screen.getByLabelText('Previous page'));

    // Drag events: no over, same id, missing index, valid reorder
    act(() => {
      mocks.lastDragEnd?.({ active: { id: 'team-1' }, over: null });
      mocks.lastDragEnd?.({ active: { id: 'team-1' }, over: { id: 'team-1' } });
      mocks.lastDragEnd?.({ active: { id: 'missing' }, over: { id: 'team-1' } });
      mocks.lastDragEnd?.({ active: { id: 'team-1' }, over: { id: 'team-dragging' } });
    });

    // Save Ranks failure then success
    mocks.updateSort.mockResolvedValueOnce({ data: null, error: new Error('fail') });
    await user.click(screen.getByRole('button', { name: /Save Ranks/i }));
    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to update the team order.'),
    );

    mocks.updateSort.mockResolvedValueOnce({ data: [], error: null });
    await user.click(screen.getByRole('button', { name: /Save Ranks/i }));
    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Team order updated successfully.'),
    );

    // View & Edit & Remove actions
    await user.click(screen.getAllByLabelText(/^View$/i)[0]);
    expect(await screen.findByText('View Team')).toBeInTheDocument();
    await user.keyboard('{Escape}');

    await user.click(screen.getAllByLabelText(/^Edit$/i)[0]);
    expect(await screen.findByText('Edit Team')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Save$/i }));
    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Team updated successfully!'),
    );

    // Remove error then success
    mocks.updateTeamRank.mockResolvedValueOnce({ error: 'nope' });
    await user.click(screen.getAllByLabelText(/^Remove$/i)[0]);
    await user.click(screen.getByRole('button', { name: /^OK$/i }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('Failed to remove team'));

    mocks.updateTeamRank.mockResolvedValueOnce({ ok: true });
    await user.click(screen.getAllByLabelText(/^Remove$/i)[0]);
    await user.click(screen.getByRole('button', { name: /^OK$/i }));
    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Team removed successfully'),
    );

    // Select Teams sheet: warning with none selected, pagination/refresh/cancel, error, exception, success
    mocks.getUnrankedTeams.mockResolvedValue({ data: [sampleTeams[1]], success: true, total: 15 });
    await user.click(screen.getByRole('button', { name: /Select Team/i }));
    expect((await screen.findAllByText('Beta Team')).length).toBeGreaterThanOrEqual(2);
    await user.click(screen.getByRole('button', { name: /^Cancel$/i }));
    await user.click(screen.getByRole('button', { name: /Select Team/i }));
    expect((await screen.findAllByText('Beta Team')).length).toBeGreaterThanOrEqual(2);
    const nextPageBtns = screen.getAllByLabelText('Next page');
    await user.click(nextPageBtns[nextPageBtns.length - 1]);
    const refreshBtns = screen.getAllByLabelText(/Refresh/i);
    await user.click(refreshBtns[refreshBtns.length - 1]);
    await user.click(screen.getByRole('button', { name: /Add selected teams/i }));
    expect(mocks.toastWarning).toHaveBeenCalledWith('Please select at least one team');

    const rowCheckbox = screen.getByLabelText('Select row team-dragging');
    await user.click(rowCheckbox);
    mocks.updateSort.mockResolvedValueOnce({ data: null, error: new Error('add fail') });
    await user.click(screen.getByRole('button', { name: /Add selected teams/i }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('Failed to add team'));

    mocks.updateSort.mockRejectedValueOnce(new Error('boom'));
    await user.click(screen.getByRole('button', { name: /Add selected teams/i }));
    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith('An error occurred during operation'),
    );

    mocks.updateSort.mockResolvedValueOnce({ data: [], error: null });
    await user.click(screen.getByRole('button', { name: /Add selected teams/i }));
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalledWith('Team added successfully'));
  });

  it('blocks unauthorized drag reorder in AllTeamsPanel', async () => {
    render(
      <AppIntlProvider>
        <AllTeamsPanel tableType='joinTeam' />
      </AppIntlProvider>,
    );
    expect(await screen.findByText('Alpha Team')).toBeInTheDocument();
    act(() => {
      mocks.lastDragEnd?.({ active: { id: 'team-1' }, over: { id: 'team-dragging' } });
    });
    expect(mocks.toastError).toHaveBeenCalledWith(
      'You do not have permission to change the team order.',
    );
  });

  it('covers TeamsPage noTeam mode, create mode, edit mode, and team member operations', async () => {
    const user = userEvent.setup();

    // 1. No-team flow + Join Team dialog + navigate to Create Team
    mocks.getUserRoles.mockResolvedValueOnce({ success: true, data: [] });
    const viewNoTeam = render(
      <AppIntlProvider>
        <MemoryRouter initialEntries={['/team']}>
          <Routes>
            <Route path='/team' element={<TeamsPage />} />
          </Routes>
        </MemoryRouter>
      </AppIntlProvider>,
    );
    expect(await screen.findByText('You are not in any team')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'My Team', level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Team Information', level: 2 })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Join Team/i }));
    expect(await screen.findByText('All Teams')).toBeInTheDocument();
    await user.keyboard('{Escape}');

    // Navigate to create mode
    await user.click(screen.getByRole('button', { name: /Create Team/i }));
    expect(await screen.findByText('Basic Information')).toBeInTheDocument();

    // Validation when empty
    await user.click(screen.getByRole('button', { name: /^Submit$/i }));
    expect(screen.getByText('Please input team name!')).toBeInTheDocument();
    expect(screen.getByText('Please input team description!')).toBeInTheDocument();

    // Fill title/desc, toggle public & showInHome -> require logos
    fireEvent.change(document.getElementById('team-info-title-0')!, {
      target: { value: 'New Team' },
    });
    fireEvent.change(document.getElementById('team-info-desc-0')!, {
      target: { value: 'New Desc' },
    });
    await user.click(screen.getByLabelText(/Public team information/i));
    await user.click(screen.getByLabelText(/Apply to display on the homepage/i));
    await user.click(screen.getByRole('button', { name: /^Submit$/i }));
    expect(screen.getByText('Please upload light logo!')).toBeInTheDocument();
    expect(screen.getByText('Please upload dark logo!')).toBeInTheDocument();

    // Toggle showInHome off then back on, test partial logo errors (light present / dark missing)
    const homeSwitch = screen.getByLabelText(/Apply to display on the homepage/i);
    await user.click(homeSwitch);
    await user.click(homeSwitch);

    const fileInputs = document.querySelectorAll('input[type="file"]');
    fireEvent.change(fileInputs[0], {
      target: { files: [new File(['a'], 'l.png', { type: 'image/png' })] },
    });
    await waitFor(() => expect(mocks.getBase64).toHaveBeenCalledTimes(1));
    await user.click(screen.getByRole('button', { name: /^Submit$/i }));
    expect(screen.getByText('Please upload dark logo!')).toBeInTheDocument();

    // Remove light, upload only dark -> light required error
    await user.click(screen.getByRole('button', { name: /Delete/i }));
    fireEvent.change(fileInputs[1], {
      target: { files: [new File(['b'], 'd.png', { type: 'image/png' })] },
    });
    await waitFor(() => expect(mocks.getBase64).toHaveBeenCalledTimes(2));
    await user.click(screen.getByRole('button', { name: /^Submit$/i }));
    expect(screen.getByText('Please upload light logo!')).toBeInTheDocument();

    // Upload light too -> now both present -> fail upload light, fail upload dark, fail createTeamMessage, then succeed
    fireEvent.change(fileInputs[0], {
      target: { files: [new File(['a'], 'l.png', { type: 'image/png' })] },
    });
    await waitFor(() => expect(mocks.getBase64).toHaveBeenCalledTimes(3));

    mocks.uploadLogoApi.mockResolvedValueOnce({ data: null });
    await user.click(screen.getByRole('button', { name: /^Submit$/i }));
    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to upload team logo.'),
    );

    mocks.uploadLogoApi
      .mockResolvedValueOnce({ data: { path: 'logo/l.png' } })
      .mockResolvedValueOnce({ data: null });
    await user.click(screen.getByRole('button', { name: /^Submit$/i }));
    await waitFor(() => expect(mocks.uploadLogoApi).toHaveBeenCalledTimes(3));

    mocks.createTeamMessage.mockResolvedValueOnce({ message: 'create fail' });
    await user.click(screen.getByRole('button', { name: /^Submit$/i }));
    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to update team information.'),
    );

    mocks.createTeamMessage.mockResolvedValueOnce(null);
    mocks.getUserRoles.mockResolvedValueOnce({
      success: true,
      data: [{ team_id: 'team-1', role: 'owner' }],
    });
    mocks.getTeamMessageApi.mockResolvedValueOnce({
      data: [{ ...sampleTeams[0], rank: -1 }],
      error: null,
    });
    await user.click(screen.getByRole('button', { name: /^Submit$/i }));
    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Team created successfully.'),
    );

    // Now in edit mode (rank=-1): wait for team detail load, then remove both stored logos
    expect(await screen.findByDisplayValue('Alpha Team')).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByRole('button', { name: /Delete/i })).toHaveLength(2));
    await user.click(screen.getAllByRole('button', { name: /Delete/i })[0]);
    await user.click(screen.getAllByRole('button', { name: /Delete/i })[0]);

    mocks.editTeamMessage.mockResolvedValueOnce({ error: 'update fail' });
    await user.click(screen.getByRole('button', { name: /^Submit$/i }));
    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to update team information.'),
    );

    mocks.editTeamMessage.mockResolvedValueOnce({ data: { ok: true } });
    await user.click(screen.getByRole('button', { name: /^Submit$/i }));
    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Team updated successfully.'),
    );

    // Switch to Team Members tab
    await user.click(screen.getByRole('tab', { name: /Team Members/i }));
    expect(await screen.findByText('owner@example.com')).toBeInTheDocument();
    expect(screen.getAllByText('Invited').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Rejected').length).toBeGreaterThanOrEqual(1);

    // Update role (error + success), re-invite (error + success), remove member (error + success), add member
    mocks.updateRoleApi.mockResolvedValueOnce({ error: 'fail' });
    await user.click(screen.getAllByLabelText(/Set as Admin/i)[2]);
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('Action failed!'));

    mocks.updateRoleApi.mockResolvedValueOnce({ error: null });
    await user.click(screen.getAllByLabelText(/Set as Member/i)[1]);
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalledWith('Action success!'));

    mocks.reInvitedApi.mockResolvedValueOnce({ message: 'reinvite fail' });
    await user.click(screen.getAllByLabelText(/Re-invite/i)[4]);
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('Action failed!'));

    mocks.reInvitedApi.mockResolvedValueOnce(null);
    await user.click(screen.getAllByLabelText(/Re-invite/i)[4]);
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalledWith('Action success!'));

    mocks.delRoleApi.mockResolvedValueOnce({ error: 'del fail' });
    await user.click(screen.getAllByLabelText(/Remove Member/i)[2]);
    await user.click(screen.getByRole('button', { name: /^Confirm$/i }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('Action failed!'));

    mocks.delRoleApi.mockResolvedValueOnce({ error: null });
    await user.click(screen.getAllByLabelText(/Remove Member/i)[2]);
    await user.click(screen.getByRole('button', { name: /^Confirm$/i }));
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalledWith('Action success!'));

    await user.click(screen.getByRole('button', { name: /Add Member/i }));
    fireEvent.change(screen.getByLabelText(/Email/i), { target: { value: 'm@example.com' } });
    await user.click(screen.getByRole('button', { name: /^Confirm$/i }));
    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Member added successfully!'),
    );
    await user.click(screen.getByLabelText(/Refresh/i));
    // Trigger members page change via Next page (supply 12 members)
    mocks.getTeamMembersApi.mockResolvedValueOnce({
      success: true,
      data: Array.from({ length: 12 }, (_, idx) => ({
        team_id: 'team-1',
        user_id: `u-${idx}`,
        email: `m${idx}@example.com`,
        display_name: `M${idx}`,
        role: 'member',
      })),
    });
    await user.click(screen.getByLabelText(/Refresh/i));
    expect(await screen.findByText('m0@example.com')).toBeInTheDocument();
    await user.click(screen.getByLabelText('Next page'));
    await waitFor(() => expect(mocks.getTeamMembersApi).toHaveBeenCalled());
    viewNoTeam.unmount();

    // Edit error + edit mode with empty json/missing logos/non-numeric rank + edit mode without teamId
    mocks.getTeamMessageApi.mockResolvedValueOnce({ data: null, error: new Error('detail err') });
    const viewErr = render(
      <AppIntlProvider>
        <MemoryRouter initialEntries={['/team?action=edit']}>
          <Routes>
            <Route path='/team' element={<TeamsPage />} />
          </Routes>
        </MemoryRouter>
      </AppIntlProvider>,
    );
    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to get details, please refresh!'),
    );
    viewErr.unmount();

    mocks.getTeamMessageApi.mockResolvedValueOnce({
      data: [{ id: 'team-1', json: {} }],
      error: null,
    });
    mocks.getTeamMembersApi.mockResolvedValueOnce({ success: false, data: null });
    const viewFallback = render(
      <AppIntlProvider>
        <MemoryRouter initialEntries={['/team?action=edit']}>
          <Routes>
            <Route path='/team' element={<TeamsPage />} />
          </Routes>
        </MemoryRouter>
      </AppIntlProvider>,
    );
    expect(await screen.findByText('Basic Information')).toBeInTheDocument();
    viewFallback.unmount();

    mocks.getUserRoles.mockResolvedValueOnce({
      success: true,
      data: [{ team_id: 'team-1', role: 'admin' }],
    });
    const viewAdmin = render(
      <AppIntlProvider>
        <MemoryRouter initialEntries={['/team?action=edit']}>
          <Routes>
            <Route path='/team' element={<TeamsPage />} />
          </Routes>
        </MemoryRouter>
      </AppIntlProvider>,
    );
    await user.click(await screen.findByRole('tab', { name: /Team Members/i }));
    expect(await screen.findByText('owner@example.com')).toBeInTheDocument();
    viewAdmin.unmount();

    mocks.getUserRoles.mockResolvedValueOnce({ success: true, data: [] });
    const viewEditNoTeam = render(
      <AppIntlProvider>
        <MemoryRouter initialEntries={['/team?action=edit']}>
          <Routes>
            <Route path='/team' element={<TeamsPage />} />
          </Routes>
        </MemoryRouter>
      </AppIntlProvider>,
    );
    expect(await screen.findByText('Basic Information')).toBeInTheDocument();
    viewEditNoTeam.unmount();
  });

  it('covers ManageSystemPage access denied, homepage teams tab, and system member actions', async () => {
    const user = userEvent.setup();

    // Unauthorized -> AccessDeniedPage
    mocks.getSystemUserRoleApi.mockResolvedValueOnce(null);
    const denied = render(
      <AppIntlProvider>
        <MemoryRouter>
          <ManageSystemPage />
        </MemoryRouter>
      </AppIntlProvider>,
    );
    expect(await screen.findByText('403')).toBeInTheDocument();
    denied.unmount();

    // Authorized owner
    mocks.getSystemMembersApi.mockResolvedValue({
      success: true,
      total: 15,
      data: [
        {
          team_id: '00000000-0000-0000-0000-000000000000',
          user_id: 's-owner',
          email: 'sys-owner@example.com',
          display_name: 'SysOwner',
          role: 'owner',
        },
        {
          team_id: '00000000-0000-0000-0000-000000000000',
          user_id: 's-admin',
          email: 'sys-admin@example.com',
          display_name: 'SysAdmin',
          role: 'admin',
        },
        {
          team_id: '00000000-0000-0000-0000-000000000000',
          user_id: 's-member',
          email: 'sys-member@example.com',
          display_name: 'SysMember',
          role: 'member',
        },
      ],
    });
    render(
      <AppIntlProvider>
        <MemoryRouter>
          <ManageSystemPage />
        </MemoryRouter>
      </AppIntlProvider>,
    );
    expect(await screen.findByText('Alpha Team')).toBeInTheDocument();

    // Switch to Member Management tab
    await user.click(screen.getByRole('tab', { name: /Member Management/i }));
    expect(await screen.findByText('sys-owner@example.com')).toBeInTheDocument();
    expect(screen.getByText('sys-admin@example.com')).toBeInTheDocument();
    expect(screen.getByText('sys-member@example.com')).toBeInTheDocument();

    // Paginate members
    await user.click(screen.getByLabelText('Next page'));
    await waitFor(() =>
      expect(mocks.getSystemMembersApi).toHaveBeenCalledWith({ current: 2, pageSize: 10 }, {}),
    );

    // Promote member -> error then success; demote admin; delete member (error + success); add member
    mocks.updateRoleApi.mockResolvedValueOnce({ error: 'err' });
    await user.click(screen.getAllByLabelText(/Set as Admin/i)[2]);
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('Action failed!'));

    mocks.updateRoleApi.mockResolvedValueOnce({ error: null });
    await user.click(screen.getAllByLabelText(/Set as Member/i)[1]);
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalledWith('Action success!'));

    mocks.delRoleApi.mockResolvedValueOnce({ error: 'err' });
    await user.click(screen.getAllByLabelText(/Remove Member/i)[2]);
    await user.click(screen.getByRole('button', { name: /^Confirm$/i }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('Action failed!'));

    mocks.delRoleApi.mockResolvedValueOnce({ error: null });
    await user.click(screen.getAllByLabelText(/Remove Member/i)[2]);
    await user.click(screen.getByRole('button', { name: /^Confirm$/i }));
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalledWith('Action success!'));

    await user.click(screen.getByRole('button', { name: /Add Member/i }));
    fireEvent.change(screen.getByLabelText(/Email/i), { target: { value: 'sys2@example.com' } });
    await user.click(screen.getByRole('button', { name: /^Confirm$/i }));
    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Member added successfully!'),
    );
    await user.click(screen.getByLabelText(/Refresh/i));
  });
});
