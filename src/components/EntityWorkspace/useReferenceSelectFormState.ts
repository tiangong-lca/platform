import { RefCheckType, useRefCheckContext } from '@/contexts/refCheckContext';
import { useWorkspaceHost } from '@/contexts/workspaceHostContext';
import { getRefData } from '@/services/general/api';
import { fetchEntityDetailCached, subscribeEntityCache } from '@/services/workspace/entityCache';
import type { ProFormInstance } from '@ant-design/pro-components';
import { Form } from 'antd';
import type { Rule } from 'antd/es/form';
import type React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

type FormPath = Array<string | number>;

export type ReferenceDetailBase = {
  id?: string;
  version?: string;
  userId?: string;
  ruleVerification?: boolean;
  stateCode?: number;
};

type WorkspaceEntityKind = Parameters<typeof fetchEntityDetailCached>[0];

export type ResolveLegacyRefErrorArgs<TData extends ReferenceDetailBase> = {
  refCheckData?: RefCheckType[] | null;
  id?: string;
  version?: string;
  refData?: TData | null;
  currentErrRef?: RefCheckType | null;
};

type UseReferenceSelectFormStateOptions<TData extends ReferenceDetailBase> = {
  entityKind: WorkspaceEntityKind;
  legacyRefTable: 'contacts' | 'sources' | 'flows' | 'flowproperties' | 'unitgroups';
  name: FormPath;
  parentName?: FormPath;
  formRef: React.RefObject<ProFormInstance | undefined>;
  rules?: Rule[];
  syncWhenVisible?: boolean;
  resolveLegacyRefError?: (args: ResolveLegacyRefErrorArgs<TData>) => RefCheckType | null;
  onIdVersionSync?: (nextId: string | undefined, nextVersion: string | undefined) => void;
};

const useOptionalFormWatch: typeof Form.useWatch =
  typeof Form?.useWatch === 'function'
    ? Form.useWatch
    : ((() => undefined) as unknown as typeof Form.useWatch);

export const isRequiredReferenceRule = (rule: Rule): rule is Rule & { required: true } => {
  return (
    typeof rule === 'object' &&
    rule !== null &&
    'required' in rule &&
    Boolean((rule as { required?: boolean }).required)
  );
};

