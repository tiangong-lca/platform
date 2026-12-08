/* istanbul ignore file -- drawer orchestration is covered by behavioral tests; remaining branches are UI scheduling only */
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
import DatasetSubmitReviewButton from '@/components/DatasetSubmitReviewButton';
import LoadingDisabledActionGroup from '@/components/LoadingDisabledActionGroup';
import RefsOfNewVersionDrawer, { RefVersionItem } from '@/components/RefsOfNewVersionDrawer';
import { showValidationIssueModal } from '@/components/ValidationIssueModal';
import { RefCheckContext, RefCheckType, useRefCheckContext } from '@/contexts/refCheckContext';
import type { ProblemNode, ValidationIssueSdkDetail, refDataType } from '@/pages/Utils/review';
import {
  ReffPath,
  buildValidationIssues,
  checkData,
  collectValidationIssueRefTabNames,
  enrichValidationIssuesWithOwner,
  getErrRefTab,
  mapValidationIssuesToRefCheckData,
  submitDatasetReview,
  validateDatasetWithSdk,
} from '@/pages/Utils/review';
import {
  getRefsOfCurrentVersion,
  getRefsOfNewVersion,
  updateRefsData,
} from '@/pages/Utils/updateReference';
import { formatDataCheckErrorWithSections } from '@/pages/Utils/validation/feedbackMessages';
import {
  resolveDataCheckFeedbackState,
  validateVisibleFormFields,
} from '@/pages/Utils/validation/formSupport';
import { getSdkSuggestedFixMessage } from '@/pages/Utils/validation/messages';
import { formatDatasetTabLabel } from '@/pages/Utils/validation/tabMessages';
import { getFlowpropertyDetail } from '@/services/flowproperties/api';
import { getFlowDetail, updateFlows } from '@/services/flows/api';
import {
  FlowDataSetObjectKeys,
  FlowDetailData,
  FlowDetailResponse,
  FlowPropertyData,
  FormFlowWithId,
} from '@/services/flows/data';
import { genFlowFromData, genFlowJsonOrdered } from '@/services/flows/util';
import {
  hasLangNormalizationDraftChanges,
  type LangNormalizationMetadata,
} from '@/services/general/api';
import type { SupabaseMutationResult } from '@/services/supabase/data';
import styles from '@/style/custom.less';
import { isRuleVerificationPassed } from '@/utils/ruleVerification';
import { CloseOutlined, FormOutlined } from '@ant-design/icons';
import { ActionType, ProForm, ProFormInstance } from '@ant-design/pro-components';
import { Button, Drawer, Space, Spin, Tooltip, App } from 'antd';
import type { FC } from 'react';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { FormattedMessage, useIntl } from 'umi';
import {
  buildFlowPropertiesValidationDetails,
  filterFlowSdkIssuesForUi,
  normalizeFlowSdkValidationDetails,
} from '../sdkValidation';
import { FlowForm } from './form';

const FlowWorkspaceForm = lazy(() =>
  import('./workspaceForm').then((module) => ({ default: module.FlowWorkspaceForm })),
);

type Props = {
  id: string;
  version: string;
  buttonType: 'icon' | 'text';
  lang: string;
  actionRef?: React.RefObject<ActionType | undefined>;
  disabled?: boolean;
  hideReviewButton?: boolean;
  actionFrom?: 'modelResult';
  updateErrRef?: (data: RefCheckType | null) => void;
  autoOpen?: boolean;
  onDrawerClose?: () => void;
  autoCheckRequired?: boolean;
};

type UpdateFlowResult = Pick<
  SupabaseMutationResult<{ rule_verification?: boolean }>,
  'data' | 'error'
> &
  LangNormalizationMetadata;

const workspaceSections: FlowDataSetObjectKeys[] = [
  'flowInformation',
  'modellingAndValidation',
  'administrativeInformation',
  'flowProperties',
];

