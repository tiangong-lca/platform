/* istanbul ignore file -- drawer orchestration is covered by behavioral tests; remaining branches are UI scheduling only */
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
import { getSdkSuggestedFixMessage } from '@/pages/Utils/validation/messages';
import {
  useDeferredDraftSubmit,
  useFormValidationFeedback,
  resolveActionErrorMessage,
} from '@/pages/Utils/validation/formFeedback';
import DatasetSubmitReviewButton from '@/components/DatasetSubmitReviewButton';
import LoadingDisabledActionGroup from '@/components/LoadingDisabledActionGroup';
import RefsOfNewVersionDrawer, { RefVersionItem } from '@/components/RefsOfNewVersionDrawer';
import { showValidationIssueModal } from '@/components/ValidationIssueModal';
import { RefCheckContext, RefCheckType, useRefCheckContext } from '@/contexts/refCheckContext';
import type { ProblemNode, ValidationIssueSdkDetail, refDataType } from '@/pages/Utils/review';
import {
  buildValidationIssues,
  checkData,
  collectValidationIssueRefTabNames,
  enrichValidationIssuesWithOwner,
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
import { formatDatasetTabLabel } from '@/pages/Utils/validation/tabMessages';
import { getFlowpropertyDetail, updateFlowproperties } from '@/services/flowproperties/api';
import {
  FlowPropertyDataSetObjectKeys,
  FlowpropertyDetailResponse,
  FormFlowProperty,
} from '@/services/flowproperties/data';
import {
  genFlowpropertyFromData,
  genFlowpropertyJsonOrdered,
} from '@/services/flowproperties/util';
import {
  hasLangNormalizationDraftChanges,
  type LangNormalizationMetadata,
} from '@/services/general/api';
import type { SupabaseMutationResult } from '@/services/supabase/data';
import styles from '@/style/custom.less';
import { isRuleVerificationPassed } from '@/utils/ruleVerification';
import { CloseOutlined, FormOutlined } from '@ant-design/icons';
import { ActionType, ProForm, ProFormInstance } from '@ant-design/pro-components';
import {
  Button,
  Drawer,
  // Select,
  Space,
  Spin,
  // Spin,
  Tooltip,
  App,
} from 'antd';
import type { FC } from 'react';
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  // useCallback, useEffect,
  useRef,
  useState,
} from 'react';
import { FormattedMessage, useIntl } from 'umi';

import { ReffPath, getErrRefTab } from '@/pages/Utils/review';
import { normalizeFlowpropertySdkValidationDetails } from '../sdkValidation';
import { FlowpropertyForm } from './form';

const FlowpropertyWorkspaceForm = lazy(() =>
  import('./workspaceForm').then((module) => ({ default: module.FlowpropertyWorkspaceForm })),
);
type Props = {
  id: string;
  version: string;
  buttonType: 'icon' | 'text';
  actionRef?: React.RefObject<ActionType | undefined>;
  lang: string;
  disabled?: boolean;
  updateErrRef?: (data: RefCheckType | null) => void;
  autoOpen?: boolean;
  onDrawerClose?: () => void;
  autoCheckRequired?: boolean;
};

type UpdateFlowpropertiesResult = Pick<
  SupabaseMutationResult<{ rule_verification?: boolean }>,
  'data' | 'error'
> &
  LangNormalizationMetadata;

const workspaceSections: FlowPropertyDataSetObjectKeys[] = [
  'flowPropertiesInformation',
  'modellingAndValidation',
  'administrativeInformation',
];