export function useReferenceSelectFormState<TData extends ReferenceDetailBase>({
  entityKind,
  legacyRefTable,
  name,
  parentName,
  formRef,
  rules = [],
  syncWhenVisible = true,
  resolveLegacyRefError,
  onIdVersionSync,
}: UseReferenceSelectFormStateOptions<TData>) {
  const { mounted: workspaceMounted } = useWorkspaceHost();
  const selectionEpoch = useRef(0);
  const [id, setId] = useState<string | undefined>(undefined);
  const [version, setVersion] = useState<string | undefined>(undefined);
  const [dataUserId, setDataUserId] = useState<string | undefined>(undefined);
  const [ruleErrorState, setRuleErrorState] = useState(false);
  const [refData, setRefData] = useState<TData | null>(null);
  const [errRef, setErrRef] = useState<RefCheckType | null>(null);
  const refCheckContext = useRefCheckContext();
  const refCheckData = refCheckContext?.refCheckData;

  const fullNameKey = JSON.stringify(parentName ? [...parentName, ...name] : name);
  const fullName = useMemo<FormPath>(
    () => (parentName ? [...parentName, ...name] : name),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fullNameKey],
  );

  const watchedValue = useOptionalFormWatch(fullName, {
    form: formRef.current as never,
    preserve: true,
  }) as Record<string, unknown> | undefined;

  const shouldSyncField = syncWhenVisible || workspaceMounted;
  const watchedId = shouldSyncField
    ? ((watchedValue?.['@refObjectId'] as string | undefined) ??
      (formRef.current?.getFieldValue?.([...fullName, '@refObjectId']) as string | undefined))
    : undefined;
  const watchedVersion = shouldSyncField
    ? ((watchedValue?.['@version'] as string | undefined) ??
      (formRef.current?.getFieldValue?.([...fullName, '@version']) as string | undefined))
    : undefined;

  const updateErrRefByDetail = useCallback(
    (data: TData | null | undefined) => {
      const resolvedId = data?.id;
      const resolvedVersion = data?.version;
      if (
        data?.ruleVerification === false &&
        data?.stateCode !== 100 &&
        data?.stateCode !== 200 &&
        rules.length > 0 &&
        resolvedId &&
        resolvedVersion
      ) {
        setErrRef({
          id: resolvedId,
          version: resolvedVersion,
          ruleVerification: data?.ruleVerification,
          nonExistent: false,
        });
      } else {
        setErrRef(null);
      }
    },
    [rules.length],
  );

  const updateErrorRef = useRef(updateErrRefByDetail);
  updateErrorRef.current = updateErrRefByDetail;

  const onIdVersionSyncRef = useRef(onIdVersionSync);
  onIdVersionSyncRef.current = onIdVersionSync;

  const lastSyncedKeyRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    setId(watchedId);
    setVersion(watchedVersion);
    const syncKey = JSON.stringify([shouldSyncField, watchedId ?? null, watchedVersion ?? null]);
    if (syncKey !== lastSyncedKeyRef.current) {
      lastSyncedKeyRef.current = syncKey;
      if (shouldSyncField) {
        onIdVersionSyncRef.current?.(watchedId, watchedVersion);
      }
    }
  }, [shouldSyncField, watchedId, watchedVersion]);

  useEffect(() => {
    if (!workspaceMounted && id && version && !refData) {
      getRefData(id, version, legacyRefTable, '').then((result) => {
        const nextRefData = result.data ? ({ ...result.data } as unknown as TData) : null;
        setRefData(nextRefData);
        setDataUserId(result?.data?.userId);
        if (nextRefData) {
          updateErrorRef.current(nextRefData);
        }
      });
    }
  }, [id, version, workspaceMounted, legacyRefTable, refData]);

  useEffect(() => {
    if (!workspaceMounted) return;
    setRefData(null);
    setErrRef(null);
    if (!id || !version) return;
    let current = true;
    let epoch = 0;
    const refresh = () => {
      const requestEpoch = ++epoch;
      void fetchEntityDetailCached(entityKind, id, version).then((result) => {
        if (!current || requestEpoch !== epoch) return;
        const data = result.data as TData | null;
        setDataUserId(data?.userId);
        setRefData(data);
        if (data) {
          updateErrorRef.current(data);
        } else {
          setErrRef({ id, version, ruleVerification: true, nonExistent: true });
        }
      });
    };
    refresh();
    const unsubscribe = subscribeEntityCache(refresh);
    return () => {
      current = false;
      unsubscribe();
    };
  }, [entityKind, workspaceMounted, id, version]);

  useEffect(() => {
    setErrRef((currentErrRef) => {
      if (!workspaceMounted && resolveLegacyRefError) {
        return resolveLegacyRefError({ refCheckData, id, version, refData, currentErrRef });
      }
      if (refCheckData?.length) {
        const ref = refCheckData.find(
          (item) =>
            (item.id === id && item.version === version) ||
            (item.id === refData?.id && item.version === refData?.version),
        );
        if (ref) {
          return ref;
        }
        if (refData && refData?.id !== currentErrRef?.id) {
          return null;
        }
        return currentErrRef;
      }

      if (workspaceMounted) {
        if (
          refData?.id &&
          refData.version &&
          refData.ruleVerification === false &&
          refData.stateCode !== 100 &&
          refData.stateCode !== 200 &&
          rules.length > 0
        ) {
          return {
            id: refData.id,
            version: refData.version,
            ruleVerification: false,
            nonExistent: false,
          };
        }
        return currentErrRef?.nonExistent ? currentErrRef : null;
      }
      return null;
    });
  }, [id, refCheckData, refData, resolveLegacyRefError, rules.length, version, workspaceMounted]);

  useEffect(
    () => () => {
      selectionEpoch.current += 1;
    },
    [],
  );

  const requiredRules = rules.filter(isRequiredReferenceRule);
  const isRequired = requiredRules.length > 0;
  const notRequiredRules = rules.filter((rule) => !isRequiredReferenceRule(rule));

  return {
    workspaceMounted,
    selectionEpoch,
    id,
    setId,
    version,
    setVersion,
    dataUserId,
    setDataUserId,
    ruleErrorState,
    setRuleErrorState,
    refData,
    setRefData,
    errRef,
    setErrRef,
    updateErrRefByDetail,
    requiredRules,
    isRequired,
    notRequiredRules,
  };
}
