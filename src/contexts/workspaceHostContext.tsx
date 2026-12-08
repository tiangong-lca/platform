import { createContext, useContext, type ReactNode } from 'react';

export const WorkspaceHostContext = createContext({ mounted: false });
export type WorkspaceSurface = 'none' | 'tab' | 'peek';
export const WorkspaceSurfaceContext = createContext<WorkspaceSurface>('none');
const mountedHost = { mounted: true };

export function WorkspaceSurfaceProvider({
  surface,
  children,
}: {
  surface: WorkspaceSurface;
  children: ReactNode;
}) {
  return <WorkspaceSurfaceContext value={surface}>{children}</WorkspaceSurfaceContext>;
}

export function useWorkspaceSurface(): WorkspaceSurface {
  return useContext(WorkspaceSurfaceContext);
}

export function WorkspaceHostProvider({ children }: { children: ReactNode }) {
  return <WorkspaceHostContext value={mountedHost}>{children}</WorkspaceHostContext>;
}

export function useWorkspaceHost() {
  return useContext(WorkspaceHostContext);
}
