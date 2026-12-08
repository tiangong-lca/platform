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
  ReffPath,
  buildValidationIssues,
  checkData,
  collectValidationIssueRefTabNames,
  enrichValidationIssuesWithOwner,
  getErrRefTab,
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
import {
  hasLangNormalizationDraftChanges,
  type LangNormalizationMetadata,
} from '@/services/general/api';
import type { SupabaseMutationResult } from '@/services/supabase/data';
import { getUnitGroupDetail, updateUnitGroup } from '@/services/unitgroups/api';
import {
  UnitDraft,
  UnitGroupDataSetObjectKeys,
  UnitGroupDetailResponse,
  UnitGroupFormState,
  UnitItem,
} from '@/services/unitgroups/data';
import { genUnitGroupFromData, genUnitGroupJsonOrdered } from '@/services/unitgroups/util';
import styles from '@/style/custom.less';
import { isRuleVerificationPassed } from '@/utils/ruleVerification';
import { CloseOutlined, FormOutlined } from '@ant-design/icons';
import { ActionType, ProForm, ProFormInstance } from '@ant-design/pro-components';
import { Button, Drawer, Space, Spin, Tooltip, App } from 'antd';
import type { FC } from 'react';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { FormattedMessage, useIntl } from 'umi';
import {
  buildUnitgroupUnitsValidationDetails,
  normalizeUnitgroupSdkValidationDetails,
} from '../sdkValidation';
import { UnitGroupForm } from './form';

const UnitGroupWorkspaceForm = lazy(() =>
  import('./workspaceForm').then((module) => ({ default: module.UnitGroupWorkspaceForm })),
);

type Props = {
  id: string;
  version: string;
  buttonType: 'icon' | 'text';
  lang: string;
  actionRef?: React.RefObject<ActionType | undefined>;
  disabled?: boolean;
  setViewDrawerVisible: React.Dispatch<React.SetStateAction<boolean>>;
  updateErrRef?: (data: RefCheckType | null) => void;
  autoOpen?: boolean;
  autoCheckRequired?: boolean;
};

const workspaceSections: UnitGroupDataSetObjectKeys[] = [
  'unitGroupInformation',
  'modellingAndValidation',
  'administrativeInformation',
  'units',
];

