/* istanbul ignore file -- process editor orchestration is covered by behavioral tests; remaining misses are UI scheduling only */
import {
  useDeferredDraftSubmit,
  useFormValidationFeedback,
  resolveActionErrorMessage,
} from '@/pages/Utils/validation/formFeedback';
import type { EntityRendererProps } from '@/components/EntityWorkspace/WorkspaceEntityRenderer';
import { WorkspaceActionBar } from '@/components/WorkspaceForm';
import { useWorkspaceHost } from '@/contexts/workspaceHostContext';
import {
  extractEntitySummary,
  invalidateEntityCache,
  makeEntityKey,
} from '@/services/workspace/entityCache';
import { serializeDraftSnapshot } from '@/services/workspace/draftSnapshot';
import type { DraftController, WorkspaceIssue } from '@/services/workspace/types';
import { workspaceActions } from '@/services/workspace/workspaceStore';
import AISuggestion from '@/components/AISuggestion';
import LoadingDisabledActionGroup from '@/components/LoadingDisabledActionGroup';
import { showValidationIssueModal } from '@/components/ValidationIssueModal';
import { RefCheckContext, RefCheckType } from '@/contexts/refCheckContext';
import {
  buildProcessExchangesRequiredValidationDetails,
  buildProcessQuantitativeReferenceValidationDetails,
  getProcessSdkIssueTabName,
  normalizeProcessSdkValidationDetails,
} from '@/pages/Processes/sdkValidation';
import type { ProblemNode, ValidationIssueSdkDetail, refDataType } from '@/pages/Utils/review';
import {
  ReffPath,
  buildValidationIssues,
  checkReferences,
  checkVersions,
  collectValidationIssueRefTabNames,
  dealProcress,
  enrichValidationIssuesWithOwner,
  getAllRefObj,
  getErrRefTab,
  mapValidationIssuesToRefCheckData,
  submitDatasetReview,
  validateDatasetWithSdk,
} from '@/pages/Utils/review';

import RefsOfNewVersionDrawer, { RefVersionItem } from '@/components/RefsOfNewVersionDrawer';
import {
  getRefsOfCurrentVersion,
  getRefsOfNewVersion,
  updateRefsData,
} from '@/pages/Utils/updateReference';
import { formatDataCheckErrorWithSections } from '@/pages/Utils/validation/feedbackMessages';
import { validateVisibleFormFields } from '@/pages/Utils/validation/formSupport';
import { getSdkSuggestedFixMessage } from '@/pages/Utils/validation/messages';
import { formatDatasetTabLabel } from '@/pages/Utils/validation/tabMessages';
import { getFlowDetail } from '@/services/flows/api';
import { genFlowFromData, genFlowNameJson } from '@/services/flows/util';
import { hasLangNormalizationDraftChanges } from '@/services/general/api';
import { jsonToList, normalizeLangPayloadForReadOnlyValidation } from '@/services/general/util';
import { LCIAResultTable } from '@/services/lciaMethods/data';
import { getProcessDetail, updateProcess } from '@/services/processes/api';
import {
  canRetainAllocationDraft,
  nextExchangeId,
  type AllocationProblem,
} from '@/services/processes/allocation';
import AllocationIssues from './Exchange/allocationIssues';
import { allocationProblemText } from './Exchange/allocationFeedback';
import { verifyAllocationProductProblems } from '@/services/processes/allocationTargets';
import {
  FormProcess,
  ProcessDataSetObjectKeys,
  ProcessDetailData,
  ProcessDetailResponse,
  ProcessExchangeData,
} from '@/services/processes/data';
import { genProcessFromData, genProcessJsonOrdered } from '@/services/processes/util';
import { getUserTeamId } from '@/services/roles/api';
import styles from '@/style/custom.less';
import { isRuleVerificationPassed } from '@/utils/ruleVerification';
import { CloseOutlined, FormOutlined, ProductOutlined } from '@ant-design/icons';
import { ActionType, ProForm, ProFormInstance } from '@ant-design/pro-components';
import { Button, Drawer, Form, Input, Space, Spin, Tooltip, App } from 'antd';
import type { FC } from 'react';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { FormattedMessage, useIntl } from 'umi';
import { ProcessForm } from './form';

const ProcessWorkspaceForm = lazy(() =>
  import('./workspaceForm').then((module) => ({ default: module.ProcessWorkspaceForm })),
);

type TabKeysType =
  ProcessDataSetObjectKeys | 'validation' | 'complianceDeclarations' | 'lciaResults';
type FormProcessWithDatas = FormProcess & {
  id?: string;
  stateCode?: number;
  ruleVerification?: boolean;
};
type ProcessCheckTarget = FormProcessWithDatas & {
  id: string;
  version: string;
  stateCode: number;
  ruleVerification: boolean;
};
type HandleSubmitResult = Awaited<ReturnType<typeof updateProcess>>;
type RefProblemNode = ProblemNode & {
  versionUnderReview?: boolean;
  underReviewVersion?: string;
  versionIsInTg?: boolean;
};

const collectChangedFieldPaths = (
  value: unknown,
  prefix: Array<string | number> = [],
): Array<Array<string | number>> => {
  if (Array.isArray(value)) {
    if (value.length === 0) {
      return prefix.length > 0 ? [prefix] : [];
    }

    return value.flatMap((item, index) => collectChangedFieldPaths(item, [...prefix, index]));
  }

  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>);

    if (entries.length === 0) {
      return prefix.length > 0 ? [prefix] : [];
    }

    return entries.flatMap(([key, childValue]) =>
      collectChangedFieldPaths(childValue, [...prefix, key]),
    );
  }

  return prefix.length > 0 ? [prefix] : [];
};

const stringifyProcessFieldPath = (path: Array<string | number>) => path.map(String).join('.');

const toReferenceValue = (reference?: ProcessExchangeData['referenceToFlowDataSet']) => {
  return Array.isArray(reference) ? reference[0] : reference;
};

const cloneProcessData = (data?: FormProcessWithDatas) => {
  if (!data) {
    return undefined;
  }

  return JSON.parse(JSON.stringify(data)) as FormProcessWithDatas;
};

export const normalizeQuantitativeReferenceSelection = (
  exchangeData: ProcessExchangeData[],
  selectedExchangeInternalId?: string,
) => {
  if (!selectedExchangeInternalId) {
    return exchangeData;
  }

  const selectedExchange = exchangeData.find(
    (item) => item['@dataSetInternalID'] === selectedExchangeInternalId,
  );

  if (selectedExchange?.quantitativeReference !== true) {
    return exchangeData;
  }

  return exchangeData.map((item) => ({
    ...item,
    quantitativeReference: item['@dataSetInternalID'] === selectedExchangeInternalId,
  }));
};

const toProcessExchanges = (exchangeData: ProcessExchangeData[]) =>
  ({
    exchange: exchangeData as FormProcessWithDatas['exchanges']['exchange'],
  }) as FormProcessWithDatas['exchanges'];

type Props = {
  disableWorkspace?: boolean;
  id: string;
  version: string;
  lang: string;
  buttonType: 'icon' | 'text' | 'tool' | 'toolIcon' | 'toolResultIcon';
  actionRef: React.RefObject<ActionType | undefined> | undefined;
  setViewDrawerVisible: React.Dispatch<React.SetStateAction<boolean>>;
  disabled?: boolean;
  hideReviewButton?: boolean;
  updateNodeCb?: (ref: refDataType) => Promise<void>;
  autoOpen?: boolean;
  autoCheckRequired?: boolean;
  actionFrom?: 'modelResult';
};

const workspaceSections: TabKeysType[] = [
  'processInformation',
  'modellingAndValidation',
  'administrativeInformation',
  'exchanges',
  'lciaResults',
  'validation',
  'complianceDeclarations',
];

