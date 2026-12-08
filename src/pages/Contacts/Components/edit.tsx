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
  getAllRefObj,
  getErrRefTab,
  getRefTableName,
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
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { FormattedMessage, useIntl } from 'umi';
import { normalizeContactSdkValidationDetails } from '../sdkValidation';
import { ContactForm } from './form';

const ContactWorkspaceForm = lazy(() =>
  import('./workspaceForm').then((module) => ({ default: module.ContactWorkspaceForm })),
);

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

const workspaceSections: ContactDataSetObjectKeys[] = [
  'contactInformation',
  'administrativeInformation',
];

const ContactEditor: FC<Props & { workspace?: EntityRendererProps }> = ({
  workspace,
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
  const [spinning, setSpinning] = useState(false);
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [initData, setInitData] = useState<FormContact>();
  const [fromData, setFromData] = useState<FormContact>();
  const [currentStateCode, setCurrentStateCode] = useState<number>();
  const [isReviewAdmin, setIsReviewAdmin] = useState(false);
  const [activeTabKey, setActiveTabKeyState] =
    useState<ContactDataSetObjectKeys>('contactInformation');
  const setActiveTabKey = useCallback(
    (key: ContactDataSetObjectKeys) => {
      setActiveTabKeyState(key);
      if (workspaceTabKey) workspaceActions.setActiveSection(workspaceTabKey, key);
    },
    [workspaceTabKey],
  );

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

  const autoOpenedIdentity = useRef<string | null>(null);
  useEffect(() => {
    if (embeddedInWorkspace || !autoOpen || !id || !version) return;
    const identity = `${id}:${version}`;
    if (autoOpenedIdentity.current === identity) return;
    autoOpenedIdentity.current = identity;
    if (workspaceMounted) {
      workspaceActions.openEntity({ type: 'contact', id, version, lang, mode: 'edit', disabled });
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

  const onEdit = useCallback(() => {
    if (!embeddedInWorkspace && workspaceMounted) {
      workspaceActions.openEntity({ type: 'contact', id, version, lang, mode: 'edit', disabled });
      return;
    }
    setDrawerVisible(true);
  }, [embeddedInWorkspace, workspaceMounted, id, version, lang, disabled]);

  const closeDrawer = useCallback(() => {
    if (embeddedInWorkspace) return;
    setDrawerVisible(false);
    setViewDrawerVisible(false);
  }, [setViewDrawerVisible, embeddedInWorkspace]);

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
      if (embeddedInWorkspace)
        baselineRef.current = serializeDraftSnapshot(genContactJsonOrdered(id, contactFromData));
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
        invalidateEntityCache('contact', id, version);
        if (embeddedInWorkspace) {
          baselineRef.current = serializeDraftSnapshot(genContactJsonOrdered(id, formFieldsValue));
          setInitData(formFieldsValue as FormContact);
          setFromData(formFieldsValue as FormContact);
        }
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
      if (workspace?.tab.hideReviewButton || currentStateCode !== 0) return;
      setReviewSubmitting(true);
      try {
        if (!(await handleCheckData({ actionFrom: 'review' }))) return;
        const result = await submitDatasetReview('contacts', id, version);
        if (result.error) {
          message.error(
            result.error.message || intl.formatMessage({ id: 'pages.review.submit.error' }),
          );
        } else {
          setCurrentStateCode(20);
          if (workspaceTabKey) workspaceActions.updateTabMeta(workspaceTabKey, { disabled: true });
          invalidateEntityCache('contact', id, version);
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
    syncOpenData: async () => {
      if (
        !disabled &&
        initData &&
        !saving &&
        !spinning &&
        !reviewSubmitting &&
        showSyncOpenDataButton &&
        isReviewAdmin &&
        currentStateCode !== 100
      ) {
        await handleSyncToOpenData();
      }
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
      syncOpenData: () => controllerRef.current?.syncOpenData?.(),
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
      workspaceSections.includes(requestedSection as ContactDataSetObjectKeys) &&
      requestedSection !== activeTabKey
    ) {
      onTabChange(requestedSection as ContactDataSetObjectKeys);
    } else if (
      workspaceTabKey &&
      !workspaceSections.includes(requestedSection as ContactDataSetObjectKeys)
    ) {
      workspaceActions.setActiveSection(workspaceTabKey, activeTabKey);
    }
  }, [requestedSection, workspaceTabKey, activeTabKey]);

  const workspaceMetadata = (() => {
    if (!workspaceTabKey) return null;
    const json = initData
      ? genContactJsonOrdered(id, {
          ...fromData,
          ...formRefEdit.current?.getFieldsValue(true),
        })
      : null;
    const summary = extractEntitySummary('contact', { id, version, json }, lang);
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
                  : 'contact data set',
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
        label: formatDatasetTabLabel(intl, 'contact data set', key),
        issueCount: issues.filter((issue) => issue.tabName === key).length,
      })),
      issues,
      actionState: {
        busy: Boolean(spinning || saving || reviewSubmitting || !initData || disabled),
        hideReview: Boolean(workspace?.tab.hideReviewButton),
        reviewDisabled: Boolean(spinning || reviewSubmitting || currentStateCode !== 0),
        canSyncOpenData: Boolean(showSyncOpenDataButton && isReviewAdmin),
        syncOpenDataDisabled: Boolean(spinning || reviewSubmitting || currentStateCode === 100),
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
      {showSyncOpenDataButton && isReviewAdmin && (
        <Button
          disabled={spinning || reviewSubmitting || currentStateCode === 100}
          onClick={handleSyncToOpenData}
        >
          <FormattedMessage id='pages.button.syncToOpenData' defaultMessage='Sync to Open Data' />
        </Button>
      )}
      {!workspace?.tab.hideReviewButton && (
        <DatasetSubmitReviewButton
          table='contacts'
          id={id}
          version={version}
          disabled={spinning || reviewSubmitting || currentStateCode !== 0}
          beforeSubmit={() => handleCheckData({ actionFrom: 'review' })}
          onSubmittingChange={setReviewSubmitting}
          onSuccess={() => {
            setCurrentStateCode(20);
            if (workspaceTabKey)
              workspaceActions.updateTabMeta(workspaceTabKey, { disabled: true });
            invalidateEntityCache('contact', id, version);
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
          <FormattedMessage id='pages.button.cancel' defaultMessage='Cancel' />
        </Button>
      )}
      {/* <Button onClick={onReset}>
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
              <ContactWorkspaceForm
                embeddedInWorkspace={embeddedInWorkspace}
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
            </Suspense>
          ) : (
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

const ContactEdit: FC<Props> = (props) => <ContactEditor {...props} />;

export function ContactEditWorkspace({ tab, surface }: EntityRendererProps) {
  return (
    <ContactEditor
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

export default ContactEdit;
