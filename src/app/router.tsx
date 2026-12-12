import { lazy, Suspense, type ComponentType } from 'react';
import { Navigate, Outlet, createHashRouter, useLocation, type RouteObject } from 'react-router';

import { UnsavedChangesProvider } from '@/app/useUnsavedChangesGuard';
import { ALL_DATA_SCOPE_KEYS } from '@/app/navigation';
import { useAuthSession } from '@/app/providers/AuthSessionProvider';
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage';
import { LoginPage } from '@/features/auth/LoginPage';
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage';
import { OAuthConsentPage } from '@/features/oauth/OAuthConsentPage';
import { AccessDeniedPage } from '@/features/system/AccessDeniedPage';
import { NotFoundPage } from '@/features/system/NotFoundPage';
import { SystemMaintenancePage } from '@/features/system/SystemMaintenancePage';
import { WelcomePage } from '@/features/system/WelcomePage';
import { LOGIN_PATH } from '@/services/general/publicRoutePolicy';

// The public sign-in document must not fetch the canvas, solver UI,
// analysis charts or the authenticated workspace just to display a form.
export const routeModules = {
  AppShell: () => import('@/app/layout/AppShell'),
  AccountPage: () => import('@/features/account/AccountPage'),
  DataProcessingPage: () => import('@/features/data-processing/DataProcessingPage'),
  ContactsPage: () => import('@/features/datasets/contacts/ContactsPage'),
  FlowpropertiesPage: () => import('@/features/datasets/flowproperties/FlowpropertiesPage'),
  FlowsPage: () => import('@/features/datasets/flows/FlowsPage'),
  LifeCycleModelsPage: () => import('@/features/datasets/lifecyclemodels/LifeCycleModelsPage'),
  ProcessAnalysisPage: () => import('@/features/datasets/processes/ProcessAnalysisPage'),
  ProcessEditorRoutePage: () => import('@/features/datasets/processes/ProcessesPage'),
  SourcesPage: () => import('@/features/datasets/sources/SourcesPage'),
  UnitgroupsPage: () => import('@/features/datasets/unitgroups/UnitgroupsPage'),
  DatasetDisplaySettingsPage: () => import('@/features/display/DatasetDisplaySettingsPage'),
  DataTransferPage: () => import('@/features/display/DataTransferPage'),
  DisplayedDatasetsPage: () => import('@/features/display/DisplayedDatasetsPage'),
  PublishedResultsPage: () => import('@/features/display/PublishedResultsPage'),
  ManageSystemPage: () => import('@/features/manage-system/ManageSystemPage'),
  ReviewPage: () => import('@/features/review/ReviewPage'),
  TeamsPage: () => import('@/features/teams/TeamsPage'),
};

function deferredPage<Key extends string>(
  load: () => Promise<Record<Key, ComponentType>>,
  name: Key,
) {
  return lazy(async () => ({ default: (await load())[name] }));
}

const AppShell = deferredPage(routeModules.AppShell, 'AppShell');
const AccountPage = deferredPage(routeModules.AccountPage, 'AccountPage');
const DataProcessingPage = deferredPage(routeModules.DataProcessingPage, 'DataProcessingPage');
const ContactsPage = deferredPage(routeModules.ContactsPage, 'ContactsPage');
const FlowpropertiesPage = deferredPage(routeModules.FlowpropertiesPage, 'FlowpropertiesPage');
const FlowsPage = deferredPage(routeModules.FlowsPage, 'FlowsPage');
const LifeCycleModelsPage = deferredPage(routeModules.LifeCycleModelsPage, 'LifeCycleModelsPage');
const ModelEditorRoutePage = deferredPage(routeModules.LifeCycleModelsPage, 'ModelEditorRoutePage');
const ModelViewRoutePage = deferredPage(routeModules.LifeCycleModelsPage, 'ModelViewRoutePage');
const ProcessAnalysisPage = deferredPage(routeModules.ProcessAnalysisPage, 'ProcessAnalysisPage');
const ProcessEditorRoutePage = deferredPage(
  routeModules.ProcessEditorRoutePage,
  'ProcessEditorRoutePage',
);
const ProcessesPage = deferredPage(routeModules.ProcessEditorRoutePage, 'ProcessesPage');
const ProcessViewRoutePage = deferredPage(
  routeModules.ProcessEditorRoutePage,
  'ProcessViewRoutePage',
);
const SourcesPage = deferredPage(routeModules.SourcesPage, 'SourcesPage');
const UnitgroupsPage = deferredPage(routeModules.UnitgroupsPage, 'UnitgroupsPage');
const DatasetDisplaySettingsPage = deferredPage(
  routeModules.DatasetDisplaySettingsPage,
  'DatasetDisplaySettingsPage',
);
const DataTransferPage = deferredPage(routeModules.DataTransferPage, 'DataTransferPage');
const DisplayedDatasetsPage = deferredPage(
  routeModules.DisplayedDatasetsPage,
  'DisplayedDatasetsPage',
);
const PublishedResultsPage = deferredPage(
  routeModules.PublishedResultsPage,
  'PublishedResultsPage',
);
const ManageSystemPage = deferredPage(routeModules.ManageSystemPage, 'ManageSystemPage');
const ReviewPage = deferredPage(routeModules.ReviewPage, 'ReviewPage');
const TeamsPage = deferredPage(routeModules.TeamsPage, 'TeamsPage');