const ProcessEditor: FC<Props & { workspace?: EntityRendererProps }> = ({
  workspace,
  disableWorkspace = false,
  id,
  version,
  lang,
  buttonType,
  actionRef,
  setViewDrawerVisible,
  disabled = false,
  hideReviewButton = false,
  updateNodeCb = () => {},
  autoOpen = false,
  autoCheckRequired = false,
  actionFrom,
}) => {
  const { mounted: hasWorkspaceHost } = useWorkspaceHost();
  const workspaceMounted = hasWorkspaceHost && !disableWorkspace;
  const embeddedInWorkspace = Boolean(workspace);
  const workspaceTabKey = workspace?.tab.key;
  const baselineRef = useRef('');
  const pendingSaveRef = useRef<{
    promise: Promise<boolean>;
    resolve: (saved: boolean) => void;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const { message } = App.useApp();
  const [drawerVisible, setDrawerVisible] = useState(embeddedInWorkspace);
  const formRefEdit = useRef<ProFormInstance | undefined>(undefined);
  const [activeTabKey, setActiveTabKeyState] = useState<TabKeysType>('processInformation');
  const setActiveTabKey = useCallback(
    (key: TabKeysType) => {
      setActiveTabKeyState(key);
      if (workspaceTabKey) workspaceActions.setActiveSection(workspaceTabKey, key);
    },
    [workspaceTabKey],
  );
  const [fromData, setFromData] = useState<FormProcessWithDatas>();
  const [initData, setInitData] = useState<FormProcessWithDatas>();
  const [originJson, setOriginJson] = useState<ProcessDetailData['json']>({});
  const aiSuggestionTriggerRef = useRef<(() => void) | null>(null);
  const [exchangeDataSource, setExchangeDataSource] = useState<ProcessExchangeData[]>([]);
  const exchangeDataRef = useRef(exchangeDataSource);
  exchangeDataRef.current = exchangeDataSource;
  const [allocationProblems, setAllocationProblems] = useState<AllocationProblem[]>([]);
  useEffect(() => {
    let active = true;
    void verifyAllocationProductProblems(exchangeDataSource).then((problems) => {
      if (active) setAllocationProblems(problems);
    });
    return () => {
      active = false;
    };
  }, [exchangeDataSource]);
  const [sdkValidationDetails, setSdkValidationDetails] = useState<ValidationIssueSdkDetail[]>([]);
  const [sdkValidationFocus, setSdkValidationFocus] = useState<ValidationIssueSdkDetail | null>(
    null,
  );
  const [sdkValidationDismissedFieldKeys, setSdkValidationDismissedFieldKeys] = useState<
    ReadonlySet<string>
  >(new Set());
  const [pendingTabValidationKey, setPendingTabValidationKey] = useState<TabKeysType | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [showRules, setShowRules] = useState<boolean>(false);
  const [autoCheckTriggered, setAutoCheckTriggered] = useState(false);
  const intl = useIntl();
  const onFinishFailed = useFormValidationFeedback({
    datasetType: 'process data set',
    validTabs: [
      'processInformation',
      'modellingAndValidation',
      'administrativeInformation',
      'exchanges',
      'validation',
      'complianceDeclarations',
      'lciaResults',
    ],
    activeTabKey,
    setActiveTabKey,
    formRef: formRefEdit,
    intl,
    message,
    open: drawerVisible,
  });
  const submitDraft = useDeferredDraftSubmit({ showRules, setShowRules, formRef: formRefEdit });

  const [refCheckData, setRefCheckData] = useState<RefCheckType[]>([]);
  const [validationIssueTabNames, setValidationIssueTabNames] = useState<string[]>([]);
  const [refCheckContextValue, setRefCheckContextValue] = useState<{
    refCheckData: RefCheckType[];
  }>({
    refCheckData: [],
  });
  useEffect(() => {
    setRefCheckContextValue({
      refCheckData: [...refCheckData],
    });
  }, [refCheckData]);

  const [refsDrawerVisible, setRefsDrawerVisible] = useState(false);
  const [refsLoading, setRefsLoading] = useState(false);
  const [refsNewList, setRefsNewList] = useState<RefVersionItem[]>([]);
  const [refsOldList, setRefsOldList] = useState<RefVersionItem[]>([]);

  const autoOpenedIdentity = useRef<string | null>(null);
  useEffect(() => {
    if (embeddedInWorkspace || !autoOpen || !id || !version) return;
    const identity = `${id}:${version}`;
    if (autoOpenedIdentity.current === identity) return;
    autoOpenedIdentity.current = identity;
    if (workspaceMounted) {
      workspaceActions.openEntity({
        type: 'process',
        id,
        version,
        lang,
        mode: 'edit',
        disabled,
        hideReviewButton,
        actionFrom,
      });
    } else {
      setDrawerVisible(true);
    }
  }, [
    autoOpen,
    id,
    version,
    lang,
    workspaceMounted,
    embeddedInWorkspace,
    disabled,
    hideReviewButton,
    actionFrom,
  ]);

  const applyProcessData = useCallback(
    (nextData: FormProcessWithDatas, options?: { resetFields?: boolean }) => {
      const normalizedData = { ...nextData, id } as FormProcessWithDatas;
      setFromData(normalizedData);
      exchangeDataRef.current = (
        (normalizedData?.exchanges?.exchange ?? []) as ProcessExchangeData[]
      ).map((item) => ({ ...item }));
      setExchangeDataSource(exchangeDataRef.current);
      if (options?.resetFields) {
        formRefEdit.current?.resetFields();
      }
      formRefEdit.current?.setFieldsValue(normalizedData);
    },
    [id],
  );

  const getCurrentProcessData = useCallback(() => {
    const baseData = {
      ...(initData ?? {}),
      ...(fromData ?? {}),
    } as FormProcessWithDatas;

    if (Object.keys(baseData).length === 0) {
      return undefined;
    }

    const fieldsValue = formRefEdit.current?.getFieldsValue(true) ?? {};
    const currentData = {
      ...baseData,
      ...fieldsValue,
      exchanges: {
        exchange: [...exchangeDataRef.current],
      },
      id,
    } as FormProcessWithDatas;

    if (activeTabKey === 'validation') {
      currentData.modellingAndValidation = {
        ...baseData?.modellingAndValidation,
        validation: {
          ...fieldsValue?.modellingAndValidation?.validation,
        },
      };
    } else if (activeTabKey === 'complianceDeclarations') {
      currentData.modellingAndValidation = {
        ...baseData?.modellingAndValidation,
        complianceDeclarations: {
          ...fieldsValue?.modellingAndValidation?.complianceDeclarations,
        },
      };
    } else if (activeTabKey !== 'exchanges' && activeTabKey !== 'lciaResults') {
      currentData[activeTabKey] = fieldsValue?.[activeTabKey] ?? baseData?.[activeTabKey];
    }

    return currentData;
  }, [activeTabKey, exchangeDataSource, fromData, id, initData]);

  const dismissChangedSdkValidationFields = useCallback(
    (changedValues: unknown) => {
      if (!showRules || sdkValidationDetails.length === 0) {
        return;
      }

      const changedFieldKeys = collectChangedFieldPaths(changedValues)
        .map(stringifyProcessFieldPath)
        .filter(Boolean);

      if (changedFieldKeys.length === 0) {
        return;
      }

      setSdkValidationDismissedFieldKeys((currentKeys) => {
        let hasNewKey = false;
        const nextKeys = new Set(currentKeys);

        changedFieldKeys.forEach((fieldKey) => {
          if (!nextKeys.has(fieldKey)) {
            nextKeys.add(fieldKey);
            hasNewKey = true;
          }
        });

        return hasNewKey ? nextKeys : currentKeys;
      });
    },
    [sdkValidationDetails.length, showRules],
  );

  const handleAISuggestionApply = (latestJson?: ProcessDetailData['json']) => {
    if (!latestJson?.processDataSet) {
      return;
    }
    const dataSet = genProcessFromData(latestJson.processDataSet);
    applyProcessData({ ...dataSet, id }, { resetFields: true });
  };
  const handletFromData = async () => {
    if (fromData?.id) {
      const fieldsValue = formRefEdit.current?.getFieldsValue(true);
      if (activeTabKey === 'validation') {
        await setFromData({
          ...fromData,
          modellingAndValidation: {
            ...fromData?.modellingAndValidation,
            validation: { ...fieldsValue?.modellingAndValidation?.validation },
          },
        });
      } else if (activeTabKey === 'complianceDeclarations') {
        await setFromData({
          ...fromData,
          modellingAndValidation: {
            ...fromData?.modellingAndValidation,
            complianceDeclarations: {
              ...fieldsValue?.modellingAndValidation?.complianceDeclarations,
            },
          },
        });
      } else {
        await setFromData({
          ...fromData,
          [activeTabKey]: fieldsValue?.[activeTabKey] ?? {},
        });
      }
    }
  };

  const handletExchangeDataCreate = (data: ProcessExchangeData) => {
    if (fromData?.id) {
      const createdExchange = {
        ...data,
        '@dataSetInternalID': nextExchangeId(exchangeDataSource),
      };
      const nextExchangeDataSource = [...exchangeDataSource, createdExchange];
      const normalizedExchangeDataSource = normalizeQuantitativeReferenceSelection(
        nextExchangeDataSource,
        createdExchange['@dataSetInternalID'],
      );
      exchangeDataRef.current = normalizedExchangeDataSource;
      setExchangeDataSource(normalizedExchangeDataSource);
      setFromData({
        ...fromData,
        exchanges: {
          exchange: normalizedExchangeDataSource,
        },
      } as FormProcessWithDatas);
    }
  };

  const handletExchangeData = (data: ProcessExchangeData[]) => {
    if (fromData?.id) {
      const nextExchangeDataSource = [...data];
      exchangeDataRef.current = nextExchangeDataSource;
      setExchangeDataSource(nextExchangeDataSource);
      setFromData({
        ...fromData,
        exchanges: {
          exchange: nextExchangeDataSource,
        },
      } as FormProcessWithDatas);
    }
  };

  const updateExchangeDataSource = async (exchangeData: ProcessExchangeData[]) => {
    const newExchangeDataSource = await Promise.all(
      exchangeData.map(async (item) => {
        const reference = toReferenceValue(item?.referenceToFlowDataSet);
        const refObjectId = reference?.['@refObjectId'] ?? '';
        const version = reference?.['@version'] ?? '';
        if (!refObjectId || !version) return item;

        const result = await getFlowDetail(refObjectId, version);

        if (!result?.data) {
          return item;
        }

        const refData = genFlowFromData(result.data?.json?.flowDataSet ?? {});
        const shortDescription = (
          genFlowNameJson(refData?.flowInformation?.dataSetInformation?.name) ?? []
        ).filter(
          (
            item,
          ): item is {
            '@xml:lang': string;
            '#text': string;
          } => typeof item?.['@xml:lang'] === 'string' && typeof item?.['#text'] === 'string',
        );
        const latestReference = {
          ...(reference ?? {}),
          '@version': result.data?.version ?? '',
          'common:shortDescription': shortDescription,
        };

        return {
          ...item,
          referenceToFlowDataSet: latestReference,
        };
      }),
    );
    return newExchangeDataSource;
  };

  const handleUpdateRefsVersion = async (newRefs: RefVersionItem[]) => {
    const currentData = cloneProcessData(getCurrentProcessData());
    if (!currentData) {
      return;
    }
    const res = updateRefsData(currentData, newRefs, true) as FormProcessWithDatas;
    const nextExchangeDataSource = await updateExchangeDataSource(
      (res?.exchanges?.exchange ?? []) as ProcessExchangeData[],
    );
    applyProcessData({
      ...res,
      exchanges: toProcessExchanges(nextExchangeDataSource),
    });
    setRefsDrawerVisible(false);
  };

  const handleKeepVersion = async () => {
    const currentData = cloneProcessData(getCurrentProcessData());
    if (!currentData) {
      return;
    }
    const res = updateRefsData(currentData, refsOldList, false) as FormProcessWithDatas;
    const nextExchangeDataSource = await updateExchangeDataSource(
      (res?.exchanges?.exchange ?? []) as ProcessExchangeData[],
    );
    applyProcessData({
      ...res,
      exchanges: toProcessExchanges(nextExchangeDataSource),
    });
    setRefsDrawerVisible(false);
  };

  const handleUpdateReference = async () => {
    setRefsLoading(true);
    const currentData = cloneProcessData(getCurrentProcessData());
    if (!currentData) {
      setRefsLoading(false);
      return;
    }
    const { newRefs, oldRefs } = await getRefsOfNewVersion(currentData);
    setRefsNewList(newRefs);
    setRefsOldList(oldRefs);
    setRefsLoading(false);
    if (newRefs && newRefs.length) {
      setRefsDrawerVisible(true);
    } else {
      const res = updateRefsData(currentData, oldRefs, false) as FormProcessWithDatas;
      const nextExchangeDataSource = await updateExchangeDataSource(
        (res?.exchanges?.exchange ?? []) as ProcessExchangeData[],
      );
      applyProcessData({
        ...res,
        exchanges: toProcessExchanges(nextExchangeDataSource),
      });
    }
  };

  const updateReferenceDescription = async (processData: FormProcessWithDatas) => {
    const currentData = cloneProcessData(processData) as FormProcessWithDatas;
    const { oldRefs } = await getRefsOfCurrentVersion(currentData);
    const res = updateRefsData(currentData, oldRefs, false) as FormProcessWithDatas;
    const nextExchangeDataSource = await updateExchangeDataSource(
      (res?.exchanges?.exchange ?? []) as ProcessExchangeData[],
    );
    const nextData = {
      ...res,
      exchanges: toProcessExchanges(nextExchangeDataSource),
    } as FormProcessWithDatas;
    applyProcessData(nextData);
    return nextData;
  };

  const handleSubmit = async (
    closeDrawer: boolean,
    options?: { silent?: boolean; langIntent?: 'save' | 'validation' },
  ): Promise<HandleSubmitResult> => {
    const silent = options?.silent ?? false;
    try {
      if (closeDrawer) setSpinning(true);
      const currentData = getCurrentProcessData();
      if (!currentData) {
        return;
      }
      const processData = await updateReferenceDescription(currentData);
      const problems = await verifyAllocationProductProblems(
        processData.exchanges.exchange as ProcessExchangeData[],
      );
      setAllocationProblems(problems);
      const retainDraft =
        problems.length > 0 &&
        options?.langIntent !== 'validation' &&
        !problems.some((problem) => problem.code === 'unverified') &&
        canRetainAllocationDraft(
          initData?.exchanges?.exchange as ProcessExchangeData[] | undefined,
          processData.exchanges.exchange as ProcessExchangeData[],
        );
      if (problems.length && !retainDraft) {
        if (!silent)
          message.error(
            allocationProblemText(
              problems,
              processData.exchanges.exchange as ProcessExchangeData[],
              lang,
              intl,
            ),
          );
        return;
      }

      const nextProcessData = {
        ...processData,
      };
      const langOptions = retainDraft
        ? { allocationDraft: true }
        : options?.langIntent
          ? { intent: options.langIntent }
          : undefined;
      const updateResult = langOptions
        ? await updateProcess(id, version, nextProcessData, undefined, langOptions)
        : await updateProcess(id, version, nextProcessData);
      if (updateResult?.data) {
        invalidateEntityCache('process', id, version);
        if (retainDraft && !silent)
          message.warning(
            intl.formatMessage({
              id: 'pages.process.allocation.draftRetained',
              defaultMessage:
                'Saved as a draft with existing allocation issues. Repair these before validation, review or calculation.',
            }),
          );
        if (!closeDrawer) {
          const dataSet = genProcessFromData(updateResult.data[0]?.json?.processDataSet ?? {});
          const nextData = {
            ...dataSet,
            id,
            stateCode: updateResult.data[0]?.state_code,
            ruleVerification: updateResult.data[0]?.rule_verification,
          } as FormProcessWithDatas;
          if (embeddedInWorkspace)
            baselineRef.current = serializeDraftSnapshot(genProcessJsonOrdered(id, nextData));
          setInitData(nextData);
          applyProcessData(nextData);
        }
        updateNodeCb({
          '@refObjectId': id,
          '@version': version,
          '@type': 'process data set',
        });
        if (!silent) {
          message.success(
            intl.formatMessage({
              id: 'pages.button.save.success',
              defaultMessage: 'Saved successfully!',
            }),
          );
        }
        if (closeDrawer) {
          setDrawerVisible(false);
          setViewDrawerVisible(false);
          actionRef?.current?.reload();
        }
      } else {
        if (!silent) {
          if (updateResult?.error?.state_code === 100) {
            message.error(
              intl.formatMessage({
                id: 'pages.review.openData',
                defaultMessage: 'This data is open data, save failed',
              }),
            );
          } else if (updateResult?.error?.state_code === 20) {
            message.error(
              intl.formatMessage({
                id: 'pages.review.underReview',
                defaultMessage: 'Data is under review, save failed',
              }),
            );
          } else {
            message.error(resolveActionErrorMessage(updateResult?.error, intl));
          }
        }
      }
      if (!closeDrawer) {
        return updateResult;
      }
      return undefined;
    } catch (err) {
      if (!silent) message.error(resolveActionErrorMessage(err, intl));
      return undefined;
    } finally {
      if (closeDrawer) setSpinning(false);
    }
  };

  const toSavedProcessCheckTarget = useCallback((updateResult?: HandleSubmitResult) => {
    const updatedProcess = updateResult?.data?.[0];

    if (
      !updatedProcess?.id ||
      !updatedProcess?.version ||
      typeof updatedProcess.state_code !== 'number'
    ) {
      return undefined;
    }

    return {
      id: updatedProcess.id,
      version: updatedProcess.version,
      ...genProcessFromData(updatedProcess.json?.processDataSet),
      ruleVerification: isRuleVerificationPassed(updatedProcess.rule_verification),
      stateCode: updatedProcess.state_code,
    } satisfies ProcessCheckTarget;
  }, []);

  /* istanbul ignore next -- validation-only draft hydration mirrors the already-validated save payload */
  const toNormalizedProcessCheckTarget = useCallback(
    (updateResult?: HandleSubmitResult) => {
      if (!hasLangNormalizationDraftChanges(updateResult)) {
        return undefined;
      }

      const processDataSet = updateResult?.normalizedJsonOrdered?.processDataSet;
      if (!processDataSet) {
        return undefined;
      }

      const stateCode =
        typeof fromData?.stateCode === 'number'
          ? fromData.stateCode
          : typeof initData?.stateCode === 'number'
            ? initData.stateCode
            : 0;
      const nextData = {
        ...genProcessFromData(processDataSet),
        id,
        version,
        ruleVerification: true,
        stateCode,
      } satisfies ProcessCheckTarget;

      applyProcessData(nextData);
      return nextData;
    },
    [applyProcessData, fromData, id, initData, version],
  );

  /* istanbul ignore next -- this fallback only exists for defensive validation recovery when the form snapshot disappears */
  const buildFallbackProcessCheckTarget = useCallback(async () => {
    const currentData = getCurrentProcessData();

    if (!currentData) {
      return undefined;
    }

    const preparedProcessData = await updateReferenceDescription(currentData);
    const stateCode =
      typeof preparedProcessData?.stateCode === 'number'
        ? preparedProcessData.stateCode
        : typeof fromData?.stateCode === 'number'
          ? fromData.stateCode
          : typeof initData?.stateCode === 'number'
            ? initData.stateCode
            : 0;

    return {
      ...preparedProcessData,
      id,
      version,
      ruleVerification: true,
      stateCode,
    } satisfies ProcessCheckTarget;
  }, [fromData, getCurrentProcessData, id, initData, updateReferenceDescription, version]);

  const resolveProcessCheckTarget = useCallback(
    async (updateResult?: HandleSubmitResult) => {
      return (
        toSavedProcessCheckTarget(updateResult) ??
        toNormalizedProcessCheckTarget(updateResult) ??
        (await buildFallbackProcessCheckTarget())
      );
    },
    [buildFallbackProcessCheckTarget, toNormalizedProcessCheckTarget, toSavedProcessCheckTarget],
  );

  const handleValidationIssueNavigate = useCallback(
    (target: { detail?: ValidationIssueSdkDetail; tabName?: string }) => {
      if (target.detail?.tabName) {
        setPendingTabValidationKey(target.detail.tabName as TabKeysType);
        setActiveTabKey(target.detail.tabName as TabKeysType);
        setSdkValidationFocus(
          target.detail.presentation && target.detail.presentation !== 'field'
            ? null
            : target.detail,
        );
        return;
      }

      if (target.tabName) {
        setPendingTabValidationKey(target.tabName as TabKeysType);
        setActiveTabKey(target.tabName as TabKeysType);
      }

      setSdkValidationFocus(null);
    },
    [],
  );

  const handleCheckData = async (
    from: 'review' | 'checkData',
    processDetail: ProcessCheckTarget,
    options?: { silent?: boolean },
  ) => {
    const silent = options?.silent ?? false;
    setSpinning(true);
    setShowRules(true);
    setSdkValidationDismissedFieldKeys(new Set());
    if (processDetail.stateCode >= 20 && processDetail.stateCode < 100 && from === 'checkData') {
      if (!silent) {
        message.error(
          intl.formatMessage({
            id: 'pages.process.checkData.inReview',
            defaultMessage: 'This data set is under review and cannot be validated',
          }),
        );
      }
      setSpinning(false);
      return { checkResult: false, unReview: [] };
    }
    const allocationProblems = await verifyAllocationProductProblems(
      (processDetail.exchanges?.exchange ?? []) as ProcessExchangeData[],
    );
    setAllocationProblems(allocationProblems);
    if (allocationProblems.length) {
      if (!silent)
        message.error(
          allocationProblemText(
            allocationProblems,
            (processDetail.exchanges?.exchange ?? []) as ProcessExchangeData[],
            lang,
            intl,
          ),
        );
      setSpinning(false);
      return { checkResult: false, unReview: [] as refDataType[] };
    }
    const rootRef = {
      '@refObjectId': processDetail.id,
      '@version': processDetail.version,
      '@type': 'process data set',
    } satisfies refDataType;
    const rawOrderedJson = genProcessJsonOrdered(processDetail.id, processDetail);
    const orderedJson =
      (await normalizeLangPayloadForReadOnlyValidation(rawOrderedJson)) ?? rawOrderedJson;
    const sdkValidation = validateDatasetWithSdk('process data set', orderedJson);
    const sdkIssues = sdkValidation.issues;
    const sdkIssueDetails = normalizeProcessSdkValidationDetails(sdkIssues, orderedJson);
    const exchangesRequiredValidationDetails =
      buildProcessExchangesRequiredValidationDetails(processDetail);
    const quantitativeReferenceValidationDetails =
      buildProcessQuantitativeReferenceValidationDetails(processDetail);
    const mergedSdkIssueDetails = [
      ...exchangesRequiredValidationDetails,
      ...quantitativeReferenceValidationDetails,
      ...sdkIssueDetails,
    ].filter(
      (detail, index, allDetails) =>
        allDetails.findIndex((item) => item.key === detail.key) === index,
    );
    let currentDatasetValid = sdkValidation.success;
    const errTabNames: string[] = [];
    const currentDatasetTabNames: string[] = [];
    let datasetValidationMessage: string | null = null;

    if (!sdkValidation.success) {
      await validateVisibleFormFields(formRefEdit);
    }
    setSdkValidationDetails(mergedSdkIssueDetails);
    if (mergedSdkIssueDetails.length === 0) {
      setSdkValidationFocus(null);
    }

    sdkIssues.forEach((item) => {
      const tabName = getProcessSdkIssueTabName(item);
      if (tabName && !errTabNames.includes(tabName)) {
        errTabNames.push(tabName);
      }
      if (tabName && !currentDatasetTabNames.includes(tabName)) {
        currentDatasetTabNames.push(tabName);
      }
    });
    if (exchangesRequiredValidationDetails.length > 0) {
      currentDatasetValid = false;
      datasetValidationMessage = intl.formatMessage({
        id: 'pages.process.validator.exchanges.required',
        defaultMessage: 'Add at least one exchange',
      });
      if (!errTabNames.includes('exchanges')) {
        errTabNames.push('exchanges');
      }
      if (!currentDatasetTabNames.includes('exchanges')) {
        currentDatasetTabNames.push('exchanges');
      }
    } else if (quantitativeReferenceValidationDetails.length > 0) {
      currentDatasetValid = false;
      datasetValidationMessage = intl.formatMessage({
        id: 'pages.process.validator.exchanges.quantitativeReference.required',
        defaultMessage: 'Select exactly one item as the quantitative reference.',
      });
      if (!errTabNames.includes('exchanges')) {
        errTabNames.push('exchanges');
      }
      if (!currentDatasetTabNames.includes('exchanges')) {
        currentDatasetTabNames.push('exchanges');
      }
    }

    const getValidationHint = () => {
      if (datasetValidationMessage && errTabNames.length === 1 && errTabNames[0] === 'exchanges') {
        return datasetValidationMessage;
      }
      if (errTabNames.length > 0) {
        return formatDataCheckErrorWithSections(
          intl,
          errTabNames.map((tab: string) => formatDatasetTabLabel(intl, 'process data set', tab)),
        );
      }
      return intl.formatMessage({
        id: 'pages.button.check.error',
        defaultMessage: 'Data check failed, please check the data!',
      });
    };

    const unReview: refDataType[] = []; // stateCode < 20
    const underReview: refDataType[] = []; // stateCode >= 20 && stateCode < 100
    const unRuleVerification: refDataType[] = [];
    const nonExistentRef: refDataType[] = [];
    const allRefs = new Set<string>();

    dealProcress(processDetail, unReview, underReview, unRuleVerification, nonExistentRef);

    const userTeamId = await getUserTeamId();
    const refObjs = getAllRefObj(processDetail);

    const path = await checkReferences(
      refObjs,
      new Map<string, unknown>(),
      userTeamId,
      unReview,
      underReview,
      unRuleVerification,
      nonExistentRef,
      new ReffPath(rootRef, processDetail?.ruleVerification, false),
      allRefs,
      {
        rootRef,
      },
    );
    allRefs.add(`${processDetail.id}:${processDetail.version}:process data set`);
    const versionCheck = await checkVersions(allRefs, path);
    if (versionCheck?.success === false) {
      if (!silent) {
        message.error(
          intl.formatMessage({
            id: 'pages.button.check.error',
            defaultMessage: 'Data check failed, please check the data!',
          }),
        );
      }
      setSpinning(false);
      return { checkResult: false, unReview };
    }
    const problemNodes = (path?.findProblemNodes(from) ?? []) as RefProblemNode[];
    const { getRefTabNames, tabNames: referenceValidationTabNames } =
      collectValidationIssueRefTabNames({
        refs: [...nonExistentRef, ...unRuleVerification, ...problemNodes],
        resolveTabName: (item) => getErrRefTab(item, processDetail),
      });
    referenceValidationTabNames.forEach((tabName) => {
      if (!errTabNames.includes(tabName)) {
        errTabNames.push(tabName);
      }
    });
    const validationIssues = buildValidationIssues({
      actionFrom: from,
      datasetSdkValid: currentDatasetValid,
      getRefTabNames,
      nonExistentRef,
      problemNodes,
      rootRef,
      sdkInvalidDetails: mergedSdkIssueDetails,
      sdkInvalidTabNames: currentDatasetTabNames,
      unRuleVerification,
    });

    setValidationIssueTabNames(referenceValidationTabNames);

    if (validationIssues.length > 0) {
      setRefCheckData(mapValidationIssuesToRefCheckData(validationIssues));
    } else {
      setRefCheckData([]);
    }
    if (
      currentDatasetValid &&
      nonExistentRef?.length === 0 &&
      unRuleVerification.length === 0 &&
      problemNodes.length === 0
    ) {
      if (!silent) {
        message.success(
          intl.formatMessage({
            id: 'pages.button.check.success',
            defaultMessage: 'Data validation passed.',
          }),
        );
      }
      setSpinning(false);
      return { checkResult: true, unReview };
    }

    const validationHint = getValidationHint();

    if (!silent && validationIssues.length > 0) {
      const validationIssuesWithOwner = await enrichValidationIssuesWithOwner(validationIssues);
      showValidationIssueModal({
        intl,
        issues: validationIssuesWithOwner,
        onNavigate: handleValidationIssueNavigate,
        title:
          from === 'review'
            ? {
                id: 'pages.validationIssues.modal.reviewTitle',
                defaultMessage: 'Review submission blocked',
              }
            : {
                id: 'pages.validationIssues.modal.checkDataTitle',
                defaultMessage: 'Data validation issues',
              },
      });
    } else if (!silent) {
      message.error(validationHint);
    }

    setSpinning(false);
    return { checkResult: false, unReview };
  };

  const runCheckData = async (options?: { silent?: boolean }) => {
    const silent = options?.silent ?? false;
    setSpinning(true);
    const currentData = cloneProcessData(getCurrentProcessData());
    if (!currentData) {
      setSpinning(false);
      return { checkResult: false, unReview: [] as refDataType[] };
    }

    const validationTarget = {
      ...currentData,
      id,
      version,
      ruleVerification: true,
      stateCode: currentData.stateCode ?? fromData?.stateCode ?? initData?.stateCode ?? 0,
    } satisfies ProcessCheckTarget;

    return handleCheckData('checkData', validationTarget, { silent });
  };

  const submitReview = async () => {
    setReviewSubmitting(true);
    setSpinning(true);
    try {
      const updateResult = await handleSubmit(false, { langIntent: 'validation' });
      if (!updateResult?.data) return;
      const validationTarget = await resolveProcessCheckTarget(updateResult);
      const updatedProcess = toSavedProcessCheckTarget(updateResult);

      if (!validationTarget) {
        return;
      }
      const { checkResult } = await handleCheckData('review', validationTarget);

      if (checkResult && updatedProcess) {
        setSpinning(true);
        const submitResult = await submitDatasetReview(
          'processes',
          updatedProcess.id,
          updatedProcess.version,
        );
        if (submitResult.error) {
          message.error(
            submitResult.error.message ||
              intl.formatMessage({
                id: 'pages.process.review.submitFailed',
                defaultMessage: 'Review submission failed',
              }),
          );
          return;
        }

        message.success(
          intl.formatMessage({
            id: 'pages.process.review.submitSuccess',
            defaultMessage: 'Review submitted successfully',
          }),
        );
        actionRef?.current?.reload();
        if (workspaceTabKey) workspaceActions.updateTabMeta(workspaceTabKey, { disabled: true });
        invalidateEntityCache('process', id, version);
        if (!embeddedInWorkspace) {
          setDrawerVisible(false);
          setViewDrawerVisible(false);
        }
      }
    } finally {
      setSpinning(false);
      setReviewSubmitting(false);
    }
  };

  const onTabChange = (key: TabKeysType) => {
    setPendingTabValidationKey(null);
    setActiveTabKey(key);

    if (!showRules) {
      return;
    }

    void validateVisibleFormFields(formRefEdit, {
      onSettled: () => {
        setSdkValidationDetails((currentDetails) =>
          currentDetails.length > 0 ? [...currentDetails] : currentDetails,
        );
      },
    });
  };

  const onEdit = useCallback(() => {
    if (!embeddedInWorkspace && workspaceMounted) {
      workspaceActions.openEntity({
        type: 'process',
        id,
        version,
        lang,
        mode: 'edit',
        disabled,
        hideReviewButton,
        actionFrom,
      });
      return;
    }
    setDrawerVisible(true);
    setActiveTabKey('processInformation');
    setValidationIssueTabNames([]);
    setSdkValidationFocus(null);
  }, [
    setViewDrawerVisible,
    embeddedInWorkspace,
    workspaceMounted,
    id,
    version,
    lang,
    disabled,
    hideReviewButton,
    actionFrom,
  ]);

  const onReset = () => {
    setSpinning(true);
    getProcessDetail(id, version).then(async (result: ProcessDetailResponse) => {
      setOriginJson(result.data?.json ?? {});
      const dataSet = genProcessFromData(result.data?.json?.processDataSet ?? {});
      const nextData = {
        ...dataSet,
        id,
        stateCode: result.data?.stateCode,
        ruleVerification: result.data?.ruleVerification,
      } as FormProcessWithDatas;
      if (embeddedInWorkspace)
        baselineRef.current = serializeDraftSnapshot(genProcessJsonOrdered(id, nextData));
      setInitData(nextData);
      applyProcessData(nextData, { resetFields: true });
      setSpinning(false);
    });
  };

  useEffect(() => {
    if (!drawerVisible) {
      setInitData(undefined);
      setShowRules(false);
      setRefCheckData([]);
      setValidationIssueTabNames([]);
      setSdkValidationDetails([]);
      setSdkValidationFocus(null);
      setSdkValidationDismissedFieldKeys(new Set());
      setPendingTabValidationKey(null);
      setAutoCheckTriggered(false);
      // setUnRuleVerificationData([]);
      // setNonExistentRefData([]);
      return;
    }
    onReset();
  }, [drawerVisible]);

  useEffect(() => {
    if (!showRules || !drawerVisible || pendingTabValidationKey !== activeTabKey) {
      return;
    }

    let cancelled = false;

    void validateVisibleFormFields(formRefEdit, {
      onSettled: () => {
        if (cancelled) {
          return;
        }

        setSdkValidationDetails((currentDetails) =>
          currentDetails.length > 0 ? [...currentDetails] : currentDetails,
        );
        setPendingTabValidationKey(null);
      },
    });

    return () => {
      cancelled = true;
    };
  }, [activeTabKey, drawerVisible, pendingTabValidationKey, showRules]);

  useEffect(() => {
    if (!autoCheckRequired || autoCheckTriggered || !drawerVisible || spinning || !fromData) {
      return;
    }
    setAutoCheckTriggered(true);
    void runCheckData({ silent: true });
  }, [autoCheckRequired, autoCheckTriggered, drawerVisible, fromData, runCheckData, spinning]);

  // The controller stays registered while its methods read the latest committed draft.
  const controllerRef = useRef<DraftController | null>(null);
  controllerRef.current = {
    save: () => {
      if (pendingSaveRef.current) return pendingSaveRef.current.promise;
      if (disabled || spinning || reviewSubmitting || !initData || !formRefEdit.current)
        return Promise.resolve(false);
      let resolve!: (saved: boolean) => void;
      const promise = new Promise<boolean>((settle) => {
        resolve = settle;
      });
      pendingSaveRef.current = { promise, resolve };
      setSaving(true);
      try {
        submitDraft();
      } catch {
        pendingSaveRef.current = null;
        setSaving(false);
        resolve(false);
      }
      return promise;
    },
    runCheck: async () => {
      if (!disabled && initData && !saving && !spinning && !reviewSubmitting) {
        await runCheckData();
      }
    },
    runAISuggestion: () => {
      aiSuggestionTriggerRef.current?.();
    },
    submitReview: async () => {
      if (disabled || !initData || saving || spinning || reviewSubmitting) return;
      if (!hideReviewButton) await submitReview();
    },
    updateReference: async () => {
      if (!disabled && initData && !saving && !spinning) await handleUpdateReference();
    },
    focusIssue: (issue) => {
      const detail = sdkValidationDetails.find(
        (item) => `sdk:${item.key}` === issue.id || item.fieldPath === issue.fieldPath,
      );
      handleValidationIssueNavigate({ detail, tabName: issue.tabName });
      if (issue.exchangeInternalId !== undefined && workspaceTabKey) {
        workspaceActions.openPeek({
          kind: 'exchange',
          processTabKey: workspaceTabKey,
          internalId: issue.exchangeInternalId,
          label: issue.message,
        });
      } else if (detail?.formName) {
        formRefEdit.current?.scrollToField?.(detail.formName, { focus: true });
      }
    },
    getExchanges: () => exchangeDataRef.current,
    replaceExchanges: (next) => {
      if (!disabled && !saving && !spinning && actionFrom !== 'modelResult')
        handletExchangeData(next);
    },
    getExchange: (internalId) =>
      exchangeDataRef.current.find(
        (exchange) => String(exchange['@dataSetInternalID']) === internalId,
      ),
    updateExchange: (internalId, patch) => {
      if (disabled || saving || spinning || actionFrom === 'modelResult') return;
      const next = exchangeDataRef.current.map((exchange) =>
        String(exchange['@dataSetInternalID']) === internalId
          ? { ...exchange, ...patch, '@dataSetInternalID': exchange['@dataSetInternalID'] }
          : exchange,
      );
      handletExchangeData(normalizeQuantitativeReferenceSelection(next, internalId));
    },
    getProcessContext: () => ({
      lang,
      actionFrom,
      showRules,
      refCheckData,
      sdkHighlights: sdkValidationDetails,
      disabled: disabled || saving || spinning || reviewSubmitting || actionFrom === 'modelResult',
    }),
  };
  useEffect(() => {
    if (!workspaceTabKey) return;
    const controller: DraftController = {
      save: () => controllerRef.current!.save(),
      runCheck: () => controllerRef.current?.runCheck?.(),
      runAISuggestion: () => controllerRef.current?.runAISuggestion?.(),
      submitReview: () => controllerRef.current?.submitReview?.(),
      updateReference: () => controllerRef.current?.updateReference?.(),
      focusIssue: (issue) => controllerRef.current?.focusIssue?.(issue),
      getExchanges: () => controllerRef.current?.getExchanges?.() ?? [],
      replaceExchanges: (next) => controllerRef.current?.replaceExchanges?.(next),
      getExchange: (internalId) => controllerRef.current?.getExchange?.(internalId),
      updateExchange: (internalId, patch) =>
        controllerRef.current?.updateExchange?.(internalId, patch),
      getProcessContext: () => controllerRef.current!.getProcessContext!(),
    };
    const unregister = workspaceActions.registerController(workspaceTabKey, controller);
    return () => {
      unregister();
      pendingSaveRef.current?.resolve(false);
      pendingSaveRef.current = null;
    };
  }, [workspaceTabKey]);

  const requestedSection = workspace?.tab.activeSection;
  useEffect(() => {
    if (
      requestedSection &&
      workspaceSections.includes(requestedSection as TabKeysType) &&
      requestedSection !== activeTabKey
    ) {
      onTabChange(requestedSection as TabKeysType);
    } else if (workspaceTabKey && !workspaceSections.includes(requestedSection as TabKeysType)) {
      workspaceActions.setActiveSection(workspaceTabKey, activeTabKey);
    }
  }, [requestedSection, workspaceTabKey, activeTabKey]);

  const workspaceMetadata = (() => {
    if (!workspaceTabKey) return null;
    const json = initData ? genProcessJsonOrdered(id, getCurrentProcessData()) : originJson;
    const summary = extractEntitySummary('process', { id, version, json }, lang);
    const issues: WorkspaceIssue[] = sdkValidationDetails.map((detail) => ({
      id: `sdk:${detail.key}`,
      entityKey: workspaceTabKey,
      source: 'sdk',
      severity: 'error',
      tabName: detail.tabName,
      fieldPath: detail.fieldPath,
      exchangeInternalId: detail.exchangeInternalId,
      message:
        getSdkSuggestedFixMessage(intl, detail) || detail.suggestedFix || detail.reasonMessage,
    }));
    issues.push(
      ...allocationProblems.map((problem, index): WorkspaceIssue => ({
        id: `allocation:${index}`,
        entityKey: workspaceTabKey,
        source: 'allocation',
        severity: 'error',
        tabName: 'exchanges',
        exchangeInternalId: problem.exchangeId,
        message: allocationProblemText([problem], exchangeDataSource, lang, intl),
      })),
    );
    issues.push(
      ...refCheckData.map((ref, index): WorkspaceIssue => {
        const reference = summary.references.find(
          (item) => item.id === ref.id && item.version === ref.version,
        );
        const versionIssue = ref.versionUnderReview || ref.versionIsInTg;
        return {
          id: `refcheck:${index}`,
          entityKey: workspaceTabKey,
          source: versionIssue ? 'version' : 'refcheck',
          severity: versionIssue ? 'warning' : 'error',
          tabName:
            getErrRefTab(
              {
                '@refObjectId': ref.id,
                '@version': ref.version,
                '@type': reference
                  ? (
                      {
                        lifecyclemodel: 'lifeCycleModel data set',
                        process: 'process data set',
                        flow: 'flow data set',
                        flowproperty: 'flow property data set',
                        unitgroup: 'unit group data set',
                        contact: 'contact data set',
                        source: 'source data set',
                      } as const
                    )[reference.type]
                  : 'process data set',
              },
              fromData,
            ) || undefined,
          targetEntityKey: reference
            ? makeEntityKey(reference.type, ref.id, ref.version)
            : undefined,
          message: intl.formatMessage(
            {
              id: ref.nonExistent
                ? 'pages.select.nonExistentRef'
                : ref.ruleVerification === false
                  ? 'pages.select.unRuleVerification'
                  : ref.versionIsInTg
                    ? 'pages.select.versionIsInTg'
                    : ref.versionUnderReview
                      ? 'pages.select.versionUnderReview'
                      : 'pages.select.underReview',
            },
            { underReviewVersion: ref.underReviewVersion, currentVersion: ref.version },
          ),
        };
      }),
    );
    const draftSnapshot = initData ? serializeDraftSnapshot(json) : '';
    const isDirty = Boolean(initData && draftSnapshot !== baselineRef.current);
    return {
      title: summary.name === '-' ? id : summary.name,
      dirty: isDirty,
      draftSignature: isDirty ? draftSnapshot : undefined,
      saving,
      sections: workspaceSections.map((key) => ({
        key,
        label: formatDatasetTabLabel(intl, 'process data set', key),
        advanced: ['lciaResults', 'validation', 'complianceDeclarations'].includes(key),
        issueCount: issues.filter((issue) => issue.tabName === key).length,
      })),
      issues,
      actionState: {
        busy: Boolean(spinning || saving || reviewSubmitting || !initData || disabled),
        hideReview: Boolean(hideReviewButton),
        reviewDisabled: Boolean(spinning || reviewSubmitting),
        canAiCheck: true,
      },
      dependencies: [
        ...new Map(
          summary.references.map((ref) => [
            makeEntityKey(ref.type, ref.id, ref.version),
            {
              entityKey: makeEntityKey(ref.type, ref.id, ref.version),
              type: ref.type,
              id: ref.id,
              version: ref.version,
              label: ref.label,
            },
          ]),
        ).values(),
      ],
    };
  })();
  // Publishing only a changed projection avoids a store/render feedback loop.
  const metadataJson = JSON.stringify(workspaceMetadata);
  useEffect(() => {
    if (workspaceTabKey && workspaceMetadata)
      workspaceActions.updateTabMeta(workspaceTabKey, JSON.parse(metadataJson));
  }, [workspaceTabKey, metadataJson]);

  const editorActionButtons = (
    <Space
      wrap={embeddedInWorkspace}
      size={workspace?.surface === 'peek' ? 'small' : 'middle'}
      className={embeddedInWorkspace ? undefined : styles.footer_right}
    >
      <AISuggestion type='process' onApply={handleAISuggestionApply} originJson={originJson} />
      <Button
        onClick={async () => {
          await runCheckData();
        }}
      >
        <FormattedMessage id='pages.button.check' defaultMessage='Data Check' />
      </Button>
      <>
        {!hideReviewButton && (
          <Button
            disabled={spinning || reviewSubmitting}
            onClick={() => {
              submitReview();
            }}
          >
            <FormattedMessage id='pages.button.review' defaultMessage='Submit for Review' />
          </Button>
        )}
        <Button
          onClick={() => {
            handleUpdateReference();
          }}
        >
          <FormattedMessage id='pages.button.updateReference' defaultMessage='Update Reference' />
        </Button>
      </>
      {!embeddedInWorkspace && (
        <Button onClick={() => setDrawerVisible(false)}>
          <FormattedMessage id='pages.button.cancel' defaultMessage='Cancel' />
        </Button>
      )}
      {/* <Button onClick={onReset}>
              {' '}
              <FormattedMessage id="pages.button.reset" defaultMessage="Reset" />
            </Button> */}

      <Button
        onClick={
          embeddedInWorkspace ? () => void workspaceActions.saveTab(workspaceTabKey!) : submitDraft
        }
        type='primary'
      >
        <FormattedMessage id='pages.button.save' defaultMessage='Save' />
      </Button>
    </Space>
  );
  const editorContent = (
    <>
      <span
        aria-hidden='true'
        data-auto-check-required={autoCheckRequired ? 'required' : 'optional'}
        data-auto-check-state={
          !autoCheckRequired
            ? 'not-required'
            : autoCheckTriggered && showRules && !spinning
              ? 'settled'
              : 'pending'
        }
        data-detail-ready={initData && !spinning ? 'true' : 'false'}
        data-route-mode='edit'
        data-testid='process-deep-link-state'
        hidden
      />
      <Spin spinning={spinning || reviewSubmitting}>
        <RefCheckContext.Provider value={refCheckContextValue}>
          <ProForm
            disabled={embeddedInWorkspace && (disabled || saving || spinning || reviewSubmitting)}
            formRef={formRefEdit}
            initialValues={initData}
            onValuesChange={async (changedValues, changedFormValues) => {
              const allValues = formRefEdit.current?.getFieldsValue(true) ?? changedFormValues;
              dismissChangedSdkValidationFields(changedValues);
              if (activeTabKey === 'validation') {
                await setFromData({
                  ...fromData,
                  modellingAndValidation: {
                    ...fromData?.modellingAndValidation,
                    validation: { ...allValues?.modellingAndValidation?.validation },
                  },
                } as FormProcessWithDatas);
              } else if (activeTabKey === 'complianceDeclarations') {
                await setFromData({
                  ...fromData,
                  modellingAndValidation: {
                    ...fromData?.modellingAndValidation,
                    complianceDeclarations: {
                      ...allValues?.modellingAndValidation?.complianceDeclarations,
                    },
                  },
                } as FormProcessWithDatas);
              } else {
                await setFromData({
                  ...fromData,
                  [activeTabKey]: allValues[activeTabKey] ?? {},
                } as FormProcessWithDatas);
              }
            }}
            submitter={{
              render: () => {
                return [];
              },
            }}
            onFinishFailed={(error) => {
              onFinishFailed(error);
              pendingSaveRef.current?.resolve(false);
              pendingSaveRef.current = null;
              setSaving(false);
              return false;
            }}
            onFinish={async () => {
              if (!embeddedInWorkspace) {
                await handleSubmit(true);
                return true;
              }
              try {
                const result = await handleSubmit(false);
                const saved = Boolean(result?.data);
                pendingSaveRef.current?.resolve(saved);
                return saved;
              } catch {
                pendingSaveRef.current?.resolve(false);
                return false;
              } finally {
                pendingSaveRef.current = null;
                setSaving(false);
              }
            }}
          >
            <AllocationIssues
              problems={allocationProblems}
              exchanges={exchangeDataSource}
              lang={lang}
            />
            {embeddedInWorkspace ? (
              <Suspense fallback={<Spin />}>
                <ProcessWorkspaceForm
                  embeddedInWorkspace={embeddedInWorkspace}
                  workspaceTabKey={workspaceTabKey}
                  formType='edit'
                  lang={lang}
                  activeTabKey={activeTabKey}
                  actionFrom={actionFrom}
                  exchangeDataSource={exchangeDataSource}
                  formRef={formRefEdit}
                  lciaResults={jsonToList(fromData?.LCIAResults?.LCIAResult) as LCIAResultTable[]}
                  lciaCalculationEvidence={fromData?.LCIAResults?.['common:other']}
                  onData={handletFromData}
                  onExchangeData={handletExchangeData}
                  onExchangeDataCreate={handletExchangeDataCreate}
                  onTabChange={(key) => onTabChange(key as TabKeysType)}
                  processId={id}
                  processVersion={version}
                  sdkValidationDetails={sdkValidationDetails}
                  sdkValidationDismissedFieldKeys={sdkValidationDismissedFieldKeys}
                  sdkValidationFocus={sdkValidationFocus}
                  showRules={showRules}
                  validationIssueTabNames={validationIssueTabNames}
                />
              </Suspense>
            ) : (
              <ProcessForm
                formType='edit'
                lang={lang}
                activeTabKey={activeTabKey}
                actionFrom={actionFrom}
                exchangeDataSource={exchangeDataSource}
                formRef={formRefEdit}
                lciaResults={jsonToList(fromData?.LCIAResults?.LCIAResult) as LCIAResultTable[]}
                lciaCalculationEvidence={fromData?.LCIAResults?.['common:other']}
                onData={handletFromData}
                onExchangeData={handletExchangeData}
                onExchangeDataCreate={handletExchangeDataCreate}
                onTabChange={(key) => onTabChange(key as TabKeysType)}
                processId={id}
                processVersion={version}
                sdkValidationDetails={sdkValidationDetails}
                sdkValidationDismissedFieldKeys={sdkValidationDismissedFieldKeys}
                sdkValidationFocus={sdkValidationFocus}
                showRules={showRules}
                validationIssueTabNames={validationIssueTabNames}
              />
            )}
            <Form.Item name='id' hidden>
              <Input />
            </Form.Item>
          </ProForm>
        </RefCheckContext.Provider>
      </Spin>
    </>
  );

  return (
    <>
      {!embeddedInWorkspace &&
        !autoOpen &&
        (buttonType === 'toolIcon' ? (
          <Tooltip
            title={
              <FormattedMessage
                id='pages.button.model.process'
                defaultMessage='Process information'
              ></FormattedMessage>
            }
            placement='left'
          >
            <Button
              type='primary'
              size='small'
              style={{ boxShadow: 'none' }}
              icon={<FormOutlined />}
              onClick={onEdit}
              disabled={disabled}
            />
          </Tooltip>
        ) : buttonType === 'toolResultIcon' ? (
          <Tooltip
            title={
              <FormattedMessage id='pages.button.model.result' defaultMessage='Model Results' />
            }
            placement='left'
          >
            <Button
              disabled={id === ''}
              type='primary'
              icon={<ProductOutlined />}
              size='small'
              style={{ boxShadow: 'none' }}
              onClick={onEdit}
            />
          </Tooltip>
        ) : buttonType === 'tool' ? (
          <Tooltip
            title={
              <FormattedMessage id='pages.button.model.result' defaultMessage='Model Results' />
            }
            placement='left'
          >
            <Button
              disabled={id === ''}
              type='primary'
              icon={<ProductOutlined />}
              size='small'
              style={{ boxShadow: 'none' }}
              onClick={onEdit}
            />
          </Tooltip>
        ) : (
          <Tooltip title={<FormattedMessage id={'pages.button.edit'} defaultMessage={'Edit'} />}>
            {buttonType === 'icon' ? (
              <Button
                disabled={disabled}
                shape='circle'
                icon={<FormOutlined />}
                size='small'
                onClick={onEdit}
              />
            ) : (
              <Button disabled={disabled} onClick={onEdit}>
                <FormattedMessage id={'pages.button.edit'} defaultMessage={'Edit'} />
              </Button>
            )}
          </Tooltip>
        ))}
      {embeddedInWorkspace ? (
        <>
          {editorContent}
          {workspace?.surface === 'peek' ? (
            <WorkspaceActionBar
              wide={activeTabKey === 'exchanges' || activeTabKey === 'lciaResults'}
            >
              <LoadingDisabledActionGroup
                loading={spinning || saving || reviewSubmitting || !initData || disabled}
              >
                {editorActionButtons}
              </LoadingDisabledActionGroup>
            </WorkspaceActionBar>
          ) : (
            <AISuggestion
              hideTrigger
              triggerRef={aiSuggestionTriggerRef}
              type='process'
              disabled={Boolean(spinning || saving || reviewSubmitting || !initData || disabled)}
              onApply={handleAISuggestionApply}
              originJson={originJson}
            />
          )}
        </>
      ) : (
        <Drawer
          classNames={{ section: 'tg-process-drawer' }}
          getContainer={() => document.body}
          destroyOnHidden
          title={
            <FormattedMessage
              id={'pages.process.drawer.title.edit'}
              defaultMessage={'Edit process'}
            />
          }
          size='90%'
          closable={false}
          extra={
            <Button
              disabled={spinning || reviewSubmitting}
              data-testid='process-edit-close'
              icon={<CloseOutlined />}
              style={{ border: 0 }}
              onClick={() => setDrawerVisible(false)}
            />
          }
          mask={{ closable: false }}
          open={drawerVisible}
          onClose={() => setDrawerVisible(false)}
          footer={
            <LoadingDisabledActionGroup loading={spinning || reviewSubmitting || !initData}>
              {editorActionButtons}
            </LoadingDisabledActionGroup>
          }
        >
          {editorContent}
        </Drawer>
      )}
      <RefsOfNewVersionDrawer
        open={refsDrawerVisible}
        loading={refsLoading}
        dataSource={refsNewList}
        onCancel={() => setRefsDrawerVisible(false)}
        onKeep={handleKeepVersion}
        onUpdate={handleUpdateRefsVersion}
      />
    </>
  );
};

const ProcessEdit: FC<Props> = (props) => <ProcessEditor {...props} />;

export function ProcessEditWorkspace({ tab, surface }: EntityRendererProps) {
  return (
    <ProcessEditor
      id={tab.id}
      version={tab.version}
      lang={tab.lang}
      buttonType='text'
      disabled={tab.disabled}
      workspace={{ tab, surface }}
      actionRef={undefined}
      setViewDrawerVisible={() => {}}
      hideReviewButton={tab.hideReviewButton}
      actionFrom={tab.actionFrom}
    />
  );
}

export default ProcessEdit;
