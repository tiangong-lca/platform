import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, MemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import type { SystemStatus } from '@/services/general/systemStatus';

const shellMocks = vi.hoisted(() => ({
  reloadBrowserPage: vi.fn(),
  signOut: vi.fn(),
  getTeams: vi.fn(),
  getThumbFileUrls: vi.fn(),
  getSignedStorageFileUrl: vi.fn(),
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
vi.mock('@/features/shell-widgets/LcaTaskCenterDrawer', () => ({
  LcaTaskCenterDrawer: () => <div data-testid='mock-task-center' />,
}));
vi.mock('@/features/shell-widgets/NotificationDrawer', () => ({
  NotificationDrawer: () => <div data-testid='mock-notification-drawer' />,
}));
vi.mock('@/features/account/AccountPage', () => ({
  AccountPage: () => <h1>Account</h1>,
}));
vi.mock('@/features/teams/TeamsPage', () => ({
  TeamsPage: () => <h1>Teams</h1>,
}));
vi.mock('@/features/review/ReviewPage', () => ({
  ReviewPage: () => <h1>Review</h1>,
}));
vi.mock('@/features/manage-system/ManageSystemPage', () => ({
  ManageSystemPage: () => <h1>Manage System</h1>,
}));
vi.mock('@/features/data-processing/DataProcessingPage', () => ({
  DataProcessingPage: () => <h1>Data Processing</h1>,
}));
vi.mock('@/features/display/DataTransferPage', () => ({
  DataTransferPage: () => <h1>Data Transfer</h1>,
}));
vi.mock('@/features/display/DisplayedDatasetsPage', () => ({
  DisplayedDatasetsPage: () => <h1>Displayed Datasets</h1>,
}));
vi.mock('@/services/teams/api', () => ({
  getTeams: (...args: unknown[]) => shellMocks.getTeams(...args),
}));
vi.mock('@/services/supabase/storage', () => ({
  getThumbFileUrls: (...args: unknown[]) => shellMocks.getThumbFileUrls(...args),
  getSignedStorageFileUrl: (...args: unknown[]) => shellMocks.getSignedStorageFileUrl(...args),
}));

import { App } from '@/App';
import { AppShell } from '@/app/layout/AppShell';
import { AppIntlProvider } from '@/app/providers/AppIntlProvider';
import { ThemeProvider } from '@/app/providers/ThemeProvider';
import { appRoutes, routeModules } from '@/app/router';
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
  it.each(Object.entries(routeModules))(
    'loads authenticated page %s by its exported name',
    async (name, load) => {
      const page = await load();
      expect(page).toHaveProperty(name, expect.any(Function));
    },
  );

  it('restores the desktop rail and reveals a supporting item selected while collapsed', async () => {
    const user = userEvent.setup();
    function renderShell(path: string) {
      return render(
        <MemoryRouter initialEntries={[path]}>
          <ThemeProvider initialDarkMode={false}>
            <AppIntlProvider initialLocale='en-US'>
              <AppShell />
            </AppIntlProvider>
          </ThemeProvider>
        </MemoryRouter>,
      );
    }

    const shell = renderShell('/mydata/models');
    const button = (name: string) => screen.getByRole('button', { name });
    expect(screen.getByRole('navigation', { name: 'My Data' })).toBeVisible();
    const toggle = button('Collapse sidebar');
    expect(toggle.closest('aside')).not.toBeNull();
    expect(toggle).toHaveAttribute('aria-controls', 'dataset-sidebar');
    await user.click(button('Supporting Data'));
    await user.click(toggle);
    await user.click(screen.getByRole('link', { name: 'Flow Properties' }));
    await user.click(button('Expand sidebar'));
    expect(button('Supporting Data')).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('link', { name: 'Flow Properties' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await user.click(button('Supporting Data'));
    expect(button('Supporting Data')).toHaveAttribute('aria-current', 'true');
    await user.click(toggle);
    shell.unmount();

    const reopened = renderShell('/exampledata/models');
    expect(screen.getByRole('navigation', { name: 'Example Data' })).toBeVisible();
    expect(button('Expand sidebar')).toHaveAttribute('aria-expanded', 'false');
    await user.click(button('Expand sidebar'));
    reopened.unmount();
    renderShell('/tgdata/models');
    expect(button('Collapse sidebar')).toHaveAttribute('aria-expanded', 'true');
  });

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
      canReview: true,
      canManageSystem: true,
    };
    shellMocks.authState.access = { canAdmin: false, canDataProductManager: true };

    renderAt('/tgdata/processes');

    expect(await screen.findByTestId('dataset-page-processes')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Processes' })).not.toBeInTheDocument();
    // Collapse supporting data group and sidebar
    const supportingToggle = screen.getByRole('button', { name: /Supporting Data/i });
    await user.click(supportingToggle);
    await user.click(supportingToggle);

    const collapseBtn = screen.getByRole('button', { name: /Collapse sidebar/i });
    await user.click(collapseBtn);
    expect(screen.getByRole('heading', { name: 'Processes' })).toBeInTheDocument();
    const expandBtn = screen.getByRole('button', { name: /Expand sidebar/i });
    await user.click(expandBtn);
    expect(screen.queryByRole('heading', { name: 'Processes' })).not.toBeInTheDocument();

    // Also open the mobile navigation sheet and navigate via scope + data manager + sidebar links
    const mobileMenuBtn = screen.getByRole('button', { name: /Open navigation menu/i });
    await user.click(mobileMenuBtn);
    const dialog = screen.getByRole('dialog');
    const mobileScopeLinks = dialog.querySelectorAll('a');
    await user.click(mobileScopeLinks[0]);
    await user.click(mobileMenuBtn);
    const reopenedDialog = screen.getByRole('dialog');
    const managerLink = Array.from(reopenedDialog.querySelectorAll('a')).find((el) =>
      el.textContent?.includes('Data Processing'),
    )!;
    await user.click(managerLink);
    await user.click(mobileMenuBtn);
    const reopenedDialogDisplay = screen.getByRole('dialog');
    const displayLink = Array.from(reopenedDialogDisplay.querySelectorAll('a')).find((el) =>
      el.textContent?.includes('Display settings'),
    )!;
    await user.click(displayLink);
    await user.click(mobileMenuBtn);
    const reopenedDialog2 = screen.getByRole('dialog');
    const reopenedLinks = reopenedDialog2.querySelectorAll('a');
    await user.click(reopenedLinks[0]);
    await user.click(mobileMenuBtn);
    const reopenedDialog3 = screen.getByRole('dialog');
    const reopenedLinks3 = reopenedDialog3.querySelectorAll('a');
    await user.click(reopenedLinks3[reopenedLinks3.length - 1]);

    // Header actions: theme, language, help, account menu -> navigate & logout
    await user.click(screen.getByRole('button', { name: /Toggle dark mode/i }));
    await user.click(screen.getByRole('button', { name: /Languages/i }));
    await user.click(screen.getByText('简体中文'));
    await user.click(screen.getByRole('button', { name: /语言|Languages/i }));
    await user.click(screen.getByText('English'));

    await user.click(screen.getByRole('button', { name: /Help/i }));
    expect(screen.getByText('GitHub')).toBeInTheDocument();
    await user.keyboard('{Escape}');

    await user.click(await screen.findByTestId('docs-capture-authenticated'));
    await user.click(screen.getByText('Account Center'));
    expect(await screen.findByRole('heading', { name: 'Account' })).toBeInTheDocument();

    await user.click(await screen.findByTestId('docs-capture-authenticated'));
    await user.click(screen.getByText('My Team'));
    expect(await screen.findByRole('heading', { name: 'Teams' })).toBeInTheDocument();

    await user.click(await screen.findByTestId('docs-capture-authenticated'));
    await user.click(screen.getByText('Review Management'));
    expect(await screen.findByRole('heading', { name: 'Review' })).toBeInTheDocument();

    await user.click(await screen.findByTestId('docs-capture-authenticated'));
    await user.click(screen.getByText('Import and export'));
    expect(await screen.findByRole('heading', { name: 'Data Transfer' })).toBeInTheDocument();

    await user.click(await screen.findByTestId('docs-capture-authenticated'));
    await user.click(screen.getByText('Displayed datasets'));
    expect(await screen.findByRole('heading', { name: 'Displayed Datasets' })).toBeInTheDocument();

    await user.click(await screen.findByTestId('docs-capture-authenticated'));
    await user.click(screen.getByText('System Management'));
    expect(await screen.findByRole('heading', { name: 'Manage System' })).toBeInTheDocument();

    await user.click(await screen.findByTestId('docs-capture-authenticated'));
    await user.click(screen.getByText('Logout'));
    expect(shellMocks.signOut).toHaveBeenCalledTimes(1);
  });

  it('keeps management destinations out of a normal account menu', async () => {
    shellMocks.authState.currentUser = { userid: 'member', email: 'ordinary@example.invalid' };
    const user = userEvent.setup();
    renderAt('/tgdata/processes');
    await user.click(await screen.findByTestId('docs-capture-authenticated'));
    expect(screen.getByText('My Team')).toBeVisible();
    expect(screen.queryByText('System Management')).not.toBeInTheDocument();
    expect(screen.queryByText('Review Management')).not.toBeInTheDocument();
  });

  it('enforces auth redirect, role denial, maintenance gate, loading gate, and 404', async () => {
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
    expect(await screen.findByRole('heading', { name: 'Data Processing' })).toBeInTheDocument();
    allowedView.unmount();

    // Role denied on /data-processing
    shellMocks.authState.currentUser = { userid: 'u2', email: 'u@example.com' };
    shellMocks.authState.access = { canAdmin: false, canDataProductManager: false };
    const deniedView = renderAt('/data-processing');
    expect(await screen.findByTestId('access-denied')).toBeInTheDocument();
    deniedView.unmount();

    // Authenticated root preserves query parameters onto /welcome
    shellMocks.getTeams.mockResolvedValue({ success: true, data: [] });
    shellMocks.getSignedStorageFileUrl.mockResolvedValue('https://cdn.example/guide.mp4');
    const rootRedirectView = renderAt('/?view=carbon-footprint');
    expect(await screen.findByTestId('welcome-guide-workflow-grid')).toBeInTheDocument();
    rootRedirectView.unmount();

    // Authenticated unknown route -> 404
    const notFoundView = renderAt('/does-not-exist');
    expect(screen.getByText('404')).toBeInTheDocument();
    notFoundView.unmount();
  });

  it('renders WelcomePage in TianGong and ATLAS workspace modes plus modals, guide view, and standalone system pages', async () => {
    const user = userEvent.setup();
    shellMocks.getTeams.mockResolvedValue({
      success: true,
      data: [
        {
          id: 't-1',
          json: {
            title: [{ '@xml:lang': 'en', '#text': 'Eco Team' }],
            description: [{ '@xml:lang': 'en', '#text': 'Open LCA datasets' }],
            lightLogo: 'light.png',
            darkLogo: 'dark.png',
          },
        },
        {
          json: {
            title: [{ '@xml:lang': 'en', '#text': 'Fallback Team' }],
            description: [{ '@xml:lang': 'en', '#text': 'No id team' }],
            lightLogo: 'bad-light.png',
            darkLogo: 'bad-dark.png',
          },
        },
      ],
    });
    shellMocks.getThumbFileUrls.mockImplementation(async (files: Array<{ '@uri'?: string }>) => {
      if (files[0]?.['@uri'] === 'bad-light.png' || files[0]?.['@uri'] === 'bad-dark.png') {
        throw new Error('thumb failed');
      }
      return [{ status: 'done', thumbUrl: '/thumb.png' }];
    });
    shellMocks.getSignedStorageFileUrl.mockResolvedValue('https://example.com/guide.mp4');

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

    // Open TIDAS modal & close
    await user.click(screen.getByRole('button', { name: /TIDAS Architecture/i }));
    expect(await screen.findByRole('img', { name: /TIDAS/i })).toBeInTheDocument();
    await user.keyboard('{Escape}');

    // Open the data ecosystem from the welcome page -> error -> retry -> loaded -> click team
    shellMocks.getTeams.mockResolvedValueOnce({ success: false, data: [] });
    await user.click(screen.getByRole('button', { name: 'TianGong Data Ecosystem' }));
    expect(await screen.findByText('Data teams could not be loaded.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Try again/i }));
    expect(await screen.findByText('Eco Team')).toBeInTheDocument();
    await user.click(screen.getByText('Eco Team'));
    tg.unmount();

    // Guide view: ready video -> video error -> reload -> empty url -> reload -> fetch failure + German TIDAS fallback in dark mode
    const guideView = render(
      <ThemeProvider initialDarkMode={true}>
        <AppIntlProvider initialLocale='de-DE'>
          <MemoryRouter initialEntries={['/welcome?view=carbon-footprint']}>
            <WelcomePage />
          </MemoryRouter>
        </AppIntlProvider>
      </ThemeProvider>,
    );
    expect(await screen.findByTestId('welcome-guide-workflow-grid')).toBeInTheDocument();
    const videoEl = await waitFor(() => {
      const el = guideView.container.querySelector('video');
      expect(el).toBeTruthy();
      return el!;
    });
    fireEvent.error(videoEl);
    expect(await screen.findByRole('alert')).toBeInTheDocument();

    shellMocks.getSignedStorageFileUrl.mockResolvedValueOnce('');
    await user.click(screen.getByRole('button', { name: /Reload|neu laden/i }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();

    shellMocks.getSignedStorageFileUrl.mockRejectedValueOnce(new Error('signed fail'));
    await user.click(screen.getByRole('button', { name: /Reload|neu laden/i }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    guideView.unmount();

    // Dark mode Data Ecosystem with team logo + undefined data fallback & TIDAS modal with de-DE fallback
    shellMocks.getThumbFileUrls.mockResolvedValue([
      { status: 'done', thumbUrl: '/thumb-dark.png' },
    ]);
    const deDarkTeams = render(
      <ThemeProvider initialDarkMode={true}>
        <AppIntlProvider initialLocale='de-DE'>
          <MemoryRouter>
            <WelcomePage />
          </MemoryRouter>
        </AppIntlProvider>
      </ThemeProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'TIDAS-Architektur' }));
    expect(await screen.findByTestId('welcome-tidas-image-language')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'TianGong-Datenökosystem' }));
    expect(await screen.findByText('Eco Team')).toBeInTheDocument();
    deDarkTeams.unmount();

    shellMocks.getTeams.mockResolvedValue({ success: true });
    const deEmpty = render(
      <ThemeProvider initialDarkMode={true}>
        <AppIntlProvider initialLocale='de-DE'>
          <MemoryRouter>
            <WelcomePage />
          </MemoryRouter>
        </AppIntlProvider>
      </ThemeProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'TianGong-Datenökosystem' }));
    expect(await screen.findByRole('status')).toBeInTheDocument();
    deEmpty.unmount();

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
    expect(await screen.findByText('ATLAS')).toBeInTheDocument();
    atlas.unmount();

    const atlasWelcome = renderAt('/welcome');
    expect(screen.getByText('Your work starts here')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /TIDAS Architecture/i }));
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: /Contributors/i }));
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: /LCA Data Quick Start/i }));
    expect(await screen.findByTestId('welcome-guide-workflow-grid')).toBeInTheDocument();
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