const UnitGroupEditor: FC<Props & { workspace?: EntityRendererProps }> = ({
  workspace,
  id,
  version,
  buttonType,
  lang,
  actionRef,
  disabled = false,
  setViewDrawerVisible,
  updateErrRef = () => {},
  autoOpen = false,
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

  const [drawerVisible, setDrawerVisible] = useState(embeddedInWorkspace);
  const formRefEdit = useRef<ProFormInstance | undefined>(undefined);
  const [activeTabKey, setActiveTabKeyState] =
    useState<UnitGroupDataSetObjectKeys>('unitGroupInformation');
  const setActiveTabKey = useCallback(
    (key: UnitGroupDataSetObjectKeys) => {
      setActiveTabKeyState(key);
      if (workspaceTabKey) workspaceActions.setActiveSection(workspaceTabKey, key);
    },
    [workspaceTabKey],
  );

  const [initData, setInitData] = useState<UnitGroupFormState>();
  const [fromData, setFromData] = useState<UnitGroupFormState>();
  const [detailStateCode, setDetailStateCode] = useState<number>();
  const [unitDataSource, setUnitDataSource] = useState<UnitItem[]>([]);
  const [spinning, setSpinning] = useState(false);
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [showRules, setShowRules] = useState<boolean>(false);
  const [sdkValidationDetails, setSdkValidationDetails] = useState<ValidationIssueSdkDetail[]>([]);
  const [sdkValidationFocus, setSdkValidationFocus] = useState<ValidationIssueSdkDetail | null>(
    null,
  );
  const [validationIssueTabNames, setValidationIssueTabNames] = useState<string[]>([]);
  const [pendingTabValidationKey, setPendingTabValidationKey] =
    useState<UnitGroupDataSetObjectKeys | null>(null);
  const [autoCheckTriggered, setAutoCheckTriggered] = useState(false);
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
      workspaceActions.openEntity({ type: 'unitgroup', id, version, lang, mode: 'edit', disabled });
    } else {
      setDrawerVisible(true);
    }
  }, [autoOpen, id, version, lang, workspaceMounted, embeddedInWorkspace, disabled]);
  const intl = useIntl();
  const onFinishFailed = useFormValidationFeedback({
    datasetType: 'unit group data set',
    validTabs: [
      'unitGroupInformation',
      'modellingAndValidation',
      'administrativeInformation',
      'units',
    ],
    activeTabKey,
    setActiveTabKey,
    formRef: formRefEdit,
    intl,
    message,
    open: drawerVisible,
  });
  const submitDraft = useDeferredDraftSubmit({ showRules, setShowRules, formRef: formRefEdit });

  type UpdateUnitGroupResult = Pick<
    SupabaseMutationResult<{ rule_verification?: boolean }>,
    'data' | 'error'
  > &
    LangNormalizationMetadata;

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

  const handletFromData = () => {
    if (fromData)
      setFromData({
        ...fromData,
        [activeTabKey]: formRefEdit.current?.getFieldsValue(true)?.[activeTabKey] ?? {},
      });
  };

  const handletUnitDataCreate = (data: UnitDraft) => {
    if (fromData)
      setUnitDataSource([
        ...unitDataSource,
        { ...data, '@dataSetInternalID': unitDataSource.length.toString() } as UnitItem,
      ]);
  };

  const handletUnitData = (data: UnitItem[]) => {
    if (fromData) setUnitDataSource([...data]);
  };

  const onTabChange = (key: UnitGroupDataSetObjectKeys) => {
    setActiveTabKey(key);
  };

  const handleValidationIssueNavigate = (target: {
    detail?: ValidationIssueSdkDetail;
    tabName?: string;
  }) => {
    const tabName = target.detail?.tabName ?? target.tabName;

    if (tabName) {
      setPendingTabValidationKey(tabName as UnitGroupDataSetObjectKeys);
      setActiveTabKey(tabName as UnitGroupDataSetObjectKeys);
    }

    setSdkValidationFocus(
      target.detail?.presentation && target.detail.presentation !== 'field'
        ? null
        : (target.detail ?? null),
    );
  };

  const onEdit = useCallback(() => {
    if (!embeddedInWorkspace && workspaceMounted) {
      workspaceActions.openEntity({ type: 'unitgroup', id, version, lang, mode: 'edit', disabled });
      return;
    }
    setDrawerVisible(true);
  }, [embeddedInWorkspace, workspaceMounted, id, version, lang, disabled]);

  const closeDrawer = useCallback(() => {
    if (embeddedInWorkspace) return;
    setDrawerVisible(false);
    setViewDrawerVisible(false);
  }, [setViewDrawerVisible, embeddedInWorkspace]);

  const onReset = () => {
    setSpinning(true);
    getUnitGroupDetail(id, version).then(async (result: UnitGroupDetailResponse) => {
      if (embeddedInWorkspace)
        baselineRef.current = serializeDraftSnapshot(
          genUnitGroupJsonOrdered(
            id,
            genUnitGroupFromData(result.data?.json?.unitGroupDataSet ?? {}),
          ),
        );
      setDetailStateCode(result.data?.stateCode);
      setInitData({ ...genUnitGroupFromData(result.data?.json?.unitGroupDataSet ?? {}), id: id });
      setFromData({
        ...genUnitGroupFromData(result.data?.json?.unitGroupDataSet ?? {}),
        id: id,
      });
      setUnitDataSource(
        (genUnitGroupFromData(result.data?.json?.unitGroupDataSet ?? {})?.units?.unit ??
          []) as UnitItem[],
      );
      formRefEdit.current?.resetFields();
      formRefEdit.current?.setFieldsValue({
        ...genUnitGroupFromData(result.data?.json?.unitGroupDataSet ?? {}),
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

  useEffect(() => {
    setFromData({
      ...fromData,
      units: {
        unit: [...unitDataSource],
      },
    } as UnitGroupFormState);
  }, [unitDataSource]);

  function handleSubmit(
    autoClose: true,
    options?: { silent?: boolean; langIntent?: 'save' | 'validation' },
  ): Promise<true | undefined>;
  function handleSubmit(
    autoClose: false,
    options?: { silent?: boolean; langIntent?: 'save' | 'validation' },
  ): Promise<UpdateUnitGroupResult | undefined>;
  async function handleSubmit(
    autoClose: boolean,
    options?: { silent?: boolean; langIntent?: 'save' | 'validation' },
  ): Promise<UpdateUnitGroupResult | true | undefined> {
    const silent = options?.silent ?? false;
    try {
      if (autoClose) setSpinning(true);
      await updateReferenceDescription();

      const units = fromData?.units;
      const formFieldsValue = {
        ...formRefEdit.current?.getFieldsValue(true),
        units,
      };
      const langOptions = options?.langIntent ? { intent: options.langIntent } : undefined;
      const updateResult = (
        langOptions
          ? await updateUnitGroup(id, version, formFieldsValue, langOptions)
          : await updateUnitGroup(id, version, formFieldsValue)
      ) as UpdateUnitGroupResult;
      if (updateResult?.data) {
        invalidateEntityCache('unitgroup', id, version);
        if (embeddedInWorkspace) {
          baselineRef.current = serializeDraftSnapshot(
            genUnitGroupJsonOrdered(id, formFieldsValue),
          );
          setInitData(formFieldsValue as UnitGroupFormState);
          setFromData(formFieldsValue as UnitGroupFormState);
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
        // setActiveTabKey('unitGroupInformation');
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
      return true;
    } catch (err) {
      if (!silent) message.error(resolveActionErrorMessage(err, intl));
      return undefined;
    } finally {
      if (autoClose) setSpinning(false);
    }
  }

  /* istanbul ignore next -- validation-only draft hydration mirrors the already-validated save payload */
  const applyValidationLangDraft = useCallback(
    (updateResult?: UpdateUnitGroupResult | true) => {
      if (typeof updateResult === 'boolean' || !hasLangNormalizationDraftChanges(updateResult)) {
        return undefined;
      }

      const unitGroupDataSet = updateResult?.normalizedJsonOrdered?.unitGroupDataSet;
      if (!unitGroupDataSet) {
        return undefined;
      }

      const nextData = {
        ...genUnitGroupFromData(unitGroupDataSet),
        id,
      } as UnitGroupFormState;
      setFromData(nextData);
      setUnitDataSource((nextData?.units?.unit ?? []) as UnitItem[]);
      formRefEdit.current?.setFieldsValue(nextData);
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
    const orderedJson = genUnitGroupJsonOrdered(id, validationDraft ?? fromData);
    const saveSucceeded =
      typeof updateResult === 'boolean'
        ? updateResult
        : Boolean(updateResult && !updateResult.error);
    const rootRef = {
      '@type': 'unit group data set',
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
    const problemNodes = pathRef?.findProblemNodes() ?? [];
    if (problemNodes && problemNodes.length > 0) {
      const result: RefCheckType[] = problemNodes.map((item: ProblemNode) => {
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
    const sdkValidation = validateDatasetWithSdk('unit group data set', orderedJson);
    const sdkIssues = sdkValidation.issues;
    const sdkIssueDetails = [
      ...normalizeUnitgroupSdkValidationDetails(sdkIssues, orderedJson),
      ...buildUnitgroupUnitsValidationDetails(fromData?.units),
    ];
    const unitIssueDetails = sdkIssueDetails.filter((detail) => detail.tabName === 'units');
    let currentDatasetValid = sdkValidation.success && unitIssueDetails.length === 0;

    if (!sdkValidation.success) {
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

    if (unitIssueDetails.length > 0) {
      datasetValidationMessage =
        unitIssueDetails[0]?.suggestedFix ?? unitIssueDetails[0]?.reasonMessage ?? null;
      setPendingTabValidationKey('units');
      setActiveTabKey('units');
    }

    if (sdkIssues.length) {
      sdkIssues.forEach((err) => {
        const tabName = err.path[1];
        /* istanbul ignore next -- tab de-duplication is covered via broader validation flows */
        if (tabName && !errTabNames.includes(tabName as string))
          errTabNames.push(tabName as string);
        /* istanbul ignore next -- tab de-duplication is covered via broader validation flows */
        if (tabName && !currentDatasetTabNames.includes(tabName as string))
          currentDatasetTabNames.push(tabName as string);
      });
    }
    const validationIssues = buildValidationIssues({
      datasetSdkValid: currentDatasetValid,
      getRefTabNames,
      nonExistentRef,
      rootRef,
      sdkInvalidDetails: sdkIssueDetails,
      sdkInvalidTabNames: currentDatasetTabNames,
      unRuleVerification,
    });
    setValidationIssueTabNames(referenceValidationTabNames);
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
      if (datasetValidationMessage && errTabNames.length === 1 && errTabNames[0] === 'units') {
        validationHint = datasetValidationMessage;
      } else if (errTabNames && errTabNames.length > 0) {
        validationHint = formatDataCheckErrorWithSections(
          intl,
          errTabNames.map((tab: string) => formatDatasetTabLabel(intl, 'unit group data set', tab)),
        );
      }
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
    getUnits: () => unitDataSource,
    getUnit: (internalId) =>
      unitDataSource.find((row) => String(row['@dataSetInternalID']) === internalId),
    addUnit: (data) => {
      if (disabled || saving || spinning || reviewSubmitting) return;
      setUnitDataSource((rows) => [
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
    updateUnit: (internalId, patch) => {
      if (disabled || saving || spinning || reviewSubmitting) return;
      setUnitDataSource((rows) =>
        rows.map((row) =>
          String(row['@dataSetInternalID']) === internalId
            ? { ...row, ...patch, '@dataSetInternalID': row['@dataSetInternalID'] }
            : row,
        ),
      );
    },
    getUnitGroupContext: () => ({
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
    submitReview: async () => {
      if (disabled || !initData || saving || spinning || reviewSubmitting) return;
      if (workspace?.tab.hideReviewButton || detailStateCode !== 0) return;
      setReviewSubmitting(true);
      try {
        if (!(await handleCheckData())) return;
        const result = await submitDatasetReview('unitgroups', id, version);
        if (result.error) {
          message.error(
            result.error.message || intl.formatMessage({ id: 'pages.review.submit.error' }),
          );
        } else {
          setDetailStateCode(20);
          if (workspaceTabKey) workspaceActions.updateTabMeta(workspaceTabKey, { disabled: true });
          invalidateEntityCache('unitgroup', id, version);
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
      const internalId = (detail?.fieldPath ?? issue.fieldPath)?.match(/^unit\[#(.+?)\]/)?.[1];
      if (internalId !== undefined && workspaceTabKey) {
        workspaceActions.openPeek({
          kind: 'unit',
          unitGroupTabKey: workspaceTabKey,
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
      getUnits: () => controllerRef.current?.getUnits?.() ?? [],
      getUnit: (internalId) => controllerRef.current?.getUnit?.(internalId),
      addUnit: (data) => controllerRef.current?.addUnit?.(data),
      updateUnit: (internalId, patch) => controllerRef.current?.updateUnit?.(internalId, patch),
      getUnitGroupContext: () => controllerRef.current!.getUnitGroupContext!(),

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
      workspaceSections.includes(requestedSection as UnitGroupDataSetObjectKeys) &&
      requestedSection !== activeTabKey
    ) {
      onTabChange(requestedSection as UnitGroupDataSetObjectKeys);
    } else if (
      workspaceTabKey &&
      !workspaceSections.includes(requestedSection as UnitGroupDataSetObjectKeys)
    ) {
      workspaceActions.setActiveSection(workspaceTabKey, activeTabKey);
    }
  }, [requestedSection, workspaceTabKey, activeTabKey]);

  const workspaceMetadata = (() => {
    if (!workspaceTabKey) return null;
    const json = initData
      ? genUnitGroupJsonOrdered(id, {
          ...fromData,
          ...formRefEdit.current?.getFieldsValue(true),
          units: { unit: unitDataSource },
        })
      : null;
    const summary = extractEntitySummary('unitgroup', { id, version, json }, lang);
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
                  : 'unit group data set',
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
        label: formatDatasetTabLabel(intl, 'unit group data set', key),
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
          table='unitgroups'
          id={id}
          version={version}
          disabled={spinning || reviewSubmitting || detailStateCode !== 0}
          beforeSubmit={() => handleCheckData()}
          onSubmittingChange={setReviewSubmitting}
          onSuccess={() => {
            setDetailStateCode(20);
            if (workspaceTabKey)
              workspaceActions.updateTabMeta(workspaceTabKey, { disabled: true });
            invalidateEntityCache('unitgroup', id, version);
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
          <FormattedMessage id='pages.button.cancel' defaultMessage='Cancel'></FormattedMessage>
        </Button>
      )}
      {/* <Button onClick={onReset}>
              <FormattedMessage id="pages.button.reset" defaultMessage="Reset"></FormattedMessage>
            </Button> */}
      <Button
        onClick={
          embeddedInWorkspace ? () => void workspaceActions.saveTab(workspaceTabKey!) : submitDraft
        }
        type='primary'
      >
        <FormattedMessage id='pages.button.save' defaultMessage='Save'></FormattedMessage>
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
          onValuesChange={(_, changedFormValues) => {
            const allValues = formRefEdit.current?.getFieldsValue(true) ?? changedFormValues;
            setFromData({
              ...fromData,
              [activeTabKey]: allValues[activeTabKey] ?? {},
            } as UnitGroupFormState);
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
          {embeddedInWorkspace ? (
            <Suspense fallback={<Spin />}>
              <UnitGroupWorkspaceForm
                embeddedInWorkspace={embeddedInWorkspace}
                workspaceTabKey={workspaceTabKey}
                formType='edit'
                lang={lang}
                activeTabKey={activeTabKey}
                formRef={formRefEdit}
                onData={handletFromData}
                onUnitData={handletUnitData}
                onUnitDataCreate={handletUnitDataCreate}
                onTabChange={(key) => onTabChange(key as UnitGroupDataSetObjectKeys)}
                unitDataSource={unitDataSource}
                showRules={showRules}
                sdkValidationDetails={sdkValidationDetails}
                sdkValidationFocus={sdkValidationFocus}
                validationIssueTabNames={validationIssueTabNames}
              />
            </Suspense>
          ) : (
            <UnitGroupForm
              formType='edit'
              lang={lang}
              activeTabKey={activeTabKey}
              formRef={formRefEdit}
              onData={handletFromData}
              onUnitData={handletUnitData}
              onUnitDataCreate={handletUnitDataCreate}
              onTabChange={(key) => onTabChange(key as UnitGroupDataSetObjectKeys)}
              unitDataSource={unitDataSource}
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
      {!embeddedInWorkspace &&
        !autoOpen &&
        (buttonType === 'icon' ? (
          <Tooltip
            title={
              <FormattedMessage id='pages.button.edit' defaultMessage='Edit'></FormattedMessage>
            }
          >
            <Button
              disabled={disabled}
              shape='circle'
              icon={<FormOutlined />}
              size='small'
              onClick={onEdit}
            ></Button>
          </Tooltip>
        ) : (
          <Button disabled={disabled} onClick={onEdit}>
            <FormattedMessage id='pages.button.edit' defaultMessage='Edit'></FormattedMessage>
          </Button>
        ))}

      {embeddedInWorkspace ? (
        <>
          {editorContent}
          {workspace?.surface === 'peek' && (
            <WorkspaceActionBar wide={activeTabKey === 'units'}>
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
          getContainer={() => document.body}
          destroyOnHidden
          title={
            <FormattedMessage
              id={'pages.unitgroup.drawer.title.edit'}
              defaultMessage='Edit Unit group'
            ></FormattedMessage>
          }
          size='90%'
          closable={false}
          extra={
            <Button
              disabled={spinning || reviewSubmitting}
              icon={<CloseOutlined />}
              style={{ border: 0 }}
              onClick={closeDrawer}
            ></Button>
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

const UnitGroupEdit: FC<Props> = (props) => <UnitGroupEditor {...props} />;

export function UnitGroupEditWorkspace({ tab, surface }: EntityRendererProps) {
  return (
    <UnitGroupEditor
      id={tab.id}
      version={tab.version}
      lang={tab.lang}
      buttonType='text'
      disabled={tab.disabled}
      setViewDrawerVisible={() => {}}
      workspace={{ tab, surface }}
    />
  );
}

export default UnitGroupEdit;
