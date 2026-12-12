import { Navigate, Outlet, createHashRouter, useLocation, type RouteObject } from 'react-router';

import { UnsavedChangesProvider } from '@/app/useUnsavedChangesGuard';
import { AppShell } from '@/app/layout/AppShell';
import { ALL_DATA_SCOPE_KEYS } from '@/app/navigation';
import { useAuthSession } from '@/app/providers/AuthSessionProvider';
import { AccountPage } from '@/features/account/AccountPage';
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage';
import { LoginPage } from '@/features/auth/LoginPage';
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage';
import { DataProcessingPage } from '@/features/data-processing/DataProcessingPage';
import { ContactsPage } from '@/features/datasets/contacts/ContactsPage';
import { FlowpropertiesPage } from '@/features/datasets/flowproperties/FlowpropertiesPage';
import { FlowsPage } from '@/features/datasets/flows/FlowsPage';
import {
  LifeCycleModelsPage,
  ModelEditorRoutePage,
  ModelViewRoutePage,
} from '@/features/datasets/lifecyclemodels/LifeCycleModelsPage';
import { ProcessAnalysisPage } from '@/features/datasets/processes/ProcessAnalysisPage';
import {
  ProcessEditorRoutePage,
  ProcessesPage,
  ProcessViewRoutePage,
} from '@/features/datasets/processes/ProcessesPage';
import { SourcesPage } from '@/features/datasets/sources/SourcesPage';
import { UnitgroupsPage } from '@/features/datasets/unitgroups/UnitgroupsPage';
import { DatasetDisplaySettingsPage } from '@/features/display/DatasetDisplaySettingsPage';
import { DataTransferPage } from '@/features/display/DataTransferPage';
import { DisplayedDatasetsPage } from '@/features/display/DisplayedDatasetsPage';
import { PublishedResultsPage } from '@/features/display/PublishedResultsPage';
import { ManageSystemPage } from '@/features/manage-system/ManageSystemPage';
import { OAuthConsentPage } from '@/features/oauth/OAuthConsentPage';
import { ReviewPage } from '@/features/review/ReviewPage';
import { AccessDeniedPage } from '@/features/system/AccessDeniedPage';
import { NotFoundPage } from '@/features/system/NotFoundPage';
import { SystemMaintenancePage } from '@/features/system/SystemMaintenancePage';
import { WelcomePage } from '@/features/system/WelcomePage';
import { TeamsPage } from '@/features/teams/TeamsPage';
import { LOGIN_PATH } from '@/services/general/publicRoutePolicy';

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
                <AppShell />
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
