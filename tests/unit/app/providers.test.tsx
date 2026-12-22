import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  logout: vi.fn(),
  getSessionSystemRoles: vi.fn(),
  getSystemStatus: vi.fn(),
  bindTaskCenterOwner: vi.fn(),
  getTaskCenterIdentityGeneration: vi.fn(),
  subscribeToTaskCenterAuthChanges: vi.fn(),
  subscribeToPasswordRecovery: vi.fn(),
  reloadBrowserPage: vi.fn(),
}));

vi.mock('@/services/auth', () => ({
  getCurrentUser: (...args: unknown[]) => mocks.getCurrentUser(...args),
  logout: (...args: unknown[]) => mocks.logout(...args),
}));

vi.mock('@/services/roles/api', () => ({
  getSessionSystemRoles: (...args: unknown[]) => mocks.getSessionSystemRoles(...args),
}));

vi.mock('@/services/general/systemStatus', async () => {
  const actual = await vi.importActual<typeof import('@/services/general/systemStatus')>(
    '@/services/general/systemStatus',
  );
  return {
    ...actual,
    getSystemStatus: (...args: unknown[]) => mocks.getSystemStatus(...args),
  };
});

vi.mock('@/services/auth/taskCenters', () => ({
  bindTaskCenterOwner: (...args: unknown[]) => mocks.bindTaskCenterOwner(...args),
  getTaskCenterIdentityGeneration: () => mocks.getTaskCenterIdentityGeneration(),
  subscribeToTaskCenterAuthChanges: (cb: () => void) => mocks.subscribeToTaskCenterAuthChanges(cb),
}));

vi.mock('@/services/auth/recovery', () => ({
  subscribeToPasswordRecovery: (cb: () => void) => mocks.subscribeToPasswordRecovery(cb),
}));

vi.mock('@/utils/browserNavigation', () => ({
  reloadBrowserPage: (...args: unknown[]) => mocks.reloadBrowserPage(...args),
}));

import { AppIntlProvider, useAppLocale } from '@/app/providers/AppIntlProvider';
import {
  AuthSessionProvider,
  resolveAuthenticatedUser,
  useAuthSession,
} from '@/app/providers/AuthSessionProvider';
import { QueryProvider } from '@/app/providers/QueryProvider';
import { ThemeProvider, useOptionalThemeMode, useTheme } from '@/app/providers/ThemeProvider';
import { getRuntimeLocale } from '@/services/general/runtimeLocale';
import { NORMAL_SYSTEM_STATUS } from '@/services/general/systemStatus';

function OptionalThemeProbe() {
  const mode = useOptionalThemeMode();
  return <span data-testid='optional-theme-mode'>{mode}</span>;
}

function ThemeProbe() {
  const { isDarkMode, theme, setDarkMode, toggleDarkMode } = useTheme();
  return (
    <div>
      <span data-testid='theme-state'>{`${theme}:${isDarkMode}`}</span>
      <button type='button' onClick={toggleDarkMode}>
        toggle
      </button>
      <button type='button' onClick={() => setDarkMode(false)}>
        light
      </button>
    </div>
  );
}

function LocaleProbe() {
  const { locale, setLocale } = useAppLocale();
  return (
    <div>
      <span data-testid='locale-state'>{locale}</span>
      <button type='button' onClick={() => setLocale('zh-CN')}>
        zh
      </button>
      <button type='button' onClick={() => setLocale('invalid-xx')}>
        bad
      </button>
    </div>
  );
}

function AuthProbe() {
  const { currentUser, initialized, maintenanceActive, refreshUserInfo, signOut } =
    useAuthSession();
  return (
    <div>
      <span data-testid='auth-state'>
        {`${initialized}:${maintenanceActive}:${currentUser?.email ?? 'anon'}:${currentUser?.access ?? 'none'}`}
      </span>
      <button type='button' onClick={() => void refreshUserInfo()}>
        refresh
      </button>
      <button type='button' onClick={() => void signOut()}>
        signout
      </button>
    </div>
  );
}

