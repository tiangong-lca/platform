import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import {
  WorkspaceHostProvider,
  WorkspaceSurfaceContext,
  useWorkspaceHost,
  useWorkspaceSurface,
} from '@/contexts/workspaceHostContext';
import { getProcessDetail } from '@/services/processes/api';
import { serializeDraftSnapshot } from '@/services/workspace/draftSnapshot';
import * as entityCache from '@/services/workspace/entityCache';
import {
  getWorkspaceSnapshot,
  subscribeWorkspace,
  useWorkspaceStore,
  workspaceActions as actions,
} from '@/services/workspace/workspaceStore';
import { act, renderHook } from '@testing-library/react';

type PeekItem = import('@/services/workspace/types').PeekItem;
type WorkspaceIssue = import('@/services/workspace/types').WorkspaceIssue;

jest.mock('@/services/lifeCycleModels/api', () => ({ getLifeCycleModelDetail: jest.fn() }));
jest.mock('@/services/processes/api', () => ({ getProcessDetail: jest.fn() }));
jest.mock('@/services/flows/api', () => ({}));
jest.mock('@/services/flowproperties/api', () => ({}));
jest.mock('@/services/unitgroups/api', () => ({}));
jest.mock('@/services/contacts/api', () => ({}));
jest.mock('@/services/sources/api', () => ({}));

const open = (id = 'a', mode: 'view' | 'edit' = 'view') =>
  actions.openEntity({ type: 'process', id, version: '01.00.000', lang: 'en', mode, title: id });
const tab = (key: string) => getWorkspaceSnapshot().tabs.find((item) => item.key === key)!;
const exchange = (key: string, internalId = '0'): PeekItem => ({
  kind: 'exchange',
  processTabKey: key,
  internalId,
  label: internalId,
});
const dirty = (key: string) => actions.updateTabMeta(key, { dirty: true });
const deferred = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};

beforeEach(() => {
  window.localStorage.removeItem('tiangong.workspace.formMode');
  actions.resetWorkspace();
  jest.clearAllMocks();
});

afterEach(() => {
  jest.restoreAllMocks();
  actions.resetWorkspace();
});

describe('workspace tabs and navigation', () => {
  it('opens a workspace, reuses a tab and upgrades view to edit without losing a draft', () => {
    const key = open();
    dirty(key);
    actions.setActiveSection(key, 'exchanges');
    expect(open('a', 'edit')).toBe(key);
    open('a', 'view');
    expect(getWorkspaceSnapshot()).toMatchObject({ isOpen: true, activeTabKey: key });
    expect(getWorkspaceSnapshot().tabs).toHaveLength(1);
    expect(tab(key)).toMatchObject({
      mode: 'edit',
      dirty: true,
      activeSection: 'exchanges',
      saving: false,
    });
  });

  it('keeps entity types and versions in separate tabs', () => {
    open();
    actions.openEntity({ type: 'flow', id: 'a', version: '01.00.000', lang: 'de', mode: 'view' });
    actions.openEntity({
      type: 'process',
      id: 'a',
      version: '02.00.000',
      lang: 'en',
      mode: 'view',
    });
    expect(getWorkspaceSnapshot().tabs).toHaveLength(3);
  });

  it('tracks the reference path and truncates breadcrumbs when revisiting ancestors', () => {
    const first = open();
    const second = actions.openEntity({
      type: 'flow',
      id: 'b',
      version: '01.00.000',
      lang: 'en',
      mode: 'view',
      fromTabKey: first,
    });
    const third = actions.openEntity({
      type: 'unitgroup',
      id: 'c',
      version: '01.00.000',
      lang: 'en',
      mode: 'view',
      fromTabKey: second,
    });
    expect(getWorkspaceSnapshot().breadcrumb.map((item) => item.entityKey)).toEqual([
      first,
      second,
      third,
    ]);
    actions.setActiveTab(second);
    expect(getWorkspaceSnapshot().breadcrumb.map((item) => item.entityKey)).toEqual([
      first,
      second,
    ]);
    actions.openEntity({
      type: 'contact',
      id: 'd',
      version: '01.00.000',
      lang: 'en',
      mode: 'view',
      fromTabKey: first,
    });
    expect(getWorkspaceSnapshot().breadcrumb.map((item) => item.label)).toEqual(['a', 'd']);
    actions.updateTabMeta(first, { title: 'Renamed' });
    expect(getWorkspaceSnapshot().breadcrumb[0].label).toBe('Renamed');
    open('standalone');
    expect(getWorkspaceSnapshot().breadcrumb.map((item) => item.label)).toEqual(['standalone']);
    open();
    expect(getWorkspaceSnapshot().breadcrumb).toHaveLength(1);
  });

  it('starts a reference path from an open parent outside the current breadcrumbs', () => {
    const first = open();
    const second = open('b');
    actions.setActiveTab(first);
    actions.openEntity({
      type: 'flow',
      id: 'c',
      version: '01.00.000',
      lang: 'en',
      mode: 'view',
      fromTabKey: second,
    });
    expect(getWorkspaceSnapshot().breadcrumb.map((item) => item.label)).toEqual(['b', 'c']);
  });

  it('forwards optional permissions and refreshes supplied metadata on reuse', () => {
    const options = {
      type: 'process' as const,
      id: 'a',
      version: '01.00.000',
      lang: 'fr',
      mode: 'view' as const,
      disabled: true,
      hideReviewButton: true,
      actionFrom: 'modelResult' as const,
      dataSource: 'tg',
      canEdit: false,
    };
    const key = actions.openEntity(options);
    actions.openEntity({ ...options, disabled: false, canEdit: true, title: 'Updated' });
    expect(tab(key)).toMatchObject({
      ...options,
      key,
      disabled: false,
      canEdit: true,
      title: 'Updated',
    });
  });

  it('minimizes and restores while preserving the tabs and drafts', () => {
    const first = open();
    open('b');
    dirty(first);
    const tabs = getWorkspaceSnapshot().tabs;
    actions.minimizeWorkspace();
    expect(getWorkspaceSnapshot().isOpen).toBe(false);
    actions.restoreWorkspace();
    expect(getWorkspaceSnapshot()).toMatchObject({ isOpen: true });
    expect(getWorkspaceSnapshot().tabs).toBe(tabs);
  });

  it('closes active and inactive tabs, cleans controllers and selects a remaining tab', () => {
    const first = open();
    const second = open('b');
    const third = open('c');
    actions.registerController(first, { save: jest.fn() });
    actions.closeTab(first);
    expect(actions.getController(first)).toBeUndefined();
    expect(getWorkspaceSnapshot()).toMatchObject({ activeTabKey: third });
    actions.closeTab(third);
    expect(getWorkspaceSnapshot()).toMatchObject({ activeTabKey: second });
    actions.closeTab(second);
    expect(getWorkspaceSnapshot()).toMatchObject({
      tabs: [],
      activeTabKey: null,
      breadcrumb: [],
    });
  });

  it('falls back to the preceding tab and ignores nonexistent keys', () => {
    const first = open();
    const second = open('b');
    actions.closeTab(second);
    expect(getWorkspaceSnapshot().activeTabKey).toBe(first);
    const before = getWorkspaceSnapshot();
    actions.closeTab('missing');
    actions.setActiveTab('missing');
    actions.updateTabMeta('missing', { dirty: true });
    expect(getWorkspaceSnapshot()).toBe(before);
  });

  it('preserves the current reference path when an unrelated tab closes', () => {
    const unrelated = open('other');
    const root = open();
    actions.setActiveTab(root);
    open('b');
    const before = getWorkspaceSnapshot().breadcrumb.filter((item) => item.entityKey !== unrelated);
    actions.closeTab(unrelated);
    expect(getWorkspaceSnapshot().breadcrumb).toEqual(before);
  });
});

