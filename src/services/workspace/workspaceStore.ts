import { useSyncExternalStore } from 'react';
import type { WorkspaceSurface } from '@/contexts/workspaceHostContext';
import { CANONICAL_CONTENT_LANGUAGE } from '@/services/general/contentLanguageRegistry';
import { invalidateEntityCache, makeEntityKey, parseEntityKey } from './entityCache';
import type {
  DraftController,
  WorkspaceCreateCallbacks,
  WorkspaceCreateConfig,
  WorkspaceTabMode,
  WorkspaceStudioView,
  PeekItem,
  WorkspaceBreadcrumbItem,
  WorkspaceIssue,
  WorkspaceFormMode,
  WorkspaceTab,
} from './types';

export type WorkspaceState = {
  isOpen: boolean;
  tabs: WorkspaceTab[];
  activeTabKey: string | null;
  formMode: WorkspaceFormMode;
  breadcrumb: WorkspaceBreadcrumbItem[];
  peekStack: PeekItem[];
  problemsOpen: boolean;
  cmdkOpen: boolean;
  revision: number;
};

type OpenEntityOptions = Pick<WorkspaceTab, 'type' | 'id' | 'version' | 'lang' | 'mode'> &
  Partial<
    Pick<
      WorkspaceTab,
      | 'title'
      | 'disabled'
      | 'hideReviewButton'
      | 'actionFrom'
      | 'dataSource'
      | 'canEdit'
      | 'studioView'
    >
  > & { fromTabKey?: string };
type TabMetaPatch = Partial<Omit<WorkspaceTab, 'key' | 'type' | 'id' | 'version'>> & {
  draftSignature?: string;
};

export const isAuthoringMode = (mode?: WorkspaceTabMode) => mode === 'edit' || mode === 'create';
type OpenCreateDraftOptions = WorkspaceCreateConfig &
  WorkspaceCreateCallbacks & {
    type: WorkspaceTab['type'];
    lang: string;
    title: string;
    studioView?: WorkspaceStudioView;
    fromTabKey?: string;
  };
const createCallbacks = new Map<string, WorkspaceCreateCallbacks>();
let createDraftSeq = 0;

const FORM_MODE_STORAGE_KEY = 'tiangong.workspace.formMode';

function readStoredFormMode(): WorkspaceFormMode {
  try {
    return typeof window !== 'undefined' &&
      window.localStorage.getItem(FORM_MODE_STORAGE_KEY) === 'pro'
      ? 'pro'
      : 'compact';
  } catch {
    return 'compact';
  }
}

function persistFormMode(mode: WorkspaceFormMode) {
  try {
    if (typeof window !== 'undefined') window.localStorage.setItem(FORM_MODE_STORAGE_KEY, mode);
  } catch {
    // Keep the current page usable when browser storage is unavailable.
  }
}

function initialState(readStorage: boolean): WorkspaceState {
  return {
    isOpen: false,
    tabs: [],
    activeTabKey: null,
    formMode: readStorage ? readStoredFormMode() : 'compact',
    breadcrumb: [],
    peekStack: [],
    problemsOpen: false,
    cmdkOpen: false,
    revision: 0,
  };
}

const serverSnapshot = initialState(false);
let snapshot = initialState(true);
const listeners = new Set<() => void>();
const controllers = new Map<string, DraftController>();
const saves = new Map<string, Promise<boolean>>();
const draftRevisions = new Map<string, number>();
const draftSignatures = new Map<string, string>();

function update(patch: Partial<WorkspaceState>) {
  snapshot = { ...snapshot, ...patch, revision: snapshot.revision + 1 };
  listeners.forEach((listener) => listener());
}

export function getWorkspaceSnapshot() {
  return snapshot;
}

