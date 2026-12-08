import {
  ArrowLeftRight,
  BookOpen,
  Boxes,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Database,
  FileText,
  GitBranch,
  Globe,
  HelpCircle,
  Layers,
  LogOut,
  Menu,
  Moon,
  Scale,
  Settings,
  SlidersHorizontal,
  Sun,
  User,
  Users,
  Workflow,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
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
import { LcaTaskCenterDrawer } from '@/features/shell-widgets/LcaTaskCenterDrawer';
import { NotificationDrawer } from '@/features/shell-widgets/NotificationDrawer';
import { cn } from '@/lib/cn';
import { LOCALE_REGISTRY } from '@/services/general/localeRegistry';
import { LOGIN_PATH } from '@/services/general/publicRoutePolicy';
import { getDocumentationUrl } from '@/services/general/runtimeLocale';

const OBJECT_ICONS: Record<DatasetObjectKey, ReactNode> = {
  models: <Workflow className='size-4' />,
  processes: <GitBranch className='size-4' />,
  flows: <Layers className='size-4' />,
  flowproperties: <SlidersHorizontal className='size-4' />,
  unitgroups: <Scale className='size-4' />,
  sources: <FileText className='size-4' />,
  contacts: <Users className='size-4' />,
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
      className='flex flex-col gap-1'
    >
      {primaryItems.map((item) => {
        const isActive = activeObject === item.key;
        const label = intl.formatMessage({ id: item.labelId, defaultMessage: item.defaultLabel });
        return (
          <Link
            key={item.key}
            to={buildObjectNavigationPath(scope, item.key, search)}
            onClick={onSelect}
            aria-current={isActive ? 'page' : undefined}
            title={collapsed ? label : undefined}
            className={cn(
              'flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors',
              isActive
                ? 'bg-primary-subtle text-primary'
                : 'text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
              collapsed && 'justify-center px-2',
            )}
          >
            {OBJECT_ICONS[item.key]}
            {!collapsed && <span className='truncate'>{label}</span>}
          </Link>
        );
      })}

      <div className='mt-3 flex flex-col gap-1'>
        {!collapsed ? (
          <button
            type='button'
            aria-expanded={supportingOpen}
            onClick={() => setSupportingOpen((prev) => !prev)}
            className='text-muted-foreground hover:text-foreground flex items-center justify-between rounded-md px-2.5 py-1.5 text-xs font-semibold tracking-wider uppercase'
          >
            <span className='flex items-center gap-2'>
              <Boxes className='size-3.5' />
              <FormattedMessage id='menu.supportingData' defaultMessage='Supporting Data' />
            </span>
            <ChevronDown
              className={cn('size-3.5 transition-transform', !supportingOpen && '-rotate-90')}
            />
          </button>
        ) : (
          <div className='bg-sidebar-border mx-2 my-1 h-px' />
        )}

        {(collapsed || supportingOpen) &&
          supportingItems.map((item) => {
            const isActive = activeObject === item.key;
            const label = intl.formatMessage({
              id: item.labelId,
              defaultMessage: item.defaultLabel,
            });
            return (
              <Link
                key={item.key}
                to={buildObjectNavigationPath(scope, item.key, search)}
                onClick={onSelect}
                aria-current={isActive ? 'page' : undefined}
                title={collapsed ? label : undefined}
                className={cn(
                  'flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors',
                  isActive
                    ? 'bg-primary-subtle text-primary font-medium'
                    : 'text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
                  collapsed && 'justify-center px-2',
                )}
              >
                {OBJECT_ICONS[item.key]}
                {!collapsed && <span className='truncate'>{label}</span>}
              </Link>
            );
          })}
      </div>
    </nav>
  );
}