describe('peek and issue navigation', () => {
  it('uses the canonical authoring language when opening an issue without an active tab', () => {
    actions.focusIssue({
      id: 'unopened',
      entityKey: 'flow:unopened:1',
      source: 'sdk',
      severity: 'error',
      message: 'Fix',
    });
    expect(tab('flow:unopened:1')).toMatchObject({ lang: 'en', mode: 'view' });
  });
  it('replaces, pushes, truncates and closes the preview stack', () => {
    const key = open();
    const root: PeekItem = {
      kind: 'entity',
      entityKey: key,
      type: 'process',
      id: 'a',
      version: '01.00.000',
      lang: 'en',
      mode: 'view',
      label: 'A',
    };
    actions.openPeek(root);
    actions.pushPeek(exchange(key));
    actions.pushPeek(exchange(key, '1'));
    expect(getWorkspaceSnapshot().peekStack).toHaveLength(3);
    actions.popPeekTo(-1);
    actions.popPeekTo(1.5);
    actions.popPeekTo(3);
    expect(getWorkspaceSnapshot().peekStack).toHaveLength(3);
    actions.popPeekTo(1);
    expect(getWorkspaceSnapshot().peekStack).toEqual([root, exchange(key)]);
    actions.openPeek(root);
    expect(getWorkspaceSnapshot().peekStack).toEqual([root]);
    actions.closePeek();
    expect(getWorkspaceSnapshot().peekStack).toEqual([]);
  });

  it('closes stale Peek when opening or switching tabs, but keeps it on active-tab reselection', () => {
    const first = open();
    const second = open('b');
    actions.openPeek(exchange(second));
    const before = getWorkspaceSnapshot();
    actions.setActiveTab(second);
    expect(getWorkspaceSnapshot()).toBe(before);
    actions.setActiveTab(first);
    expect(getWorkspaceSnapshot().peekStack).toEqual([]);
    actions.openPeek(exchange(first));
    open();
    expect(getWorkspaceSnapshot().peekStack).toEqual([]);
    actions.openPeek(exchange(first));
    open('c');
    expect(getWorkspaceSnapshot().peekStack).toEqual([]);
  });

  it('routes references from lists to tabs, from tabs to Peek, and from Peek to its stack', () => {
    const options = {
      type: 'contact' as const,
      id: 'person',
      version: '01.00.000',
      lang: 'de',
      mode: 'edit' as const,
      title: 'Person',
    };
    const key = actions.openEntityFromSurface('none', options);
    expect(tab(key)).toMatchObject(options);
    actions.openPeek(exchange(key));
    expect(actions.openEntityFromSurface('tab', options)).toBe(key);
    expect(getWorkspaceSnapshot().peekStack).toEqual([
      {
        kind: 'entity',
        entityKey: key,
        type: 'contact',
        id: 'person',
        version: options.version,
        lang: 'de',
        mode: 'view',
        label: 'Person',
      },
    ]);
    const nestedKey = actions.openEntityFromSurface('peek', {
      ...options,
      id: 'nested',
      title: '',
    });
    expect(getWorkspaceSnapshot().tabs).toHaveLength(1);
    expect(getWorkspaceSnapshot().peekStack).toHaveLength(2);
    expect(getWorkspaceSnapshot().peekStack[1]).toMatchObject({
      entityKey: nestedKey,
      id: 'nested',
      mode: 'view',
      label: 'nested',
    });
  });

  it('opens exchange issues after clearing stale Peek', () => {
    const first = open();
    const second = open('b');
    const issue: WorkspaceIssue = {
      id: 'issue',
      entityKey: first,
      source: 'sdk',
      severity: 'error',
      message: 'Fix exchange',
      exchangeInternalId: '7',
    };
    actions.focusIssue(issue);
    expect(getWorkspaceSnapshot()).toMatchObject({
      activeTabKey: first,
      peekStack: [{ kind: 'exchange', processTabKey: first, internalId: '7' }],
    });
    actions.openPeek(exchange(second));
    actions.focusIssue({ ...issue, entityKey: 'process:new:01.00.000' });
    expect(getWorkspaceSnapshot().peekStack).toEqual([
      {
        kind: 'exchange',
        processTabKey: 'process:new:01.00.000',
        internalId: '7',
        label: 'Fix exchange',
      },
    ]);
  });

  it('removes exchange previews belonging to a closed process tab', () => {
    const first = open();
    const second = open('b');
    actions.openPeek(exchange(first));
    actions.pushPeek(exchange(second));
    actions.closeTab(first);
    expect(getWorkspaceSnapshot().peekStack).toEqual([exchange(second)]);
  });

  it('focuses the issue tab, section, exchange and controller', () => {
    const key = open();
    open('b');
    const focusIssue = jest.fn();
    actions.registerController(key, { save: jest.fn(), focusIssue });
    const issue: WorkspaceIssue = {
      id: 'issue',
      entityKey: key,
      source: 'sdk',
      severity: 'error',
      message: 'Missing amount',
      tabName: 'exchanges',
      exchangeInternalId: '0',
    };
    actions.minimizeWorkspace();
    actions.focusIssue(issue);
    expect(getWorkspaceSnapshot()).toMatchObject({ isOpen: true, activeTabKey: key });
    expect(tab(key).activeSection).toBe('exchanges');
    expect(getWorkspaceSnapshot().peekStack[0]).toMatchObject({
      kind: 'exchange',
      processTabKey: key,
      internalId: '0',
    });
    expect(focusIssue).toHaveBeenCalledWith(issue);
  });

  it('opens a missing issue entity with the current language and ignores invalid identities', () => {
    actions.openEntity({ type: 'flow', id: 'a', version: '01.00.000', lang: 'de', mode: 'view' });
    const issue: WorkspaceIssue = {
      id: 'issue',
      entityKey: 'contact:b:01.00.000',
      severity: 'warning',
      source: 'refcheck',
      message: 'Check contact',
    };
    actions.focusIssue(issue);
    expect(tab(issue.entityKey)).toMatchObject({ type: 'contact', lang: 'de', mode: 'view' });
    const before = getWorkspaceSnapshot();
    actions.focusIssue({ ...issue, entityKey: 'invalid' });
    expect(getWorkspaceSnapshot()).toBe(before);
  });
});

