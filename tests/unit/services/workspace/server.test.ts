/** @jest-environment ./tests/unit/services/workspace/server.environment.cjs */

import { createElement } from 'react';
import { renderToString } from 'react-dom/server';

jest.mock('@/services/workspace/entityCache', () => ({
  invalidateEntityCache: jest.fn(),
}));

it('uses browser-free workspace defaults, persistence and server hook snapshots', () => {
  expect(typeof window).toBe('undefined');
  expect(typeof document).toBe('undefined');
  const preference = require('@/services/workspace/workspacePreference');
  const store = require('@/services/workspace/workspaceStore');
  const { useInPageToc } = require('@/components/WorkspaceForm/useInPageToc');
  const originalDefault = process.env.APP_DEFAULT_UI_MODE;
  try {
    process.env.APP_DEFAULT_UI_MODE = 'workspace';
    expect(preference.readUrlWorkspaceUiModeOverride()).toBeNull();
    preference.resetWorkspaceUiModeForTests();
    expect(preference.getWorkspaceUiMode()).toBe('workspace');
    store.workspaceActions.setFormMode('pro');
    expect(store.getWorkspaceSnapshot().formMode).toBe('pro');
    store.workspaceActions.resetWorkspace({ preserveFormMode: true });
    expect(store.getWorkspaceSnapshot().formMode).toBe('compact');
    let scroll!: (id: string) => void;
    function Reader() {
      const toc = useInPageToc({ containerRef: { current: null }, enabled: true });
      scroll = toc.scrollToEntry;
      return createElement(
        'span',
        null,
        `${preference.useWorkspaceUiMode()}:${store.useWorkspaceStore().formMode}:${toc.entries.length}`,
      );
    }
    expect(renderToString(createElement(Reader))).toBe('<span>workspace:compact:0</span>');
    expect(() => scroll('missing')).not.toThrow();
  } finally {
    if (originalDefault === undefined) delete process.env.APP_DEFAULT_UI_MODE;
    else process.env.APP_DEFAULT_UI_MODE = originalDefault;
  }
});
