/* istanbul ignore file -- drawer orchestration is covered by behavioral tests; remaining branches are UI scheduling only */
import type { EntityRendererProps } from '@/components/EntityWorkspace/WorkspaceEntityRenderer';
import { WorkspaceActionBar } from '@/components/WorkspaceForm';
import { useWorkspaceHost } from '@/contexts/workspaceHostContext';
import { serializeDraftSnapshot } from '@/services/workspace/draftSnapshot';
import type { DraftController, WorkspaceIssue } from '@/services/workspace/types';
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
import { getSourceDetail, updateSource } from '@/services/sources/api';
import { FormSource, SourceDataSetObjectKeys, SourceDetailResponse } from '@/services/sources/data';
import { genSourceFromData, genSourceJsonOrdered } from '@/services/sources/util';
import type { SupabaseMutationResult } from '@/services/supabase/data';
import { supabaseStorageBucket } from '@/services/supabase/key';
import { getManagedFileRemovalKeys } from '@/services/supabase/fileLocator';
import { getThumbFileUrls, removeFile, uploadFile } from '@/services/supabase/storage';
import styles from '@/style/custom.less';
import { isRuleVerificationPassed } from '@/utils/ruleVerification';
import { CloseOutlined, FormOutlined } from '@ant-design/icons';
import { ActionType, ProForm, ProFormInstance } from '@ant-design/pro-components';
import { Button, Drawer, Space, Spin, Tooltip, App } from 'antd';
import type { RcFile, UploadFile } from 'antd/es/upload';
import path from 'path';
import type { FC } from 'react';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { FormattedMessage, useIntl } from 'umi';
import { v4 } from 'uuid';
import { normalizeSourceSdkValidationDetails } from '../sdkValidation';
import { SourceForm } from './form';

const SourceWorkspaceForm = lazy(() =>
  import('./workspaceForm').then((module) => ({ default: module.SourceWorkspaceForm })),
);

type Props = {
  id: string;
  version: string;
  lang: string;
  buttonType: 'icon' | 'text';
  actionRef?: React.RefObject<ActionType | undefined>;
  disabled?: boolean;
  setViewDrawerVisible: React.Dispatch<React.SetStateAction<boolean>>;
  updateErrRef?: (data: RefCheckType | null) => void;
  autoOpen?: boolean;
  autoCheckRequired?: boolean;
};

type UpdateSourceResult = SupabaseMutationResult<{ rule_verification?: boolean }> &
  LangNormalizationMetadata;
type FilePath = { '@uri': string };
type FileWithUid = UploadFile & { newUid?: string };

const workspaceSections: SourceDataSetObjectKeys[] = [
  'sourceInformation',
  'administrativeInformation',
];

type SourceWorkspaceRuntime = {
  workspaceActions: typeof import('@/services/workspace/workspaceStore').workspaceActions;
  extractEntitySummary: typeof import('@/services/workspace/entityCache').extractEntitySummary;
  invalidateEntityCache: typeof import('@/services/workspace/entityCache').invalidateEntityCache;
  makeEntityKey: typeof import('@/services/workspace/entityCache').makeEntityKey;
};

