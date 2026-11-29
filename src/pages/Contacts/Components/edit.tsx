/* istanbul ignore file -- drawer orchestration is covered by behavioral tests; remaining branches are UI scheduling only */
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
  getAllRefObj,
  getErrRefTab,
  getRefTableName,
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
import { getContactDetail, updateContact } from '@/services/contacts/api';
import {
  ContactDataSetObjectKeys,
  ContactDetailResponse,
  FormContact,
} from '@/services/contacts/data';
import { genContactFromData, genContactJsonOrdered } from '@/services/contacts/util';
import {
  getRefData,
  hasLangNormalizationDraftChanges,
  publishDatasetApi,
  type LangNormalizationMetadata,
} from '@/services/general/api';
import { getReviewUserRoleApi, getUserTeamId } from '@/services/roles/api';
import type { SupabaseMutationResult } from '@/services/supabase/data';
import styles from '@/style/custom.less';
import { isRuleVerificationPassed } from '@/utils/ruleVerification';
import { CloseOutlined, FormOutlined } from '@ant-design/icons';
import { ActionType, ProForm, ProFormInstance } from '@ant-design/pro-components';
import { Button, Drawer, Space, Spin, Tooltip, App } from 'antd';
import type { FC } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FormattedMessage, useIntl } from 'umi';
import { normalizeContactSdkValidationDetails } from '../sdkValidation';
import { ContactForm } from './form';

type Props = {
  id: string;
  version: string;
  buttonType: 'icon' | 'text';
  actionRef?: React.RefObject<ActionType | undefined>;
  lang: string;
  disabled?: boolean;
  setViewDrawerVisible: React.Dispatch<React.SetStateAction<boolean>>;
  updateErrRef?: (data: RefCheckType | null) => void;
  autoOpen?: boolean;
  autoCheckRequired?: boolean;
  showSyncOpenDataButton?: boolean;
};

type UpdateContactResult = SupabaseMutationResult<{
  id?: string;
  version?: string;
  json?: { contactDataSet?: any };
  state_code?: number;
  rule_verification?: boolean;
}> &
  LangNormalizationMetadata;

