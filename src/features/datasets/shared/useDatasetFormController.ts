import { useValidationReport } from './useValidationReport';
import { useEffect, useMemo, useRef, useState, type SetStateAction } from 'react';
import { flushSync } from 'react-dom';
import { useIntl } from 'react-intl';
import { v4 } from 'uuid';
import { toast } from 'sonner';

import type { TidasReferenceValue } from '@/components/shared/ReferencePickerField';
import type { refDataType, ValidationIssueSdkDetail } from '@/pages/Utils/review';
import { getAdmittedSessionIdentity } from '@/services/auth/taskCenters';
import { initVersion } from '@/services/general/data';
import type { ReviewSubmitDatasetTable } from '@/services/reviews/api';

import type { DatasetFormOpenState } from './DatasetListWorkbench';
import { handleDatasetSaveFeedback, setIn } from './datasetFormUtils';
import {
  refreshReferenceToLatest,
  resolveDefaultSourceReference,
  type DefaultSourceKey,
  type ReferenceDatasetKind,
} from './datasetOptions';
import { runDatasetCheck, runDatasetSubmitForReview } from './datasetValidationRunner';
import {
  discardDatasetDraft,
  readDatasetDraft,
  writeDatasetDraft,
  type DatasetDraftIdentity,
} from './datasetDraftStore';

export interface DefaultRefSeed {
  sourceKey: DefaultSourceKey;
  path: readonly string[];
}

export interface UseDatasetFormControllerOptions {
  state: DatasetFormOpenState | null;
  defaultTab: string;
  table: ReviewSubmitDatasetTable;
  datasetType: refDataType['@type'];
  importKey: string;
  createEmpty: () => Record<string, any>;
  parseFromRaw: (raw: unknown) => Record<string, any> | undefined;
  buildOrderedJson: (id: string, formData: Record<string, any>) => Record<string, unknown>;
  loadDetail: (
    id: string,
    version: string,
  ) => Promise<
    | {
        success?: boolean;
        data?: {
          id?: string;
          version?: string;
          json?: Record<string, unknown>;
          modifiedAt?: string | Date | null;
          stateCode?: number;
          userId?: string;
        } | null;
      }
    | undefined
  >;
  createRecord: (id: string, data: Record<string, any>) => Promise<unknown>;
  updateRecord: (id: string, version: string, data: Record<string, any>) => Promise<unknown>;
  createVersionRecord: (
    id: string,
    sourceVersion: string,
    data: Record<string, any>,
  ) => Promise<unknown>;
  normalizeSdkDetails: (issues: unknown[], orderedJson: unknown) => ValidationIssueSdkDetail[];
  getExtraSdkDetails?: (formData: Record<string, any>) => ValidationIssueSdkDetail[];
  defaultRefSeeds?: readonly DefaultRefSeed[];
  onSaved: () => void;
}

type DetailResult = NonNullable<Awaited<ReturnType<UseDatasetFormControllerOptions['loadDetail']>>>;
function getSourceRevision(detail: DetailResult): string {
  return JSON.stringify({
    json: detail.data?.json,
    modifiedAt: detail.data?.modifiedAt,
    stateCode: detail.data?.stateCode,
  });
}

function getNestedRefId(obj: Record<string, any>, path: readonly string[]): string | undefined {
  let cursor: any = obj;
  for (const key of path) {
    if (!cursor || typeof cursor !== 'object') return undefined;
    cursor = cursor[key];
  }
  return cursor?.['@refObjectId'];
}

