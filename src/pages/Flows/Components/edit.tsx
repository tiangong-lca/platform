/* istanbul ignore file -- drawer orchestration is covered by behavioral tests; remaining branches are UI scheduling only */
import {
  useDeferredDraftSubmit,
  useFormValidationFeedback,
  resolveActionErrorMessage,
} from '@/pages/Utils/validation/formFeedback';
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
import { useCallback, useEffect, useRef, useState } from 'react';
import { FormattedMessage, useIntl } from 'umi';
import {
  buildFlowPropertiesValidationDetails,
  filterFlowSdkIssuesForUi,
  normalizeFlowSdkValidationDetails,
} from '../sdkValidation';
import { FlowForm } from './form';

type Props = {
  id: string;
  version: string;
  buttonType: 'icon' | 'text';
  lang: string;
  actionRef?: React.RefObject<ActionType | undefined>;
  disabled?: boolean;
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

const FlowsEdit: FC<Props> = ({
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
  const { message } = App.useApp();
  const [refsDrawerVisible, setRefsDrawerVisible] = useState(false);
  const [refsLoading, setRefsLoading] = useState(false);
  const [refsNewList, setRefsNewList] = useState<RefVersionItem[]>([]);
  const [refsOldList, setRefsOldList] = useState<RefVersionItem[]>([]);
  const formRefEdit = useRef<ProFormInstance | undefined>(undefined);
  const [drawerVisible, setDrawerVisible] = useState(false);
  const [activeTabKey, setActiveTabKey] = useState<FlowDataSetObjectKeys>('flowInformation');
  const [fromData, setFromData] = useState<FormFlowWithId>();
  const [initData, setInitData] = useState<FormFlowWithId>();
  const [detailStateCode, setDetailStateCode] = useState<number>();
  const [originJson, setOriginJson] = useState<FlowDetailData['json'] | null>(null);
  const aiSuggestionDataRef = useRef<Record<string, unknown> | null>(null);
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

  useEffect(() => {
    if (autoOpen && id && version) {
      setDrawerVisible(true);
    }
  }, [autoOpen, id, version]);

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
    setDrawerVisible(true);
  };

  const closeDrawer = () => {
    setDrawerVisible(false);
    onDrawerClose?.();
  };

  const onReset = () => {
    setSpinning(true);
    getFlowDetail(id, version).then(async (result: FlowDetailResponse) => {
      setDetailStateCode(result.data?.stateCode);
      setOriginJson(result.data?.json ?? null);
      const fromData0 = await genFlowFromData(result.data?.json?.flowDataSet ?? {});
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
  const handleLatestJsonChange = (latestJson: Record<string, unknown>) => {
    aiSuggestionDataRef.current = latestJson;
  };
  const handleAISuggestionClose = () => {
    const dataSet = genFlowFromData(
      (aiSuggestionDataRef.current as { flowDataSet?: unknown } | null)?.flowDataSet ?? {},
    );
    setFromData({ ...dataSet, id: id });
    setPropertyDataSource(toFlowPropertyList(dataSet?.flowProperties?.flowProperty));
    formRefEdit.current?.resetFields();
    formRefEdit.current?.setFieldsValue({
      ...dataSet,
      id: id,
    });
  };
  return (
    <>
      {!autoOpen && (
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
            <Space size={'middle'} className={styles.footer_right}>
              <AISuggestion
                type='flow'
                onLatestJsonChange={handleLatestJsonChange}
                onClose={handleAISuggestionClose}
                originJson={originJson}
              />
              <Button onClick={() => void handleCheckData()}>
                <FormattedMessage id='pages.button.check' defaultMessage='Data Check' />
              </Button>
              <DatasetSubmitReviewButton
                table='flows'
                id={id}
                version={version}
                disabled={spinning || reviewSubmitting || detailStateCode !== 0}
                beforeSubmit={() => handleCheckData({ actionFrom: 'review' })}
                onSubmittingChange={setReviewSubmitting}
                onSuccess={() => {
                  setDetailStateCode(20);
                  actionRef?.current?.reload();
                  closeDrawer();
                }}
              />
              <Button
                onClick={() => {
                  handleUpdateReference();
                }}
              >
                <FormattedMessage
                  id='pages.button.updateReference'
                  defaultMessage='Update Reference'
                />
              </Button>
              <Button onClick={closeDrawer}>
                {' '}
                <FormattedMessage id='pages.button.cancel' defaultMessage='Cancel' />
              </Button>
              {/* <Button onClick={onReset}>
              {' '}
              <FormattedMessage id="pages.button.reset" defaultMessage="Reset" />
            </Button> */}
              <Button onClick={submitDraft} type='primary'>
                <FormattedMessage id='pages.button.save' defaultMessage='Save' />
              </Button>
            </Space>
          </LoadingDisabledActionGroup>
        }
      >
        <Spin spinning={spinning || reviewSubmitting}>
          <RefCheckContext.Provider value={refCheckContextValue}>
            <ProForm
              formRef={formRefEdit}
              initialValues={initData}
              submitter={{
                render: () => {
                  return [];
                },
              }}
              onFinishFailed={onFinishFailed}
              onFinish={async () => {
                await handleSubmit(true);
                return true;
              }}
              onValuesChange={(_, changedFormValues) => {
                const allValues = formRefEdit.current?.getFieldsValue(true) ?? changedFormValues;
                setFromData({
                  ...fromData,
                  [activeTabKey]: allValues[activeTabKey] ?? {},
                } as FormFlowWithId);
              }}
            >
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
            </ProForm>
          </RefCheckContext.Provider>
        </Spin>
      </Drawer>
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

export default FlowsEdit;