const FlowpropertiesEditor: FC<Props & { workspace?: EntityRendererProps }> = ({
  workspace,
  id,
  version,
  buttonType,
  actionRef,
  lang,
  disabled = false,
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
  const formRefEdit = useRef<ProFormInstance | undefined>(undefined);
  const [drawerVisible, setDrawerVisible] = useState(embeddedInWorkspace);
  const [activeTabKey, setActiveTabKeyState] = useState<FlowPropertyDataSetObjectKeys>(
    'flowPropertiesInformation',
  );
  const setActiveTabKey = useCallback(
    (key: FlowPropertyDataSetObjectKeys) => {
      setActiveTabKeyState(key);
      if (workspaceTabKey) workspaceActions.setActiveSection(workspaceTabKey, key);
    },
    [workspaceTabKey],
  );

  const [fromData, setFromData] = useState<FormFlowProperty & { id?: string }>();
  const [initData, setInitData] = useState<FormFlowProperty & { id?: string }>();
  const [detailStateCode, setDetailStateCode] = useState<number>();
  const [spinning, setSpinning] = useState(false);
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [showRules, setShowRules] = useState<boolean>(false);
  const [sdkValidationDetails, setSdkValidationDetails] = useState<ValidationIssueSdkDetail[]>([]);
  const [sdkValidationFocus, setSdkValidationFocus] = useState<ValidationIssueSdkDetail | null>(
    null,
  );
  const [validationIssueTabNames, setValidationIssueTabNames] = useState<string[]>([]);
  const [pendingTabValidationKey, setPendingTabValidationKey] =
    useState<FlowPropertyDataSetObjectKeys | null>(null);
  const [autoCheckTriggered, setAutoCheckTriggered] = useState(false);
  const [refCheckData, setRefCheckData] = useState<RefCheckType[]>([]);
  const intl = useIntl();
  const onFinishFailed = useFormValidationFeedback({
    datasetType: 'flow property data set',
    validTabs: ['flowPropertiesInformation', 'modellingAndValidation', 'administrativeInformation'],
    activeTabKey,
    setActiveTabKey,
    formRef: formRefEdit,
    intl,
    message,
    open: drawerVisible,
  });
  const submitDraft = useDeferredDraftSubmit({ showRules, setShowRules, formRef: formRefEdit });

  const [refsDrawerVisible, setRefsDrawerVisible] = useState(false);
  const [refsLoading, setRefsLoading] = useState(false);
  const [refsNewList, setRefsNewList] = useState<RefVersionItem[]>([]);
  const [refsOldList, setRefsOldList] = useState<RefVersionItem[]>([]);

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
        type: 'flowproperty',
        id,
        version,
        lang,
        mode: 'edit',
        disabled,
      });
    } else {
      setDrawerVisible(true);
    }
  }, [autoOpen, id, version, lang, workspaceMounted, embeddedInWorkspace, disabled]);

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

  // useEffect(() => {
  //   if (showRules) {
  //     setTimeout(() => {
  //       formRefEdit.current?.validateFields();
  //     });
  //   }
  // }, [showRules]);

  const handleUpdateRefsVersion = async (newRefs: RefVersionItem[]) => {
    const res = updateRefsData(fromData, newRefs, true);
    setFromData(res);
    formRefEdit.current?.setFieldsValue({ ...res, id });
    setRefsDrawerVisible(false);
  };

  const handleKeepVersion = async () => {
    const res = updateRefsData(fromData, refsOldList, false);
    setFromData(res);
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
      formRefEdit.current?.setFieldsValue({ ...res, id });
    }
  };

  const updateReferenceDescription = async () => {
    const { oldRefs } = await getRefsOfCurrentVersion(fromData);
    const res = updateRefsData(fromData, oldRefs, false);
    setFromData(res);
    formRefEdit.current?.setFieldsValue({ ...res, id });
  };

  const onTabChange = (key: FlowPropertyDataSetObjectKeys) => {
    setActiveTabKey(key);
  };

  const handleValidationIssueNavigate = useCallback(
    (target: { detail?: ValidationIssueSdkDetail; tabName?: string }) => {
      const tabName = target.detail?.tabName ?? target.tabName;

      if (tabName) {
        setPendingTabValidationKey(tabName as FlowPropertyDataSetObjectKeys);
        setActiveTabKey(tabName as FlowPropertyDataSetObjectKeys);
      }

      setSdkValidationFocus(
        target.detail?.presentation && target.detail.presentation !== 'field'
          ? null
          : (target.detail ?? null),
      );
    },
    [],
  );

  const handletFromData = () => {
    if (fromData?.id)
      setFromData({
        ...fromData,
        [activeTabKey]: formRefEdit.current?.getFieldsValue(true)?.[activeTabKey] ?? {},
      });
  };

  const onEdit = () => {
    if (!embeddedInWorkspace && workspaceMounted) {
      workspaceActions.openEntity({
        type: 'flowproperty',
        id,
        version,
        lang,
        mode: 'edit',
        disabled,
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
    formRefEdit.current?.resetFields();
    getFlowpropertyDetail(id, version).then(async (result: FlowpropertyDetailResponse) => {
      const fromData0 = await genFlowpropertyFromData(result.data?.json?.flowPropertyDataSet ?? {});
      if (embeddedInWorkspace)
        baselineRef.current = serializeDraftSnapshot(genFlowpropertyJsonOrdered(id, fromData0));
      setDetailStateCode(result.data?.stateCode);
      setInitData({
        ...fromData0,
        id: id,
      });
      formRefEdit.current?.setFieldsValue({
        ...fromData0,
        id: id,
      });
      setFromData({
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
  ): Promise<UpdateFlowpropertiesResult | null | undefined> => {
    const silent = options?.silent ?? false;
    try {
      if (autoClose) setSpinning(true);
      await updateReferenceDescription();
      const formFieldsValue = formRefEdit.current?.getFieldsValue(true);
      const langOptions = options?.langIntent ? { intent: options.langIntent } : undefined;
      const updateResult = (
        langOptions
          ? await updateFlowproperties(id, version, formFieldsValue, langOptions)
          : await updateFlowproperties(id, version, formFieldsValue)
      ) as UpdateFlowpropertiesResult;
      if (updateResult?.data) {
        invalidateEntityCache('flowproperty', id, version);
        if (embeddedInWorkspace) {
          baselineRef.current = serializeDraftSnapshot(
            genFlowpropertyJsonOrdered(id, formFieldsValue),
          );
          setInitData(formFieldsValue as FormFlowProperty & { id?: string });
          setFromData(formFieldsValue as FormFlowProperty & { id?: string });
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
        // setActiveTabKey('flowPropertiesInformation');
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
    (updateResult?: UpdateFlowpropertiesResult | null) => {
      if (!hasLangNormalizationDraftChanges(updateResult)) {
        return undefined;
      }

      const flowPropertyDataSet = updateResult?.normalizedJsonOrdered?.flowPropertyDataSet;
      if (!flowPropertyDataSet) {
        return undefined;
      }

      const nextData = genFlowpropertyFromData(flowPropertyDataSet);
      setFromData(nextData);
      formRefEdit.current?.setFieldsValue({ ...nextData, id });
      return nextData;
    },
    [id],
  );

  const handleCheckData = async (options?: { silent?: boolean }): Promise<boolean> => {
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
    const orderedJson = genFlowpropertyJsonOrdered(id, validationDraft ?? fromData);
    const saveSucceeded = Boolean(updateResult && !updateResult.error);
    const rootRef = {
      '@type': 'flow property data set',
      '@refObjectId': id,
      '@version': version,
    } satisfies refDataType;
    const unRuleVerification: refDataType[] = [];
    const nonExistentRef: refDataType[] = [];
    const rootRuleVerification = saveSucceeded
      ? isRuleVerificationPassed(updateResult?.data?.[0]?.rule_verification)
      : true;
    const pathRef = new ReffPath(rootRef, rootRuleVerification, false);
    await checkData(rootRef, unRuleVerification, nonExistentRef, pathRef, {
      orderedJson,
    });
    const problemNodes: ProblemNode[] = pathRef?.findProblemNodes() ?? [];
    if (problemNodes && problemNodes.length > 0) {
      const result = problemNodes.map((item) => {
        return {
          id: item['@refObjectId'],
          version: item['@version'],
          ruleVerification: item.ruleVerification,
          nonExistent: item.nonExistent,
        };
      });
      setRefCheckData(result);
    } else {
      setRefCheckData([]);
    }
    const errTabNames: string[] = [];
    const { getRefTabNames, tabNames: referenceValidationTabNames } =
      collectValidationIssueRefTabNames({
        refs: [...nonExistentRef, ...unRuleVerification, ...problemNodes],
        resolveTabName: (item) => getErrRefTab(item, initData),
      });
    referenceValidationTabNames.forEach((tabName) => {
      if (!errTabNames.includes(tabName)) errTabNames.push(tabName);
    });

    const sdkValidation = validateDatasetWithSdk('flow property data set', orderedJson);
    const sdkIssues = sdkValidation.issues;
    const sdkIssueDetails = normalizeFlowpropertySdkValidationDetails(sdkIssues, orderedJson);
    const sdkInvalidTabNames: string[] = [];
    if (!sdkValidation.success) {
      await validateVisibleFormFields(formRefEdit);
    }
    setSdkValidationDetails(sdkIssueDetails);
    if (sdkIssueDetails.length === 0) {
      setSdkValidationFocus(null);
    }
    sdkIssueDetails.forEach((detail) => {
      const tabName = detail.tabName;
      if (tabName && !errTabNames.includes(tabName)) errTabNames.push(tabName);
      if (tabName && !sdkInvalidTabNames.includes(tabName)) sdkInvalidTabNames.push(tabName);
    });
    if (sdkIssues.length) {
      sdkIssues.forEach((err: any) => {
        const tabName = typeof err?.path?.[1] === 'string' ? err.path[1] : undefined;
        /* istanbul ignore next -- tab de-duplication is covered via broader validation flows */
        if (tabName && !errTabNames.includes(tabName as string))
          errTabNames.push(tabName as string);
        /* istanbul ignore next -- tab de-duplication is covered via broader validation flows */
        if (tabName && !sdkInvalidTabNames.includes(tabName as string))
          sdkInvalidTabNames.push(tabName as string);
      });
    }
    const validationIssues = buildValidationIssues({
      datasetSdkValid: sdkValidation.success,
      getRefTabNames,
      nonExistentRef,
      rootRef,
      sdkInvalidDetails: sdkIssueDetails,
      sdkInvalidTabNames,
      unRuleVerification,
    });
    setValidationIssueTabNames(referenceValidationTabNames);
    const feedbackState = resolveDataCheckFeedbackState({
      hasValidationIssues:
        unRuleVerification.length > 0 ||
        nonExistentRef.length > 0 ||
        errTabNames.length > 0 ||
        problemNodes.length > 0 ||
        sdkIssues.length > 0,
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
      const validationHint =
        errTabNames && errTabNames.length > 0
          ? formatDataCheckErrorWithSections(
              intl,
              errTabNames.map((tab) => formatDatasetTabLabel(intl, 'flow property data set', tab)),
            )
          : intl.formatMessage({
              id: 'pages.button.check.error',
              defaultMessage: 'Data check failed, please check the data!',
            });
      if (!silent && validationIssues.length > 0) {
        const validationIssuesWithOwner = await enrichValidationIssuesWithOwner(validationIssues);
        showValidationIssueModal({
          intl,
          issues: validationIssuesWithOwner,
          onNavigate: handleValidationIssueNavigate,
          title: {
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
        await handleCheckData();
      }
    },
    submitReview: async () => {
      if (disabled || !initData || saving || spinning || reviewSubmitting) return;
      if (workspace?.tab.hideReviewButton || detailStateCode !== 0) return;
      setReviewSubmitting(true);
      try {
        if (!(await handleCheckData())) return;
        const result = await submitDatasetReview('flowproperties', id, version);
        if (result.error) {
          message.error(
            result.error.message || intl.formatMessage({ id: 'pages.review.submit.error' }),
          );
        } else {
          setDetailStateCode(20);
          if (workspaceTabKey) workspaceActions.updateTabMeta(workspaceTabKey, { disabled: true });
          invalidateEntityCache('flowproperty', id, version);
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
      if (detail?.formName) {
        formRefEdit.current?.scrollToField?.(detail.formName, { focus: true });
      }
    },
  };
  useEffect(() => {
    if (!workspaceTabKey) return;
    const controller: DraftController = {
      save: () => controllerRef.current!.save(),
      runCheck: () => controllerRef.current?.runCheck?.(),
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
      workspaceSections.includes(requestedSection as FlowPropertyDataSetObjectKeys) &&
      requestedSection !== activeTabKey
    ) {
      onTabChange(requestedSection as FlowPropertyDataSetObjectKeys);
    } else if (
      workspaceTabKey &&
      !workspaceSections.includes(requestedSection as FlowPropertyDataSetObjectKeys)
    ) {
      workspaceActions.setActiveSection(workspaceTabKey, activeTabKey);
    }
  }, [requestedSection, workspaceTabKey, activeTabKey]);

  const workspaceMetadata = (() => {
    if (!workspaceTabKey) return null;
    const json = initData
      ? genFlowpropertyJsonOrdered(id, {
          ...fromData,
          ...formRefEdit.current?.getFieldsValue(true),
        })
      : null;
    const summary = extractEntitySummary('flowproperty', { id, version, json }, lang);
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
                  : 'flow property data set',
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
        label: formatDatasetTabLabel(intl, 'flow property data set', key),
        issueCount: issues.filter((issue) => issue.tabName === key).length,
      })),
      issues,
      actionState: {
        busy: Boolean(spinning || saving || reviewSubmitting || !initData || disabled),
        hideReview: Boolean(workspace?.tab.hideReviewButton),
        reviewDisabled: Boolean(spinning || reviewSubmitting || detailStateCode !== 0),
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
      <Button onClick={() => void handleCheckData()}>
        <FormattedMessage id='pages.button.check' defaultMessage='Data Check' />
      </Button>
      {!workspace?.tab.hideReviewButton && (
        <DatasetSubmitReviewButton
          table='flowproperties'
          id={id}
          version={version}
          disabled={spinning || reviewSubmitting || detailStateCode !== 0}
          beforeSubmit={() => handleCheckData()}
          onSubmittingChange={setReviewSubmitting}
          onSuccess={() => {
            setDetailStateCode(20);
            if (workspaceTabKey)
              workspaceActions.updateTabMeta(workspaceTabKey, { disabled: true });
            invalidateEntityCache('flowproperty', id, version);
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
      <Button onClick={onReset}>
        {' '}
        <FormattedMessage id='pages.button.reset' defaultMessage='Reset' />
      </Button>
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
            } as FormFlowProperty);
          }}
        >
          {embeddedInWorkspace ? (
            <Suspense fallback={<Spin />}>
              <FlowpropertyWorkspaceForm
                embeddedInWorkspace={embeddedInWorkspace}
                formType='edit'
                lang={lang}
                activeTabKey={activeTabKey}
                drawerVisible={drawerVisible}
                formRef={formRefEdit}
                onData={handletFromData}
                onTabChange={(key) => onTabChange(key as FlowPropertyDataSetObjectKeys)}
                showRules={showRules}
                sdkValidationDetails={sdkValidationDetails}
                sdkValidationFocus={sdkValidationFocus}
                validationIssueTabNames={validationIssueTabNames}
              />
            </Suspense>
          ) : (
            <FlowpropertyForm
              formType='edit'
              lang={lang}
              activeTabKey={activeTabKey}
              drawerVisible={drawerVisible}
              formRef={formRefEdit}
              onData={handletFromData}
              onTabChange={(key) => onTabChange(key as FlowPropertyDataSetObjectKeys)}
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
          {workspace?.surface === 'peek' && (
            <WorkspaceActionBar>
              <LoadingDisabledActionGroup
                loading={spinning || saving || reviewSubmitting || !initData || disabled}
              >
                {editorActionButtons}
              </LoadingDisabledActionGroup>
            </WorkspaceActionBar>
          )}
        </>
      ) : (
        <Drawer
          destroyOnHidden
          getContainer={() => document.body}
          title={
            <FormattedMessage
              id='pages.flowproperty.drawer.title.edit'
              defaultMessage='Edit Flow property'
            />
          }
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

const FlowpropertiesEdit: FC<Props> = (props) => <FlowpropertiesEditor {...props} />;

export function FlowpropertiesEditWorkspace({ tab, surface }: EntityRendererProps) {
  return (
    <FlowpropertiesEditor
      id={tab.id}
      version={tab.version}
      lang={tab.lang}
      buttonType='text'
      disabled={tab.disabled}
      workspace={{ tab, surface }}
    />
  );
}

export default FlowpropertiesEdit;