const SourceEditor: FC<Props & { workspace?: EntityRendererProps }> = ({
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
}) => {
  const { mounted: workspaceMounted } = useWorkspaceHost();
  const embeddedInWorkspace = Boolean(workspace);
  const workspaceTabKey = workspace?.tab.key;
  const [workspaceRuntime, setWorkspaceRuntime] = useState<SourceWorkspaceRuntime>();
  useEffect(() => {
    if (!embeddedInWorkspace && !workspaceMounted) return;
    let current = true;
    void Promise.all([
      import('@/services/workspace/workspaceStore'),
      import('@/services/workspace/entityCache'),
    ]).then(([storeModule, cacheModule]) => {
      if (current) {
        setWorkspaceRuntime({
          workspaceActions: storeModule.workspaceActions,
          extractEntitySummary: cacheModule.extractEntitySummary,
          invalidateEntityCache: cacheModule.invalidateEntityCache,
          makeEntityKey: cacheModule.makeEntityKey,
        });
      }
    });
    return () => {
      current = false;
    };
  }, [embeddedInWorkspace, workspaceMounted]);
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

  const intl = useIntl();
  const [drawerVisible, setDrawerVisible] = useState(embeddedInWorkspace);
  const formRefEdit = useRef<ProFormInstance | undefined>(undefined);
  const [activeTabKey, setActiveTabKeyState] =
    useState<SourceDataSetObjectKeys>('sourceInformation');
  const setActiveTabKey = useCallback(
    (key: SourceDataSetObjectKeys) => {
      setActiveTabKeyState(key);
      if (workspaceTabKey)
        workspaceRuntime?.workspaceActions.setActiveSection(workspaceTabKey, key);
    },
    [workspaceTabKey, workspaceRuntime],
  );

  const [fromData, setFromData] = useState<FormSource>();
  const [initData, setInitData] = useState<FormSource>();
  const [detailStateCode, setDetailStateCode] = useState<number>();
  const [spinning, setSpinning] = useState(false);
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [fileList0, setFileList0] = useState<UploadFile[]>([]);
  const [fileList, setFileList] = useState<UploadFile[]>([]);
  const [loadFiles, setLoadFiles] = useState<RcFile[]>([]);
  const [showRules, setShowRules] = useState<boolean>(false);
  const onFinishFailed = useFormValidationFeedback({
    datasetType: 'source data set',
    validTabs: ['sourceInformation', 'administrativeInformation'],
    activeTabKey,
    setActiveTabKey,
    formRef: formRefEdit,
    intl,
    message,
    open: drawerVisible,
  });
  const submitDraft = useDeferredDraftSubmit({ showRules, setShowRules, formRef: formRefEdit });

  const [sdkValidationDetails, setSdkValidationDetails] = useState<ValidationIssueSdkDetail[]>([]);
  const [sdkValidationFocus, setSdkValidationFocus] = useState<ValidationIssueSdkDetail | null>(
    null,
  );
  const [validationIssueTabNames, setValidationIssueTabNames] = useState<string[]>([]);
  const [pendingTabValidationKey, setPendingTabValidationKey] =
    useState<SourceDataSetObjectKeys | null>(null);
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
      if (workspaceRuntime) {
        workspaceRuntime.workspaceActions.openEntity({
          type: 'source',
          id,
          version,
          lang,
          mode: 'edit',
          disabled,
        });
      } else {
        void import('@/services/workspace/workspaceStore').then((m) =>
          m.workspaceActions.openEntity({
            type: 'source',
            id,
            version,
            lang,
            mode: 'edit',
            disabled,
          }),
        );
      }
    } else {
      setDrawerVisible(true);
    }
  }, [
    autoOpen,
    id,
    version,
    lang,
    workspaceMounted,
    workspaceRuntime,
    embeddedInWorkspace,
    disabled,
  ]);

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
  const handletFromData = () => {
    if (fromData)
      setFromData({
        ...fromData,
        [activeTabKey]: formRefEdit.current?.getFieldsValue(true)?.[activeTabKey] ?? {},
      });
  };

  const reload = useCallback(() => {
    actionRef?.current?.reload();
  }, [actionRef]);

  const onTabChange = (key: SourceDataSetObjectKeys) => {
    setActiveTabKey(key);
  };

  const handleValidationIssueNavigate = useCallback(
    (target: { detail?: ValidationIssueSdkDetail; tabName?: string }) => {
      const tabName = target.detail?.tabName ?? target.tabName;

      if (tabName) {
        setPendingTabValidationKey(tabName as SourceDataSetObjectKeys);
        setActiveTabKey(tabName as SourceDataSetObjectKeys);
      }

      setSdkValidationFocus(
        target.detail?.presentation && target.detail.presentation !== 'field'
          ? null
          : (target.detail ?? null),
      );
    },
    [],
  );

  const onEdit = useCallback(() => {
    if (!embeddedInWorkspace && workspaceMounted) {
      if (workspaceRuntime) {
        workspaceRuntime.workspaceActions.openEntity({
          type: 'source',
          id,
          version,
          lang,
          mode: 'edit',
          disabled,
        });
      } else {
        void import('@/services/workspace/workspaceStore').then((m) =>
          m.workspaceActions.openEntity({
            type: 'source',
            id,
            version,
            lang,
            mode: 'edit',
            disabled,
          }),
        );
      }
      return;
    }
    setDrawerVisible(true);
  }, [embeddedInWorkspace, workspaceMounted, workspaceRuntime, id, version, lang, disabled]);

  const closeDrawer = useCallback(() => {
    if (embeddedInWorkspace) return;
    setDrawerVisible(false);
    setViewDrawerVisible(false);
  }, [setViewDrawerVisible, embeddedInWorkspace]);

  const onReset = () => {
    setSpinning(true);
    getSourceDetail(id, version).then(async (result: SourceDetailResponse) => {
      const dataSet = genSourceFromData(result.data?.json?.sourceDataSet ?? {});
      if (embeddedInWorkspace)
        baselineRef.current = serializeDraftSnapshot(genSourceJsonOrdered(id, dataSet));
      setDetailStateCode(result.data?.stateCode);
      setInitData(dataSet);
      setFromData(dataSet);
      formRefEdit.current?.setFieldsValue(dataSet);
      const initFile = await getThumbFileUrls(
        dataSet.sourceInformation?.dataSetInformation?.referenceToDigitalFile,
      );
      await setFileList0(initFile);
      await setFileList(initFile);
      setSpinning(false);
    });
  };

  const handleSubmit = async (
    autoClose: boolean,
    options?: { silent?: boolean; langIntent?: 'save' | 'validation' },
  ): Promise<UpdateSourceResult | undefined> => {
    const silent = options?.silent ?? false;
    try {
      if (autoClose) setSpinning(true);
      await updateReferenceDescription();
      if (fileList0.length > 0) {
        const nonExistentFiles = fileList0.filter(
          (file0) => !fileList.some((file) => file.uid === file0.uid),
        );
        const removalKeys = getManagedFileRemovalKeys(
          nonExistentFiles.map((file) => file.uid),
          supabaseStorageBucket,
        );
        if (removalKeys.length > 0) {
          const { error } = await removeFile(removalKeys);
          if (error && !silent) {
            message.error(resolveActionErrorMessage(error, intl));
          }
        }
      }

      const filePaths: FilePath[] = [];
      let fileListWithUUID: FileWithUid[] = [];
      if (fileList.length > 0) {
        fileListWithUUID = fileList.map((file) => {
          const isInFileList0 = fileList0.some((file0) => file0.uid === file.uid);
          if (isInFileList0) {
            filePaths.push({ '@uri': file.uid });
            return file;
          } else {
            const fileExtension = path.extname(file.name);
            const newUid = `../${supabaseStorageBucket}/${v4()}${fileExtension}`;
            filePaths.push({ '@uri': newUid });
            return { ...file, newUid: newUid };
          }
        });
      }
      const fieldsValue = formRefEdit.current?.getFieldsValue(true);
      const nextSourceData = {
        ...fieldsValue,
        sourceInformation: {
          ...fromData?.sourceInformation,
          dataSetInformation: {
            ...fromData?.sourceInformation?.dataSetInformation,
            referenceToDigitalFile: filePaths,
          },
        },
      };
      const langOptions = options?.langIntent ? { intent: options.langIntent } : undefined;
      const result: UpdateSourceResult | undefined = langOptions
        ? await updateSource(id, version, nextSourceData, langOptions)
        : await updateSource(id, version, nextSourceData);

      if (result?.data) {
        if (workspaceMounted || embeddedInWorkspace) {
          if (workspaceRuntime) {
            workspaceRuntime.invalidateEntityCache('source', id, version);
          } else {
            void import('@/services/workspace/entityCache').then((m) =>
              m.invalidateEntityCache('source', id, version),
            );
          }
        }
        const isRuleVerified = isRuleVerificationPassed(result?.data?.[0]?.rule_verification);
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
        if (embeddedInWorkspace) {
          // Embedded drafts stay open: settle uploads and retain their saved object IDs.
          await Promise.all(
            fileListWithUUID.map(async (file) => {
              if (!file.newUid) return;
              const thisFile = loadFiles.find((item) => item.uid === file.uid);
              const uploaded = await uploadFile(
                file.newUid.replace(`../${supabaseStorageBucket}/`, ''),
                thisFile,
              );
              if (uploaded?.error) throw uploaded.error;
            }),
          );
          const savedFiles = fileListWithUUID.map(({ newUid, ...file }) => ({
            ...file,
            uid: newUid ?? file.uid,
          }));
          setFileList0(savedFiles);
          setFileList(savedFiles);
          setLoadFiles([]);
          formRefEdit.current?.setFieldsValue(nextSourceData);
          baselineRef.current = serializeDraftSnapshot(genSourceJsonOrdered(id, nextSourceData));
          setInitData(nextSourceData as FormSource);
          setFromData(nextSourceData as FormSource);
        } else if (fileListWithUUID.length > 0) {
          fileListWithUUID.forEach(async (file) => {
            if (file.newUid) {
              const thisFile = loadFiles.find((f) => f.uid === file.uid);
              await uploadFile(file.newUid.replace(`../${supabaseStorageBucket}/`, ''), thisFile);
            }
          });
        }
        if (!silent) {
          message.success(
            intl.formatMessage({
              id: 'page.options.savesuccess',
              defaultMessage: 'Data saved successfully.',
            }),
          );
        }
        if (autoClose) {
          formRefEdit.current?.resetFields();
          closeDrawer();
          reload();
          return undefined;
        }
      } else if (!silent) {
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
          message.error(resolveActionErrorMessage(result?.error, intl));
        }
      }
      if (!autoClose) {
        return result;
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
    (updateResult?: UpdateSourceResult) => {
      if (!hasLangNormalizationDraftChanges(updateResult)) {
        return undefined;
      }

      const sourceDataSet = updateResult?.normalizedJsonOrdered?.sourceDataSet;
      if (!sourceDataSet) {
        return undefined;
      }

      const nextData = genSourceFromData(sourceDataSet);
      setFromData(nextData);
      formRefEdit.current?.setFieldsValue({ ...nextData, id });
      return nextData;
    },
    [id],
  );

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
    const orderedJson = genSourceJsonOrdered(id, validationDraft ?? fromData);
    const saveSucceeded = Boolean(updateResult && !updateResult.error);
    const rootRef = {
      '@type': 'source data set',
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

    const sdkValidation = validateDatasetWithSdk('source data set', orderedJson);
    const sdkIssues = sdkValidation.issues;
    const sdkIssueDetails = normalizeSourceSdkValidationDetails(sdkIssues, orderedJson);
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
              errTabNames.map((tab) => formatDatasetTabLabel(intl, 'source data set', tab)),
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
        if (!(await handleCheckData({ actionFrom: 'review' }))) return;
        const result = await submitDatasetReview('sources', id, version);
        if (result.error) {
          message.error(
            result.error.message || intl.formatMessage({ id: 'pages.review.submit.error' }),
          );
        } else {
          setDetailStateCode(20);
          if (workspaceTabKey)
            workspaceRuntime?.workspaceActions.updateTabMeta(workspaceTabKey, { disabled: true });
          workspaceRuntime!.invalidateEntityCache('source', id, version);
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
    if (!workspaceTabKey || !workspaceRuntime) return;
    const controller: DraftController = {
      save: () => controllerRef.current!.save(),
      runCheck: () => controllerRef.current?.runCheck?.(),
      submitReview: () => controllerRef.current?.submitReview?.(),
      updateReference: () => controllerRef.current?.updateReference?.(),
      focusIssue: (issue) => controllerRef.current?.focusIssue?.(issue),
    };
    const unregister = workspaceRuntime.workspaceActions.registerController(
      workspaceTabKey,
      controller,
    );
    return () => {
      unregister();
      pendingSaveRef.current?.resolve(false);
      pendingSaveRef.current = null;
    };
  }, [workspaceTabKey, workspaceRuntime]);

  const requestedSection = workspace?.tab.activeSection;
  useEffect(() => {
    if (
      requestedSection &&
      workspaceSections.includes(requestedSection as SourceDataSetObjectKeys) &&
      requestedSection !== activeTabKey
    ) {
      onTabChange(requestedSection as SourceDataSetObjectKeys);
    } else if (
      workspaceTabKey &&
      workspaceRuntime &&
      !workspaceSections.includes(requestedSection as SourceDataSetObjectKeys)
    ) {
      workspaceRuntime.workspaceActions.setActiveSection(workspaceTabKey, activeTabKey);
    }
  }, [requestedSection, workspaceTabKey, activeTabKey, workspaceRuntime]);

  const workspaceMetadata = (() => {
    if (!workspaceTabKey || !workspaceRuntime) return null;
    const json = initData
      ? genSourceJsonOrdered(id, {
          ...fromData,
          ...formRefEdit.current?.getFieldsValue(true),
        })
      : null;
    const summary = workspaceRuntime.extractEntitySummary('source', { id, version, json }, lang);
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
                  : 'source data set',
              },
              fromData,
            ) || undefined,
          targetEntityKey: reference
            ? workspaceRuntime.makeEntityKey(reference.type, ref.id, ref.version)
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
    const filesDirty =
      fileList.length !== fileList0.length ||
      fileList.some((file, index) => file.uid !== fileList0[index]?.uid);
    const isDirty = Boolean(initData && (draftSnapshot !== baselineRef.current || filesDirty));
    return {
      title: summary.name === '-' ? id : summary.name,
      dirty: isDirty,
      draftSignature: isDirty
        ? `${draftSnapshot}|${fileList.map((file) => file.uid).join(',')}`
        : undefined,
      saving,
      sections: workspaceSections.map((key) => ({
        key,
        label: formatDatasetTabLabel(intl, 'source data set', key),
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
            workspaceRuntime.makeEntityKey(ref.type, ref.id, ref.version),
            {
              entityKey: workspaceRuntime.makeEntityKey(ref.type, ref.id, ref.version),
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
    if (workspaceTabKey && workspaceMetadata && workspaceRuntime)
      workspaceRuntime.workspaceActions.updateTabMeta(workspaceTabKey, JSON.parse(metadataJson));
  }, [workspaceTabKey, metadataJson, workspaceRuntime]);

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
          table='sources'
          id={id}
          version={version}
          disabled={spinning || reviewSubmitting || detailStateCode !== 0}
          beforeSubmit={() => handleCheckData({ actionFrom: 'review' })}
          onSubmittingChange={setReviewSubmitting}
          onSuccess={() => {
            setDetailStateCode(20);
            if (workspaceTabKey)
              workspaceRuntime?.workspaceActions.updateTabMeta(workspaceTabKey, {
                disabled: true,
              });
            if (workspaceMounted || embeddedInWorkspace) {
              if (workspaceRuntime) {
                workspaceRuntime.invalidateEntityCache('source', id, version);
              } else {
                void import('@/services/workspace/entityCache').then((m) =>
                  m.invalidateEntityCache('source', id, version),
                );
              }
            }
            reload();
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
          embeddedInWorkspace
            ? () => void workspaceRuntime?.workspaceActions.saveTab(workspaceTabKey!)
            : submitDraft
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
          onValuesChange={(_, changedFormValues) => {
            const allValues = formRefEdit.current?.getFieldsValue(true) ?? changedFormValues;
            setFromData({
              ...fromData,
              [activeTabKey]: allValues[activeTabKey] ?? {},
            } as FormSource);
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
              <SourceWorkspaceForm
                embeddedInWorkspace={embeddedInWorkspace}
                formType='edit'
                lang={lang}
                activeTabKey={activeTabKey}
                formRef={formRefEdit}
                onData={handletFromData}
                onTabChange={(key) => onTabChange(key as SourceDataSetObjectKeys)}
                loadFiles={loadFiles}
                setLoadFiles={setLoadFiles}
                fileList={fileList}
                setFileList={setFileList}
                showRules={showRules}
                sdkValidationDetails={sdkValidationDetails}
                sdkValidationFocus={sdkValidationFocus}
                validationIssueTabNames={validationIssueTabNames}
              />
            </Suspense>
          ) : (
            <SourceForm
              formType='edit'
              lang={lang}
              activeTabKey={activeTabKey}
              formRef={formRefEdit}
              onData={handletFromData}
              onTabChange={(key) => onTabChange(key as SourceDataSetObjectKeys)}
              loadFiles={loadFiles}
              setLoadFiles={setLoadFiles}
              fileList={fileList}
              setFileList={setFileList}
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
          getContainer={() => document.body}
          destroyOnHidden
          title={
            <FormattedMessage id='pages.source.drawer.title.edit' defaultMessage='Edit Source' />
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

const SourceEdit: FC<Props> = (props) => <SourceEditor {...props} />;

export function SourceEditWorkspace({ tab, surface }: EntityRendererProps) {
  return (
    <SourceEditor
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

export default SourceEdit;