function topNavLinkClass(isActive: boolean, isAtlas: boolean): string {
  return cn(
    'flex h-14 items-center gap-1.5 border-b-2 border-transparent px-3 text-sm font-medium transition-colors',
    isActive
      ? isAtlas
        ? 'border-[#e8bc47] text-white'
        : 'border-primary text-primary'
      : isAtlas
        ? 'text-white/70 hover:text-white'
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
  const isAtlas = brandProfile.id === 'atlas';
  const showDataManagerLinks = Boolean(currentUser) && access.canDataProductManager;

  const handleLogout = async () => {
    await signOut();
    navigate(LOGIN_PATH, { replace: true });
  };

  return (
    <div className='bg-background text-foreground flex min-h-screen flex-col'>
      <LCIACacheMonitor />
      <ClassificationCacheMonitor />
      <LocationCacheMonitor />

      <header
        data-testid='pro-layout-global-header'
        className={cn(
          'app-shell-header border-border bg-background/95 sticky top-0 z-40 flex h-14 items-center justify-between gap-3 border-b px-4 backdrop-blur-sm',
        )}
      >
        <div className='flex min-w-0 items-center gap-4'>
          <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
            <SheetTrigger asChild>
              <Button
                variant='ghost'
                size='icon-sm'
                className='tg-pro-layout-mobile-menu-action lg:hidden'
                aria-label={intl.formatMessage({
                  id: 'app.setting.navigationmode',
                  defaultMessage: 'Navigation Mode',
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
                </div>
                {activeScope && (
                  <SidebarLinks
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
            className='tg-global-header-logo flex shrink-0 items-center gap-2.5 rounded-md outline-none focus-visible:ring-2'
          >
            <img src={brandTheme.logo} alt={appTitle} className='h-7 w-7 object-contain' />
            <span className='font-heading text-base font-semibold tracking-tight'>{appTitle}</span>
          </Link>

          <nav
            aria-label={intl.formatMessage({
              id: 'app.setting.navigationmode',
              defaultMessage: 'Navigation Mode',
            })}
            className='hidden items-center gap-1 lg:flex'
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
          <Button
            variant='ghost'
            size='icon-sm'
            data-testid='app-shell-theme-toggle'
            onClick={toggleDarkMode}
            aria-label={intl.formatMessage({
              id: 'app.setting.pagestyle',
              defaultMessage: 'Page style setting',
            })}
          >
            {isDarkMode ? <Sun className='size-4' /> : <Moon className='size-4' />}
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant='ghost'
                size='sm'
                aria-label={intl.formatMessage({ id: 'navBar.lang', defaultMessage: 'Languages' })}
                className='tg-global-language-selector tg-global-language-action gap-1.5 px-2'
              >
                <Globe className='size-4' />
                <span className='hidden text-xs sm:inline'>{locale}</span>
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
                  aria-label={intl.formatMessage({
                    id: 'menu.account.center',
                    defaultMessage: 'Account Center',
                  })}
                  className='tg-global-header-avatar-trigger max-w-44 gap-2 px-2'
                >
                  <User className='size-4 shrink-0' />
                  <span className='truncate'>{currentUser.name || currentUser.email}</span>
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
                <DropdownMenuItem onSelect={() => navigate('/review')}>
                  <FileText className='size-4' />
                  <FormattedMessage id='menu.review' defaultMessage='Review Management' />
                </DropdownMenuItem>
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
                <DropdownMenuItem onSelect={() => navigate('/manageSystem')}>
                  <Settings className='size-4' />
                  <FormattedMessage id='menu.manageSystem' defaultMessage='System Management' />
                </DropdownMenuItem>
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
              'bg-sidebar border-sidebar-border hidden shrink-0 flex-col justify-between border-r p-3 transition-[width] duration-150 lg:flex',
              sidebarCollapsed ? 'w-16' : 'w-60',
            )}
          >
            <SidebarLinks
              scope={activeScope}
              activeObject={activeObject}
              search={location.search}
              collapsed={sidebarCollapsed}
            />
            <div className='border-sidebar-border mt-4 border-t pt-2'>
              <Button
                variant='ghost'
                size='sm'
                className={cn('w-full', sidebarCollapsed ? 'justify-center px-0' : 'justify-start')}
                aria-expanded={!sidebarCollapsed}
                aria-label={intl.formatMessage({
                  id: 'app.setting.navigationmode',
                  defaultMessage: 'Navigation Mode',
                })}
                onClick={() => setSidebarCollapsed((prev) => !prev)}
              >
                {sidebarCollapsed ? (
                  <ChevronRight className='size-4' />
                ) : (
                  <>
                    <ChevronLeft className='size-4' />
                    <span className='text-xs'>
                      <FormattedMessage id='app.settings.close' defaultMessage='Close' />
                    </span>
                  </>
                )}
              </Button>
            </div>
          </aside>
        )}

        <main className='min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8'>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
