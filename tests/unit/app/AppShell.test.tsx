import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, MemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import type { SystemStatus } from '@/services/general/systemStatus';

const shellMocks = vi.hoisted(() => ({
  reloadBrowserPage: vi.fn(),
  signOut: vi.fn(),
  lastOnPasswordRecovery: undefined as (() => void) | undefined,
  authState: {
    currentUser: {
      userid: 'u1',
      email: 'mgr@example.com',
      name: 'Manager',
      access: 'data_product_manager',
    } as Auth.CurrentUser | null,
    access: { canAdmin: false, canDataProductManager: true },
    systemStatus: {
      schemaVersion: 1,
      phase: 'normal',
      reason: null,
      targetVersion: null,
      estimatedEndAt: null,
      releaseId: null,
      updatedAt: null,
    } as SystemStatus,
    maintenanceActive: false,
    initialized: true,
    refreshUserInfo: vi.fn(),
    signOut: vi.fn(),
  },
  brandProfile: {
    id: 'tiangong' as 'tiangong' | 'atlas',
    displayName: 'TianGong LCA',
    localizedName: {
      'en-US': 'TianGong',
      'zh-CN': '天工',
      'de-DE': 'TianGong',
      'fr-FR': 'TianGong',
    },
    title: { 'en-US': 'TianGong LCA', 'zh-CN': '天工', 'de-DE': 'TianGong', 'fr-FR': 'TianGong' },
    slogan: { 'en-US': 'Open LCA', 'zh-CN': '开放LCA', 'de-DE': 'Offene LCA', 'fr-FR': 'ACV' },
    messages: {},
    theme: {
      light: { colorPrimary: '#5C246A', logo: '/logo.svg' },
      dark: { colorPrimary: '#9E3FFD', logo: '/logo_dark.svg' },
    },
    favicon: '/favicon.ico',
    links: {
      homepage: 'https://www.tiangong.earth',
      source: 'https://github.com/tiangong-lca/platform',
      terms: '/terms_of_use.html',
      privacy: '/privacy_notice.html',
    },
    presentation: undefined as any,
  },
}));

vi.mock('@/../config/brandProfile', () => ({
  get brandProfile() {
    return shellMocks.brandProfile;
  },
}));

vi.mock('@/utils/browserNavigation', () => ({
  reloadBrowserPage: (...args: unknown[]) => shellMocks.reloadBrowserPage(...args),
  replaceBrowserLocation: vi.fn(),
}));

vi.mock('@/app/providers/AuthSessionProvider', () => ({
  AuthSessionProvider: ({
    children,
    onPasswordRecovery,
  }: {
    children: React.ReactNode;
    onPasswordRecovery?: () => void;
  }) => {
    shellMocks.lastOnPasswordRecovery = onPasswordRecovery;
    return <>{children}</>;
  },
  useAuthSession: () => ({ ...shellMocks.authState, signOut: shellMocks.signOut }),
}));

vi.mock('@/components/LCIACacheMonitor', () => ({ default: () => null }));
vi.mock('@/components/ClassificationCacheMonitor', () => ({ default: () => null }));
vi.mock('@/components/LocationCacheMonitor', () => ({ default: () => null }));

import { App } from '@/App';
import { AppIntlProvider } from '@/app/providers/AppIntlProvider';
import { ThemeProvider } from '@/app/providers/ThemeProvider';
import { appRoutes } from '@/app/router';
import { AccessDeniedPage } from '@/features/system/AccessDeniedPage';
import { NotFoundPage } from '@/features/system/NotFoundPage';
import { SystemMaintenancePage } from '@/features/system/SystemMaintenancePage';
import { WelcomePage } from '@/features/system/WelcomePage';

function renderAt(path: string) {
  const router = createMemoryRouter(appRoutes, { initialEntries: [path] });
  return render(
    <ThemeProvider initialDarkMode={false}>
      <AppIntlProvider initialLocale='en-US'>
        <RouterProvider router={router} />
      </AppIntlProvider>
    </ThemeProvider>,
  );
}