export function MaintenanceGate() {
  const { initialized, maintenanceActive, systemStatus } = useAuthSession();
  if (!initialized) {
    return null;
  }
  if (maintenanceActive && systemStatus) {
    return <SystemMaintenancePage status={systemStatus} />;
  }
  return <Outlet />;
}

export function RequireAuth() {
  const { currentUser } = useAuthSession();
  const location = useLocation();
  if (!currentUser) {
    const returnTo = `${location.pathname}${location.search}`;
    const redirect =
      returnTo === '/' ? LOGIN_PATH : `${LOGIN_PATH}?redirect=${encodeURIComponent(returnTo)}`;
    return <Navigate to={redirect} replace />;
  }
  return <Outlet />;
}

export function RootRedirect() {
  const { search } = useLocation();
  return <Navigate to={`/welcome${search}`} replace />;
}

export function RequireDataProductManager() {
  const { access } = useAuthSession();
  if (!access.canDataProductManager) {
    return <AccessDeniedPage />;
  }
  return <Outlet />;
}

function buildDatasetScopeRoutes(): RouteObject[] {
  return ALL_DATA_SCOPE_KEYS.map((scope) => ({
    path: `/${scope}`,
    children: [
      { index: true, element: <Navigate to={`/${scope}/models`} replace /> },
      { path: 'models', element: <LifeCycleModelsPage key={scope} /> },
      { path: 'models/new', element: <ModelEditorRoutePage key={scope} /> },
      { path: 'models/:id/:version', element: <ModelViewRoutePage key={scope} /> },
      { path: 'models/:id/:version/edit', element: <ModelEditorRoutePage key={scope} /> },
      { path: 'processes', element: <ProcessesPage key={scope} /> },
      { path: 'processes/new', element: <ProcessEditorRoutePage key={scope} /> },
      { path: 'processes/:id/:version', element: <ProcessViewRoutePage key={scope} /> },
      { path: 'processes/:id/:version/edit', element: <ProcessEditorRoutePage key={scope} /> },
      ...(scope === 'mydata'
        ? [{ path: 'processes/analysis', element: <ProcessAnalysisPage /> }]
        : []),
      { path: 'flows', element: <FlowsPage key={scope} /> },
      { path: 'flowproperties', element: <FlowpropertiesPage key={scope} /> },
      { path: 'unitgroups', element: <UnitgroupsPage key={scope} /> },
      { path: 'sources', element: <SourcesPage key={scope} /> },
      { path: 'contacts', element: <ContactsPage key={scope} /> },
    ],
  }));
}

export const appRoutes: RouteObject[] = [
  {
    element: <MaintenanceGate />,
    children: [
      { path: '/oauth/consent', element: <OAuthConsentPage /> },
      {
        path: '/user',
        children: [
          { index: true, element: <Navigate to='/user/login' replace /> },
          { path: 'login', element: <LoginPage /> },
          { path: 'login/password_forgot', element: <ForgotPasswordPage /> },
          { path: 'login/password_reset', element: <ResetPasswordPage /> },
        ],
      },
      {
        element: <RequireAuth />,
        children: [
          {
            element: (
              <UnsavedChangesProvider>
                <Suspense
                  fallback={<div role='progressbar' className='bg-primary h-1 animate-pulse' />}
                >
                  <AppShell />
                </Suspense>
              </UnsavedChangesProvider>
            ),
            children: [
              { path: '/', element: <RootRedirect /> },
              { path: '/welcome', element: <WelcomePage /> },
              ...buildDatasetScopeRoutes(),
              {
                element: <RequireDataProductManager />,
                children: [
                  { path: '/data-processing', element: <DataProcessingPage /> },
                  { path: '/dataset-display-settings', element: <DatasetDisplaySettingsPage /> },
                ],
              },
              { path: '/displayed-datasets', element: <DisplayedDatasetsPage /> },
              { path: '/published-results', element: <PublishedResultsPage /> },
              { path: '/data-transfer', element: <DataTransferPage /> },
              { path: '/review', element: <ReviewPage /> },
              { path: '/manageSystem', element: <ManageSystemPage /> },
              { path: '/account', element: <AccountPage /> },
              { path: '/team', element: <TeamsPage /> },
            ],
          },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
];

export function createAppRouter() {
  return createHashRouter(appRoutes);
}
