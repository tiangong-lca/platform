import { Navigate, Outlet, createHashRouter, useLocation, type RouteObject } from 'react-router';

import { AppShell } from '@/app/layout/AppShell';
import { ALL_DATA_SCOPE_KEYS } from '@/app/navigation';
import { useAuthSession } from '@/app/providers/AuthSessionProvider';
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage';
import { LoginPage } from '@/features/auth/LoginPage';
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage';
import { ContactsPage } from '@/features/datasets/contacts/ContactsPage';
import { FlowpropertiesPage } from '@/features/datasets/flowproperties/FlowpropertiesPage';
import { FlowsPage } from '@/features/datasets/flows/FlowsPage';
import { LifeCycleModelsPage } from '@/features/datasets/lifecyclemodels/LifeCycleModelsPage';
import { ProcessAnalysisPage } from '@/features/datasets/processes/ProcessAnalysisPage';
import { ProcessesPage } from '@/features/datasets/processes/ProcessesPage';
import { SourcesPage } from '@/features/datasets/sources/SourcesPage';
import { UnitgroupsPage } from '@/features/datasets/unitgroups/UnitgroupsPage';
import { OAuthConsentPage } from '@/features/oauth/OAuthConsentPage';
import { AccessDeniedPage } from '@/features/system/AccessDeniedPage';
import { DomainPlaceholderPage } from '@/features/system/DomainPlaceholderPage';
import { NotFoundPage } from '@/features/system/NotFoundPage';
import { SystemMaintenancePage } from '@/features/system/SystemMaintenancePage';
import { WelcomePage } from '@/features/system/WelcomePage';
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
      { path: 'models', element: <LifeCycleModelsPage /> },
      { path: 'processes', element: <ProcessesPage /> },
      ...(scope === 'mydata'
        ? [{ path: 'processes/analysis', element: <ProcessAnalysisPage /> }]
        : []),
      { path: 'flows', element: <FlowsPage /> },
      { path: 'flowproperties', element: <FlowpropertiesPage /> },
      { path: 'unitgroups', element: <UnitgroupsPage /> },
      { path: 'sources', element: <SourcesPage /> },
      { path: 'contacts', element: <ContactsPage /> },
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
            element: <AppShell />,
            children: [
              { path: '/', element: <Navigate to='/welcome' replace /> },
              { path: '/welcome', element: <WelcomePage /> },
              ...buildDatasetScopeRoutes(),
              {
                element: <RequireDataProductManager />,
                children: [
                  {
                    path: '/data-processing',
                    element: <DomainPlaceholderPage title='Data Processing' phase='Phase 6' />,
                  },
                  {
                    path: '/dataset-display-settings',
                    element: (
                      <DomainPlaceholderPage title='Dataset Display Settings' phase='Phase 6' />
                    ),
                  },
                ],
              },
              {
                path: '/displayed-datasets',
                element: <DomainPlaceholderPage title='Displayed Datasets' phase='Phase 6' />,
              },
              {
                path: '/published-results',
                element: <DomainPlaceholderPage title='Published Results' phase='Phase 6' />,
              },
              {
                path: '/data-transfer',
                element: <DomainPlaceholderPage title='Data Transfer' phase='Phase 6' />,
              },
              {
                path: '/review',
                element: <DomainPlaceholderPage title='Review' phase='Phase 6' />,
              },
              {
                path: '/manageSystem',
                element: <DomainPlaceholderPage title='Manage System' phase='Phase 6' />,
              },
              {
                path: '/account',
                element: <DomainPlaceholderPage title='Account' phase='Phase 6' />,
              },
              {
                path: '/team',
                element: <DomainPlaceholderPage title='Teams' phase='Phase 6' />,
              },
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