export function subscribeWorkspace(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useWorkspaceStore(): WorkspaceState;
export function useWorkspaceStore<T>(selector: (state: WorkspaceState) => T): T;
export function useWorkspaceStore<T>(selector?: (state: WorkspaceState) => T) {
  const state = useSyncExternalStore(
    subscribeWorkspace,
    getWorkspaceSnapshot,
    () => serverSnapshot,
  );
  return selector ? selector(state) : state;
}

function breadcrumbItem(tab: WorkspaceTab): WorkspaceBreadcrumbItem {
  return { entityKey: tab.key, label: tab.title, type: tab.type };
}

export const workspaceActions = {
  openEntity(options: OpenEntityOptions) {
    const { fromTabKey, ...entity } = options;
    const key = makeEntityKey(entity.type, entity.id, entity.version);
    const existing = snapshot.tabs.find((tab) => tab.key === key);
    const tab: WorkspaceTab = existing
      ? {
          ...existing,
          ...Object.fromEntries(Object.entries(entity).filter(([, value]) => value !== undefined)),
          mode: existing.mode === 'edit' || entity.mode === 'edit' ? 'edit' : 'view',
        }
      : {
          ...entity,
          key,
          title: entity.title || entity.id,
          dirty: false,
          saving: false,
          activeSection: '',
          sections: [],
          issues: [],
          dependencies: [],
        };
    if (tab.type === 'lifecyclemodel' && tab.studioView === undefined) tab.studioView = 'canvas';
    let breadcrumb: WorkspaceBreadcrumbItem[] = [];
    if (fromTabKey) {
      const parentIndex = snapshot.breadcrumb.findIndex((item) => item.entityKey === fromTabKey);
      const parent = snapshot.tabs.find((item) => item.key === fromTabKey);
      breadcrumb =
        parentIndex >= 0
          ? snapshot.breadcrumb.slice(0, parentIndex + 1)
          : parent
            ? [breadcrumbItem(parent)]
            : [];
    }
    const index = breadcrumb.findIndex((item) => item.entityKey === key);
    breadcrumb = [...(index >= 0 ? breadcrumb.slice(0, index) : breadcrumb), breadcrumbItem(tab)];
    update({
      isOpen: true,
      tabs: existing
        ? snapshot.tabs.map((item) => (item.key === key ? tab : item))
        : [...snapshot.tabs, tab],
      activeTabKey: key,
      breadcrumb,
      peekStack: [],
    });
    return key;
  },

  openCreateDraft(options: OpenCreateDraftOptions) {
    const {
      type,
      lang,
      title,
      actionType,
      sourceId,
      sourceVersion,
      newVersion,
      importData,
      studioView,
      fromTabKey,
      onCreated,
    } = options;
    const key =
      actionType === 'createVersion' && sourceId && newVersion
        ? `create:${type}:version:${sourceId}:${newVersion}`
        : `create:${type}:draft-${++createDraftSeq}`;
    const existing = snapshot.tabs.find((tab) => tab.key === key);
    const tab: WorkspaceTab = existing ?? {
      key,
      type,
      lang,
      title,
      id: sourceId ?? key,
      version: newVersion ?? sourceVersion ?? '',
      mode: 'create',
      studioView: type === 'lifecyclemodel' ? (studioView ?? 'canvas') : studioView,
      createConfig: { actionType, sourceId, sourceVersion, newVersion, importData },
      dirty: false,
      saving: false,
      activeSection: '',
      sections: [],
      issues: [],
      dependencies: [],
    };
    if (onCreated) createCallbacks.set(key, { onCreated });
    let breadcrumb: WorkspaceBreadcrumbItem[] = [];
    if (fromTabKey) {
      const index = snapshot.breadcrumb.findIndex((item) => item.entityKey === fromTabKey);
      const parent = snapshot.tabs.find((item) => item.key === fromTabKey);
      breadcrumb =
        index >= 0
          ? snapshot.breadcrumb.slice(0, index + 1)
          : parent
            ? [breadcrumbItem(parent)]
            : [];
    }
    const index = breadcrumb.findIndex((item) => item.entityKey === key);
    breadcrumb = [...(index >= 0 ? breadcrumb.slice(0, index) : breadcrumb), breadcrumbItem(tab)];
    update({
      isOpen: true,
      tabs: existing ? snapshot.tabs : [...snapshot.tabs, tab],
      activeTabKey: key,
      breadcrumb,
      peekStack: [],
    });
    return key;
  },

  getCreateCallbacks(tabKey: string) {
    return createCallbacks.get(tabKey);
  },

  openEntityFromSurface(surface: WorkspaceSurface, options: OpenEntityOptions): string {
    if (surface === 'none') return workspaceActions.openEntity(options);
    const entityKey = makeEntityKey(options.type, options.id, options.version);
    const item: PeekItem = {
      kind: 'entity',
      entityKey,
      type: options.type,
      id: options.id,
      version: options.version,
      lang: options.lang,
      mode: 'view',
      label: options.title || options.id,
    };
    if (surface === 'peek') workspaceActions.pushPeek(item);
    else workspaceActions.openPeek(item);
    return entityKey;
  },

  minimizeWorkspace() {
    update({ isOpen: false });
  },

  restoreWorkspace() {
    update({ isOpen: true });
  },

  setActiveTab(key: string) {
    if (key === snapshot.activeTabKey) return;
    const tab = snapshot.tabs.find((item) => item.key === key);
    if (!tab) return;
    const index = snapshot.breadcrumb.findIndex((item) => item.entityKey === key);
    update({
      activeTabKey: key,
      peekStack: [],
      breadcrumb: index >= 0 ? snapshot.breadcrumb.slice(0, index + 1) : [breadcrumbItem(tab)],
    });
  },

  closeTab(key: string) {
    const index = snapshot.tabs.findIndex((tab) => tab.key === key);
    if (index < 0) return;
    const tabs = snapshot.tabs.filter((tab) => tab.key !== key);
    const activeTabKey =
      snapshot.activeTabKey === key
        ? tabs[Math.max(0, index - 1)]?.key || null
        : snapshot.activeTabKey;
    const active = tabs.find((tab) => tab.key === activeTabKey);
    const breadcrumb = snapshot.breadcrumb.filter((item) => item.entityKey !== key);
    const activeBreadcrumbIndex = breadcrumb.findIndex((item) => item.entityKey === activeTabKey);
    createCallbacks.delete(key);
    controllers.delete(key);
    saves.delete(key);
    draftRevisions.delete(key);
    draftSignatures.delete(key);
    update({
      tabs,
      activeTabKey,
      breadcrumb: active
        ? activeBreadcrumbIndex >= 0
          ? breadcrumb.slice(0, activeBreadcrumbIndex + 1)
          : [breadcrumbItem(active)]
        : [],
      peekStack: snapshot.peekStack.filter(
        (item) =>
          !(
            (item.kind === 'exchange' && item.processTabKey === key) ||
            (item.kind === 'flowProperty' && item.flowTabKey === key) ||
            (item.kind === 'unit' && item.unitGroupTabKey === key)
          ),
      ),
    });
  },

  setActiveSection(tabKey: string, section: string) {
    workspaceActions.updateTabMeta(tabKey, { activeSection: section });
  },

  setTabStudioView(tabKey: string, studioView: WorkspaceStudioView) {
    workspaceActions.updateTabMeta(tabKey, { studioView });
    if (studioView === 'info' && snapshot.formMode === 'compact') {
      workspaceActions.setFormMode('compact');
    }
  },

  setTabIssues(tabKey: string, issues: WorkspaceIssue[]) {
    workspaceActions.updateTabMeta(tabKey, { issues });
  },

  completeCreateDraft(tabKey: string, id: string, version: string) {
    const draft = snapshot.tabs.find((tab) => tab.key === tabKey && tab.mode === 'create');
    if (!draft) return;
    const key = makeEntityKey(draft.type, id, version);
    const existing = snapshot.tabs.find((tab) => tab.key === key);
    createCallbacks.delete(tabKey);
    controllers.delete(tabKey);
    draftRevisions.delete(tabKey);
    draftSignatures.delete(tabKey);
    const tabs = existing
      ? snapshot.tabs.filter((tab) => tab.key !== tabKey)
      : snapshot.tabs.map((tab): WorkspaceTab =>
          tab.key === tabKey
            ? {
                ...tab,
                key,
                id,
                version,
                mode: 'edit',
                dirty: false,
                saving: false,
                createConfig: undefined,
                issues: tab.issues.map((issue) => ({ ...issue, entityKey: key })),
              }
            : tab,
        );
    update({
      tabs,
      activeTabKey: snapshot.activeTabKey === tabKey ? key : snapshot.activeTabKey,
      breadcrumb: snapshot.breadcrumb
        .map((item) => (item.entityKey === tabKey ? { ...item, entityKey: key } : item))
        .filter(
          (item, index, items) =>
            items.findIndex((other) => other.entityKey === item.entityKey) === index,
        ),
    });
    invalidateEntityCache(draft.type, id, version);
  },

  setFormMode(mode: WorkspaceFormMode) {
    persistFormMode(mode);
    update({
      formMode: mode,
      tabs: snapshot.tabs.map((tab) => {
        if (
          mode !== 'compact' ||
          !isAuthoringMode(tab.mode) ||
          (tab.type === 'lifecyclemodel' && (tab.studioView ?? 'canvas') !== 'info')
        )
          return tab;
        const section = tab.sections.find((item) => item.key === tab.activeSection);
        if (!section?.advanced || (section.issueCount ?? 0) > 0) return tab;
        return {
          ...tab,
          activeSection:
            tab.sections.find((item) => !item.advanced || (item.issueCount ?? 0) > 0)?.key ??
            tab.activeSection,
        };
      }),
    });
  },

  openPeek(item: PeekItem) {
    update({ isOpen: true, peekStack: [{ ...item }] });
  },

  pushPeek(item: PeekItem) {
    update({ isOpen: true, peekStack: [...snapshot.peekStack, { ...item }] });
  },

  popPeekTo(index: number) {
    if (!Number.isInteger(index) || index < 0 || index >= snapshot.peekStack.length) return;
    update({ peekStack: snapshot.peekStack.slice(0, index + 1) });
  },

  closePeek() {
    update({ peekStack: [] });
  },

  setProblemsOpen(open: boolean) {
    update({ problemsOpen: open });
  },

  setCmdkOpen(open: boolean) {
    update({ cmdkOpen: open });
  },

  registerController(tabKey: string, controller: DraftController) {
    controllers.set(tabKey, controller);
    update({});
    return () => {
      // A stale effect cleanup must not unregister a replacement controller.
      if (controllers.get(tabKey) === controller) {
        controllers.delete(tabKey);
        update({});
      }
    };
  },

  getController(tabKey: string) {
    return controllers.get(tabKey);
  },

  updateTabMeta(tabKey: string, patch: TabMetaPatch) {
    if (!snapshot.tabs.some((tab) => tab.key === tabKey)) return;
    const { draftSignature, ...tabPatch } = patch;
    if (tabPatch.dirty === false) {
      draftSignatures.delete(tabKey);
    } else if (tabPatch.dirty) {
      if (draftSignature !== undefined) {
        if (draftSignatures.get(tabKey) !== draftSignature) {
          draftSignatures.set(tabKey, draftSignature);
          draftRevisions.set(tabKey, (draftRevisions.get(tabKey) ?? 0) + 1);
        }
      } else {
        draftRevisions.set(tabKey, (draftRevisions.get(tabKey) ?? 0) + 1);
      }
    }
    update({
      tabs: snapshot.tabs.map((tab) => (tab.key === tabKey ? { ...tab, ...tabPatch } : tab)),
      breadcrumb: snapshot.breadcrumb.map((item) =>
        item.entityKey === tabKey && tabPatch.title !== undefined
          ? { ...item, label: tabPatch.title }
          : item,
      ),
    });
  },

  saveTab(tabKey: string): Promise<boolean> {
    const pending = saves.get(tabKey);
    if (pending) return pending;
    const tab = snapshot.tabs.find((item) => item.key === tabKey);
    const controller = controllers.get(tabKey);
    if (!tab || !controller) return Promise.resolve(false);
    const draftRevision = draftRevisions.get(tabKey);
    const request: Promise<boolean> = Promise.resolve()
      .then(() => (saves.get(tabKey) === request ? controller.save() : false))
      .then((saved) => {
        if (saved === true && tab.mode !== 'create')
          invalidateEntityCache(tab.type, tab.id, tab.version);
        if (
          saves.get(tabKey) === request &&
          saved === true &&
          draftRevisions.get(tabKey) === draftRevision
        ) {
          workspaceActions.updateTabMeta(tabKey, { dirty: false });
        }
        return saved === true;
      })
      .catch(() => false)
      .finally(() => {
        if (saves.get(tabKey) === request) {
          saves.delete(tabKey);
          workspaceActions.updateTabMeta(tabKey, { saving: false });
        }
      });
    saves.set(tabKey, request);
    workspaceActions.updateTabMeta(tabKey, { saving: true });
    return request;
  },

  async saveAllDirtyTabs() {
    const targets = snapshot.tabs
      .filter((tab) => tab.dirty && controllers.has(tab.key))
      .map((tab) => ({ key: tab.key, controller: controllers.get(tab.key) }));
    let saved = 0;
    let failed = 0;
    for (const { key, controller } of targets) {
      // The preceding save can close a tab or reset the workspace.
      if (
        !snapshot.tabs.some((tab) => tab.key === key && tab.dirty) ||
        controllers.get(key) !== controller
      )
        continue;
      if (await workspaceActions.saveTab(key)) saved += 1;
      else failed += 1;
    }
    return { saved, failed };
  },

  focusIssue(issue: WorkspaceIssue) {
    let tab = snapshot.tabs.find((item) => item.key === issue.entityKey);
    if (!tab) {
      const entity = parseEntityKey(issue.entityKey);
      if (!entity) return;
      const lang =
        snapshot.tabs.find((item) => item.key === snapshot.activeTabKey)?.lang ??
        CANONICAL_CONTENT_LANGUAGE;
      workspaceActions.openEntity({ ...entity, lang, mode: 'view' });
      tab = snapshot.tabs.find((item) => item.key === issue.entityKey)!;
    } else {
      workspaceActions.setActiveTab(tab.key);
      workspaceActions.restoreWorkspace();
    }
    if (snapshot.formMode === 'compact' && isAuthoringMode(tab.mode)) {
      const targetSection = issue.tabName
        ? tab.sections.find((section) => section.key === issue.tabName)
        : undefined;
      if (
        targetSection?.advanced ||
        (issue.exchangeInternalId === undefined &&
          (issue.source === 'refcheck' || issue.source === 'version'))
      ) {
        workspaceActions.setFormMode('pro');
      }
    }
    if (issue.tabName) workspaceActions.setActiveSection(tab.key, issue.tabName);
    if (issue.exchangeInternalId !== undefined) {
      workspaceActions.openPeek({
        kind: 'exchange',
        processTabKey: tab.key,
        internalId: issue.exchangeInternalId,
        label: issue.message,
      });
    }
    controllers.get(tab.key)?.focusIssue?.(issue);
  },

  resetWorkspace(options?: { preserveFormMode?: boolean }) {
    createCallbacks.clear();
    createDraftSeq = 0;
    controllers.clear();
    saves.clear();
    draftRevisions.clear();
    draftSignatures.clear();
    update(initialState(Boolean(options?.preserveFormMode)));
    invalidateEntityCache();
  },
};