describe('controllers and saving', () => {
  it('notifies controller changes and protects a replacement from stale unregister callbacks', () => {
    const key = open();
    const first = { save: jest.fn() };
    const second = { save: jest.fn() };
    const revision = getWorkspaceSnapshot().revision;
    const unregisterFirst = actions.registerController(key, first);
    const unregisterSecond = actions.registerController(key, second);
    unregisterFirst();
    expect(actions.getController(key)).toBe(second);
    expect(getWorkspaceSnapshot().revision).toBe(revision + 2);
    unregisterSecond();
    expect(actions.getController(key)).toBeUndefined();
  });

  it('saves only registered dirty tabs sequentially and counts failures without stopping', async () => {
    const keys = ['a', 'b', 'c', 'unregistered', 'clean'].map((id) => open(id));
    keys.slice(0, 4).forEach(dirty);
    const first = deferred<boolean>();
    const saveFirst = jest.fn(() => first.promise);
    const saveSecond = jest.fn(async () => false);
    const saveThird = jest.fn(async () => {
      throw new Error('offline');
    });
    const saveClean = jest.fn(async () => true);
    actions.registerController(keys[0], { save: saveFirst });
    actions.registerController(keys[1], { save: saveSecond });
    actions.registerController(keys[2], { save: saveThird });
    actions.registerController(keys[4], { save: saveClean });
    const cacheRevision = entityCache.getEntityCacheRevision();
    const saving = actions.saveAllDirtyTabs();
    await Promise.resolve();
    expect(saveFirst).toHaveBeenCalledTimes(1);
    expect(saveSecond).not.toHaveBeenCalled();
    expect(tab(keys[0]).saving).toBe(true);
    first.resolve(true);
    expect(await saving).toEqual({ saved: 1, failed: 2 });
    expect(entityCache.getEntityCacheRevision()).toBe(cacheRevision + 1);
    expect(tab(keys[0])).toMatchObject({ dirty: false, saving: false });
    expect(tab(keys[1])).toMatchObject({ dirty: true, saving: false });
    expect(tab(keys[2])).toMatchObject({ dirty: true, saving: false });
    expect(saveClean).not.toHaveBeenCalled();
  });

  it('invalidates an actual cached detail only after a successful save', async () => {
    const key = open();
    (getProcessDetail as jest.Mock).mockResolvedValue({
      data: { json: { processDataSet: {} } },
      success: true,
    });
    await entityCache.fetchEntityDetailCached('process', 'a', '01.00.000');
    actions.registerController(key, { save: async () => true });
    await actions.saveTab(key);
    await entityCache.fetchEntityDetailCached('process', 'a', '01.00.000');
    expect(getProcessDetail).toHaveBeenCalledTimes(2);
  });

  it('deduplicates saves and preserves edits made while saving', async () => {
    const key = open();
    dirty(key);
    const result = deferred<boolean>();
    const save = jest.fn(() => result.promise);
    actions.registerController(key, { save });
    const first = actions.saveTab(key);
    expect(actions.saveTab(key)).toBe(first);
    dirty(key);
    result.resolve(true);
    expect(await first).toBe(true);
    expect(save).toHaveBeenCalledTimes(1);
    expect(tab(key)).toMatchObject({ dirty: true, saving: false });
  });

  it.each(['close', 'reset'] as const)(
    'does not update a reopened tab after %s during a pending save',
    async (action) => {
      const key = open();
      const result = deferred<boolean>();
      actions.registerController(key, { save: () => result.promise });
      const saving = actions.saveTab(key);
      if (action === 'close') actions.closeTab(key);
      else actions.resetWorkspace();
      open();
      dirty(key);
      result.resolve(true);
      await saving;
      expect(tab(key)).toMatchObject({ dirty: true, saving: false });
    },
  );

  it('skips remaining bulk-save targets after a reset', async () => {
    const first = open();
    const second = open('b');
    [first, second].forEach(dirty);
    actions.registerController(first, {
      save: async () => {
        actions.resetWorkspace();
        return true;
      },
    });
    const save = jest.fn(async () => true);
    actions.registerController(second, { save });
    expect(await actions.saveAllDirtyTabs()).toEqual({ saved: 1, failed: 0 });
    expect(save).not.toHaveBeenCalled();
  });

  it('does not bulk-save a replacement draft opened under an old target key', async () => {
    const first = open();
    const second = open('b');
    [first, second].forEach(dirty);
    const replacementSave = jest.fn(async () => true);
    actions.registerController(first, {
      save: async () => {
        actions.closeTab(second);
        open('b');
        dirty(second);
        actions.registerController(second, { save: replacementSave });
        return true;
      },
    });
    actions.registerController(second, { save: async () => true });
    expect(await actions.saveAllDirtyTabs()).toEqual({ saved: 1, failed: 0 });
    expect(replacementSave).not.toHaveBeenCalled();
    expect(tab(second).dirty).toBe(true);
  });

  it('returns false without a controller and reports an empty bulk save', async () => {
    const key = open();
    expect(await actions.saveTab(key)).toBe(false);
    expect(await actions.saveTab('missing')).toBe(false);
    expect(await actions.saveAllDirtyTabs()).toEqual({ saved: 0, failed: 0 });
  });
});