describe('App Providers', () => {
  it('throws helpful errors when hooks are used outside their providers', () => {
    expect(() => render(<ThemeProbe />)).toThrow('useTheme must be used within ThemeProvider');
    expect(() => render(<LocaleProbe />)).toThrow(
      'useAppLocale must be used within AppIntlProvider',
    );
    expect(() => render(<AuthProbe />)).toThrow(
      'useAuthSession must be used within AuthSessionProvider',
    );
  });

  it('toggles and persists ThemeProvider state', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<OptionalThemeProbe />);
    expect(screen.getByTestId('optional-theme-mode')).toHaveTextContent('light');
    unmount();

    render(
      <ThemeProvider initialDarkMode={false}>
        <ThemeProbe />
        <OptionalThemeProbe />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('theme-state')).toHaveTextContent('light:false');
    expect(screen.getByTestId('optional-theme-mode')).toHaveTextContent('light');
    await user.click(screen.getByRole('button', { name: 'toggle' }));
    expect(screen.getByTestId('theme-state')).toHaveTextContent('dark:true');
    expect(screen.getByTestId('optional-theme-mode')).toHaveTextContent('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.dataset.theme).toBe('dark');
    await user.click(screen.getByRole('button', { name: 'light' }));
    expect(screen.getByTestId('theme-state')).toHaveTextContent('light:false');
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('updates AppIntlProvider locale in place and ignores unsupported locales', async () => {
    const user = userEvent.setup();
    render(
      <AppIntlProvider initialLocale='en-US'>
        <LocaleProbe />
      </AppIntlProvider>,
    );
    expect(screen.getByTestId('locale-state')).toHaveTextContent('en-US');
    await user.click(screen.getByRole('button', { name: 'zh' }));
    expect(screen.getByTestId('locale-state')).toHaveTextContent('zh-CN');
    expect(document.documentElement.lang).toBe('zh-CN');
    expect(getRuntimeLocale()).toBe('zh-CN');
    await user.click(screen.getByRole('button', { name: 'bad' }));
    expect(screen.getByTestId('locale-state')).toHaveTextContent('zh-CN');
  });

  it('resolves authenticated users, role errors, identity races, and maintenance mode', async () => {
    const user = userEvent.setup();
    let authCb: (() => void) | undefined;
    let recoveryCb: (() => void) | undefined;
    mocks.subscribeToTaskCenterAuthChanges.mockImplementation((cb: () => void) => {
      authCb = cb;
      return { unsubscribe: vi.fn() };
    });
    mocks.subscribeToPasswordRecovery.mockImplementation((cb: () => void) => {
      recoveryCb = cb;
      return { unsubscribe: vi.fn() };
    });
    mocks.getTaskCenterIdentityGeneration.mockReturnValue(1);
    mocks.bindTaskCenterOwner.mockReturnValue(true);
    mocks.getSystemStatus.mockResolvedValue(NORMAL_SYSTEM_STATUS);
    mocks.getCurrentUser.mockResolvedValue({ userid: 'u1', email: 'a@b.com', name: 'Alice' });
    mocks.getSessionSystemRoles.mockResolvedValue(['admin', 'review-member']);
    mocks.logout.mockResolvedValue(null);

    const onRecovery = vi.fn();
    render(
      <QueryProvider>
        <AuthSessionProvider onPasswordRecovery={onRecovery}>
          <AuthProbe />
        </AuthSessionProvider>
      </QueryProvider>,
    );

    await waitFor(() =>
      expect(screen.getByTestId('auth-state')).toHaveTextContent('true:false:a@b.com:admin'),
    );

    expect(await resolveAuthenticatedUser()).toMatchObject({
      access: 'admin',
      canManageSystem: true,
      canReview: true,
    });
    mocks.getSessionSystemRoles.mockResolvedValueOnce(['member']);
    expect(await resolveAuthenticatedUser()).toMatchObject({
      access: undefined,
      canManageSystem: true,
      canReview: false,
    });
    authCb?.();
    expect(mocks.reloadBrowserPage).toHaveBeenCalledTimes(1);
    recoveryCb?.();
    expect(onRecovery).toHaveBeenCalledTimes(1);

    mocks.getSessionSystemRoles.mockRejectedValueOnce(new Error('role err'));
    await user.click(screen.getByRole('button', { name: 'refresh' }));
    await waitFor(() =>
      expect(screen.getByTestId('auth-state')).toHaveTextContent('true:false:a@b.com:none'),
    );

    await user.click(screen.getByRole('button', { name: 'signout' }));
    await waitFor(() =>
      expect(screen.getByTestId('auth-state')).toHaveTextContent('true:false:anon:none'),
    );
  });

  it('keeps a login document anonymous even when a different session is stored', async () => {
    const previous = window.location.href;
    window.history.replaceState(null, '', '/#/user/login?redirect=%2Fwelcome');
    mocks.getSystemStatus.mockResolvedValue(NORMAL_SYSTEM_STATUS);
    try {
      render(
        <AuthSessionProvider>
          <AuthProbe />
        </AuthSessionProvider>,
      );
      await waitFor(() =>
        expect(screen.getByTestId('auth-state')).toHaveTextContent('true:false:anon:none'),
      );
      expect(mocks.getCurrentUser).not.toHaveBeenCalled();
      expect(mocks.bindTaskCenterOwner).toHaveBeenCalledWith(null);
    } finally {
      window.history.replaceState(null, '', previous);
    }
  });

  it('handles maintenance boot and resolveAuthenticatedUser edge cases', async () => {
    mocks.subscribeToTaskCenterAuthChanges.mockReturnValue(undefined);
    mocks.subscribeToPasswordRecovery.mockReturnValue(undefined);
    mocks.getSystemStatus.mockResolvedValue({ ...NORMAL_SYSTEM_STATUS, phase: 'maintenance' });

    const { unmount } = render(
      <AuthSessionProvider>
        <AuthProbe />
      </AuthSessionProvider>,
    );
    await waitFor(() =>
      expect(screen.getByTestId('auth-state')).toHaveTextContent('true:true:anon:none'),
    );
    unmount();

    // Unauthenticated user
    mocks.getTaskCenterIdentityGeneration.mockReturnValue(1);
    mocks.getCurrentUser.mockResolvedValueOnce(null);
    expect(await resolveAuthenticatedUser()).toBeNull();

    // Query throws on stable generation
    mocks.getCurrentUser.mockRejectedValueOnce(new Error('boom'));
    expect(await resolveAuthenticatedUser()).toBeNull();

    // Bind returns false and null role record falls back cleanly
    mocks.getCurrentUser.mockResolvedValueOnce({ userid: 'u2', email: 'b@b.com' });
    mocks.getSessionSystemRoles.mockResolvedValueOnce([]);
    mocks.bindTaskCenterOwner.mockReturnValueOnce(false);
    expect(await resolveAuthenticatedUser()).toBeNull();

    // Unmount while system status or user query is still pending
    let resolveStatus!: (val: typeof NORMAL_SYSTEM_STATUS) => void;
    mocks.getSystemStatus.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveStatus = resolve;
      }),
    );
    const pendingStatus = render(
      <AuthSessionProvider>
        <AuthProbe />
      </AuthSessionProvider>,
    );
    pendingStatus.unmount();
    resolveStatus(NORMAL_SYSTEM_STATUS);
    await Promise.resolve();

    let resolveUser!: (val: Auth.CurrentUser | null) => void;
    mocks.getSystemStatus.mockResolvedValueOnce(NORMAL_SYSTEM_STATUS);
    mocks.getCurrentUser.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveUser = resolve;
      }),
    );
    const pendingUser = render(
      <AuthSessionProvider>
        <AuthProbe />
      </AuthSessionProvider>,
    );
    await Promise.resolve();
    pendingUser.unmount();
    resolveUser(null);
    await Promise.resolve();

    // Identity generation changes across both attempts (after query, after role, on catch)
    let gen = 1;
    mocks.getTaskCenterIdentityGeneration.mockImplementation(() => gen);
    mocks.getCurrentUser.mockImplementation(async () => {
      gen += 1;
      return { userid: 'u3', email: 'c@b.com' };
    });
    expect(await resolveAuthenticatedUser()).toBeNull();

    gen = 1;
    mocks.getCurrentUser.mockResolvedValue({ userid: 'u3', email: 'c@b.com' });
    mocks.getSessionSystemRoles.mockImplementation(async () => {
      gen += 1;
      return ['owner'];
    });
    expect(await resolveAuthenticatedUser()).toBeNull();

    gen = 1;
    mocks.getCurrentUser.mockImplementation(async () => {
      gen += 1;
      throw new Error('race');
    });
    expect(await resolveAuthenticatedUser()).toBeNull();
  });
});
