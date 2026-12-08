export type DatasetEntityType =
  'lifecyclemodel' | 'process' | 'flow' | 'flowproperty' | 'unitgroup' | 'contact' | 'source';

export type WorkspaceStudioView = 'canvas' | 'info' | 'results';

export type WorkspaceFormMode = 'compact' | 'pro';

export type WorkspaceTabMode = 'view' | 'edit' | 'create';
export type WorkspaceCreateActionType = 'create' | 'copy' | 'createVersion';
export type WorkspaceCreateConfig = {
  actionType: WorkspaceCreateActionType;
  sourceId?: string;
  sourceVersion?: string;
  newVersion?: string;
  importData?: unknown;
};
export type WorkspaceCreateCallbacks = { onCreated?: () => void | Promise<void> };
export type WorkspaceRowContext = {
  lang: string;
  showRules?: boolean;
  sdkHighlights?: import('@/pages/Utils/review').ValidationIssueSdkDetail[];
  disabled?: boolean;
};

export type WorkspaceSectionSummary = {
  key: string;
  label: string;
  issueCount?: number;
  advanced?: boolean;
};

export type WorkspaceIssue = {
  id: string;
  entityKey: string;
  severity: 'error' | 'warning';
  source: 'sdk' | 'refcheck' | 'allocation' | 'version';
  tabName?: string;
  exchangeInternalId?: string;
  fieldPath?: string;
  message: string;
  targetEntityKey?: string;
};

export type WorkspaceDependencyNode = {
  entityKey: string;
  type: DatasetEntityType;
  id: string;
  version: string;
  label: string;
  roleLabel?: string;
  issueCount?: number;
  children?: WorkspaceDependencyNode[];
};

export type WorkspaceHeaderActionState = {
  busy?: boolean;
  reviewDisabled?: boolean;
  hideReview?: boolean;
  canAiCheck?: boolean;
  canSyncOpenData?: boolean;
  syncOpenDataDisabled?: boolean;
};

export type WorkspaceTab = {
  key: string;
  type: DatasetEntityType;
  id: string;
  version: string;
  lang: string;
  mode: WorkspaceTabMode;
  title: string;
  dirty: boolean;
  saving: boolean;
  checking?: boolean;
  activeSection: string;
  sections: WorkspaceSectionSummary[];
  issues: WorkspaceIssue[];
  dependencies: WorkspaceDependencyNode[];
  disabled?: boolean;
  hideReviewButton?: boolean;
  actionState?: WorkspaceHeaderActionState;
  actionFrom?: 'modelResult';
  dataSource?: string;
  canEdit?: boolean;
  createConfig?: WorkspaceCreateConfig;
  studioView?: WorkspaceStudioView;
  studioBadges?: { infoIssues?: number; resultsCount?: number };
};

export type WorkspaceBreadcrumbItem = {
  entityKey: string;
  label: string;
  type: DatasetEntityType;
};

export type PeekItem =
  | {
      kind: 'entity';
      entityKey: string;
      type: DatasetEntityType;
      id: string;
      version: string;
      lang: string;
      mode: WorkspaceTabMode;
      label: string;
    }
  | { kind: 'exchange'; processTabKey: string; internalId: string; label: string }
  | {
      kind: 'flowProperty';
      flowTabKey: string;
      internalId?: string;
      mode: 'view' | 'edit' | 'create';
      label: string;
    }
  | {
      kind: 'unit';
      unitGroupTabKey: string;
      internalId?: string;
      mode: 'view' | 'edit' | 'create';
      label: string;
    };

export type DraftController = {
  save: () => Promise<boolean>;
  runCheck?: () => Promise<void> | void;
  runAISuggestion?: () => void;
  submitReview?: () => Promise<void> | void;
  updateReference?: () => Promise<void> | void;
  syncOpenData?: () => Promise<void> | void;
  focusIssue?: (issue: WorkspaceIssue) => void;
  getFlowProperties?: () => any[];
  getFlowProperty?: (internalId: string) => any | undefined;
  addFlowProperty?: (data: Record<string, any>) => void;
  updateFlowProperty?: (internalId: string, patch: Record<string, any>) => void;
  getFlowContext?: () => WorkspaceRowContext;
  getUnits?: () => any[];
  getUnit?: (internalId: string) => any | undefined;
  addUnit?: (data: Record<string, any>) => void;
  updateUnit?: (internalId: string, patch: Record<string, any>) => void;
  getUnitGroupContext?: () => WorkspaceRowContext;
  getExchanges?: () => any[];
  replaceExchanges?: (next: any[]) => void;
  getExchange?: (internalId: string) => any | undefined;
  updateExchange?: (internalId: string, patch: Record<string, any>) => void;
  getProcessContext?: () => {
    lang: string;
    actionFrom?: string;
    showRules?: boolean;
    refCheckData?: any[];
    sdkHighlights?: any[];
    disabled?: boolean;
  };
};

export type QuickEntityOption = {
  id: string;
  version: string;
  name: string;
  classification?: string;
  userId?: string;
  stateCode?: number;
  ruleVerification?: boolean;
  refUnit?: string;
  typeOfDataSet?: string;
};
