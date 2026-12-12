import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import resolveAccess from '@/access';
import { getCurrentUser as queryCurrentUser, logout as logoutApi } from '@/services/auth';
import { subscribeToPasswordRecovery } from '@/services/auth/recovery';
import {
  bindTaskCenterOwner,
  getTaskCenterIdentityGeneration,
  subscribeToTaskCenterAuthChanges,
} from '@/services/auth/taskCenters';
import {
  getSystemStatus,
  isSystemMaintenanceActive,
  type SystemStatus,
} from '@/services/general/systemStatus';
import { isAnonymousAllowedPath } from '@/services/general/publicRoutePolicy';
import { getSessionSystemRoles } from '@/services/roles/api';
import { reloadBrowserPage } from '@/utils/browserNavigation';

const SYSTEM_ACCESS_BY_ROLE = new Map<string, Auth.CurrentUser['access']>([
  ['admin', 'admin'],
  ['owner', 'admin'],
  ['data_product_manager', 'data_product_manager'],
]);

export interface AuthSessionContextValue {
  currentUser: Auth.CurrentUser | null;
  access: ReturnType<typeof resolveAccess>;
  systemStatus: SystemStatus | null;
  maintenanceActive: boolean;
  initialized: boolean;
  refreshUserInfo: () => Promise<Auth.CurrentUser | null>;
  signOut: () => Promise<void>;
}

const AuthSessionContext = createContext<AuthSessionContextValue | null>(null);

export async function resolveAuthenticatedUser(): Promise<Auth.CurrentUser | null> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const identityGeneration = getTaskCenterIdentityGeneration();
    try {
      const user = await queryCurrentUser();
      if (identityGeneration !== getTaskCenterIdentityGeneration()) continue;
      if (!user) {
        bindTaskCenterOwner(null, identityGeneration);
        return null;
      }
      const roles = await getSessionSystemRoles().catch(() => [] as string[]);
      const access = SYSTEM_ACCESS_BY_ROLE.get(
        roles.find((role) => SYSTEM_ACCESS_BY_ROLE.has(role)) ?? '',
      );
      const canManageSystem = roles.some((role) => ['owner', 'admin', 'member'].includes(role));
      const canReview = roles.some((role) => ['review-admin', 'review-member'].includes(role));
      if (identityGeneration !== getTaskCenterIdentityGeneration()) continue;
      if (!bindTaskCenterOwner(user.userid, identityGeneration)) return null;
      return { ...user, access, canManageSystem, canReview };
    } catch {
      if (identityGeneration !== getTaskCenterIdentityGeneration()) continue;
      bindTaskCenterOwner(null, identityGeneration);
      return null;
    }
  }
  return null;
}

export function AuthSessionProvider({
  children,
  onPasswordRecovery,
}: {
  children: ReactNode;
  onPasswordRecovery?: () => void;
}) {
  const [currentUser, setCurrentUser] = useState<Auth.CurrentUser | null>(null);
  const [systemStatus, setSystemStatus] = useState<SystemStatus | null>(null);
  const [initialized, setInitialized] = useState(false);

  const refreshUserInfo = useCallback(async (): Promise<Auth.CurrentUser | null> => {
    const user = await resolveAuthenticatedUser();
    setCurrentUser(user);
    return user;
  }, []);

  const signOut = useCallback(async () => {
    await logoutApi();
    setCurrentUser(null);
  }, []);

  useEffect(() => {
    const authSubscription = subscribeToTaskCenterAuthChanges(() => {
      reloadBrowserPage(window.location);
    });
    const recoverySubscription = subscribeToPasswordRecovery(() => {
      onPasswordRecovery?.();
    });
    return () => {
      authSubscription?.unsubscribe();
      recoverySubscription?.unsubscribe();
    };
  }, [onPasswordRecovery]);

  useEffect(() => {
    let active = true;

    const bootstrap = async () => {
      const status = await getSystemStatus();
      if (!active) return;
      setSystemStatus(status);

      // Login and recovery must not admit a previously stored user's task
      // centers. A deliberate sign-in in a second tab may switch identities.
      const path = window.location.hash.slice(1).split('?')[0];
      if (isSystemMaintenanceActive(status) || isAnonymousAllowedPath(path)) {
        bindTaskCenterOwner(null);
        setCurrentUser(null);
        setInitialized(true);
        return;
      }

      const user = await resolveAuthenticatedUser();
      if (!active) return;
      setCurrentUser(user);
      setInitialized(true);
    };

    void bootstrap();
    return () => {
      active = false;
    };
  }, []);

  const maintenanceActive = isSystemMaintenanceActive(systemStatus ?? undefined);
  const access = useMemo(
    () => resolveAccess({ currentUser: currentUser ?? undefined }),
    [currentUser],
  );

  const value = useMemo<AuthSessionContextValue>(
    () => ({
      currentUser,
      access,
      systemStatus,
      maintenanceActive,
      initialized,
      refreshUserInfo,
      signOut,
    }),
    [access, currentUser, initialized, maintenanceActive, refreshUserInfo, signOut, systemStatus],
  );

  return <AuthSessionContext.Provider value={value}>{children}</AuthSessionContext.Provider>;
}

export function useAuthSession(): AuthSessionContextValue {
  const ctx = useContext(AuthSessionContext);
  if (!ctx) {
    throw new Error('useAuthSession must be used within AuthSessionProvider');
  }
  return ctx;
}
