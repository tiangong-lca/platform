import { useEffect, useRef, useState, type SetStateAction } from 'react';
import { flushSync } from 'react-dom';
import { useIntl } from 'react-intl';
import { v4 } from 'uuid';
import { toast } from 'sonner';

import type { TidasReferenceValue } from '@/components/shared/ReferencePickerField';
import type { refDataType, ValidationIssueSdkDetail } from '@/pages/Utils/review';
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
        data?: { id?: string; version?: string; json?: Record<string, unknown> } | null;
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
  const [loading, setLoading] = useState(Boolean(state));
  const [loadError, setLoadError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [loadedState, setLoadedState] = useState<DatasetFormOpenState | null>(null);
  const busyRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(false);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [errorTabs, setErrorTabs] = useState<string[]>([]);

  useEffect(() => {
    if (!state) return;
    let active = true;
    setLoading(true);
    setLoadError(false);
    setLoadedState(null);
    setActiveTab(defaultTab);
    setErrorTabs([]);
    setDirty(false);

    const hydrate = async () => {
      try {
        let nextId: string;
        let nextForm: Record<string, any>;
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
          if (!active) return;
          if (
            (detail?.data?.id && detail.data.id !== state.id) ||
            (detail?.data?.version && detail.data.version !== state.version)
          ) {
            throw new Error('Dataset identity mismatch');
          }
          const rawDetail = detail?.data?.json?.[importKey];
          if (detail?.success === false || !rawDetail) throw new Error('Dataset read failed');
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
        if (active) {
          setDatasetId(nextId);
          setFormData(nextForm);
          setLoadedState(state);
          setDirty(
            Boolean(state.importData) ||
              state.action === 'copy' ||
              state.action === 'createVersion',
          );
        }
      } catch {
        if (active) setLoadError(true);
      } finally {
        if (active) setLoading(false);
      }
    };
    void hydrate();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, loadAttempt]);

  const ready = Boolean(state && loadedState === state && !loading && !loadError);
  const changeFormData = (next: SetStateAction<Record<string, any>>) => {
    if (!ready || busyRef.current) return;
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
    const updated = await refreshReferenceToLatest(refTable, current);
    if (updated) {
      updateField(path, updated);
    }
  };

  const currentVersion =
    formData.administrativeInformation?.publicationAndOwnership?.['common:dataSetVersion'] ??
    state?.version ??
    initVersion;

  const handleSave = async () => {
    if (!ready || busyRef.current) return;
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

      if (!result || typeof result !== 'object') throw new Error('Missing save acknowledgement');
      const ok = handleDatasetSaveFeedback(
        result as { error?: { message?: string; code?: string } | null },
        intl,
        action === 'edit' ? 'edit' : 'create',
      );
      if (ok) {
        flushSync(() => setDirty(false));
        onSaved();
      }
    } catch {
      reportActionError();
    } finally {
      busyRef.current = false;
      setSaving(false);
    }
  };

  const handleCheckData = async () => {
    if (!ready || busyRef.current) return;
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
        onNavigateTab: setActiveTab,
      });
      setErrorTabs(res.errorTabs);
    } catch {
      reportActionError();
    } finally {
      busyRef.current = false;
      setChecking(false);
    }
  };

  const handleSubmitReview = async () => {
    if (!ready || busyRef.current || state?.action !== 'edit') return;
    if (dirty) {
      toast.warning(
        intl.formatMessage({
          id: 'pages.form.saveBeforeReview',
          defaultMessage: 'Save your changes before submitting for review.',
        }),
      );
      return;
    }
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
        onNavigateTab: setActiveTab,
      });
      if (ok) {
        setDirty(false);
        onSaved();
      }
    } catch {
      reportActionError();
    } finally {
      busyRef.current = false;
      setSubmittingReview(false);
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
    loadError,
    retryLoad,
    saving,
    checking,
    submittingReview,
    dirty,
    errorTabs,
    updateField,
    updateReferenceToLatest,
    handleSave,
    handleCheckData,
    handleSubmitReview,
  };
}
