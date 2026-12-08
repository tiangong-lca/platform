import { WorkspaceUiModeSwitch } from '@/components/EntityWorkspace/WorkspaceUiModeSwitch';
import {
  getWorkspaceUiMode,
  resetWorkspaceUiModeForTests,
  setWorkspaceUiMode,
  WORKSPACE_UI_MODE_STORAGE_KEY,
} from '@/services/workspace/workspacePreference';
import { getWorkspaceSnapshot, workspaceActions } from '@/services/workspace/workspaceStore';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App, ConfigProvider } from 'antd';

const mockMessages = jest.requireActual('@/locales/en-US/component').default;
const getComputedStyle = window.getComputedStyle;

jest.mock('umi', () => ({
  useIntl: () => ({
    formatMessage: ({ defaultMessage, id }: any, values: Record<string, unknown> = {}) =>
      (mockMessages[id] ?? defaultMessage ?? id).replace(/\{(\w+)\}/g, (_: string, key: string) =>
        String(values[key] ?? `{${key}}`),
      ),
  }),
}));

function renderSwitch(variant?: 'header' | 'workspace') {
  return render(
    <ConfigProvider theme={{ token: { motion: false } }}>
      <App>
        <WorkspaceUiModeSwitch variant={variant} />
      </App>
    </ConfigProvider>,
  );
}

describe('WorkspaceUiModeSwitch', () => {
  beforeEach(() => {
    // JSDOM has no pseudo-element layout; keep real element styles for modal scrollbar probes.
    jest
      .spyOn(window, 'getComputedStyle')
      .mockImplementation((element) => getComputedStyle.call(window, element));
    window.localStorage.clear();
    workspaceActions.resetWorkspace();
    resetWorkspaceUiModeForTests();
  });

  afterEach(() => {
    cleanup();
    workspaceActions.resetWorkspace();
    window.localStorage.clear();
    resetWorkspaceUiModeForTests();
    jest.restoreAllMocks();
  });

  it('switches immediately from classic to workspace and persists preference', async () => {
    renderSwitch();

    const trigger = screen.getByRole('button', {
      name: 'Switch to the new multi-tab Entity Workspace',
    });
    expect(trigger).toHaveTextContent('New UI');

    await act(async () => {
      fireEvent.click(trigger);
    });

    expect(getWorkspaceUiMode()).toBe('workspace');
    expect(window.localStorage.getItem(WORKSPACE_UI_MODE_STORAGE_KEY)).toBe('workspace');
    expect(
      screen.getByRole('button', { name: 'Switch back to the classic drawer interface' }),
    ).toHaveTextContent('Classic UI');
  });

  it('switches cleanly back to classic without prompt when no tabs are dirty while preserving formMode', async () => {
    act(() => {
      setWorkspaceUiMode('workspace');
      workspaceActions.setFormMode('pro');
      workspaceActions.openEntity({
        type: 'process',
        id: 'proc-clean',
        version: '01.00.000',
        lang: 'en-US',
        mode: 'edit',
        title: 'Clean process',
      });
      workspaceActions.minimizeWorkspace();
    });

    renderSwitch('header');

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Switch back to the classic drawer interface' }),
      );
    });

    expect(getWorkspaceUiMode()).toBe('classic');
    expect(getWorkspaceSnapshot().tabs).toHaveLength(0);
    expect(getWorkspaceSnapshot().formMode).toBe('pro');
  });

  it('guards dirty drafts on switch to classic with stay, discard, and save-all options', async () => {
    const setupDirty = (saveResult: boolean) => {
      const save = jest.fn().mockResolvedValue(saveResult);
      act(() => {
        setWorkspaceUiMode('workspace');
        const key = workspaceActions.openEntity({
          type: 'process',
          id: 'proc-dirty',
          version: '01.00.000',
          lang: 'en-US',
          mode: 'edit',
          title: 'Dirty process',
        });
        workspaceActions.registerController(key, { save });
        workspaceActions.updateTabMeta(key, { dirty: true });
        workspaceActions.minimizeWorkspace();
      });
      return save;
    };

    setupDirty(true);
    renderSwitch('workspace');

    const workspaceButton = screen.getByRole('button', {
      name: 'Switch back to the classic drawer interface',
    });

    // 1. Stay in new UI
    fireEvent.click(workspaceButton);
    await waitFor(() =>
      expect(screen.getByRole('dialog', { name: 'Switch back to Classic UI?' })).toBeVisible(),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Stay in new UI' }));
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Switch back to Classic UI?' }),
      ).not.toBeInTheDocument(),
    );
    expect(getWorkspaceUiMode()).toBe('workspace');
    expect(getWorkspaceSnapshot().tabs).toHaveLength(1);

    // 2. Discard and switch
    fireEvent.click(workspaceButton);
    fireEvent.click(await screen.findByRole('button', { name: 'Discard and switch' }));
    await waitFor(() => expect(getWorkspaceUiMode()).toBe('classic'));
    expect(getWorkspaceSnapshot().tabs).toHaveLength(0);

    // 3. Save all and switch (failed save keeps user in new UI)
    cleanup();
    const failedSave = setupDirty(false);
    renderSwitch('workspace');
    fireEvent.click(
      screen.getByRole('button', { name: 'Switch back to the classic drawer interface' }),
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Save all and switch' }));
    await waitFor(() => expect(failedSave).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(getWorkspaceUiMode()).toBe('workspace'));
    expect(getWorkspaceSnapshot().tabs[0].dirty).toBe(true);

    // Close dialog cleanly before testing successful save-all
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Stay in new UI' })).not.toBeDisabled(),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Stay in new UI' }));
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Switch back to Classic UI?' }),
      ).not.toBeInTheDocument(),
    );

    // 4. Save all and switch (successful save transitions to classic)
    cleanup();
    const okSave = setupDirty(true);
    renderSwitch('workspace');
    fireEvent.click(
      screen.getByRole('button', { name: 'Switch back to the classic drawer interface' }),
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Save all and switch' }));
    await waitFor(() => expect(okSave).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(getWorkspaceUiMode()).toBe('classic'));
    expect(getWorkspaceSnapshot().tabs).toHaveLength(0);
  });
});
