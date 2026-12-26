import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router';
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

import { AppIntlProvider, useAppLocale } from '@/app/providers/AppIntlProvider';
import { ManageSystemPage } from '@/features/manage-system/ManageSystemPage';
import { AllTeamsPanel } from '@/features/teams/AllTeamsPanel';
import {
  AddMemberDialog,
  EMPTY_LOGO_SLOT,
  hasRequiredTeamText,
  SelectTeamsSheet,
  TeamEditSheet,
  TeamLogoField,
  TeamViewSheet,
  uploadTeamLogoFile,
} from '@/features/teams/TeamDialogs';
import { TeamsPage } from '@/features/teams/TeamsPage';

function TeamDraftHarness() {
  const { setLocale } = useAppLocale();
  const navigate = useNavigate();
  return (
    <>
      <button type='button' onClick={() => setLocale('zh-CN')}>
        Chinese UI
      </button>
      <button type='button' onClick={() => setLocale('en-US')}>
        English UI
      </button>
      <button type='button' onClick={() => navigate('/team?action=create')}>
        New team mode
      </button>
      <TeamsPage />
    </>
  );
}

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

function expectTeamSheet(title: string, footerActions: string[] = []) {
  const sheet = screen.getByRole('dialog', { name: title });
  expect(sheet).toHaveClass('gap-0', 'p-0', 'max-w-full');
  expect(sheet).toHaveAccessibleDescription(title);
  const header = sheet.querySelector('[data-slot="sheet-header"]')!;
  expect(header).toHaveClass('shrink-0', 'flex-row', 'border-b');
  expect(header.querySelector('[data-slot="sheet-description"]')).toHaveClass('sr-only');
  const close = within(sheet).getByRole('button', { name: 'Close' });
  expect(header).toContainElement(close);
  expect(close).toHaveAttribute('data-variant', 'ghost');
  const body = header.nextElementSibling!;
  expect(body).toHaveClass('min-h-0', 'flex-1', 'overflow-y-auto');
  for (const action of footerActions) {
    const footer = body.nextElementSibling;
    expect(footer).toHaveClass('shrink-0', 'border-t');
    expect(footer).toContainElement(within(sheet).getByRole('button', { name: action }));
  }
  return close;
}