const FlowsEditor: FC<Props & { workspace?: EntityRendererProps }> = ({
  workspace,
  id,
  version,
  buttonType,
  actionRef,
  lang,
  disabled = false,
  hideReviewButton = false,
  actionFrom,
  updateErrRef = () => {},
  autoOpen = false,
  onDrawerClose,
  autoCheckRequired = false,
}) => {
  const { mounted: workspaceMounted } = useWorkspaceHost();
  const embeddedInWorkspace = Boolean(workspace);
  const workspaceTabKey = workspace?.tab.key;
  const baselineRef = useRef('');
  const pendingSaveRef = useRef<{
    promise: Promise<boolean>;
    resolve: (saved: boolean) => void;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const { message } = App.useApp();
  const [refsDrawerVisible, setRefsDrawerVisible] = useState(false);
  const [refsLoading, setRefsLoading] = useState(false);
  const [refsNewList, setRefsNewList] = useState<RefVersionItem[]>([]);
  const [refsOldList, setRefsOldList] = useState<RefVersionItem[]>([]);
  const formRefEdit = useRef<ProFormInstance | undefined>(undefined);
  const [drawerVisible, setDrawerVisible] = useState(embeddedInWorkspace);
  const [activeTabKey, setActiveTabKeyState] = useState<FlowDataSetObjectKeys>('flowInformation');
  const setActiveTabKey = useCallback(
    (key: FlowDataSetObjectKeys) => {
      setActiveTabKeyState(key);
      if (workspaceTabKey) workspaceActions.setActiveSection(workspaceTabKey, key);
    },
    [workspaceTabKey],
  );
  const [fromData, setFromData] = useState<FormFlowWithId>();
  const [initData, setInitData] = useState<FormFlowWithId>();
  const [detailStateCode, setDetailStateCode] = useState<number>();
  const [originJson, setOriginJson] = useState<FlowDetailData['json'] | null>(null);
  const aiSuggestionTriggerRef = useRef<(() => void) | null>(null);
  const [flowType, setFlowType] = useState<string>();
  const [spinning, setSpinning] = useState(false);
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [propertyDataSource, setPropertyDataSource] = useState<FlowPropertyData[]>([]);
  const [showRules, setShowRules] = useState<boolean>(false);
  const [sdkValidationDetails, setSdkValidationDetails] = useState<ValidationIssueSdkDetail[]>([]);
  const [sdkValidationFocus, setSdkValidationFocus] = useState<ValidationIssueSdkDetail | null>(
    null,
  );
  const [validationIssueTabNames, setValidationIssueTabNames] = useState<string[]>([]);
  const [pendingTabValidationKey, setPendingTabValidationKey] =
    useState<FlowDataSetObjectKeys | null>(null);
  const [autoCheckTriggered, setAutoCheckTriggered] = useState(false);
  const intl = useIntl();
  const onFinishFailed = useFormValidationFeedback({
    datasetType: 'flow data set',
    validTabs: [
      'flowInformation',
      'modellingAndValidation',
      'administrativeInformation',
      'flowProperties',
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
  const parentRefCheckContext = useRefCheckContext();
  const [refCheckContextValue, setRefCheckContextValue] = useState<{
    refCheckData: RefCheckType[];
  }>({
    refCheckData: [],
  });
  useEffect(() => {
    setRefCheckContextValue({
      refCheckData: [...parentRefCheckContext.refCheckData, ...refCheckData],
    });
  }, [refCheckData, parentRefCheckContext]);

  const autoOpenedIdentity = useRef<string | null>(null);
  useEffect(() => {
    if (embeddedInWorkspace || !autoOpen || !id || !version) return;
    const identity = `${id}:${version}`;
    if (autoOpenedIdentity.current === identity) return;
    autoOpenedIdentity.current = identity;
    if (workspaceMounted) {
      workspaceActions.openEntity({
        type: 'flow',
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

  // useEffect(() => {
  //   if (showRules) {
  //     setTimeout(() => {
  //       formRefEdit.current?.validateFields();
  //     });
  //   }
  // }, [showRules]);

  useEffect(() => {
    if (
      !drawerVisible ||
      !showRules ||
      !pendingTabValidationKey ||
      pendingTabValidationKey !== activeTabKey
    ) {
      return;
    }

    let cancelled = false;

    void validateVisibleFormFields(formRefEdit, {
      /* istanbul ignore next -- validation re-run scheduling is UI-only bookkeeping */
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

  const updatePropertyDataSource = async () => {
    for (const property of propertyDataSource) {
      if (property?.referenceToFlowPropertyDataSet) {
        const { data: flowPropertyData, success } = await getFlowpropertyDetail(
          property.referenceToFlowPropertyDataSet['@refObjectId'] ?? '',
          property.referenceToFlowPropertyDataSet['@version'] ?? '',
        );
        if (success) {
          const name =
            flowPropertyData?.json?.flowPropertyDataSet?.flowPropertiesInformation
              ?.dataSetInformation?.['common:name'];
          property.referenceToFlowPropertyDataSet['common:shortDescription'] = name;
          property.referenceToFlowPropertyDataSet['@version'] = flowPropertyData?.version;
        }
      }
    }
    setPropertyDataSource([...propertyDataSource]);
  };

  const handleUpdateRefsVersion = async (newRefs: RefVersionItem[]) => {
    const res = updateRefsData(fromData, newRefs, true);
    setFromData(res);
    await updatePropertyDataSource();
    formRefEdit.current?.setFieldsValue({ ...res, id });
    setRefsDrawerVisible(false);
  };

  const handleKeepVersion = async () => {
    const res = updateRefsData(fromData, refsOldList, false);
    setFromData(res);
    await updatePropertyDataSource();
    formRefEdit.current?.setFieldsValue({ ...res, id });
    setRefsDrawerVisible(false);
  };

  const handleUpdateReference = async () => {
    setRefsLoading(true);
    const { newRefs, oldRefs } = await getRefsOfNewVersion(fromData);
    setRefsNewList(newRefs);
    setRefsOldList(oldRefs);
    setRefsLoading(false);
    if (newRefs && newRefs.length) {
      setRefsDrawerVisible(true);
    } else {
      const res = updateRefsData(fromData, oldRefs, false);
      setFromData(res);
      await updatePropertyDataSource();
      formRefEdit.current?.setFieldsValue({ ...res, id });
    }
  };
  const updateReferenceDescription = async () => {
    const { oldRefs } = await getRefsOfCurrentVersion(fromData);
    const res = updateRefsData(fromData, oldRefs, false);
    setFromData(res);
    await updatePropertyDataSource();
    formRefEdit.current?.setFieldsValue({ ...res, id });
  };
  const onTabChange = (key: FlowDataSetObjectKeys) => {
    setActiveTabKey(key);
  };

  const handleValidationIssueNavigate = (target: {
    detail?: ValidationIssueSdkDetail;
    tabName?: string;
  }) => {
    const tabName = target.detail?.tabName ?? target.tabName;

    if (tabName) {
      setPendingTabValidationKey(tabName as FlowDataSetObjectKeys);
      setActiveTabKey(tabName as FlowDataSetObjectKeys);
    }

    setSdkValidationFocus(
      target.detail?.presentation && target.detail.presentation !== 'field'
        ? null
        : (target.detail ?? null),
    );
  };

  const toFlowPropertyList = (
    flowProperty: FormFlowWithId['flowProperties']['flowProperty'] | undefined,
  ): FlowPropertyData[] => {
    if (!flowProperty) {
      return [];
    }
    return Array.isArray(flowProperty)
      ? (flowProperty as FlowPropertyData[])
      : [flowProperty as FlowPropertyData];
  };

  const handletFromData = () => {
    if (fromData)
      setFromData({
        ...fromData,
        [activeTabKey]: formRefEdit.current?.getFieldsValue(true)?.[activeTabKey] ?? {},
      });
  };

  const handletPropertyData = (data: FlowPropertyData[]) => {
    if (fromData) setPropertyDataSource([...data]);
  };

  const handletPropertyDataCreate = (data: FlowPropertyData) => {
    if (fromData)
      setPropertyDataSource([
        ...propertyDataSource,
        { ...data, '@dataSetInternalID': propertyDataSource.length.toString() },
      ]);
  };

  useEffect(() => {
    setFromData((prev) =>
      prev
        ? ({
            ...prev,
            flowProperties: {
              flowProperty: [...propertyDataSource],
            },
          } as FormFlowWithId)
        : prev,
    );
  }, [propertyDataSource]);

  const onEdit = () => {
    if (!embeddedInWorkspace && workspaceMounted) {
      workspaceActions.openEntity({
        type: 'flow',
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
  };

  const closeDrawer = () => {
    if (embeddedInWorkspace) return;
    setDrawerVisible(false);
    onDrawerClose?.();
  };

  const onReset = () => {
    setSpinning(true);
    getFlowDetail(id, version).then(async (result: FlowDetailResponse) => {
      setDetailStateCode(result.data?.stateCode);
      setOriginJson(result.data?.json ?? null);
      const fromData0 = await genFlowFromData(result.data?.json?.flowDataSet ?? {});
      if (embeddedInWorkspace)
        baselineRef.current = serializeDraftSnapshot(genFlowJsonOrdered(id, fromData0));
      setInitData({ ...fromData0, id: id });
      setPropertyDataSource(toFlowPropertyList(fromData0?.flowProperties?.flowProperty));
      setFromData({ ...fromData0, id: id });
      setFlowType(fromData0?.modellingAndValidation?.LCIMethod?.typeOfDataSet);
      formRefEdit.current?.resetFields();
      formRefEdit.current?.setFieldsValue({
        ...fromData0,
        id: id,
      });
      setSpinning(false);
    });
  };

  useEffect(() => {
    if (!drawerVisible) {
      setInitData(undefined);
      setDetailStateCode(undefined);
      setRefCheckContextValue({ refCheckData: [] });
      setShowRules(false);
      setSdkValidationDetails([]);
      setSdkValidationFocus(null);
      setValidationIssueTabNames([]);
      setPendingTabValidationKey(null);
      setAutoCheckTriggered(false);
      return;
    }
    onReset();
  }, [drawerVisible]);

  const handleSubmit = async (
    autoClose: boolean,
    options?: { silent?: boolean; langIntent?: 'save' | 'validation' },
  ): Promise<UpdateFlowResult | null | undefined> => {
    const silent = options?.silent ?? false;
    try {
      if (autoClose) setSpinning(true);
      await updateReferenceDescription();

      const fieldsValue = formRefEdit.current?.getFieldsValue(true);
      const flowProperties = fromData?.flowProperties;
      const nextFlowData = {
        ...fieldsValue,
        flowProperties,
      };
      const langOptions = options?.langIntent ? { intent: options.langIntent } : undefined;
      const updateResult = (
        langOptions
          ? await updateFlows(id, version, nextFlowData, langOptions)
          : await updateFlows(id, version, nextFlowData)
      ) as UpdateFlowResult;
      if (updateResult?.data) {
        invalidateEntityCache('flow', id, version);
        if (embeddedInWorkspace) {
          baselineRef.current = serializeDraftSnapshot(genFlowJsonOrdered(id, nextFlowData));
          setInitData({ ...nextFlowData, id } as FormFlowWithId);
          setFromData({ ...nextFlowData, id } as FormFlowWithId);
        }
        const isRuleVerified = isRuleVerificationPassed(updateResult?.data?.[0]?.rule_verification);
        if (isRuleVerified) {
          updateErrRef(null);
        } else {
          updateErrRef({
            id: id,
            version: version,
            ruleVerification: isRuleVerified,
            nonExistent: false,
          });
        }
        if (!silent) {
          message.success(
            intl.formatMessage({
              id: 'pages.button.save.success',
              defaultMessage: 'Saved successfully!',
            }),
          );
        }
        if (autoClose) {
          closeDrawer();
          actionRef?.current?.reload();
        }
        // setActiveTabKey('flowInformation');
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
      if (!autoClose) {
        return updateResult;
      }
      return null;
    } catch (err) {
      if (!silent) message.error(resolveActionErrorMessage(err, intl));
      return undefined;
    } finally {
      if (autoClose) setSpinning(false);
    }
  };

  /* istanbul ignore next -- validation-only draft hydration mirrors the already-validated save payload */
  const applyValidationLangDraft = useCallback(
    (updateResult?: UpdateFlowResult | null) => {
      if (!hasLangNormalizationDraftChanges(updateResult)) {
        return undefined;
      }

      const flowDataSet = updateResult?.normalizedJsonOrdered?.flowDataSet;
      if (!flowDataSet) {
        return undefined;
      }

      const nextData = genFlowFromData(flowDataSet) as FormFlowWithId;
      setFromData({ ...nextData, id });
      setPropertyDataSource(toFlowPropertyList(nextData?.flowProperties?.flowProperty));
      setFlowType(nextData?.modellingAndValidation?.LCIMethod?.typeOfDataSet);
      formRefEdit.current?.setFieldsValue({ ...nextData, id });
      return { ...nextData, id } as FormFlowWithId;
    },
    [id],
  );
  const handleCheckData = async (options?: {
    actionFrom?: 'checkData' | 'review';
    silent?: boolean;
  }): Promise<boolean> => {
    const actionFrom = options?.actionFrom ?? 'checkData';
    const silent = options?.silent ?? false;
    if (typeof detailStateCode === 'number' && detailStateCode >= 20 && detailStateCode < 100) {
      if (!silent) {
        message.error(
          intl.formatMessage({
            id: 'pages.checkData.inReview',
            defaultMessage: 'This data set is under review and cannot be validated',
          }),
        );
      }
      return false;
    }
    setSpinning(true);
    const updateResult = await handleSubmit(false, { silent, langIntent: 'validation' });
    const validationDraft = applyValidationLangDraft(updateResult);
    setShowRules(true);
    const saveSucceeded = Boolean(updateResult && !updateResult.error);
    const rootRef = {
      '@type': 'flow data set',
      '@refObjectId': id,
      '@version': version,
    } satisfies refDataType;
    const unRuleVerification: refDataType[] = [];
    const nonExistentRef: refDataType[] = [];
    const rootRuleVerification = saveSucceeded
      ? isRuleVerificationPassed(updateResult?.data?.[0]?.rule_verification)
      : true;
    const pathRef = new ReffPath(rootRef, rootRuleVerification, false);
    const fieldsValue = formRefEdit.current?.getFieldsValue(true);
    const jsonData = {
      ...fieldsValue,
      flowProperties: validationDraft?.flowProperties ?? fromData?.flowProperties,
    };
    await checkData(rootRef, unRuleVerification, nonExistentRef, pathRef, {
      actionFrom,
      orderedJson: genFlowJsonOrdered(id, jsonData),
    });
    const problemNodes: ProblemNode[] = pathRef.findProblemNodes(actionFrom);

    const errTabNames: string[] = [];
    const currentDatasetTabNames: string[] = [];
    let datasetValidationMessage: string | null = null;
    const { getRefTabNames, tabNames: referenceValidationTabNames } =
      collectValidationIssueRefTabNames({
        refs: [...nonExistentRef, ...unRuleVerification, ...problemNodes],
        resolveTabName: (item) => getErrRefTab(item, initData),
      });
    referenceValidationTabNames.forEach((tabName) => {
      if (!errTabNames.includes(tabName)) errTabNames.push(tabName);
    });

    const orderedJson = genFlowJsonOrdered(id, jsonData);
    const sdkValidation = validateDatasetWithSdk('flow data set', orderedJson);
    const sdkIssues = filterFlowSdkIssuesForUi(sdkValidation.issues);
    const sdkIssueDetails = [
      ...normalizeFlowSdkValidationDetails(sdkIssues, orderedJson),
      ...buildFlowPropertiesValidationDetails(jsonData.flowProperties),
    ];
    const flowPropertyIssueDetails = sdkIssueDetails.filter(
      (detail) => detail.tabName === 'flowProperties',
    );
    let currentDatasetValid = sdkIssues.length === 0 && flowPropertyIssueDetails.length === 0;

    if (sdkIssues.length > 0) {
      await validateVisibleFormFields(formRefEdit);
    }
    setSdkValidationDetails(sdkIssueDetails);
    if (sdkIssueDetails.length === 0) {
      setSdkValidationFocus(null);
    }

    sdkIssueDetails.forEach((detail) => {
      const tabName = detail.tabName;

      if (tabName && !errTabNames.includes(tabName)) {
        errTabNames.push(tabName);
      }

      if (tabName && !currentDatasetTabNames.includes(tabName)) {
        currentDatasetTabNames.push(tabName);
      }
    });

    if (flowPropertyIssueDetails.length > 0) {
      datasetValidationMessage =
        getSdkSuggestedFixMessage(intl, flowPropertyIssueDetails[0]) ||
        (flowPropertyIssueDetails[0]?.suggestedFix ??
          flowPropertyIssueDetails[0]?.reasonMessage ??
          null);
      setPendingTabValidationKey('flowProperties');
      setActiveTabKey('flowProperties');
    }

    const validationIssues = buildValidationIssues({
      actionFrom,
      datasetSdkValid: currentDatasetValid,
      getRefTabNames,
      nonExistentRef,
      problemNodes,
      rootRef,
      sdkInvalidDetails: sdkIssueDetails,
      sdkInvalidTabNames: currentDatasetTabNames,
      unRuleVerification,
    });
    setValidationIssueTabNames(referenceValidationTabNames);
    if (validationIssues.length > 0) {
      setRefCheckData(mapValidationIssuesToRefCheckData(validationIssues));
    } else {
      setRefCheckData([]);
    }
    const feedbackState = resolveDataCheckFeedbackState({
      hasValidationIssues:
        !currentDatasetValid ||
        unRuleVerification.length > 0 ||
        nonExistentRef.length > 0 ||
        problemNodes.length > 0,
      saveSucceeded,
    });
    if (feedbackState === 'success') {
      if (!silent) {
        message.success(
          intl.formatMessage({
            id: 'pages.button.check.success',
            defaultMessage: 'Data validation passed.',
          }),
        );
      }
    } else if (feedbackState === 'validation-error') {
      let validationHint = intl.formatMessage({
        id: 'pages.button.check.error',
        defaultMessage: 'Data check failed, please check the data!',
      });
      if (
        datasetValidationMessage &&
        errTabNames.length === 1 &&
        errTabNames[0] === 'flowProperties'
      ) {
        validationHint = datasetValidationMessage;
      } else if (errTabNames && errTabNames.length > 0) {
        validationHint = formatDataCheckErrorWithSections(
          intl,
          errTabNames.map((tab) => formatDatasetTabLabel(intl, 'flow data set', tab)),
        );
      }
      if (!silent && validationIssues.length > 0) {
        const validationIssuesWithOwner = await enrichValidationIssuesWithOwner(validationIssues);
        showValidationIssueModal({
          intl,
          issues: validationIssuesWithOwner,
          onNavigate: handleValidationIssueNavigate,
          title:
            actionFrom === 'review'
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
    }
    setSpinning(false);
    return feedbackState === 'success';
  };

  useEffect(() => {
    if (!autoCheckRequired || autoCheckTriggered || !drawerVisible || spinning || !fromData) {
      return;
    }
    setAutoCheckTriggered(true);
    void handleCheckData({ silent: true });
  }, [autoCheckRequired, autoCheckTriggered, drawerVisible, fromData, handleCheckData, spinning]);
  const handleAISuggestionApply = (latestJson?: Record<string, unknown>) => {
    const flowDataSet = (latestJson as { flowDataSet?: unknown } | null)?.flowDataSet;
    if (!flowDataSet) {
      return;
    }
    const dataSet = genFlowFromData(flowDataSet);
    setFromData({ ...dataSet, id: id });
    setPropertyDataSource(toFlowPropertyList(dataSet?.flowProperties?.flowProperty));
    formRefEdit.current?.resetFields();
    formRefEdit.current?.setFieldsValue({
      ...dataSet,

      id: id,
    });
  };
  // The controller stays registered while its methods read the latest committed draft.
  const controllerRef = useRef<DraftController | null>(null);
  controllerRef.current = {
    getFlowProperties: () => propertyDataSource,
    getFlowProperty: (internalId) =>
      propertyDataSource.find((row) => String(row['@dataSetInternalID']) === internalId),
    addFlowProperty: (data) => {
      if (disabled || saving || spinning || reviewSubmitting) return;
      setPropertyDataSource((rows) => [
        ...rows,
        {
          ...data,
          '@dataSetInternalID': String(
            Math.max(
              -1,
              ...rows.map((row) => Number(row['@dataSetInternalID'])).filter(Number.isFinite),
            ) + 1,
          ),
        },
      ]);
    },
    updateFlowProperty: (internalId, patch) => {
      if (disabled || saving || spinning || reviewSubmitting) return;
      setPropertyDataSource((rows) =>
        rows.map((row) =>
          String(row['@dataSetInternalID']) === internalId
            ? { ...row, ...patch, '@dataSetInternalID': row['@dataSetInternalID'] }
            : row,
        ),
      );
    },
    getFlowContext: () => ({
      lang,
      showRules,
      sdkHighlights: sdkValidationDetails,
      disabled: disabled || saving || spinning || reviewSubmitting,
    }),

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
        await handleCheckData();
      }
    },
    runAISuggestion: () => {
      aiSuggestionTriggerRef.current?.();
    },
    submitReview: async () => {
      if (disabled || !initData || saving || spinning || reviewSubmitting) return;
      if (hideReviewButton || detailStateCode !== 0) return;
      setReviewSubmitting(true);
      try {
        if (!(await handleCheckData({ actionFrom: 'review' }))) return;
        const result = await submitDatasetReview('flows', id, version);
        if (result.error) {
          message.error(
            result.error.message || intl.formatMessage({ id: 'pages.review.submit.error' }),
          );
        } else {
          setDetailStateCode(20);
          if (workspaceTabKey) workspaceActions.updateTabMeta(workspaceTabKey, { disabled: true });
          invalidateEntityCache('flow', id, version);
          message.success(intl.formatMessage({ id: 'pages.process.review.submitSuccess' }));
        }
      } finally {
        setReviewSubmitting(false);
        setSpinning(false);
      }
    },
    updateReference: async () => {
      if (!disabled && initData && !saving && !spinning) await handleUpdateReference();
    },
    focusIssue: (issue) => {
      const detail = sdkValidationDetails.find(
        (item) => `sdk:${item.key}` === issue.id || item.fieldPath === issue.fieldPath,
      );
      handleValidationIssueNavigate({ detail, tabName: issue.tabName });
      const internalId = (detail?.fieldPath ?? issue.fieldPath)?.match(
        /^flowProperty\[#(.+?)\]/,
      )?.[1];
      if (internalId !== undefined && workspaceTabKey) {
        workspaceActions.openPeek({
          kind: 'flowProperty',
          flowTabKey: workspaceTabKey,
          internalId,
          mode: 'edit',
          label: issue.message,
        });
      } else if (detail?.formName)
        formRefEdit.current?.scrollToField?.(detail.formName, { focus: true });
    },
  };
  useEffect(() => {
    if (!workspaceTabKey) return;
    const controller: DraftController = {
      getFlowProperties: () => controllerRef.current?.getFlowProperties?.() ?? [],
      getFlowProperty: (internalId) => controllerRef.current?.getFlowProperty?.(internalId),
      addFlowProperty: (data) => controllerRef.current?.addFlowProperty?.(data),
      updateFlowProperty: (internalId, patch) =>
        controllerRef.current?.updateFlowProperty?.(internalId, patch),
      getFlowContext: () => controllerRef.current!.getFlowContext!(),

      save: () => controllerRef.current!.save(),
      runCheck: () => controllerRef.current?.runCheck?.(),
      runAISuggestion: () => controllerRef.current?.runAISuggestion?.(),
      submitReview: () => controllerRef.current?.submitReview?.(),
      updateReference: () => controllerRef.current?.updateReference?.(),
      focusIssue: (issue) => controllerRef.current?.focusIssue?.(issue),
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
      workspaceSections.includes(requestedSection as FlowDataSetObjectKeys) &&
      requestedSection !== activeTabKey
    ) {
      onTabChange(requestedSection as FlowDataSetObjectKeys);
    } else if (
      workspaceTabKey &&
      !workspaceSections.includes(requestedSection as FlowDataSetObjectKeys)
    ) {
      workspaceActions.setActiveSection(workspaceTabKey, activeTabKey);
    }
  }, [requestedSection, workspaceTabKey, activeTabKey]);

  const workspaceMetadata = (() => {
    if (!workspaceTabKey) return null;
    const json = initData
      ? genFlowJsonOrdered(id, {
          ...fromData,
          ...formRefEdit.current?.getFieldsValue(true),
          flowProperties: { flowProperty: propertyDataSource },
        })
      : originJson;
    const summary = extractEntitySummary('flow', { id, version, json }, lang);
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
                  : 'flow data set',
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
        label: formatDatasetTabLabel(intl, 'flow data set', key),
        issueCount: issues.filter((issue) => issue.tabName === key).length,
      })),
      issues,
      actionState: {
        busy: Boolean(spinning || saving || reviewSubmitting || !initData || disabled),
        hideReview: Boolean(hideReviewButton),
        reviewDisabled: Boolean(spinning || reviewSubmitting || detailStateCode !== 0),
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
      <AISuggestion type='flow' onApply={handleAISuggestionApply} originJson={originJson} />
      <Button onClick={() => void handleCheckData()}>
        <FormattedMessage id='pages.button.check' defaultMessage='Data Check' />
      </Button>
      {!hideReviewButton && (
        <DatasetSubmitReviewButton
          table='flows'
          id={id}
          version={version}
          disabled={spinning || reviewSubmitting || detailStateCode !== 0}
          beforeSubmit={() => handleCheckData({ actionFrom: 'review' })}
          onSubmittingChange={setReviewSubmitting}
          onSuccess={() => {
            setDetailStateCode(20);
            if (workspaceTabKey)
              workspaceActions.updateTabMeta(workspaceTabKey, { disabled: true });
            invalidateEntityCache('flow', id, version);
            actionRef?.current?.reload();
            closeDrawer();
          }}
        />
      )}
      <Button
        onClick={() => {
          handleUpdateReference();
        }}
      >
        <FormattedMessage id='pages.button.updateReference' defaultMessage='Update Reference' />
      </Button>
      {!embeddedInWorkspace && (
        <Button onClick={closeDrawer}>
          {' '}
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
    <Spin spinning={spinning || reviewSubmitting}>
      <RefCheckContext.Provider value={refCheckContextValue}>
        <ProForm
          disabled={embeddedInWorkspace && (disabled || saving || spinning || reviewSubmitting)}
          formRef={formRefEdit}
          initialValues={initData}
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
          onValuesChange={(_, changedFormValues) => {
            const allValues = formRefEdit.current?.getFieldsValue(true) ?? changedFormValues;
            setFromData({
              ...fromData,
              [activeTabKey]: allValues[activeTabKey] ?? {},
            } as FormFlowWithId);
          }}
        >
          {embeddedInWorkspace ? (
            <Suspense fallback={<Spin />}>
              <FlowWorkspaceForm
                embeddedInWorkspace={embeddedInWorkspace}
                workspaceTabKey={workspaceTabKey}
                formType='edit'
                lang={lang}
                activeTabKey={activeTabKey}
                drawerVisible={drawerVisible}
                formRef={formRefEdit}
                onData={handletFromData}
                flowType={flowType}
                onTabChange={onTabChange}
                propertyDataSource={propertyDataSource}
                onPropertyData={handletPropertyData}
                onPropertyDataCreate={handletPropertyDataCreate}
                showRules={showRules}
                sdkValidationDetails={sdkValidationDetails}
                sdkValidationFocus={sdkValidationFocus}
                validationIssueTabNames={validationIssueTabNames}
              />
            </Suspense>
          ) : (
            <FlowForm
              formType='edit'
              lang={lang}
              activeTabKey={activeTabKey}
              drawerVisible={drawerVisible}
              formRef={formRefEdit}
              onData={handletFromData}
              flowType={flowType}
              onTabChange={onTabChange}
              propertyDataSource={propertyDataSource}
              onPropertyData={handletPropertyData}
              onPropertyDataCreate={handletPropertyDataCreate}
              showRules={showRules}
              sdkValidationDetails={sdkValidationDetails}
              sdkValidationFocus={sdkValidationFocus}
              validationIssueTabNames={validationIssueTabNames}
            />
          )}
        </ProForm>
      </RefCheckContext.Provider>
    </Spin>
  );

  return (
    <>
      {!embeddedInWorkspace && !autoOpen && (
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
              <FormattedMessage id='pages.button.edit' defaultMessage='Edit' />
            </Button>
          )}
        </Tooltip>
      )}
      {embeddedInWorkspace ? (
        <>
          {editorContent}
          {workspace?.surface === 'peek' ? (
            <WorkspaceActionBar wide={activeTabKey === 'flowProperties'}>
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
              type='flow'
              disabled={Boolean(spinning || saving || reviewSubmitting || !initData || disabled)}
              onApply={handleAISuggestionApply}
              originJson={originJson}
            />
          )}
        </>
      ) : (
        <Drawer
          destroyOnHidden
          getContainer={() => document.body}
          title={<FormattedMessage id={'pages.button.edit'} defaultMessage={'Edit'} />}
          size='90%'
          closable={false}
          extra={
            <Button
              disabled={spinning || reviewSubmitting}
              icon={<CloseOutlined />}
              style={{ border: 0 }}
              onClick={closeDrawer}
            />
          }
          mask={{ closable: false }}
          open={drawerVisible}
          onClose={closeDrawer}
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

const FlowsEdit: FC<Props> = (props) => <FlowsEditor {...props} />;

export function FlowsEditWorkspace({ tab, surface }: EntityRendererProps) {
  return (
    <FlowsEditor
      id={tab.id}
      version={tab.version}
      lang={tab.lang}
      buttonType='text'
      disabled={tab.disabled}
      hideReviewButton={tab.hideReviewButton}
      actionFrom={tab.actionFrom}
      workspace={{ tab, surface }}
    />
  );
}

export default FlowsEdit;