describe('external store and host context', () => {
  it('uses a stable compact server snapshot independently of browser state', () => {
    actions.setFormMode('pro');
    function ServerReader() {
      return createElement('span', null, useWorkspaceStore().formMode);
    }
    expect(renderToString(createElement(ServerReader))).toBe('<span>compact</span>');
  });
  it('holds stable immutable snapshots and supports unsubscribing', () => {
    const first = getWorkspaceSnapshot();
    expect(getWorkspaceSnapshot()).toBe(first);
    const listener = jest.fn();
    const unsubscribe = subscribeWorkspace(listener);
    open();
    expect(first.tabs).toEqual([]);
    const oldTabs = getWorkspaceSnapshot().tabs;
    dirty(oldTabs[0].key);
    expect(oldTabs[0].dirty).toBe(false);
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    actions.setCmdkOpen(true);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('renders snapshots and object-valued selectors without unstable snapshot loops', () => {
    const all = renderHook(() => useWorkspaceStore());
    const selected = renderHook(() => useWorkspaceStore((state) => ({ open: state.isOpen })));
    act(() => {
      open();
      actions.setProblemsOpen(true);
      actions.setCmdkOpen(true);
    });
    expect(all.result.current).toMatchObject({ isOpen: true, problemsOpen: true, cmdkOpen: true });
    expect(selected.result.current).toEqual({ open: true });
    act(() => actions.resetWorkspace());
    expect(all.result.current).toMatchObject({
      isOpen: false,
      tabs: [],
      breadcrumb: [],
      peekStack: [],
      problemsOpen: false,
      cmdkOpen: false,
    });
    all.unmount();
    selected.unmount();
  });

  it('defaults to an unmounted host and detects a provider', () => {
    const outside = renderHook(() => useWorkspaceHost());
    const inside = renderHook(() => useWorkspaceHost(), { wrapper: WorkspaceHostProvider });
    expect(outside.result.current).toEqual({ mounted: false });
    expect(inside.result.current).toEqual({ mounted: true });
  });
});

it('defaults the workspace surface to none and exposes each provided surface', () => {
  expect(renderHook(() => useWorkspaceSurface()).result.current).toBe('none');
  for (const surface of ['tab', 'peek'] as const) {
    const { result, unmount } = renderHook(() => useWorkspaceSurface(), {
      wrapper: ({ children }) =>
        createElement(WorkspaceSurfaceContext, { value: surface }, children),
    });
    expect(result.current).toBe(surface);
    unmount();
  }
});

describe('draftSnapshot and save revision guard', () => {
  it('treats auto-seeded empty language stubs as unchanged while preserving real values', () => {
    const persisted = {
      processDataSet: {
        processInformation: {
          dataSetInformation: {
            name: {
              baseName: { '@xml:lang': 'zh', '#text': '铝锭' },
            },
            'common:generalComment': { '@xml:lang': 'en', '#text': 'Primary aluminium' },
          },
        },
        modellingAndValidation: {
          completeness: {
            completenessProductModel: 'All relevant flows quantified',
          },
        },
        administrativeInformation: {
          dataEntryBy: {
            'common:timeStamp': '2026-12-06T08:00:00Z',
          },
          publicationAndOwnership: {
            'common:copyright': false,
          },
        },
        exchanges: {
          exchange: [{ meanAmount: 0 }],
        },
      },
    };
    const mountedWithAutoSeededStubs = {
      processDataSet: {
        processInformation: {
          dataSetInformation: {
            name: {
              baseName: [{ '@xml:lang': 'zh', '#text': '铝锭' }, { '@xml:lang': 'en' }],
            },
            'common:generalComment': [
              { '@xml:lang': 'zh', '#text': '   ' },
              { '@xml:lang': 'en', '#text': 'Primary aluminium' },
            ],
          },
        },
        modellingAndValidation: {
          completeness: {
            completenessProductModel: 'All relevant flows quantified',
          },
        },
        administrativeInformation: {
          'common:commissionerAndGoal': {
            'common:intendedApplications': [{ '@xml:lang': 'zh' }, { '@xml:lang': 'en' }],
          },
          dataEntryBy: {
            'common:timeStamp': '2026-12-06T09:99:99Z',
          },
          publicationAndOwnership: {
            'common:copyright': false,
          },
        },
        exchanges: {
          exchange: [{ meanAmount: 0 }],
        },
      },
    };
    expect(serializeDraftSnapshot(mountedWithAutoSeededStubs)).toBe(
      serializeDraftSnapshot(persisted),
    );

    const editedText = structuredClone(persisted);
    (editedText.processDataSet.processInformation.dataSetInformation.name.baseName as any) = [
      { '@xml:lang': 'zh', '#text': '铝锭' },
      { '@xml:lang': 'en', '#text': 'Aluminium ingot' },
    ];
    expect(serializeDraftSnapshot(editedText)).not.toBe(serializeDraftSnapshot(persisted));

    const removedText = structuredClone(persisted) as any;
    delete removedText.processDataSet.processInformation.dataSetInformation[
      'common:generalComment'
    ];
    expect(serializeDraftSnapshot(removedText)).not.toBe(serializeDraftSnapshot(persisted));

    const flippedZeroAndFalse = {
      processDataSet: {
        ...persisted.processDataSet,
        administrativeInformation: {
          ...persisted.processDataSet.administrativeInformation,
          publicationAndOwnership: { 'common:copyright': true },
        },
        exchanges: { exchange: [{ meanAmount: 1 }] },
      },
    };
    expect(serializeDraftSnapshot(flippedZeroAndFalse)).not.toBe(serializeDraftSnapshot(persisted));

    const annualPersisted = {
      processDataSet: {
        modellingAndValidation: {
          dataSourcesTreatmentAndRepresentativeness: {
            annualSupplyOrProductionVolume: { '@xml:lang': 'en', '#text': '100 old suffix' },
          },
        },
      },
    };
    const annualMountedNormalized = {
      processDataSet: {
        modellingAndValidation: {
          dataSourcesTreatmentAndRepresentativeness: {
            annualSupplyOrProductionVolume: [
              { '@xml:lang': 'en', '#text': '100 kg Steel' },
              { '@xml:lang': 'zh', '#text': '100 kg 钢材' },
            ],
          },
        },
      },
    };
    const annualEditedNumber = {
      processDataSet: {
        modellingAndValidation: {
          dataSourcesTreatmentAndRepresentativeness: {
            annualSupplyOrProductionVolume: [
              { '@xml:lang': 'en', '#text': '250 kg Steel' },
              { '@xml:lang': 'zh', '#text': '250 kg 钢材' },
            ],
          },
        },
      },
    };
    const annualCleared = {
      processDataSet: {
        modellingAndValidation: {
          dataSourcesTreatmentAndRepresentativeness: {
            annualSupplyOrProductionVolume: [],
          },
        },
      },
    };
    expect(serializeDraftSnapshot(annualMountedNormalized)).toBe(
      serializeDraftSnapshot(annualPersisted),
    );
    expect(serializeDraftSnapshot(annualEditedNumber)).not.toBe(
      serializeDraftSnapshot(annualPersisted),
    );
    expect(serializeDraftSnapshot(annualCleared)).not.toBe(serializeDraftSnapshot(annualPersisted));
  });

  it('clears dirty on save when only saving status updates, while preserving newer edits mid-save', async () => {
    const key = open('guard-test', 'edit');
    const firstSave = deferred<boolean>();
    actions.registerController(key, { save: () => firstSave.promise });
    actions.updateTabMeta(key, { dirty: true, draftSignature: 'sig-1' });

    const savingPromise = actions.saveTab(key);
    actions.updateTabMeta(key, { dirty: true, saving: true, draftSignature: 'sig-1' });
    firstSave.resolve(true);
    await expect(savingPromise).resolves.toBe(true);
    expect(tab(key)).toMatchObject({ dirty: false, saving: false });

    const secondSave = deferred<boolean>();
    actions.registerController(key, { save: () => secondSave.promise });
    actions.updateTabMeta(key, { dirty: true, draftSignature: 'sig-1' });
    const concurrentSavePromise = actions.saveTab(key);
    actions.updateTabMeta(key, { dirty: true, draftSignature: 'sig-2' });
    secondSave.resolve(true);
    await expect(concurrentSavePromise).resolves.toBe(true);
    expect(tab(key)).toMatchObject({ dirty: true, saving: false });
  });
});

describe('workspace form mode', () => {
  const storageKey = 'tiangong.workspace.formMode';
  const loadMode = () => {
    let mode: string | undefined;
    jest.isolateModules(() => {
      mode = jest
        .requireActual('@/services/workspace/workspaceStore')
        .getWorkspaceSnapshot().formMode;
    });
    return mode;
  };

  it.each([null, 'compact', 'pro', 'invalid'])(
    'loads only a valid stored mode (%s), defaulting to compact',
    (stored) => {
      if (stored !== null) window.localStorage.setItem(storageKey, stored);
      expect(loadMode()).toBe(stored === 'pro' ? 'pro' : 'compact');
    },
  );

  it('persists mode changes across reloads while reset uses the SSR-safe compact default', () => {
    expect(getWorkspaceSnapshot().formMode).toBe('compact');
    actions.setFormMode('pro');
    expect(getWorkspaceSnapshot().formMode).toBe('pro');
    expect(window.localStorage.getItem(storageKey)).toBe('pro');
    expect(loadMode()).toBe('pro');
    actions.resetWorkspace();
    expect(getWorkspaceSnapshot().formMode).toBe('compact');
    expect(window.localStorage.getItem(storageKey)).toBe('pro');
    actions.setFormMode('compact');
    expect(loadMode()).toBe('compact');
  });

  it('keeps working when storage reads and writes are denied', () => {
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('Storage denied');
    });
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('Storage denied');
    });
    expect(loadMode()).toBe('compact');
    expect(() => actions.setFormMode('pro')).not.toThrow();
    expect(getWorkspaceSnapshot().formMode).toBe('pro');
  });

  it('returns every edit tab to a visible section while retaining issue sections and view tabs', () => {
    const advanced = { key: 'validation', label: 'Validation', advanced: true };
    const first = open('first', 'edit');
    const issue = open('issue', 'edit');
    const view = open('view');
    const noFallback = open('no-fallback', 'edit');
    const issueFallback = open('issue-fallback', 'edit');
    actions.setFormMode('pro');
    for (const key of [first, issue, view]) {
      actions.updateTabMeta(key, {
        activeSection: 'validation',
        sections: [
          { key: 'data', label: 'Data' },
          { ...advanced, issueCount: key === issue ? 1 : 0 },
        ],
      });
    }
    actions.updateTabMeta(noFallback, { activeSection: 'validation', sections: [advanced] });
    actions.updateTabMeta(issueFallback, {
      activeSection: 'validation',
      sections: [
        advanced,
        { key: 'compliance', label: 'Compliance', advanced: true, issueCount: 2 },
      ],
    });
    actions.setFormMode('compact');
    expect(tab(first).activeSection).toBe('data');
    expect(tab(issue).activeSection).toBe('validation');
    expect(tab(view).activeSection).toBe('validation');
    expect(tab(noFallback).activeSection).toBe('validation');
    expect(tab(issueFallback).activeSection).toBe('compliance');
    expect(getWorkspaceSnapshot().tabs.every((item) => !item.dirty)).toBe(true);
  });

  it.each([
    ['sdk', 'validation', undefined, 'edit', 'pro'],
    ['sdk', 'data', undefined, 'edit', 'compact'],
    ['refcheck', 'data', undefined, 'edit', 'pro'],
    ['version', undefined, undefined, 'edit', 'pro'],
    ['refcheck', 'exchanges', '0', 'edit', 'compact'],
    ['version', 'exchanges', '0', 'edit', 'compact'],
    ['sdk', 'validation', undefined, 'view', 'compact'],
    ['refcheck', undefined, undefined, 'view', 'compact'],
  ] as const)(
    'focuses %s issues in %s (exchange %s, %s) with mode %s',
    (source, tabName, exchangeInternalId, mode, expected) => {
      const key = open('focus', mode);
      actions.updateTabMeta(key, {
        sections: [
          { key: 'data', label: 'Data' },
          { key: 'validation', label: 'Validation', advanced: true },
        ],
      });
      const focusIssue = jest.fn(() => expect(getWorkspaceSnapshot().formMode).toBe(expected));
      actions.registerController(key, { save: jest.fn(), focusIssue });
      const issue: WorkspaceIssue = {
        id: 'issue',
        entityKey: key,
        severity: 'error',
        source,
        tabName,
        exchangeInternalId,
        message: 'Fix field',
      };
      actions.focusIssue(issue);
      expect(getWorkspaceSnapshot().formMode).toBe(expected);
      expect(tab(key).activeSection).toBe(tabName ?? '');
      expect(focusIssue).toHaveBeenCalledWith(issue);
    },
  );
});

