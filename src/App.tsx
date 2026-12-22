import { useCallback, useMemo } from 'react';
import { RouterProvider } from 'react-router';

import { AppIntlProvider } from '@/app/providers/AppIntlProvider';
import { AuthSessionProvider } from '@/app/providers/AuthSessionProvider';
import { QueryProvider } from '@/app/providers/QueryProvider';
import { ThemeProvider, useTheme } from '@/app/providers/ThemeProvider';
import { createAppRouter } from '@/app/router';
import { ValidationIssueDialogHost } from '@/components/shared/ValidationIssueDialog';
import {
  AppBootMarker,
  StaticFallbackErrorBoundary,
} from '@/components/SystemMaintenance/AppBootBoundary';
import { AppToaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';

function AppInner() {
  const { theme } = useTheme();
  const router = useMemo(() => createAppRouter(), []);
  const handlePasswordRecovery = useCallback(() => {
    void router.navigate('/user/login/password_reset', { replace: true });
  }, [router]);

  return (
    <TooltipProvider>
      <AuthSessionProvider onPasswordRecovery={handlePasswordRecovery}>
        <AppToaster theme={theme} />
        <ValidationIssueDialogHost />
        <RouterProvider router={router} />
      </AuthSessionProvider>
    </TooltipProvider>
  );
}

export function App() {
  return (
    <StaticFallbackErrorBoundary>
      <AppBootMarker>
        <ThemeProvider>
          <AppIntlProvider>
            <QueryProvider>
              <AppInner />
            </QueryProvider>
          </AppIntlProvider>
        </ThemeProvider>
      </AppBootMarker>
    </StaticFallbackErrorBoundary>
  );
}

export default App;