export function useDatasetFormController({
  state,
  defaultTab,
  table,
  datasetType,
  importKey,
  createEmpty,
  parseFromRaw,
  buildOrderedJson,
  loadDetail,
  createRecord,
  updateRecord,
  createVersionRecord,
  normalizeSdkDetails,
  getExtraSdkDetails,
  defaultRefSeeds = [],
  onSaved,
}: UseDatasetFormControllerOptions) {
  const intl = useIntl();
  const [activeTab, setActiveTab] = useState(defaultTab);
  const [formData, setFormData] = useState<Record<string, any>>(() => createEmpty());
  const [datasetId, setDatasetId] = useState(() => v4());
  const [loadAttempt, setLoadAttempt] = useState(0);
  const requestKey = useMemo(() => state && { state, loadAttempt }, [state, loadAttempt]);
  const [settledKey, setSettledKey] = useState<typeof requestKey>(null);
  const [failed, setFailed] = useState(false);
  const loading = Boolean(requestKey) && settledKey !== requestKey;
  const loadError = Boolean(requestKey) && !loading && failed;
  const [editSource, setEditSource] =
    useState<Pick<NonNullable<DetailResult['data']>, 'userId' | 'stateCode'>>();
  const [loadedState, setLoadedState] = useState<DatasetFormOpenState | null>(null);
  const busyRef = useRef(false);
  const editorEpoch = useRef(0);
  const editorSession = useRef(getAdmittedSessionIdentity());
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(false);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [dirty, setDirty] = useState(false);
  const validation = useValidationReport();
  const [errorTabs, setErrorTabs] = useState<string[]>([]);
  const [recoveryPending, setRecoveryPending] = useState(false);
  const [restoringDraft, setRestoringDraft] = useState(false);
  const draftBinding = useRef<{ identity: DatasetDraftIdentity; sourceRevision: string } | null>(
    null,
  );

  const isEditorCurrent = () => {
    const current = getAdmittedSessionIdentity();
    return (
      current.ownerId === editorSession.current.ownerId &&
      current.generation === editorSession.current.generation
    );
  };
  const captureOperation = () => {
    const epoch = editorEpoch.current;
    return () => epoch === editorEpoch.current && isEditorCurrent();
  };

  useEffect(() => {
    editorEpoch.current += 1;
    editorSession.current = getAdmittedSessionIdentity();
    busyRef.current = false;
    setSaving(false);
    setChecking(false);
    setSubmittingReview(false);
    setRestoringDraft(false);
    draftBinding.current = null;
    setRecoveryPending(false);
    if (!state)
      return () => {
        editorEpoch.current += 1;
      };
    let active = true;
    setFailed(false);
    setLoadedState(null);
    setEditSource(undefined);
    setActiveTab(state.action === 'edit' && state.initialTab ? state.initialTab : defaultTab);
    validation.reset();
    setErrorTabs([]);
    setDirty(false);

    const hydrate = async () => {
      try {
        let nextId: string;
        let nextForm: Record<string, any>;
        let sourceRevision: string | undefined;
        if (state.action === 'create') {
          const imported = (state.importData?.[0] as Record<string, unknown> | undefined)?.[
            importKey
          ];
          nextForm = imported ? parseFromRaw(imported)! : createEmpty();
          if (!nextForm) throw new Error('Invalid imported dataset');
          const seededRefs = await Promise.all(
            defaultRefSeeds.map(async (seed) => ({
              path: seed.path,
              ref: await resolveDefaultSourceReference(seed.sourceKey),
            })),
          );
          for (const { path, ref } of seededRefs) {
            if (ref && !getNestedRefId(nextForm, path)) nextForm = setIn(nextForm, path, ref);
          }
          nextId = v4();
        } else {
          if (!state.id || !state.version) throw new Error('Missing dataset identity');
          const detail = await loadDetail(state.id, state.version);
          if (!active || !isEditorCurrent()) return;
          if (
            (detail?.data?.id && detail.data.id !== state.id) ||
            (detail?.data?.version && detail.data.version !== state.version)
          ) {
            throw new Error('Dataset identity mismatch');
          }
          const rawDetail = detail?.data?.json?.[importKey];
          if (detail?.success === false || !rawDetail) throw new Error('Dataset read failed');
          if (state.action === 'edit') {
            sourceRevision = getSourceRevision(detail!);
            setEditSource({ userId: detail!.data!.userId, stateCode: detail!.data!.stateCode });
          }
          const parsed = parseFromRaw(rawDetail);
          if (!parsed) throw new Error('Invalid dataset');
          nextId = state.action === 'copy' ? v4() : state.id;
          nextForm = parsed;
          if (state.action === 'createVersion' && state.newVersion) {
            nextForm = setIn(
              parsed,
              ['administrativeInformation', 'publicationAndOwnership', 'common:dataSetVersion'],
              state.newVersion,
            );
          } else if (state.action === 'copy') {
            nextForm = setIn(
              parsed,
              ['administrativeInformation', 'publicationAndOwnership', 'common:dataSetVersion'],
              initVersion,
            );
          }
        }
        if (active && isEditorCurrent()) {
          setDatasetId(nextId);
          setFormData(nextForm);
          setLoadedState(state);
          const admitted = getAdmittedSessionIdentity();
          if (
            state.action === 'edit' &&
            state.id &&
            state.version &&
            sourceRevision &&
            admitted.ownerId
          ) {
            const identity = {
              ownerId: admitted.ownerId,
              generation: admitted.generation,
              table,
              id: state.id,
              version: state.version,
            };
            draftBinding.current = { identity, sourceRevision };
            const previous = readDatasetDraft(identity);
            if (previous && previous.sourceRevision !== sourceRevision) {
              discardDatasetDraft(identity);
              toast.warning(
                intl.formatMessage({
                  id: 'pages.form.draftChanged',
                  defaultMessage:
                    'The source version changed. The previous local draft cannot be restored.',
                }),
              );
            } else setRecoveryPending(Boolean(previous));
          }
          setDirty(
            Boolean(state.importData) ||
              state.action === 'copy' ||
              state.action === 'createVersion',
          );
        }
      } catch {
        if (active) setFailed(true);
      } finally {
        if (active) setSettledKey(requestKey);
      }
    };
    void hydrate();
    return () => {
      active = false;
      editorEpoch.current += 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestKey]);

  const ready = Boolean(
    state && loadedState === state && !loading && !loadError && !recoveryPending && !restoringDraft,
  );

  const renderEpoch = editorEpoch.current;

  useEffect(() => {
    const binding = draftBinding.current;
    if (!dirty || !ready || !binding) return;
    const timer = setTimeout(() => {
      writeDatasetDraft(binding.identity, binding.sourceRevision, formData);
    }, 350);
    return () => clearTimeout(timer);
  }, [dirty, formData, ready]);

  const discardDraft = () => {
    if (renderEpoch !== editorEpoch.current || !isEditorCurrent()) return;
    if (draftBinding.current) discardDatasetDraft(draftBinding.current.identity);
    flushSync(() => {
      setRecoveryPending(false);
      setDirty(false);
    });
  };
  const retainDraft = () => {
    if (renderEpoch !== editorEpoch.current || !isEditorCurrent()) return false;
    const binding = draftBinding.current;
    const retained = Boolean(
      binding && writeDatasetDraft(binding.identity, binding.sourceRevision, formData),
    );
    if (!retained)
      toast.error(
        intl.formatMessage({
          id: 'pages.form.draftUnavailable',
          defaultMessage:
            'The draft could not be retained in memory. Keep editing or save before leaving.',
        }),
      );
    return retained;
  };
  const restoreDraft = async () => {
    const binding = draftBinding.current;
    if (
      !binding ||
      renderEpoch !== editorEpoch.current ||
      !recoveryPending ||
      busyRef.current ||
      !isEditorCurrent()
    )
      return;
    const isCurrent = captureOperation();
    busyRef.current = true;
    setRestoringDraft(true);
    try {
      const detail = await loadDetail(binding.identity.id, binding.identity.version);
      if (!isCurrent() || draftBinding.current !== binding) return;
      if (!detail?.data?.json || detail.success === false) throw new Error('Source unavailable');
      const snapshot = readDatasetDraft(binding.identity);
      if (!snapshot) {
        setRecoveryPending(false);
        toast.warning(
          intl.formatMessage({
            id: 'pages.form.draftExpired',
            defaultMessage:
              'The local draft expired or the session changed. The latest saved data is shown.',
          }),
        );
        return;
      }
      if (
        getSourceRevision(detail) !== binding.sourceRevision ||
        (detail.data.id && detail.data.id !== binding.identity.id) ||
        (detail.data.version && detail.data.version !== binding.identity.version)
      ) {
        discardDatasetDraft(binding.identity);
        setRecoveryPending(false);
        setLoadAttempt((attempt) => attempt + 1);
        toast.warning(
          intl.formatMessage({
            id: 'pages.form.draftChanged',
            defaultMessage:
              'The source version changed. The previous local draft cannot be restored.',
          }),
        );
        return;
      }
      setFormData(snapshot.formData);
      setDirty(true);
      setRecoveryPending(false);
    } catch {
      if (isCurrent() && draftBinding.current === binding)
        toast.error(
          intl.formatMessage({
            id: 'pages.form.draftRestoreError',
            defaultMessage:
              'Could not verify this version. Your local draft is retained. Retry before restoring.',
          }),
        );
    } finally {
      if (isCurrent()) {
        busyRef.current = false;
        setRestoringDraft(false);
      }
    }
  };
  const changeFormData = (next: SetStateAction<Record<string, any>>) => {
    if (!ready || renderEpoch !== editorEpoch.current || busyRef.current || !isEditorCurrent())
      return;
    setFormData(next);
    setDirty(true);
  };
  const updateField = (path: readonly string[], value: unknown) => {
    changeFormData((prev) => setIn(prev, path, value));
  };
  const retryLoad = () => setLoadAttempt((attempt) => attempt + 1);
  const reportActionError = () =>
    toast.error(
      intl.formatMessage({
        id: 'pages.form.actionFailed',
        defaultMessage: 'The action failed. Your changes have been retained.',
      }),
    );

  const updateReferenceToLatest = async (
    refTable: ReferenceDatasetKind,
    path: readonly string[],
    current: TidasReferenceValue | null | undefined,
  ) => {
    const isCurrent = captureOperation();
    const updated = await refreshReferenceToLatest(refTable, current);
    if (isCurrent() && updated) {
      updateField(path, updated);
    }
  };

  const currentVersion =
    formData.administrativeInformation?.publicationAndOwnership?.['common:dataSetVersion'] ??
    state?.version ??
    initVersion;

  // Keep follow-up actions inside the same operation and editor/session fence.
  const handleSave = async (
    afterSave?: (result: unknown, isCurrent: () => boolean) => Promise<boolean>,
  ) => {
    if (!ready || renderEpoch !== editorEpoch.current || busyRef.current || !isEditorCurrent())
      return;
    const isCurrent = captureOperation();
    busyRef.current = true;
    setSaving(true);
    try {
      const action = state!.action;
      let result: unknown;
      if (action === 'edit' && state!.id && state!.version) {
        result = await updateRecord(state!.id, state!.version, formData);
      } else if (action === 'createVersion' && state!.id && state!.version) {
        result = await createVersionRecord(state!.id, state!.version, formData);
      } else {
        result = await createRecord(datasetId, formData);
      }

      if (!isCurrent()) return;
      if (!result || typeof result !== 'object') throw new Error('Missing save acknowledgement');
      const acknowledgement = result as { error?: { message?: string; code?: string } | null };
      let close = true;
      if (afterSave && !acknowledgement.error) {
        close = await afterSave(result, isCurrent);
        if (!isCurrent()) return;
      } else if (
        !handleDatasetSaveFeedback(acknowledgement, intl, action === 'edit' ? 'edit' : 'create')
      ) {
        return;
      }
      if (draftBinding.current) discardDatasetDraft(draftBinding.current.identity);
      flushSync(() => setDirty(false));
      if (close) onSaved();
      // A saved draft can remain open when its follow-up action was refused.
      // Rebind recovery to the current revision before accepting more edits.
      else retryLoad();
    } catch {
      if (isCurrent()) reportActionError();
    } finally {
      if (isCurrent()) {
        busyRef.current = false;
        setSaving(false);
      }
    }
  };

  const handleCheckData = async () => {
    if (!ready || renderEpoch !== editorEpoch.current || busyRef.current || !isEditorCurrent())
      return;
    const isCurrent = captureOperation();
    busyRef.current = true;
    setChecking(true);
    try {
      const orderedJson = buildOrderedJson(datasetId, formData);
      const res = await runDatasetCheck({
        datasetType,
        id: datasetId,
        version: currentVersion,
        orderedJson,
        formData,
        intl,
        normalizeSdkDetails,
        extraSdkDetails: getExtraSdkDetails?.(formData) ?? [],
        isCurrent,
        onReport: validation.present,
        onNavigateTab: (tab) => {
          if (isCurrent()) setActiveTab(tab);
        },
      });
      if (isCurrent()) setErrorTabs(res.errorTabs);
    } catch {
      if (isCurrent()) reportActionError();
    } finally {
      if (isCurrent()) {
        busyRef.current = false;
        setChecking(false);
      }
    }
  };

  const handleSubmitReview = async () => {
    if (
      !ready ||
      renderEpoch !== editorEpoch.current ||
      busyRef.current ||
      !isEditorCurrent() ||
      state?.action !== 'edit'
    )
      return;
    if (dirty) {
      toast.warning(
        intl.formatMessage({
          id: 'pages.form.saveBeforeReview',
          defaultMessage: 'Save your changes before submitting for review.',
        }),
      );
      return;
    }
    const isCurrent = captureOperation();
    busyRef.current = true;
    setSubmittingReview(true);
    try {
      const targetId = state!.id!;
      const targetVersion = state!.version!;
      const orderedJson = buildOrderedJson(targetId, formData);
      const ok = await runDatasetSubmitForReview({
        table,
        datasetType,
        id: targetId,
        version: targetVersion,
        orderedJson,
        formData,
        intl,
        normalizeSdkDetails,
        extraSdkDetails: getExtraSdkDetails?.(formData) ?? [],
        isCurrent,
        onReport: (options) => {
          setErrorTabs([]);
          validation.present(options);
        },
        onNavigateTab: (tab) => {
          if (isCurrent()) setActiveTab(tab);
        },
      });
      if (ok && isCurrent()) {
        setDirty(false);
        onSaved();
      }
    } catch {
      if (isCurrent()) reportActionError();
    } finally {
      if (isCurrent()) {
        busyRef.current = false;
        setSubmittingReview(false);
      }
    }
  };

  return {
    activeTab,
    setActiveTab,
    formData,
    setFormData: changeFormData,
    datasetId,
    currentVersion,
    loading,
    ready,
    editSource,
    loadError,
    retryLoad,
    saving,
    checking,
    submittingReview,
    dirty,
    recovery: {
      pending: recoveryPending,
      restoring: restoringDraft,
      onRestore: restoreDraft,
      onDiscard: discardDraft,
    },
    retainDraft: draftBinding.current ? retainDraft : undefined,
    discardDraft,
    validation,
    errorTabs,
    updateField,
    updateReferenceToLatest,
    handleSave,
    handleCheckData,
    handleSubmitReview,
  };
}