describe('create drafts', () => {
  const create = (actionType: 'create' | 'copy' | 'createVersion' = 'create', extra = {}) =>
    actions.openCreateDraft({ type: 'flow', lang: 'en', title: 'New flow', actionType, ...extra });

  it('allocates independent create/copy tabs and preserves their configuration and breadcrumbs', () => {
    const parent = open();
    const first = create('create', { fromTabKey: parent, importData: [{ flowDataSet: {} }] });
    const second = create();
    const copy = create('copy', { sourceId: 'original', sourceVersion: '01.00.000' });
    expect(new Set([first, second, copy]).size).toBe(3);
    expect(tab(first)).toMatchObject({
      id: first,
      mode: 'create',
      dirty: false,
      createConfig: { actionType: 'create', importData: [{ flowDataSet: {} }] },
    });
    expect(tab(copy)).toMatchObject({
      id: 'original',
      version: '01.00.000',
      createConfig: { actionType: 'copy' },
    });
    create('create', { fromTabKey: parent });
    expect(getWorkspaceSnapshot().breadcrumb[0].entityKey).toBe(parent);
    expect(getWorkspaceSnapshot()).toMatchObject({ isOpen: true, peekStack: [] });
  });

  it('reuses only an exact create-version target without losing edits or a registered callback', async () => {
    const onCreated = jest.fn();
    const options = {
      sourceId: 'original',
      sourceVersion: '01.00.000',
      newVersion: '01.00.001',
      onCreated,
    };
    const key = create('createVersion', options);
    dirty(key);
    expect(create('createVersion', { ...options, onCreated: undefined })).toBe(key);
    expect(tab(key).dirty).toBe(true);
    expect(key).toBe('create:flow:version:original:01.00.001');
    expect(create('createVersion', { ...options, newVersion: '01.00.002' })).not.toBe(key);
    await actions.getCreateCallbacks(key)?.onCreated?.();
    expect(onCreated).toHaveBeenCalledTimes(1);
    actions.closeTab(key);
    expect(actions.getCreateCallbacks(key)).toBeUndefined();
    expect(create('createVersion')).not.toBe(create('createVersion'));
  });

  it('resets draft allocation and callback ownership with the workspace', () => {
    const key = create('create', { onCreated: jest.fn() });
    actions.resetWorkspace();
    expect(actions.getCreateCallbacks(key)).toBeUndefined();
    expect(create()).toBe(key);
  });

  it('does not invalidate a source entity on a create save and allows the creator to close itself', async () => {
    const key = create('copy', {
      sourceId: 'original',
      sourceVersion: '01.00.000',
      onCreated: jest.fn(),
    });
    const revision = entityCache.getEntityCacheRevision();
    actions.registerController(key, {
      save: async () => {
        await actions.getCreateCallbacks(key)?.onCreated?.();
        actions.closeTab(key);
        return true;
      },
    });
    expect(await actions.saveTab(key)).toBe(true);
    expect(entityCache.getEntityCacheRevision()).toBe(revision);
    expect(actions.getController(key)).toBeUndefined();
    expect(actions.getCreateCallbacks(key)).toBeUndefined();
  });

  it('filters advanced create sections in compact mode and expands them when focusing an issue', () => {
    const key = create();
    actions.setFormMode('pro');
    actions.updateTabMeta(key, {
      activeSection: 'advanced',
      sections: [
        { key: 'essential', label: 'Essential' },
        { key: 'advanced', label: 'Advanced', advanced: true },
      ],
    });
    actions.setFormMode('compact');
    expect(tab(key).activeSection).toBe('essential');
    actions.focusIssue({
      id: 'issue',
      entityKey: key,
      severity: 'error',
      source: 'sdk',
      tabName: 'advanced',
      message: 'Fix this field',
    });
    expect(getWorkspaceSnapshot().formMode).toBe('pro');
    expect(tab(key).activeSection).toBe('advanced');
  });

  it.each(['flowProperty', 'unit'] as const)(
    'prunes only %s rows owned by a closed tab',
    (kind) => {
      const owner = create();
      const other = open();
      const row = (key: string): PeekItem =>
        kind === 'flowProperty'
          ? { kind, flowTabKey: key, internalId: '7', mode: 'edit', label: 'Property' }
          : { kind, unitGroupTabKey: key, internalId: '7', mode: 'view', label: 'Unit' };
      actions.openPeek(row(owner));
      actions.pushPeek(row(other));
      actions.closeTab(owner);
      expect(getWorkspaceSnapshot().peekStack).toEqual([row(other)]);
    },
  );
});

