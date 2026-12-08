import {
  getDefaultWorkspaceUiMode,
  getWorkspaceUiMode,
  readUrlWorkspaceUiModeOverride,
  resetWorkspaceUiModeForTests,
  setWorkspaceUiMode,
  subscribeWorkspaceUiMode,
  useWorkspaceUiMode,
  WORKSPACE_UI_MODE_STORAGE_KEY,
} from '@/services/workspace/workspacePreference';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { act, renderHook } from '@testing-library/react';

describe('workspacePreference', () => {
  const originalEnv = process.env.APP_DEFAULT_UI_MODE;

  beforeEach(() => {
    delete process.env.APP_DEFAULT_UI_MODE;
    window.localStorage.clear();
    window.history.replaceState({}, '', '/');
    window.location.hash = '';
    resetWorkspaceUiModeForTests();
  });

  afterEach(() => {
    if (originalEnv === undefined) {
      delete process.env.APP_DEFAULT_UI_MODE;
    } else {
      process.env.APP_DEFAULT_UI_MODE = originalEnv;
    }
    window.localStorage.clear();
    window.history.replaceState({}, '', '/');
    window.location.hash = '';
    resetWorkspaceUiModeForTests();
    jest.restoreAllMocks();
  });

  it('defaults to classic and respects APP_DEFAULT_UI_MODE', () => {
    expect(getDefaultWorkspaceUiMode()).toBe('classic');
    expect(getWorkspaceUiMode()).toBe('classic');

    process.env.APP_DEFAULT_UI_MODE = 'workspace';
    resetWorkspaceUiModeForTests();
    expect(getDefaultWorkspaceUiMode()).toBe('workspace');
    expect(getWorkspaceUiMode()).toBe('workspace');

    process.env.APP_DEFAULT_UI_MODE = 'invalid-value';
    resetWorkspaceUiModeForTests();
    expect(getDefaultWorkspaceUiMode()).toBe('classic');
    expect(getWorkspaceUiMode()).toBe('classic');
  });

  it('subscribes rendered consumers and uses the environment default on the server', () => {
    const { result, unmount } = renderHook(() => useWorkspaceUiMode());
    act(() => setWorkspaceUiMode('workspace'));
    expect(result.current).toBe('workspace');
    function ServerReader() {
      return createElement('span', null, useWorkspaceUiMode());
    }
    expect(renderToString(createElement(ServerReader))).toBe('<span>classic</span>');
    unmount();
  });

  it('persists explicit selection and notifies subscribers', () => {
    const listener = jest.fn();
    const unsubscribe = subscribeWorkspaceUiMode(listener);

    setWorkspaceUiMode('workspace');
    expect(getWorkspaceUiMode()).toBe('workspace');
    expect(window.localStorage.getItem(WORKSPACE_UI_MODE_STORAGE_KEY)).toBe('workspace');
    expect(listener).toHaveBeenCalledTimes(1);

    setWorkspaceUiMode('workspace');
    expect(listener).toHaveBeenCalledTimes(1);

    setWorkspaceUiMode('classic');
    expect(getWorkspaceUiMode()).toBe('classic');
    expect(window.localStorage.getItem(WORKSPACE_UI_MODE_STORAGE_KEY)).toBe('classic');
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    setWorkspaceUiMode('workspace');
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('falls back safely when localStorage contains an invalid value or throws', () => {
    window.localStorage.setItem(WORKSPACE_UI_MODE_STORAGE_KEY, 'unknown');
    resetWorkspaceUiModeForTests();
    expect(getWorkspaceUiMode()).toBe('classic');

    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied');
    });

    resetWorkspaceUiModeForTests();
    expect(getWorkspaceUiMode()).toBe('classic');
    expect(() => setWorkspaceUiMode('workspace')).not.toThrow();
    expect(getWorkspaceUiMode()).toBe('workspace');
  });

  it('resolves hash and search URL overrides with hash taking precedence', () => {
    window.history.replaceState({}, '', '/?ui=workspace#/tgdata/processes');
    expect(readUrlWorkspaceUiModeOverride()).toBe('workspace');
    resetWorkspaceUiModeForTests();
    expect(getWorkspaceUiMode()).toBe('workspace');
    expect(window.localStorage.getItem(WORKSPACE_UI_MODE_STORAGE_KEY)).toBe('workspace');

    window.location.hash = '#/tgdata/processes?ui=classic';
    expect(readUrlWorkspaceUiModeOverride()).toBe('classic');
    resetWorkspaceUiModeForTests();
    expect(getWorkspaceUiMode()).toBe('classic');
    expect(window.localStorage.getItem(WORKSPACE_UI_MODE_STORAGE_KEY)).toBe('classic');
  });

  it('falls through invalid hash overrides to a valid search override and restores stored selections', () => {
    window.history.replaceState({}, '', '/?ui=workspace#/processes?ui=invalid');
    expect(readUrlWorkspaceUiModeOverride()).toBe('workspace');
    window.history.replaceState({}, '', '/');
    window.localStorage.setItem(WORKSPACE_UI_MODE_STORAGE_KEY, 'workspace');
    resetWorkspaceUiModeForTests();
    expect(getWorkspaceUiMode()).toBe('workspace');
  });
});