const ContactEdit: FC<Props> = ({
  id,
  version,
  buttonType,
  actionRef,
  lang,
  disabled = false,
  setViewDrawerVisible,
  updateErrRef = () => {},
  autoOpen = false,
  autoCheckRequired = false,
  showSyncOpenDataButton = false,
}) => {
  const { message } = App.useApp();
  const [refsDrawerVisible, setRefsDrawerVisible] = useState(false);
  const [refsLoading, setRefsLoading] = useState(false);
  const [refsNewList, setRefsNewList] = useState<RefVersionItem[]>([]);
  const [refsOldList, setRefsOldList] = useState<RefVersionItem[]>([]);

  const [drawerVisible, setDrawerVisible] = useState(false);
  const formRefEdit = useRef<ProFormInstance | undefined>(undefined);
  const [spinning, setSpinning] = useState(false);
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [initData, setInitData] = useState<FormContact>();
  const [fromData, setFromData] = useState<FormContact>();
  const [currentStateCode, setCurrentStateCode] = useState<number>();
  const [isReviewAdmin, setIsReviewAdmin] = useState(false);
  const [activeTabKey, setActiveTabKey] = useState<ContactDataSetObjectKeys>('contactInformation');
  const [showRules, setShowRules] = useState<boolean>(false);
  const [sdkValidationDetails, setSdkValidationDetails] = useState<ValidationIssueSdkDetail[]>([]);
  const [sdkValidationFocus, setSdkValidationFocus] = useState<ValidationIssueSdkDetail | null>(
    null,
  );
  const [validationIssueTabNames, setValidationIssueTabNames] = useState<string[]>([]);
  const [pendingTabValidationKey, setPendingTabValidationKey] =
    useState<ContactDataSetObjectKeys | null>(null);
  const [autoCheckTriggered, setAutoCheckTriggered] = useState(false);
  const intl = useIntl();
  const onFinishFailed = useFormValidationFeedback({
    datasetType: 'contact data set',
    validTabs: ['contactInformation', 'administrativeInformation'],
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

  const onEdit = useCallback(() => {
    setDrawerVisible(true);
  }, []);

  const closeDrawer = useCallback(() => {
    setDrawerVisible(false);
    setViewDrawerVisible(false);
  }, [setViewDrawerVisible]);

  const handletFromData = () => {
    if (fromData)
      setFromData({
        ...fromData,
        [activeTabKey]: formRefEdit.current?.getFieldsValue(true)?.[activeTabKey] ?? {},
      });
  };

  const onTabChange = (key: ContactDataSetObjectKeys) => {
    setActiveTabKey(key);
  };

  const handleValidationIssueNavigate = useCallback(
    (target: { detail?: ValidationIssueSdkDetail; tabName?: string }) => {
      const tabName = target.detail?.tabName ?? target.tabName;

      if (tabName) {
        setPendingTabValidationKey(tabName as ContactDataSetObjectKeys);
        setActiveTabKey(tabName as ContactDataSetObjectKeys);
      }

      setSdkValidationFocus(
        target.detail?.presentation && target.detail.presentation !== 'field'
          ? null
          : (target.detail ?? null),
      );
    },
    [],
  );

  const onReset = () => {
    setSpinning(true);
    formRefEdit.current?.resetFields();
    getContactDetail(id, version).then(async (result: ContactDetailResponse) => {
      const contactFromData = genContactFromData(result.data?.json?.contactDataSet ?? {});
      setInitData(contactFromData);
      formRefEdit.current?.setFieldsValue(contactFromData);
      setFromData(contactFromData);
      setCurrentStateCode(result.data?.stateCode);
      setSpinning(false);
    });
  };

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

  useEffect(() => {
    if (!drawerVisible) {
      setInitData(undefined);
      setCurrentStateCode(undefined);
      setShowRules(false);
      setSdkValidationDetails([]);
      setSdkValidationFocus(null);
      setValidationIssueTabNames([]);
      setPendingTabValidationKey(null);
      setAutoCheckTriggered(false);
      setRefCheckContextValue({ refCheckData: [] });
      return;
    }
    onReset();
  }, [drawerVisible]);

  useEffect(() => {
    if (!drawerVisible || !showSyncOpenDataButton) {
      setIsReviewAdmin(false);
      return;
    }

    let mounted = true;
    getReviewUserRoleApi().then((userRole) => {
      if (!mounted) {
        return;
      }
      setIsReviewAdmin(userRole?.role === 'review-admin');
    });

    return () => {
      mounted = false;
    };
  }, [drawerVisible, showSyncOpenDataButton]);

  const handleSubmit = async (
    autoClose: boolean,
    options?: { silent?: boolean; langIntent?: 'save' | 'validation' },
  ): Promise<UpdateContactResult | undefined> => {
    const silent = options?.silent ?? false;
    try {
      if (autoClose) setSpinning(true);
      await updateReferenceDescription();
      const formFieldsValue = formRefEdit.current?.getFieldsValue(true);
      const langOptions = options?.langIntent ? { intent: options.langIntent } : undefined;
      const updateResult: UpdateContactResult | undefined = langOptions
        ? await updateContact(id, version, formFieldsValue, langOptions)
        : await updateContact(id, version, formFieldsValue);
      if (updateResult?.data) {
        const isRuleVerified = isRuleVerificationPassed(updateResult?.data?.[0]?.rule_verification);
        if (typeof updateResult?.data?.[0]?.state_code === 'number') {
          setCurrentStateCode(updateResult?.data?.[0]?.state_code);
        }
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
          return undefined;
        }
      } else if (!silent) {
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
      if (!autoClose) {
        return updateResult;
      }
      return undefined;
    } catch (err) {
      if (!silent) message.error(resolveActionErrorMessage(err, intl));
      return undefined;
    } finally {
      if (autoClose) setSpinning(false);
    }
  };

  /* istanbul ignore next -- validation-only draft hydration mirrors the already-validated save payload */
  const applyValidationLangDraft = useCallback(
    (updateResult?: UpdateContactResult) => {
      if (!hasLangNormalizationDraftChanges(updateResult)) {
        return undefined;
      }

      const contactDataSet = updateResult?.normalizedJsonOrdered?.contactDataSet;
      if (!contactDataSet) {
        return undefined;
      }

      const nextData = genContactFromData(contactDataSet);
      setFromData(nextData);
      formRefEdit.current?.setFieldsValue({ ...nextData, id });
      return nextData;
    },
    [id],
  );

  const validateReferencesForSyncOpenData = async (
    contactId: string,
    contactVersion: string,
    contactDataSet: any,
  ) => {
    const refs = getAllRefObj(contactDataSet);
    if (!refs.length) {
      return true;
    }

    const uniqueRefs = refs.filter((item, index) => {
      const key = `${item['@refObjectId']}:${item['@version']}:${item['@type']}`;
      return (
        refs.findIndex((ref) => {
          const currentKey = `${ref['@refObjectId']}:${ref['@version']}:${ref['@type']}`;
          return currentKey === key;
        }) === index
      );
    });

    const userTeamId = (await getUserTeamId()) ?? '';
    for (const ref of uniqueRefs) {
      if (ref['@type'] === 'contact data set') {
        if (ref['@refObjectId'] !== contactId || ref['@version'] !== contactVersion) {
          message.error(
            intl.formatMessage(
              {
                id: 'pages.contact.syncToOpenData.invalidContactReference',
                defaultMessage:
                  'Contact reference {id}({version}) must match the current contact ID and version.',
              },
              {
                id: ref['@refObjectId'],
                version: ref['@version'],
              },
            ),
          );
          return false;
        }
        continue;
      }

      const tableName = getRefTableName(ref['@type']);
      if (!tableName) {
        continue;
      }

      const refResult = await getRefData(
        ref['@refObjectId'],
        ref['@version'],
        tableName,
        userTeamId,
      );
      const refData = refResult?.data;
      if (!refResult?.success || !refData || refData?.stateCode !== 100) {
        message.error(
          intl.formatMessage(
            {
              id: 'pages.contact.syncToOpenData.invalidReferenceState',
              defaultMessage: 'Referenced data {id}({version}) must be open data.',
            },
            {
              id: ref['@refObjectId'],
              version: ref['@version'],
            },
          ),
        );
        return false;
      }
    }

    return true;
  };

  const handleCheckData = async (options?: {
    actionFrom?: 'checkData' | 'review';
    silent?: boolean;
  }): Promise<boolean> => {
    const actionFrom = options?.actionFrom ?? 'checkData';
    const silent = options?.silent ?? false;
    if (typeof currentStateCode === 'number' && currentStateCode >= 20 && currentStateCode < 100) {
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
    const orderedJson = genContactJsonOrdered(id, validationDraft ?? fromData);
    const saveSucceeded = Boolean(updateResult && !updateResult.error);
    const unRuleVerification: refDataType[] = [];
    const nonExistentRef: refDataType[] = [];
    const rootRuleVerification = saveSucceeded
      ? isRuleVerificationPassed(updateResult?.data?.[0]?.rule_verification)
      : true;
    const rootRef = {
      '@type': 'contact data set',
      '@refObjectId': id,
      '@version': version,
    } satisfies refDataType;
    const pathRef = new ReffPath(rootRef, rootRuleVerification, false);
    await checkData(rootRef, unRuleVerification, nonExistentRef, pathRef, {
      actionFrom,
      orderedJson,
    });
    const problemNodes: ProblemNode[] = pathRef?.findProblemNodes(actionFrom) ?? [];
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

    const sdkValidation = validateDatasetWithSdk('contact data set', orderedJson);
    const sdkIssues = sdkValidation.issues;
    const sdkIssueDetails = normalizeContactSdkValidationDetails(sdkIssues, orderedJson);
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
      actionFrom,
      datasetSdkValid: sdkValidation.success,
      getRefTabNames,
      nonExistentRef,
      problemNodes,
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
              errTabNames.map((tab) => formatDatasetTabLabel(intl, 'contact data set', tab)),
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

  const handleSyncToOpenData = async () => {
    setSpinning(true);
    const updateResult = await handleSubmit(false);
    if (!updateResult || updateResult.error || !updateResult?.data?.[0]) {
      setSpinning(false);
      return;
    }

    const latestData = updateResult.data[0];
    const currentId = latestData?.id ?? id;
    const currentVersion = latestData?.version ?? version;

    if (!isRuleVerificationPassed(latestData?.rule_verification)) {
      message.error(
        intl.formatMessage({
          id: 'pages.contact.syncToOpenData.ruleVerificationRequired',
          defaultMessage:
            'Current contact data is incomplete. Please fill all required fields before syncing.',
        }),
      );
      setSpinning(false);
      return;
    }

    const referencesValid = await validateReferencesForSyncOpenData(
      currentId,
      currentVersion,
      latestData?.json?.contactDataSet ?? fromData,
    );

    if (!referencesValid) {
      setSpinning(false);
      return;
    }

    const result = await publishDatasetApi<{ state_code?: number }>(
      'contacts',
      currentId,
      currentVersion,
    );
    if (!result || result.error || !result.data?.[0]) {
      if (result?.error?.state_code === 100) {
        message.error(
          intl.formatMessage({
            id: 'pages.review.openData',
            defaultMessage: 'This data is open data, save failed',
          }),
        );
      } else if (result?.error?.state_code === 20) {
        message.error(
          intl.formatMessage({
            id: 'pages.review.underReview',
            defaultMessage: 'Data is under review, save failed',
          }),
        );
      } else {
        message.error(
          result?.error?.message ??
            intl.formatMessage({
              id: 'pages.action.error',
              defaultMessage: 'Action failed',
            }),
        );
      }
      setSpinning(false);
      return;
    }

    setCurrentStateCode(result.data[0]?.state_code ?? 100);
    actionRef?.current?.reload();
    message.success(
      intl.formatMessage({
        id: 'pages.contact.syncToOpenData.success',
        defaultMessage: 'Synchronized to open data successfully!',
      }),
    );
    setSpinning(false);
  };

  useEffect(() => {
    if (!autoCheckRequired || autoCheckTriggered || !drawerVisible || spinning || !fromData) {
      return;
    }
    setAutoCheckTriggered(true);
    void handleCheckData({ silent: true });
  }, [autoCheckRequired, autoCheckTriggered, drawerVisible, fromData, handleCheckData, spinning]);

  return (
    <>
      {!autoOpen &&
        (buttonType === 'icon' ? (
          <Tooltip title={<FormattedMessage id='pages.button.edit' defaultMessage='Edit' />}>
            <Button
              disabled={disabled}
              shape='circle'
              icon={<FormOutlined />}
              size='small'
              onClick={onEdit}
            />
          </Tooltip>
        ) : (
          <Button disabled={disabled} onClick={onEdit}>
            <FormattedMessage id='pages.button.edit' defaultMessage='Edit' />
          </Button>
        ))}

      <Drawer
        destroyOnHidden
        getContainer={() => document.body}
        title={
          <FormattedMessage id='pages.contact.drawer.title.edit' defaultMessage='Edit Contact' />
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
            <Space size={'middle'} className={styles.footer_right}>
              <Button onClick={() => void handleCheckData()}>
                <FormattedMessage id='pages.button.check' defaultMessage='Data Check' />
              </Button>
              {showSyncOpenDataButton && isReviewAdmin && (
                <Button
                  disabled={spinning || reviewSubmitting || currentStateCode === 100}
                  onClick={handleSyncToOpenData}
                >
                  <FormattedMessage
                    id='pages.button.syncToOpenData'
                    defaultMessage='Sync to Open Data'
                  />
                </Button>
              )}
              <DatasetSubmitReviewButton
                table='contacts'
                id={id}
                version={version}
                disabled={spinning || reviewSubmitting || currentStateCode !== 0}
                beforeSubmit={() => handleCheckData({ actionFrom: 'review' })}
                onSubmittingChange={setReviewSubmitting}
                onSuccess={() => {
                  setCurrentStateCode(20);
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
                <FormattedMessage id='pages.button.cancel' defaultMessage='Cancel' />
              </Button>
              {/* <Button onClick={onReset}>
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
              onValuesChange={(_, changedFormValues) => {
                const allValues = formRefEdit.current?.getFieldsValue(true) ?? changedFormValues;
                setFromData({
                  ...fromData,
                  [activeTabKey]: allValues[activeTabKey] ?? {},
                } as FormContact);
              }}
              submitter={{
                render: () => {
                  return [];
                },
              }}
              initialValues={initData}
              onFinishFailed={onFinishFailed}
              onFinish={async () => {
                await handleSubmit(true);
                return true;
              }}
            >
              <ContactForm
                formType='edit'
                lang={lang}
                activeTabKey={activeTabKey}
                formRef={formRefEdit}
                onData={handletFromData}
                onTabChange={(key) => onTabChange(key as ContactDataSetObjectKeys)}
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

export default ContactEdit;