describe('lifecycle model studio state', () => {
  it('keeps breadcrumb cycles bounded for entity and create-version tabs', () => {
    const entity = open('parent');
    const draftOptions = {
      type: 'flow' as const,
      lang: 'en',
      title: 'Draft',
      actionType: 'createVersion' as const,
      sourceId: 'flow',
      newVersion: '02.00.000',
    };
    const draft = actions.openCreateDraft({ ...draftOptions, fromTabKey: entity });
    actions.openEntity({
      type: 'process',
      id: 'parent',
      version: '01.00.000',
      lang: 'en',
      mode: 'view',
      fromTabKey: draft,
    });
    expect(getWorkspaceSnapshot().breadcrumb.map((item) => item.entityKey)).toEqual([entity]);
    actions.openCreateDraft({ ...draftOptions, fromTabKey: draft });
    expect(getWorkspaceSnapshot().breadcrumb.map((item) => item.entityKey)).toEqual([draft]);
    actions.openCreateDraft({ ...draftOptions, fromTabKey: draft });
    expect(getWorkspaceSnapshot().breadcrumb.map((item) => item.entityKey)).toEqual([draft]);
    actions.openCreateDraft({ ...draftOptions, fromTabKey: 'missing' });
    expect(getWorkspaceSnapshot().breadcrumb.map((item) => item.entityKey)).toEqual([draft]);
    actions.openEntity({
      type: 'flow',
      id: 'orphan',
      version: '1',
      lang: 'en',
      mode: 'view',
      fromTabKey: 'missing',
    });
    expect(getWorkspaceSnapshot().breadcrumb).toHaveLength(1);
  });

  it('completes drafts with issue ownership, inactive tabs and an existing target tab', () => {
    const first = actions.openCreateDraft({
      type: 'flow',
      lang: 'en',
      title: 'Draft',
      actionType: 'create',
    });
    const issue: WorkspaceIssue = {
      id: 'issue',
      entityKey: first,
      source: 'sdk',
      severity: 'error',
      message: 'Fix',
    };
    actions.setTabIssues(first, [issue]);
    const other = open();
    actions.completeCreateDraft('missing', 'ignored', '1');
    actions.completeCreateDraft(other, 'ignored', '1');
    actions.completeCreateDraft(first, 'created', '1');
    expect(getWorkspaceSnapshot().activeTabKey).toBe(other);
    expect(tab('flow:created:1').issues).toEqual([{ ...issue, entityKey: 'flow:created:1' }]);
    const second = actions.openCreateDraft({
      type: 'flow',
      lang: 'en',
      title: 'Second',
      actionType: 'create',
      fromTabKey: 'flow:created:1',
    });
    actions.completeCreateDraft(second, 'created', '1');
    expect(getWorkspaceSnapshot().tabs.map((item) => item.key)).toEqual(['flow:created:1', other]);
    expect(getWorkspaceSnapshot().breadcrumb.map((item) => item.entityKey)).toEqual([
      'flow:created:1',
    ]);
  });

  it('retains an advanced section when there is no visible replacement', () => {
    const key = open('advanced-only', 'edit');
    actions.updateTabMeta(key, {
      activeSection: 'advanced',
      sections: [{ key: 'advanced', label: 'Advanced', advanced: true }],
    });
    actions.setFormMode('compact');
    expect(tab(key).activeSection).toBe('advanced');
  });

  it('skips a bulk-save target that became clean during a preceding save', async () => {
    const first = open('first', 'edit');
    const second = open('second', 'edit');
    const saveSecond = jest.fn();
    actions.registerController(first, {
      save: async () => {
        actions.updateTabMeta(second, { dirty: false });
        return true;
      },
    });
    actions.registerController(second, { save: saveSecond });
    dirty(first);
    dirty(second);
    expect(await actions.saveAllDirtyTabs()).toEqual({ saved: 1, failed: 0 });
    expect(saveSecond).not.toHaveBeenCalled();
  });

  it('skips a still-dirty target whose controller was replaced by the preceding save', async () => {
    const first = open('first', 'edit');
    const second = open('second', 'edit');
    const oldSave = jest.fn();
    const newSave = jest.fn();
    actions.registerController(first, {
      save: async () => {
        actions.registerController(second, { save: newSave });
        return true;
      },
    });
    actions.registerController(second, { save: oldSave });
    dirty(first);
    dirty(second);
    expect(await actions.saveAllDirtyTabs()).toEqual({ saved: 1, failed: 0 });
    expect(oldSave).not.toHaveBeenCalled();
    expect(newSave).not.toHaveBeenCalled();
    expect(tab(second).dirty).toBe(true);
  });

  it('uses the canvas default if a Model studio view is cleared', () => {
    const key = actions.openEntity({
      type: 'lifecyclemodel',
      id: 'model',
      version: '1',
      lang: 'en',
      mode: 'edit',
    });
    actions.updateTabMeta(key, {
      studioView: undefined,
      activeSection: 'advanced',
      sections: [
        { key: 'advanced', label: 'Advanced', advanced: true },
        { key: 'basic', label: 'Basic' },
      ],
    });
    actions.setFormMode('compact');
    expect(tab(key).activeSection).toBe('advanced');
  });
  it('defaults Model entity and draft tabs to canvas and preserves their selected view', () => {
    const key = actions.openEntity({
      type: 'lifecyclemodel',
      id: 'model',
      version: '01.00.000',
      lang: 'en-US',
      mode: 'edit',
    });
    expect(tab(key).studioView).toBe('canvas');
    actions.setTabStudioView(key, 'results');
    actions.openEntity({
      type: 'lifecyclemodel',
      id: 'model',
      version: '01.00.000',
      lang: 'en-US',
      mode: 'view',
    });
    expect(tab(key).studioView).toBe('results');
    const draft = actions.openCreateDraft({
      type: 'lifecyclemodel',
      title: 'Draft',
      lang: 'en-US',
      actionType: 'create',
    });
    expect(tab(draft).studioView).toBe('canvas');
    const infoDraft = actions.openCreateDraft({
      type: 'lifecyclemodel',
      title: 'Info draft',
      lang: 'en-US',
      actionType: 'create',
      studioView: 'info',
    });
    expect(tab(infoDraft).studioView).toBe('info');
  });

  it('redirects advanced sections only when Model info is displayed in compact mode', () => {
    const key = actions.openEntity({
      type: 'lifecyclemodel',
      id: 'model',
      version: '01.00.000',
      lang: 'en-US',
      mode: 'edit',
    });
    actions.updateTabMeta(key, {
      activeSection: 'validation',
      sections: [
        { key: 'lifeCycleModelInformation', label: 'Info' },
        { key: 'validation', label: 'Validation', advanced: true },
      ],
    });
    actions.setFormMode('compact');
    expect(tab(key).activeSection).toBe('validation');
    actions.setTabStudioView(key, 'info');
    expect(tab(key).activeSection).toBe('lifeCycleModelInformation');
    actions.updateTabMeta(key, {
      activeSection: 'validation',
      sections: [{ key: 'validation', label: 'Validation', advanced: true, issueCount: 1 }],
    });
    actions.setFormMode('compact');
    expect(tab(key).activeSection).toBe('validation');
  });

  it('transitions a created Model to edit and retains its selected pane and breadcrumb', () => {
    const key = actions.openCreateDraft({
      type: 'lifecyclemodel',
      title: 'Draft',
      lang: 'en-US',
      actionType: 'create',
    });
    actions.setTabStudioView(key, 'info');
    actions.completeCreateDraft(key, 'created', '01.00.000');
    const next = 'lifecyclemodel:created:01.00.000';
    expect(getWorkspaceSnapshot().activeTabKey).toBe(next);
    expect(tab(next)).toMatchObject({ mode: 'edit', studioView: 'info', dirty: false });
    expect(getWorkspaceSnapshot().breadcrumb[0].entityKey).toBe(next);
  });
});
