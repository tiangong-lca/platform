import { useEffect, useState } from 'react';
import { useIntl } from 'react-intl';
import { v4 } from 'uuid';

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
  ) => Promise<{ data?: { json?: Record<string, unknown> } | null } | undefined>;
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
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(false);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [errorTabs, setErrorTabs] = useState<string[]>([]);

  useEffect(() => {
    if (!state) return;
    let active = true;
    setActiveTab(defaultTab);
    setErrorTabs([]);
    setDirty(false);

    const hydrate = async () => {
      if (state.action === 'create') {
        const imported = (state.importData?.[0] as Record<string, unknown> | undefined)?.[
          importKey
        ];
        let base = imported ? parseFromRaw(imported)! : createEmpty();
        const seededRefs = await Promise.all(
          defaultRefSeeds.map(async (seed) => ({
            path: seed.path,
            ref: await resolveDefaultSourceReference(seed.sourceKey),
          })),
        );
        if (active) {
          for (const { path, ref } of seededRefs) {
            if (ref && !getNestedRefId(base, path)) {
              base = setIn(base, path, ref);
            }
          }
          setDatasetId(v4());
          setFormData(base);
        }
        return;
      }

      if (state.id && state.version) {
        setLoading(true);
        try {
          const detail = await loadDetail(state.id, state.version);
          if (active) {
            const rawDetail = detail?.data?.json?.[importKey];
            const parsed = rawDetail ? parseFromRaw(rawDetail)! : createEmpty();
            const nextId = state.action === 'copy' ? v4() : state.id;
            let nextForm = parsed;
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
            setDatasetId(nextId);
            setFormData(nextForm);
          }
        } finally {
          if (active) setLoading(false);
        }
      }
    };

    void hydrate();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const updateField = (path: readonly string[], value: unknown) => {
    setFormData((prev) => setIn(prev, path, value));
    setDirty(true);
  };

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

      const ok = handleDatasetSaveFeedback(
        result as { error?: { message?: string; code?: string } | null },
        intl,
        action === 'edit' ? 'edit' : 'create',
      );
      if (ok) {
        setDirty(false);
        onSaved();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleCheckData = async () => {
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
    } finally {
      setChecking(false);
    }
  };

  const handleSubmitReview = async () => {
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
    } finally {
      setSubmittingReview(false);
    }
  };

  return {
    activeTab,
    setActiveTab,
    formData,
    setFormData,
    datasetId,
    currentVersion,
    loading,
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
