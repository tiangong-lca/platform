import {
  ArrowLeftRight,
  Blocks,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Database,
  FolderKanban,
  GitBranch,
  Globe,
  HelpCircle,
  LogOut,
  Menu,
  Moon,
  Paperclip,
  Repeat2,
  Route,
  Settings,
  Share2,
  SlidersHorizontal,
  Sun,
  User,
  Users,
} from 'lucide-react';
import { Suspense, useState } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import { Link, Outlet, useLocation, useNavigate } from 'react-router';

import { getBrandTheme } from '@/../config/branding';
import { brandProfile } from '@/../config/brandProfile';
import { getLocalizedAppTitle } from '@/../config/defaultSettings';
import {
  buildObjectNavigationPath,
  buildScopeNavigationPath,
  DATASET_OBJECT_ITEMS,
  extractActiveDatasetObject,
  extractActiveScope,
  getVisibleScopes,
  type DataScopeKey,
  type DatasetObjectKey,
} from '@/app/navigation';
import { useAppLocale } from '@/app/providers/AppIntlProvider';
import { useAuthSession } from '@/app/providers/AuthSessionProvider';
import { useTheme } from '@/app/providers/ThemeProvider';
import ClassificationCacheMonitor from '@/components/ClassificationCacheMonitor';
import LCIACacheMonitor from '@/components/LCIACacheMonitor';
import LocationCacheMonitor from '@/components/LocationCacheMonitor';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { ActionTooltip } from '@/components/ui/tooltip';
import { LcaTaskCenterDrawer } from '@/features/shell-widgets/LcaTaskCenterDrawer';
import { NotificationDrawer } from '@/features/shell-widgets/NotificationDrawer';
import { cn } from '@/lib/cn';
import { getLocaleDefinition, LOCALE_REGISTRY } from '@/services/general/localeRegistry';
import { LOGIN_PATH } from '@/services/general/publicRoutePolicy';
import { getDocumentationUrl } from '@/services/general/runtimeLocale';

const OBJECT_ICON_COMPONENTS: Record<DatasetObjectKey, typeof Blocks> = {
  models: Blocks,
  processes: Share2,
  flows: Route,
  flowproperties: SlidersHorizontal,
  unitgroups: Repeat2,
  sources: Paperclip,
  contacts: Users,
};