describe('Phase 6A Teams, AllTeamsPanel, TeamDialogs & ManageSystemPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.lastDragEnd = null;
    mocks.getAllTableTeams.mockResolvedValue({ data: sampleTeams, success: true, total: 12 });
    mocks.getTeamsByKeyword.mockResolvedValue({ data: [sampleTeams[0]], success: true, total: 1 });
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

  it.each(['view', 'edit'])(
    'hides the previous team on the first %s render after a switch',
    async (mode) => {
      const onOpenChange = vi.fn();
      const sheet = (teamId: string | null) => (
        <AppIntlProvider>
          {mode === 'view' ? (
            <TeamViewSheet teamId={teamId} open={Boolean(teamId)} onOpenChange={onOpenChange} />
          ) : (
            <TeamEditSheet
              teamId={teamId}
              open={Boolean(teamId)}
              onOpenChange={onOpenChange}
              onSaved={vi.fn()}
            />
          )}
        </AppIntlProvider>
      );
      const view = render(sheet('team-1'));
      const findTeam = (name: string) =>
        mode === 'view' ? screen.findByText(name) : screen.findByDisplayValue(name);
      await findTeam('Alpha Team');
      const close =
        mode === 'view'
          ? expectTeamSheet('View Team')
          : expectTeamSheet('Edit Team', ['Cancel', 'Save']);
      let loadingAtRequest = false;
      mocks.getTeamMessageApi.mockImplementationOnce(async () => {
        loadingAtRequest = Boolean(document.querySelector('[data-slot="skeleton"]'));
        return { data: [sampleTeams[1]] };
      });
      view.rerender(sheet('team-dragging'));
      expect(loadingAtRequest).toBe(true);
      expect(screen.queryByText('Alpha Team')).not.toBeInTheDocument();
      expect(screen.queryByDisplayValue('Alpha Team')).not.toBeInTheDocument();
      await findTeam('Beta Team');
      fireEvent.click(close);
      expect(onOpenChange).toHaveBeenCalledWith(false);
      view.rerender(sheet(null));
      view.rerender(sheet('team-dragging'));
      expect(document.querySelector('[data-slot="skeleton"]')).toBeInTheDocument();
      await findTeam('Alpha Team');
    },
  );

  it('clears the previous edit fields and logos if the next team is unavailable', async () => {
    const sheet = (teamId: string) => (
      <AppIntlProvider>
        <TeamEditSheet teamId={teamId} open onOpenChange={vi.fn()} onSaved={vi.fn()} />
      </AppIntlProvider>
    );
    const view = render(sheet('team-1'));
    await screen.findByDisplayValue('Alpha Team');
    mocks.getTeamMessageApi.mockResolvedValueOnce({ data: [] });
    view.rerender(sheet('unavailable'));
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
    expect(screen.queryByDisplayValue('Alpha Team')).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue('Alpha desc')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Delete/ })).not.toBeInTheDocument();
  });

  it('loads team selection on reopen and ignores a late refresh after closing', async () => {
    const sheet = (open: boolean) => (
      <AppIntlProvider>
        <SelectTeamsSheet open={open} onOpenChange={vi.fn()} onAdded={vi.fn()} />
      </AppIntlProvider>
    );
    const view = render(sheet(false));
    view.rerender(sheet(true));
    expectTeamSheet('Select Team', ['Cancel', 'Add selected teams']);
    expect(document.querySelector('[data-slot="table-frame"]')).toHaveAttribute(
      'aria-busy',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Add selected teams' })).toBeDisabled();
    await screen.findByText('Beta Team');
    let finish!: (result: unknown) => void;
    let loadingAtRefresh = false;
    mocks.getUnrankedTeams.mockImplementationOnce(() => {
      loadingAtRefresh =
        document.querySelector('[data-slot="table-frame"]')?.getAttribute('aria-busy') === 'true';
      return new Promise((resolve) => {
        finish = resolve;
      });
    });
    fireEvent.click(screen.getByLabelText(/Refresh/i));
    expect(loadingAtRefresh).toBe(true);
    view.rerender(sheet(false));
    view.rerender(sheet(true));
    expect(screen.queryByText('Beta Team')).not.toBeInTheDocument();
    await screen.findByText('Beta Team');
    await act(async () => finish({ data: [sampleTeams[0]], total: 1 }));
    expect(screen.queryByText('Alpha Team')).not.toBeInTheDocument();
    expect(screen.getByText('Beta Team')).toBeInTheDocument();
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
      expect(mocks.getTeamsByKeyword).toHaveBeenCalledWith('Alpha', 'manageSystem', {
        current: 1,
        pageSize: 10,
      }),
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

    await waitFor(() =>
      expect(document.querySelector('[data-slot="all-teams"]')).toHaveAttribute(
        'aria-busy',
        'false',
      ),
    );
    act(() => {
      mocks.lastDragEnd?.({ active: { id: 'team-1' }, over: { id: 'team-dragging' } });
    });
    mocks.updateSort.mockResolvedValueOnce({ data: [], error: null });
    await user.click(screen.getByRole('button', { name: /Save Ranks/i }));
    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Team order updated successfully.'),
    );

    // View & Edit & Remove actions
    await user.click(screen.getAllByLabelText(/^View$/i)[0]);
    expect(await screen.findByRole('dialog', { name: 'View Team' })).toBeInTheDocument();
    await user.keyboard('{Escape}');

    await user.click(screen.getAllByLabelText(/^Edit$/i)[0]);
    expect(await screen.findByRole('dialog', { name: 'Edit Team' })).toBeInTheDocument();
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
  it('keeps title, description, visibility and an uploaded logo across UI locale changes', async () => {
    const user = userEvent.setup();
    mocks.getTeamMessageApi.mockResolvedValue({
      data: [{ ...sampleTeams[0], rank: -1 }],
      error: null,
    });
    render(
      <AppIntlProvider initialLocale='en-US'>
        <MemoryRouter initialEntries={['/team?action=edit']}>
          <TeamDraftHarness />
        </MemoryRouter>
      </AppIntlProvider>,
    );
    await screen.findByDisplayValue('Alpha Team');
    await waitFor(() => expect(screen.getAllByRole('button', { name: /Delete/ })).toHaveLength(2));
    fireEvent.change(document.getElementById('team-info-title-0')!, {
      target: { value: 'Unsaved team title' },
    });
    fireEvent.change(document.getElementById('team-info-desc-0')!, {
      target: { value: 'Unsaved description' },
    });
    await user.click(screen.getByLabelText('Public team information'));
    await user.click(screen.getByLabelText('Apply to display on the homepage'));
    const logo = new File(['new-logo'], 'draft.png', { type: 'image/png' });
    fireEvent.change(document.querySelector('input[type=file]')!, { target: { files: [logo] } });
    await waitFor(() =>
      expect(document.querySelector('img[src="data:image/png;base64,abc"]')).not.toBeNull(),
    );
    await user.click(screen.getByRole('button', { name: 'Chinese UI' }));
    await user.click(screen.getByRole('button', { name: 'English UI' }));
    await waitFor(() => expect(screen.getByDisplayValue('Unsaved team title')).toBeInTheDocument());
    expect(screen.getByDisplayValue('Unsaved description')).toBeInTheDocument();
    expect(screen.getByLabelText('Public team information')).not.toBeChecked();
    expect(screen.getByLabelText('Apply to display on the homepage')).toBeChecked();
    expect(document.querySelector('img[src="data:image/png;base64,abc"]')).not.toBeNull();
    expect(mocks.getTeamMessageApi).toHaveBeenCalledOnce();
    await user.click(screen.getByRole('button', { name: /^Submit$/ }));
    await waitFor(() =>
      expect(mocks.editTeamMessage).toHaveBeenCalledWith(
        'team-1',
        expect.objectContaining({
          title: [{ '@xml:lang': 'en', '#text': 'Unsaved team title' }],
          description: [{ '@xml:lang': 'en', '#text': 'Unsaved description' }],
          lightLogo: expect.stringContaining('logo/new.png'),
        }),
        0,
        false,
      ),
    );
    expect(mocks.uploadLogoApi.mock.calls.some((args: unknown[]) => args.includes(logo))).toBe(
      true,
    );
  });

  it('discards previous-team thumbnails when creating and then entering the newly created team', async () => {
    const user = userEvent.setup();
    let oldThumbs!: (value: unknown) => void;
    mocks.getThumbFileUrls.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          oldThumbs = resolve;
        }),
    );
    mocks.getUserRoles
      .mockResolvedValueOnce({ success: true, data: [{ team_id: 'team-1', role: 'owner' }] })
      .mockResolvedValueOnce({ success: true, data: [{ team_id: 'team-2', role: 'owner' }] });
    mocks.getTeamMessageApi
      .mockResolvedValueOnce({ data: [{ ...sampleTeams[0], rank: -1 }], error: null })
      .mockResolvedValueOnce({
        data: [
          {
            id: 'team-2',
            rank: -1,
            is_public: false,
            json: {
              title: [{ '@xml:lang': 'en', '#text': 'Created team server value' }],
              description: [],
            },
          },
        ],
        error: null,
      });
    render(
      <AppIntlProvider initialLocale='en-US'>
        <MemoryRouter initialEntries={['/team?action=edit']}>
          <TeamDraftHarness />
        </MemoryRouter>
      </AppIntlProvider>,
    );
    await waitFor(() => expect(mocks.getThumbFileUrls).toHaveBeenCalledTimes(2));
    await user.click(screen.getByRole('button', { name: 'New team mode' }));
    await screen.findByText('Basic Information');
    expect(document.getElementById('team-info-title-0')).toHaveValue('');
    await act(async () => {
      oldThumbs([{ status: 'done', thumbUrl: 'blob:obsolete-team' }]);
    });
    expect(document.getElementById('team-info-title-0')).toHaveValue('');
    expect(document.querySelector('img')).toBeNull();
    fireEvent.change(document.getElementById('team-info-title-0')!, {
      target: { value: 'New team' },
    });
    fireEvent.change(document.getElementById('team-info-desc-0')!, {
      target: { value: 'New team description' },
    });
    await user.click(screen.getByRole('button', { name: /^Submit$/ }));
    await screen.findByDisplayValue('Created team server value');
    expect(mocks.getTeamMessageApi).toHaveBeenLastCalledWith('team-2');
    expect(document.querySelector('img')).toBeNull();
  });

  it('keeps the latest selected logo and ignores file-reader completions after removal or unmount', async () => {
    const user = userEvent.setup();
    let finishFirst!: (value: string) => void;
    const changed = vi.fn();
    mocks.getBase64.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishFirst = resolve;
        }),
    );
    const props = {
      label: 'Logo',
      value: { storedPath: 'old.png', file: null, previewUrl: 'old.png' },
      onChange: changed,
    };
    const view = render(
      <AppIntlProvider>
        <TeamLogoField {...props} />
      </AppIntlProvider>,
    );
    const input = document.querySelector('input[type=file]')!;
    fireEvent.change(input, {
      target: { files: [new File(['a'], 'one.png', { type: 'image/png' })] },
    });
    fireEvent.change(input, {
      target: { files: [new File(['b'], 'two.png', { type: 'image/png' })] },
    });
    await waitFor(() => expect(changed).toHaveBeenCalledOnce());
    await act(async () => {
      finishFirst('data:obsolete');
    });
    expect(changed).toHaveBeenCalledOnce();
    mocks.getBase64.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishFirst = resolve;
        }),
    );
    fireEvent.change(input, {
      target: { files: [new File(['c'], 'three.png', { type: 'image/png' })] },
    });
    await user.click(screen.getByRole('button', { name: /Delete/ }));
    await act(async () => {
      finishFirst('data:removed');
    });
    expect(changed).toHaveBeenLastCalledWith(EMPTY_LOGO_SLOT);
    mocks.getBase64.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishFirst = resolve;
        }),
    );
    fireEvent.change(input, {
      target: { files: [new File(['d'], 'four.png', { type: 'image/png' })] },
    });
    const beforeUnmount = changed.mock.calls.length;
    view.unmount();
    await act(async () => {
      finishFirst('data:unmounted');
    });
    expect(changed).toHaveBeenCalledTimes(beforeUnmount);
  });
  it.each(['success', 'failure'] as const)(
    'ignores an obsolete team detail %s after entering create mode',
    async (outcome) => {
      const user = userEvent.setup();
      let finish!: (value: unknown) => void;
      let fail!: (error: unknown) => void;
      mocks.getTeamMessageApi.mockImplementationOnce(
        () =>
          new Promise((resolve, reject) => {
            finish = resolve;
            fail = reject;
          }),
      );
      render(
        <AppIntlProvider initialLocale='en-US'>
          <MemoryRouter initialEntries={['/team?action=edit']}>
            <TeamDraftHarness />
          </MemoryRouter>
        </AppIntlProvider>,
      );
      await waitFor(() => expect(mocks.getTeamMessageApi).toHaveBeenCalledOnce());
      await user.click(screen.getByRole('button', { name: 'New team mode' }));
      await screen.findByText('Basic Information');
      await act(async () => {
        if (outcome === 'success') finish({ data: [sampleTeams[0]], error: null });
        else fail(new Error('obsolete'));
      });
      expect(document.getElementById('team-info-title-0')).toHaveValue('');
      expect(document.querySelector('img')).toBeNull();
      expect(mocks.toastError).not.toHaveBeenCalled();
    },
  );
  it.each(['joinTeam', 'manageSystem'] as const)(
    'reads real keyword pages beyond 100 for %s',
    async (tableType) => {
      const user = userEvent.setup();
      const teams = Array.from({ length: 123 }, (_, index) => ({
        ...sampleTeams[0],
        id: 'paged-' + (index + 1),
        rank: (index + 1) * 20,
        json: { title: [{ '@xml:lang': 'en', '#text': 'Paged team ' + (index + 1) }] },
      }));
      mocks.getTeamsByKeyword.mockImplementation(
        (_word: string, _type: string, params = { current: 1, pageSize: 100 }) =>
          Promise.resolve({
            success: true,
            total: teams.length,
            data: teams.slice(
              (params.current - 1) * params.pageSize,
              params.current * params.pageSize,
            ),
          }),
      );
      render(
        <AppIntlProvider>
          <AllTeamsPanel
            tableType={tableType}
            systemUserRole={tableType === 'manageSystem' ? 'owner' : undefined}
          />
        </AppIntlProvider>,
      );
      await screen.findByText('Alpha Team');
      fireEvent.change(screen.getByRole('textbox'), { target: { value: 'paged' } });
      fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' });
      await screen.findByText('Paged team 1');
      const ids = () =>
        [...document.querySelectorAll('tbody tr[data-team-id]')].map((row) =>
          row.getAttribute('data-team-id'),
        );
      const first = ids();
      expect(first).toHaveLength(10);
      await user.click(screen.getByRole('button', { name: 'Next page' }));
      await screen.findByText('Paged team 11');
      expect(ids()).toHaveLength(10);
      expect(ids().some((id) => first.includes(id))).toBe(false);
      for (let page = 3; page <= 12; page += 1) {
        await user.click(screen.getByRole('button', { name: 'Next page' }));
        await screen.findByText('Paged team ' + ((page - 1) * 10 + 1));
      }
      expect(mocks.getTeamsByKeyword).toHaveBeenLastCalledWith('paged', tableType, {
        current: 12,
        pageSize: 10,
      });
      expect(ids()[0]).toBe('paged-111');
      expect(document.querySelector('[data-slot="list-pagination"]')).toHaveTextContent(
        '123 · 12 / 13',
      );
    },
  );

  it.each(['success', 'failure'] as const)(
    'keeps a replacement query busy and ignores the old query %s',
    async (outcome) => {
      const user = userEvent.setup();
      let old!: (value: unknown) => void;
      let rejectOld!: (error: unknown) => void;
      let latest!: (value: unknown) => void;
      mocks.getTeamsByKeyword
        .mockImplementationOnce(
          () =>
            new Promise((resolve, reject) => {
              old = resolve;
              rejectOld = reject;
            }),
        )
        .mockImplementationOnce(
          () =>
            new Promise((resolve) => {
              latest = resolve;
            }),
        );
      render(
        <AppIntlProvider>
          <AllTeamsPanel tableType='manageSystem' systemUserRole='owner' />
        </AppIntlProvider>,
      );
      await screen.findByText('Alpha Team');
      const search = screen.getByRole('textbox');
      fireEvent.change(search, { target: { value: 'old' } });
      await user.click(screen.getByRole('button', { name: /^Search$/ }));
      fireEvent.change(search, { target: { value: 'latest' } });
      await user.click(screen.getByRole('button', { name: /^Search$/ }));
      await act(async () => {
        if (outcome === 'success') old({ data: sampleTeams, total: 12, success: true });
        else rejectOld(new Error('obsolete'));
      });
      expect(document.querySelector('[data-slot="all-teams"]')).toHaveAttribute(
        'aria-busy',
        'true',
      );
      expect(screen.queryByText('Alpha Team')).not.toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      await act(async () => {
        latest({
          data: [
            { ...sampleTeams[0], json: { title: [{ '@xml:lang': 'en', '#text': 'Latest only' }] } },
          ],
          total: 1,
          success: true,
        });
      });
      expect(screen.getByText('Latest only')).toBeInTheDocument();
      expect(document.querySelector('[data-slot="all-teams"]')).toHaveAttribute(
        'aria-busy',
        'false',
      );
    },
  );

  it('reports current list failures, retries, and returns to an existing page after the last page disappears', async () => {
    const user = userEvent.setup();
    mocks.getAllTableTeams
      .mockResolvedValueOnce({ data: [], total: 0, success: false })
      .mockResolvedValueOnce({ data: sampleTeams, total: 12, success: true })
      .mockResolvedValueOnce({ data: [], total: 0, success: true })
      .mockResolvedValueOnce({ data: sampleTeams, total: 2, success: true });
    render(
      <AppIntlProvider>
        <AllTeamsPanel tableType='manageSystem' systemUserRole='owner' />
      </AppIntlProvider>,
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(/Request failed/);
    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    await screen.findByText('Alpha Team');
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    await waitFor(() => expect(mocks.getAllTableTeams).toHaveBeenCalledTimes(4));
    await waitFor(() =>
      expect(document.querySelector('[data-slot="all-teams"]')).toHaveAttribute(
        'aria-busy',
        'false',
      ),
    );
    expect(document.querySelector('[data-slot="list-pagination"]')).toHaveTextContent('2 · 1 / 1');
  });

  it('permutes original filtered rank slots and prevents duplicate saves', async () => {
    const user = userEvent.setup();
    const teams = Array.from({ length: 13 }, (_, index) => ({
      ...sampleTeams[0],
      id: 'rank-' + (index + 1),
      rank: (index + 1) * 20,
      json: { title: [{ '@xml:lang': 'en', '#text': 'Rank team ' + (index + 1) }] },
    }));
    mocks.getTeamsByKeyword.mockImplementation(
      (_word: string, _type: string, params: { current: number; pageSize: number }) =>
        Promise.resolve({
          success: true,
          total: teams.length,
          data: teams.slice(
            (params.current - 1) * params.pageSize,
            params.current * params.pageSize,
          ),
        }),
    );
    let saved!: (value: unknown) => void;
    mocks.updateSort.mockImplementationOnce(() => {
      fireEvent.click(screen.getByRole('button', { name: /Save Ranks/ }));
      return new Promise((resolve) => {
        saved = resolve;
      });
    });
    render(
      <AppIntlProvider>
        <AllTeamsPanel tableType='manageSystem' systemUserRole='member' />
      </AppIntlProvider>,
    );
    await screen.findByText('Alpha Team');
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'rank' } });
    await user.click(screen.getByRole('button', { name: /^Search$/ }));
    await screen.findByText('Rank team 1');
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    await screen.findByText('Rank team 11');
    act(() => {
      mocks.lastDragEnd?.({ active: { id: 'rank-11' }, over: { id: 'rank-12' } });
    });
    await user.click(screen.getByRole('button', { name: /Save Ranks/ }));
    expect(mocks.updateSort).toHaveBeenCalledWith(
      [
        { id: 'rank-12', rank: 220 },
        { id: 'rank-11', rank: 240 },
      ],
      expect.any(Function),
    );
    expect(screen.getByRole('button', { name: /Save Ranks/ })).toBeDisabled();
    expect(screen.getByRole('textbox')).toBeDisabled();
    await act(async () => {
      saved({ data: [], error: null });
    });
    await waitFor(() =>
      expect(document.querySelector('[data-slot="all-teams"]')).toHaveAttribute(
        'aria-busy',
        'false',
      ),
    );
    expect(mocks.updateSort).toHaveBeenCalledOnce();
  });

  it('explains unsafe filtered duplicate ranks to keyboard users and does not write them', async () => {
    const user = userEvent.setup();
    mocks.getTeamsByKeyword.mockResolvedValue({
      success: true,
      total: 2,
      data: sampleTeams.map((team) => ({ ...team, rank: 1 })),
    });
    render(
      <AppIntlProvider>
        <AllTeamsPanel tableType='manageSystem' systemUserRole='owner' />
      </AppIntlProvider>,
    );
    await screen.findByText('Alpha Team');
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'duplicate' } });
    await user.click(screen.getByRole('button', { name: /^Search$/ }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/cannot be reordered safely/);
    const handles = [...document.querySelectorAll('button[data-slot="team-rank-handle"]')];
    expect(handles).toHaveLength(2);
    for (const handle of handles) {
      expect(handle).toBeDisabled();
      expect(handle).toHaveAttribute('aria-describedby', alert.id);
    }
    act(() => {
      mocks.lastDragEnd?.({ active: { id: 'team-1' }, over: { id: 'team-dragging' } });
    });
    expect(mocks.updateSort).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /Save Ranks/ })).not.toBeInTheDocument();
  });

  it.each(['success', 'failure'] as const)(
    'does not refresh a new scope after an obsolete rank save %s',
    async (outcome) => {
      const user = userEvent.setup();
      let finish!: (value: unknown) => void;
      let fail!: (error: unknown) => void;
      mocks.updateSort.mockImplementationOnce(
        () =>
          new Promise((resolve, reject) => {
            finish = resolve;
            fail = reject;
          }),
      );
      const view = render(
        <AppIntlProvider>
          <AllTeamsPanel tableType='manageSystem' systemUserRole='owner' />
        </AppIntlProvider>,
      );
      await screen.findByText('Alpha Team');
      act(() => {
        mocks.lastDragEnd?.({ active: { id: 'team-1' }, over: { id: 'team-dragging' } });
      });
      await user.click(screen.getByRole('button', { name: /Save Ranks/ }));
      const guard = mocks.updateSort.mock.calls[0][1] as () => boolean;
      expect(guard()).toBe(true);
      view.rerender(
        <AppIntlProvider>
          <AllTeamsPanel tableType='joinTeam' />
        </AppIntlProvider>,
      );
      await waitFor(() =>
        expect(mocks.getAllTableTeams).toHaveBeenLastCalledWith(
          { current: 1, pageSize: 10 },
          'joinTeam',
        ),
      );
      expect(guard()).toBe(false);
      await act(async () => {
        if (outcome === 'success') finish({ data: [], error: null });
        else fail(new Error('obsolete'));
      });
      expect(mocks.getAllTableTeams).toHaveBeenCalledTimes(2);
      expect(mocks.toastSuccess).not.toHaveBeenCalled();
      expect(mocks.toastError).not.toHaveBeenCalled();
    },
  );
  it('recovers a current rank transport failure by reading the authoritative page again', async () => {
    const user = userEvent.setup();
    mocks.updateSort.mockRejectedValueOnce(new Error('transport rejected'));
    render(
      <AppIntlProvider>
        <AllTeamsPanel tableType='manageSystem' systemUserRole='owner' />
      </AppIntlProvider>,
    );
    await screen.findByText('Alpha Team');
    act(() => {
      mocks.lastDragEnd?.({ active: { id: 'team-1' }, over: { id: 'team-dragging' } });
    });
    await user.click(screen.getByRole('button', { name: /Save Ranks/ }));
    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to update the team order.'),
    );
    await waitFor(() => expect(mocks.getAllTableTeams).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(document.querySelector('[data-slot="all-teams"]')).toHaveAttribute(
        'aria-busy',
        'false',
      ),
    );
    expect(screen.queryByRole('button', { name: /Save Ranks/ })).not.toBeInTheDocument();
  });
});