describe('AppShell, Router, and System pages', () => {
  it('renders AppShell with dataset sidebar, collapsible supporting group, header menus, and sign out', async () => {
    const user = userEvent.setup();
    shellMocks.brandProfile.id = 'tiangong';
    shellMocks.brandProfile.presentation = undefined;
    shellMocks.authState.initialized = true;
    shellMocks.authState.maintenanceActive = false;
    shellMocks.authState.currentUser = {
      userid: 'u1',
      email: 'mgr@example.com',
      name: 'Manager',
      access: 'data_product_manager',
    };
    shellMocks.authState.access = { canAdmin: false, canDataProductManager: true };

    renderAt('/tgdata/processes');

    expect(screen.getByRole('heading', { name: 'Processes' })).toBeInTheDocument();
    // Collapse supporting data group and sidebar
    const supportingToggle = screen.getByRole('button', { name: /Supporting Data/i });
    await user.click(supportingToggle);
    await user.click(supportingToggle);

    const navButtons = screen.getAllByRole('button', { name: /Navigation Mode/i });
    const collapseBtn = navButtons[navButtons.length - 1];
    await user.click(collapseBtn);
    await user.click(collapseBtn);

    // Also open the mobile navigation sheet and navigate via scope + sidebar links
    await user.click(navButtons[0]);
    const dialog = screen.getByRole('dialog');
    const mobileScopeLinks = dialog.querySelectorAll('a');
    await user.click(mobileScopeLinks[0]);
    await user.click(navButtons[0]);
    const reopenedDialog = screen.getByRole('dialog');
    const reopenedLinks = reopenedDialog.querySelectorAll('a');
    await user.click(reopenedLinks[reopenedLinks.length - 1]);

    // Header actions: theme, language, help, account menu -> navigate & logout
    await user.click(
      screen.getByRole('button', { name: /Page style setting|Toggle color theme/i }),
    );
    await user.click(screen.getByRole('button', { name: /Languages/i }));
    await user.click(screen.getByText('简体中文'));
    await user.click(screen.getByRole('button', { name: /语言|Languages/i }));
    await user.click(screen.getByText('English'));

    await user.click(screen.getByRole('button', { name: /Help/i }));
    expect(screen.getByText('GitHub')).toBeInTheDocument();
    await user.keyboard('{Escape}');

    await user.click(screen.getByTestId('docs-capture-authenticated'));
    await user.click(screen.getByText('Account Center'));
    expect(screen.getByRole('heading', { name: 'Account' })).toBeInTheDocument();

    await user.click(screen.getByTestId('docs-capture-authenticated'));
    await user.click(screen.getByText('My Team'));
    expect(screen.getByRole('heading', { name: 'Teams' })).toBeInTheDocument();

    await user.click(screen.getByTestId('docs-capture-authenticated'));
    await user.click(screen.getByText('Review Management'));
    expect(screen.getByRole('heading', { name: 'Review' })).toBeInTheDocument();

    await user.click(screen.getByTestId('docs-capture-authenticated'));
    await user.click(screen.getByText('System Management'));
    expect(screen.getByRole('heading', { name: 'Manage System' })).toBeInTheDocument();

    await user.click(screen.getByTestId('docs-capture-authenticated'));
    await user.click(screen.getByText('Logout'));
    expect(shellMocks.signOut).toHaveBeenCalledTimes(1);
  });

  it('enforces auth redirect, role denial, maintenance gate, loading gate, and 404', () => {
    // Loading state
    shellMocks.authState.initialized = false;
    const loadingView = renderAt('/welcome');
    expect(loadingView.container).toBeEmptyDOMElement();
    loadingView.unmount();

    // Maintenance gate
    shellMocks.authState.initialized = true;
    shellMocks.authState.maintenanceActive = true;
    shellMocks.authState.systemStatus = {
      ...shellMocks.authState.systemStatus,
      phase: 'maintenance',
      targetVersion: '0.1.0',
      estimatedEndAt: '2026-12-08T15:00:00Z',
    };
    const maintView = renderAt('/welcome');
    expect(screen.getByText('0.1.0')).toBeInTheDocument();
    maintView.unmount();

    // Unauthenticated redirect to login (both deep link and root path)
    shellMocks.authState.maintenanceActive = false;
    shellMocks.authState.currentUser = null;
    const anonView = renderAt('/mydata/processes');
    expect(screen.getByTestId('docs-capture-login-email')).toBeInTheDocument();
    anonView.unmount();

    const anonRootView = renderAt('/');
    expect(screen.getByTestId('docs-capture-login-email')).toBeInTheDocument();
    anonRootView.unmount();

    // Role allowed on /data-processing
    shellMocks.authState.currentUser = {
      userid: 'u1',
      email: 'mgr@example.com',
      access: 'data_product_manager',
    };
    shellMocks.authState.access = { canAdmin: false, canDataProductManager: true };
    const allowedView = renderAt('/data-processing');
    expect(screen.getByRole('heading', { name: 'Data Processing' })).toBeInTheDocument();
    allowedView.unmount();

    // Role denied on /data-processing
    shellMocks.authState.currentUser = { userid: 'u2', email: 'u@example.com' };
    shellMocks.authState.access = { canAdmin: false, canDataProductManager: false };
    const deniedView = renderAt('/data-processing');
    expect(screen.getByTestId('access-denied')).toBeInTheDocument();
    deniedView.unmount();

    // Authenticated unknown route -> 404
    const notFoundView = renderAt('/does-not-exist');
    expect(screen.getByText('404')).toBeInTheDocument();
    notFoundView.unmount();
  });

  it('renders WelcomePage in TianGong and ATLAS workspace modes plus standalone system pages', async () => {
    const user = userEvent.setup();

    const tg = render(
      <ThemeProvider initialDarkMode={false}>
        <AppIntlProvider initialLocale='en-US'>
          <MemoryRouter>
            <WelcomePage />
            <AccessDeniedPage />
            <NotFoundPage />
            <SystemMaintenancePage
              status={{
                schemaVersion: 1,
                phase: 'maintenance',
                reason: 'release_upgrade',
                targetVersion: '0.2.0',
                estimatedEndAt: '2026-12-09T00:00:00Z',
                releaseId: null,
                updatedAt: null,
              }}
            />
          </MemoryRouter>
        </AppIntlProvider>
      </ThemeProvider>,
    );
    expect(screen.getByText('TIDAS / ILCD')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Refresh/i }));
    expect(shellMocks.reloadBrowserPage).toHaveBeenCalled();
    tg.unmount();

    shellMocks.brandProfile.id = 'atlas';
    shellMocks.brandProfile.presentation = {
      login: 'split',
      welcome: 'workspace',
      navigationTitle: 'ATLAS',
      copy: {
        'en-US': {
          eyebrow: 'LIFE CYCLE ASSESSMENT',
          headline: 'From data\nto understanding.',
          introduction: 'ATLAS intro',
          workspaceTitle: 'Your work starts here',
          workspaceDescription: 'Choose your next step.',
          dataTitle: 'Manage data',
          dataDescription: 'Organize processes',
          modelTitle: 'Build models',
          modelDescription: 'Connect processes',
          guideTitle: 'Guide',
          guideDescription: 'Steps',
          dataSourcesLabel: 'Contributors',
        },
      },
    };
    const atlas = renderAt('/tgdata/models');
    expect(screen.getByText('ATLAS')).toBeInTheDocument();
    atlas.unmount();

    const atlasWelcome = renderAt('/welcome');
    expect(screen.getByText('Your work starts here')).toBeInTheDocument();
    atlasWelcome.unmount();

    // Root App component smoke + password recovery callback
    shellMocks.brandProfile.id = 'tiangong';
    shellMocks.brandProfile.presentation = undefined;
    const appView = render(<App />);
    expect(appView.container).toBeTruthy();
    shellMocks.lastOnPasswordRecovery?.();
    appView.unmount();
  });
});