function SidebarLinks({
  scope,
  activeObject,
  search,
  collapsed,
  onSelect,
}: {
  scope: DataScopeKey;
  activeObject: DatasetObjectKey | null;
  search: string;
  collapsed: boolean;
  onSelect?: () => void;
}) {
  const intl = useIntl();
  const [supportingOpen, setSupportingOpen] = useState(true);
  const primaryItems = DATASET_OBJECT_ITEMS.filter((item) => item.group === 'primary');
  const supportingItems = DATASET_OBJECT_ITEMS.filter((item) => item.group === 'supporting');

  return (
    <nav
      aria-label={intl.formatMessage({ id: 'menu.tgdata', defaultMessage: 'Open Data' })}
      className='flex flex-col gap-0.5'
    >
      {primaryItems.map((item) => {
        const isActive = activeObject === item.key;
        const label = intl.formatMessage({ id: item.labelId, defaultMessage: item.defaultLabel });
        const Icon = OBJECT_ICON_COMPONENTS[item.key];
        const link = (
          <Link
            key={item.key}
            to={buildObjectNavigationPath(scope, item.key, search)}
            aria-label={label}
            onClick={onSelect}
            aria-current={isActive ? 'page' : undefined}
            className={cn(
              'relative flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors',
              isActive
                ? 'bg-primary-subtle text-primary before:bg-primary before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:rounded-full'
                : 'text-sidebar-foreground/85 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
              collapsed && 'justify-center px-2',
            )}
          >
            <Icon className='size-4 shrink-0' />
            {!collapsed && <span className='truncate'>{label}</span>}
          </Link>
        );
        return collapsed ? (
          <ActionTooltip key={item.key} label={label} side='right'>
            {link}
          </ActionTooltip>
        ) : (
          link
        );
      })}

      <div className='mt-1 flex flex-col gap-0.5'>
        {!collapsed && (
          <button
            type='button'
            aria-expanded={supportingOpen}
            onClick={() => setSupportingOpen((prev) => !prev)}
            className='text-sidebar-foreground/85 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground flex items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm font-medium transition-colors'
          >
            <span className='flex min-w-0 items-center gap-2.5'>
              <FolderKanban className='size-4 shrink-0' />
              <FormattedMessage id='menu.supportingData' defaultMessage='Supporting Data' />
            </span>
            <ChevronDown
              className={cn(
                'size-4 shrink-0 transition-transform',
                !supportingOpen && '-rotate-90',
              )}
            />
          </button>
        )}

        {(collapsed || supportingOpen) && (
          <div
            className={cn(
              'flex flex-col gap-0.5',
              !collapsed && 'border-sidebar-border/80 ml-5 border-l pl-2.5',
            )}
          >
            {supportingItems.map((item) => {
              const isActive = activeObject === item.key;
              const label = intl.formatMessage({
                id: item.labelId,
                defaultMessage: item.defaultLabel,
              });
              const Icon = OBJECT_ICON_COMPONENTS[item.key];
              const link = (
                <Link
                  key={item.key}
                  to={buildObjectNavigationPath(scope, item.key, search)}
                  aria-label={label}
                  onClick={onSelect}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'relative flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-primary-subtle text-primary before:bg-primary before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:rounded-full'
                      : 'text-sidebar-foreground/85 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
                    collapsed && 'justify-center px-2',
                  )}
                >
                  <Icon className='size-4 shrink-0' />
                  {!collapsed && <span className='truncate'>{label}</span>}
                </Link>
              );
              return collapsed ? (
                <ActionTooltip key={item.key} label={label} side='right'>
                  {link}
                </ActionTooltip>
              ) : (
                link
              );
            })}
          </div>
        )}
      </div>
    </nav>
  );
}

function topNavLinkClass(isActive: boolean, isAtlas: boolean): string {
  return cn(
    'flex h-14 shrink-0 items-center gap-1.5 border-b-2 border-transparent px-2 text-sm font-medium whitespace-nowrap transition-colors xl:px-2.5 2xl:px-3',
    isActive
      ? isAtlas
        ? 'border-[#e8bc47] text-white'
        : 'border-primary text-primary'
      : isAtlas
        ? 'text-white/75 hover:text-white'
        : 'text-muted-foreground hover:text-foreground',
  );
}

const DATA_MANAGER_NAV_LINKS = [
  {
    path: '/data-processing',
    labelId: 'menu.dataProcessing',
    defaultLabel: 'Data Processing',
    Icon: Database,
  },
  {
    path: '/dataset-display-settings',
    labelId: 'menu.datasetDisplaySettings',
    defaultLabel: 'Display Settings',
    Icon: Settings,
  },
] as const;

