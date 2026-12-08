import { useSyncExternalStore } from 'react';
import { readBrowserStorage, writeBrowserStorage } from '@/services/general/browserStorage';

export type WorkspaceUiMode = 'workspace' | 'classic';

export const WORKSPACE_UI_MODE_STORAGE_KEY = 'tiangong.workspace.uiMode';

function parseUiMode(raw: string | null | undefined): WorkspaceUiMode | null {
  if (raw === 'workspace' || raw === 'classic') return raw;
  return null;
}

export function getDefaultWorkspaceUiMode(): WorkspaceUiMode {
  return process.env.APP_DEFAULT_UI_MODE === 'workspace' ? 'workspace' : 'classic';
}

export function readUrlWorkspaceUiModeOverride(): WorkspaceUiMode | null {
  if (typeof window === 'undefined') return null;
  const hash = window.location.hash ?? '';
  const hashQueryIndex = hash.indexOf('?');
  if (hashQueryIndex >= 0) {
    const hashMode = parseUiMode(new URLSearchParams(hash.slice(hashQueryIndex + 1)).get('ui'));
    if (hashMode) return hashMode;
  }
  return parseUiMode(new URLSearchParams(window.location.search ?? '').get('ui'));
}

function resolveInitialUiMode(readBrowser: boolean): WorkspaceUiMode {
  if (!readBrowser) {
    return getDefaultWorkspaceUiMode();
  }
  const urlOverride = readUrlWorkspaceUiModeOverride();
  if (urlOverride) {
    writeBrowserStorage(WORKSPACE_UI_MODE_STORAGE_KEY, urlOverride);
    return urlOverride;
  }
  const stored = parseUiMode(readBrowserStorage(WORKSPACE_UI_MODE_STORAGE_KEY));
  if (stored) {
    return stored;
  }
  return getDefaultWorkspaceUiMode();
}

let currentMode: WorkspaceUiMode = resolveInitialUiMode(typeof window !== 'undefined');
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((listener) => listener());
}

export function getWorkspaceUiMode(): WorkspaceUiMode {
  return currentMode;
}

export function subscribeWorkspaceUiMode(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useWorkspaceUiMode(): WorkspaceUiMode {
  return useSyncExternalStore(subscribeWorkspaceUiMode, getWorkspaceUiMode, () =>
    resolveInitialUiMode(false),
  );
}

export function setWorkspaceUiMode(mode: WorkspaceUiMode): void {
  writeBrowserStorage(WORKSPACE_UI_MODE_STORAGE_KEY, mode);
  if (currentMode === mode) return;
  currentMode = mode;
  notify();
}

export function resetWorkspaceUiModeForTests(): void {
  const nextMode = resolveInitialUiMode(typeof window !== 'undefined');
  currentMode = nextMode;
  notify();
}