export function AppShell() {
  const intl = useIntl();
  const location = useLocation();
  const navigate = useNavigate();
  const { locale, setLocale } = useAppLocale();
  const { isDarkMode, toggleDarkMode } = useTheme();
  const { currentUser, access, signOut } = useAuthSession();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const activeScope = extractActiveScope(location.pathname);
  const activeObject = extractActiveDatasetObject(location.pathname);
  const visibleScopes = getVisibleScopes(location.search);
  const brandTheme = getBrandTheme(isDarkMode);
  const appTitle = brandProfile.presentation?.navigationTitle ?? getLocalizedAppTitle(locale);
  const localeLabel = getLocaleDefinition(locale).nativeLabel;
  const isAtlas = brandProfile.id === 'atlas';
  const showDataManagerLinks = Boolean(currentUser) && access.canDataProductManager;

  const handleLogout = async () => {
    await signOut();
    navigate(LOGIN_PATH, { replace: true });
  };

  return (
    <div className='bg-background text-foreground flex min-h-screen flex-col'>
      <a
        href='#main-content'
        className='bg-background text-foreground focus:ring-ring sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:border focus:px-3 focus:py-1.5 focus:text-sm focus:shadow-md focus:ring-2'
      >
        <FormattedMessage id='pages.shell.skipToContent' defaultMessage='Skip to main content' />
      </a>
      <LCIACacheMonitor />
      <ClassificationCacheMonitor />
      <LocationCacheMonitor />

      <header
        data-testid='pro-layout-global-header'
        className={cn(
          'app-shell-header border-border bg-background/95 sticky top-0 z-40 flex h-14 items-center justify-between gap-2 border-b px-4 backdrop-blur-sm lg:pl-0',
        )}
      >
        <div className='flex min-w-0 flex-1 items-center gap-2 overflow-hidden'>
          <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
            <SheetTrigger asChild>
              <Button
                variant='ghost'
                size='icon-sm'
                className='tg-pro-layout-mobile-menu-action shrink-0 lg:hidden'
                aria-label={intl.formatMessage({
                  id: 'pages.shell.mobileMenu',
                  defaultMessage: 'Open navigation menu',
                })}
              >
                <Menu className='size-4' />
              </Button>
            </SheetTrigger>
            <SheetContent side='left' className='w-72'>
              <SheetHeader>
                <SheetTitle>{appTitle}</SheetTitle>
              </SheetHeader>
              <div className='flex flex-col gap-4 overflow-y-auto'>
                <div className='flex flex-col gap-1'>
                  {visibleScopes.map((scope) => (
                    <Link
                      key={scope.key}
                      to={buildScopeNavigationPath(scope.key, location.pathname, location.search)}
                      onClick={() => setMobileNavOpen(false)}
                      className={cn(
                        'rounded-md px-2.5 py-2 text-sm font-medium',
                        activeScope === scope.key
                          ? 'bg-primary-subtle text-primary'
                          : 'hover:bg-muted',
                      )}
                    >
                      <FormattedMessage id={scope.labelId} defaultMessage={scope.defaultLabel} />
                    </Link>
                  ))}
                  {showDataManagerLinks && (
                    <>
                      <Link
                        to='/data-processing'
                        onClick={() => setMobileNavOpen(false)}
                        className={cn(
                          'flex items-center gap-2 rounded-md px-2.5 py-2 text-sm font-medium',
                          location.pathname === '/data-processing'
                            ? 'bg-primary-subtle text-primary'
                            : 'hover:bg-muted',
                        )}
                      >
                        <Database className='size-4 shrink-0' />
                        <FormattedMessage
                          id='menu.dataProcessing'
                          defaultMessage='Data Processing'
                        />
                      </Link>
                      <Link
                        to='/dataset-display-settings'
                        onClick={() => setMobileNavOpen(false)}
                        className={cn(
                          'flex items-center gap-2 rounded-md px-2.5 py-2 text-sm font-medium',
                          location.pathname === '/dataset-display-settings'
                            ? 'bg-primary-subtle text-primary'
                            : 'hover:bg-muted',
                        )}
                      >
                        <Settings className='size-4 shrink-0' />
                        <FormattedMessage
                          id='menu.datasetDisplaySettings'
                          defaultMessage='Display settings'
                        />
                      </Link>
                    </>
                  )}
                </div>
                {activeScope && (
                  <SidebarLinks
                    key={activeScope}
                    scope={activeScope}
                    activeObject={activeObject}
                    search={location.search}
                    collapsed={false}
                    onSelect={() => setMobileNavOpen(false)}
                  />
                )}
              </div>
            </SheetContent>
          </Sheet>

          <Link
            to='/welcome'
            className='tg-global-header-logo flex min-w-0 items-center gap-2.5 rounded-md outline-none focus-visible:ring-2 lg:min-w-60 lg:shrink-0 lg:pr-3 lg:pl-4'
          >
            <img
              src={brandTheme.logo}
              alt={appTitle}
              width={28}
              height={28}
              className='h-7 w-7 shrink-0 object-contain'
            />
            <span
              aria-hidden='true'
              className='font-heading hidden truncate text-base font-semibold sm:block'
            >
              {appTitle}
            </span>
          </Link>

          <nav
            aria-label={intl.formatMessage({
              id: 'pages.shell.primaryNavigation',
              defaultMessage: 'Primary navigation',
            })}
            className='hidden min-w-0 items-center gap-0.5 overflow-x-auto [scrollbar-width:none] lg:flex'
          >
            {visibleScopes.map((scope) => {
              const isActive = activeScope === scope.key;
              return (
                <Link
                  key={scope.key}
                  to={buildScopeNavigationPath(scope.key, location.pathname, location.search)}
                  aria-current={isActive ? 'page' : undefined}
                  className={topNavLinkClass(isActive, isAtlas)}
                >
                  <FormattedMessage id={scope.labelId} defaultMessage={scope.defaultLabel} />
                </Link>
              );
            })}

            {showDataManagerLinks &&
              DATA_MANAGER_NAV_LINKS.map(({ path, labelId, defaultLabel, Icon }) => {
                const isActive = location.pathname === path;
                return (
                  <Link
                    key={path}
                    to={path}
                    aria-current={isActive ? 'page' : undefined}
                    className={topNavLinkClass(isActive, isAtlas)}
                  >
                    <Icon className='size-3.5' />
                    <FormattedMessage id={labelId} defaultMessage={defaultLabel} />
                  </Link>
                );
              })}
          </nav>
        </div>

        <div className='flex shrink-0 items-center gap-1'>
          <ActionTooltip
            label={intl.formatMessage({
              id: 'pages.theme.toggleDarkMode',
              defaultMessage: 'Toggle dark mode',
            })}
          >
            <Button
              variant='ghost'
              size='icon-sm'
              data-testid='app-shell-theme-toggle'
              onClick={toggleDarkMode}
              aria-label={intl.formatMessage({
                id: 'pages.theme.toggleDarkMode',
                defaultMessage: 'Toggle dark mode',
              })}
            >
              {isDarkMode ? <Sun className='size-4' /> : <Moon className='size-4' />}
            </Button>
          </ActionTooltip>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant='ghost'
                size='sm'
                aria-label={intl.formatMessage({ id: 'navBar.lang', defaultMessage: 'Languages' })}
                className='tg-global-language-selector tg-global-language-action gap-1.5 px-2'
              >
                <Globe className='size-4' />
                <span className='hidden text-xs xl:inline'>{localeLabel}</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align='end'>
              {LOCALE_REGISTRY.map((entry) => (
                <DropdownMenuItem
                  key={entry.canonicalLocale}
                  onSelect={() => setLocale(entry.canonicalLocale)}
                  className={cn(entry.canonicalLocale === locale && 'bg-accent font-medium')}
                >
                  <span>{entry.nativeLabel}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant='ghost'
                size='icon-sm'
                aria-label={intl.formatMessage({
                  id: 'layout.user.link.help',
                  defaultMessage: 'Help',
                })}
              >
                <HelpCircle className='size-4' />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align='end'>
              <DropdownMenuItem asChild>
                <a href={getDocumentationUrl(locale)} target='_blank' rel='noreferrer'>
                  <BookOpen className='size-4' />
                  <FormattedMessage id='layout.user.link.help' defaultMessage='Help' />
                </a>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <a href={brandProfile.links.source} target='_blank' rel='noreferrer'>
                  <GitBranch className='size-4' />
                  <span>GitHub</span>
                </a>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <a href={brandProfile.links.terms} target='_blank' rel='noreferrer'>
                  <FormattedMessage id='layout.user.link.terms' defaultMessage='Terms' />
                </a>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <a href={brandProfile.links.privacy} target='_blank' rel='noreferrer'>
                  <FormattedMessage id='layout.user.link.privacy' defaultMessage='Privacy' />
                </a>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {currentUser && (
            <>
              <LcaTaskCenterDrawer />
              <NotificationDrawer />
            </>
          )}

          {currentUser && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant='ghost'
                  size='sm'
                  data-testid='docs-capture-authenticated'
                  title={currentUser.name || currentUser.email}
                  aria-label={intl.formatMessage({
                    id: 'menu.account.center',
                    defaultMessage: 'Account Center',
                  })}
                  className='tg-global-header-avatar-trigger max-w-44 gap-2 px-2'
                >
                  <User className='size-4 shrink-0' />
                  <span className='hidden truncate xl:inline'>
                    {currentUser.name || currentUser.email}
                  </span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align='end' className='w-52'>
                <DropdownMenuLabel className='truncate'>{currentUser.email}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => navigate('/account')}>
                  <User className='size-4' />
                  <FormattedMessage id='menu.account.center' defaultMessage='Account Center' />
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => navigate('/team')}>
                  <Users className='size-4' />
                  <FormattedMessage id='menu.account.team' defaultMessage='My Team' />
                </DropdownMenuItem>
                {currentUser.canReview && (
                  <DropdownMenuItem onSelect={() => navigate('/review')}>
                    <ClipboardCheck className='size-4' />
                    <FormattedMessage id='menu.account.review' defaultMessage='Review Management' />
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onSelect={() => navigate('/data-transfer')}>
                  <ArrowLeftRight className='size-4' />
                  <FormattedMessage id='menu.dataTransfer' defaultMessage='Import and export' />
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => navigate('/displayed-datasets')}>
                  <Database className='size-4' />
                  <FormattedMessage
                    id='menu.displayedDatasets'
                    defaultMessage='Displayed datasets'
                  />
                </DropdownMenuItem>
                {currentUser.canManageSystem && (
                  <DropdownMenuItem onSelect={() => navigate('/manageSystem')}>
                    <Settings className='size-4' />
                    <FormattedMessage id='menu.manageSystem' defaultMessage='System Management' />
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => void handleLogout()}>
                  <LogOut className='size-4' />
                  <FormattedMessage id='menu.account.logout' defaultMessage='Logout' />
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </header>

      <div className='flex min-h-0 flex-1'>
        {activeScope && (
          <aside
            className={cn(
              'bg-sidebar border-sidebar-border hidden shrink-0 flex-col justify-between border-r p-3 lg:sticky lg:top-14 lg:flex lg:h-[calc(100dvh-3.5rem)]',
              sidebarCollapsed ? 'w-16' : 'w-60',
            )}
          >
            <div className='min-h-0 flex-1 overflow-y-auto'>
              <SidebarLinks
                key={activeScope}
                scope={activeScope}
                activeObject={activeObject}
                search={location.search}
                collapsed={sidebarCollapsed}
              />
            </div>
            <div className='border-sidebar-border mt-4 border-t pt-2'>
              <ActionTooltip
                side='right'
                label={
                  sidebarCollapsed
                    ? intl.formatMessage({
                        id: 'pages.sidebar.expand',
                        defaultMessage: 'Expand sidebar',
                      })
                    : intl.formatMessage({
                        id: 'pages.sidebar.collapse',
                        defaultMessage: 'Collapse sidebar',
                      })
                }
              >
                <Button
                  variant='ghost'
                  className={cn(
                    'w-full',
                    sidebarCollapsed ? 'justify-center px-0' : 'justify-start px-3',
                  )}
                  aria-expanded={!sidebarCollapsed}
                  aria-label={
                    sidebarCollapsed
                      ? intl.formatMessage({
                          id: 'pages.sidebar.expand',
                          defaultMessage: 'Expand sidebar',
                        })
                      : intl.formatMessage({
                          id: 'pages.sidebar.collapse',
                          defaultMessage: 'Collapse sidebar',
                        })
                  }
                  onClick={() => setSidebarCollapsed((prev) => !prev)}
                >
                  {sidebarCollapsed ? (
                    <ChevronRight className='size-4' />
                  ) : (
                    <>
                      <ChevronLeft className='size-4' />
                      <FormattedMessage
                        id='pages.sidebar.collapse'
                        defaultMessage='Collapse sidebar'
                      />
                    </>
                  )}
                </Button>
              </ActionTooltip>
            </div>
          </aside>
        )}

        <main id='main-content' className='min-w-0 flex-1 px-4 py-4 sm:px-5 lg:px-6'>
          <Suspense
            fallback={<div role='progressbar' className='bg-muted h-16 animate-pulse rounded-lg' />}
          >
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  );
}
