import type { EntityRendererProps } from '@/components/EntityWorkspace/WorkspaceEntityRenderer';
import { WorkspaceActionBar } from '@/components/WorkspaceForm';
import { useWorkspaceHost } from '@/contexts/workspaceHostContext';
import { serializeDraftSnapshot } from '@/services/workspace/draftSnapshot';
import { invalidateEntityCache } from '@/services/workspace/entityCache';
import type { DraftController } from '@/services/workspace/types';
import { workspaceActions } from '@/services/workspace/workspaceStore';
import { formatDatasetTabLabel } from '@/pages/Utils/validation/tabMessages';
import {
  useFormValidationFeedback,
  resolveActionErrorMessage,
} from '@/pages/Utils/validation/formFeedback';
import {
  canRetainAllocationDraft,
  nextExchangeId,
  type AllocationProblem,
} from '@/services/processes/allocation';
import AllocationIssues from './Exchange/allocationIssues';
import { allocationProblemText } from './Exchange/allocationFeedback';
import { verifyAllocationProductProblems } from '@/services/processes/allocationTargets';
// import { checkRequiredFields } from '@/pages/Utils';
import {
  formatDateTime,
  getImportedId,
  isSupabaseDuplicateKeyError,
  jsonToList,
} from '@/services/general/util';
import { createProcess, createProcessVersion, getProcessDetail } from '@/services/processes/api';
import { genProcessFromData } from '@/services/processes/util';
import styles from '@/style/custom.less';
import { CloseOutlined, CopyOutlined, PlusOutlined } from '@ant-design/icons';
import { ActionType, ProForm, ProFormInstance } from '@ant-design/pro-components';
import { Button, Drawer, Space, Spin, Tooltip, App } from 'antd';
import type { FC } from 'react';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { FormattedMessage, useIntl } from 'umi';
import { v4 } from 'uuid';
// import requiredFields from '../requiredFields';
import ToolBarButton from '@/components/ToolBarButton';
import { LCIAResultTable } from '@/services/lciaMethods/data';
import {
  FormProcess,
  ProcessDataSetObjectKeys,
  ProcessDetailResponse,
  ProcessExchangeData,
  ProcessImportData,
} from '@/services/processes/data';
import { ProcessForm } from './form';

const ProcessWorkspaceForm = lazy(() =>
  import('./workspaceForm').then((module) => ({ default: module.ProcessWorkspaceForm })),
);

type TabKeysType =
  ProcessDataSetObjectKeys | 'validation' | 'complianceDeclarations' | 'lciaResults';
type FormProcessWithId = FormProcess & { id?: string };

type Props = {
  disableWorkspace?: boolean;
  lang: string;
  actionRef?: React.RefObject<ActionType | undefined>;
  actionType?: 'create' | 'copy' | 'createVersion';
  id?: string;
  version?: string;
  importData?: ProcessImportData | null;
  onClose?: () => void;
  newVersion?: string;
};

// When type is 'copy' or 'createVersion', id and version are required parameters
type CreateProps =
  | (Omit<Props, 'type'> & { actionType?: 'create' })
  | (Omit<Props, 'type' | 'id' | 'version'> & {
      actionType: 'copy';
      id: string;
      version: string;
    })
  | (Omit<Props, 'type' | 'id' | 'version'> & {
      actionType: 'createVersion';
      id: string;
      version: string;
    });

const workspaceSections: TabKeysType[] = [
  'processInformation',
  'modellingAndValidation',
  'administrativeInformation',
  'exchanges',
  'validation',
  'complianceDeclarations',
  'lciaResults',
];

const ProcessCreator: FC<Props & { workspace?: EntityRendererProps }> = ({
  workspace,
  disableWorkspace = false,
  lang,
  actionRef,
  actionType = 'create',
  newVersion,
  id,
  version,
  importData,
  onClose = () => {},
}) => {
  const { mounted: workspaceMounted } = useWorkspaceHost();
  const embeddedInWorkspace = Boolean(workspace);
  const workspaceTabKey = workspace?.tab.key;
  const baselineRef = useRef('');
  const editedRef = useRef(false);
  const { message } = App.useApp();
  const [drawerVisible, setDrawerVisible] = useState(embeddedInWorkspace);
  const formRefCreate = useRef<ProFormInstance | undefined>(undefined);
  const [activeTabKey, setActiveTabKey] = useState<TabKeysType>('processInformation');
  const [fromData, setFromData] = useState<FormProcessWithId>();
  const [initData, setInitData] = useState<FormProcessWithId>();
  const [exchangeDataSource, setExchangeDataSource] = useState<ProcessExchangeData[]>([]);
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
  const [spinning, setSpinning] = useState<boolean>(false);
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
    formRef: formRefCreate,
    intl,
    message,
    open: drawerVisible,
  });

  const importedId = getImportedId(importData?.[0]);

  const handletFromData = async () => {
    editedRef.current = true;
    const fieldsValue = formRefCreate.current?.getFieldsValue(true);
    // if (fromData)
    if (activeTabKey === 'validation') {
      await setFromData({
        ...fromData,
        modellingAndValidation: {
          ...fromData?.modellingAndValidation,
          validation: { ...fieldsValue?.modellingAndValidation?.validation },
        },
      } as FormProcessWithId);
    } else if (activeTabKey === 'complianceDeclarations') {
      await setFromData({
        ...fromData,
        modellingAndValidation: {
          ...fromData?.modellingAndValidation,
          complianceDeclarations: {
            ...fieldsValue?.modellingAndValidation?.complianceDeclarations,
          },
        },
      } as FormProcessWithId);
    } else {
      await setFromData({
        ...fromData,
        [activeTabKey]: fieldsValue?.[activeTabKey] ?? {},
      } as FormProcessWithId);
    }
  };

  const reloadFromFirstPage = useCallback(async () => {
    await actionRef?.current?.reload(true);
  }, [actionRef]);

  const handletExchangeDataCreate = (data: ProcessExchangeData) => {
    editedRef.current = true;
    // if (fromData)
    setExchangeDataSource([
      ...exchangeDataSource,
      { ...data, '@dataSetInternalID': nextExchangeId(exchangeDataSource) },
    ]);
  };

  const handletExchangeData = (data: ProcessExchangeData[]) => {
    editedRef.current = true;
    if (fromData) setExchangeDataSource([...data]);
  };

  const onTabChange = (key: TabKeysType) => {
    setActiveTabKey(key);
    if (workspaceTabKey) workspaceActions.setActiveSection(workspaceTabKey, key);
  };

  const getFormDetail = () => {
    if (!id || !version) return;
    setSpinning(true);
    getProcessDetail(id, version).then(async (result: ProcessDetailResponse) => {
      const dataSet = genProcessFromData(result.data?.json?.processDataSet ?? {});
      if (actionType === 'createVersion' && newVersion) {
        dataSet.administrativeInformation.publicationAndOwnership['common:dataSetVersion'] =
          newVersion;
      }
      setInitData({ ...dataSet, id: id });
      setFromData({ ...dataSet, id: id });
      setExchangeDataSource(dataSet?.exchanges?.exchange ?? []);
      formRefCreate.current?.resetFields();
      formRefCreate.current?.setFieldsValue({
        ...dataSet,
        id: id,
      });
      setSpinning(false);
    });
  };
  const openCreate = () => {
    if (!embeddedInWorkspace && workspaceMounted && !disableWorkspace) {
      workspaceActions.openCreateDraft({
        type: 'process',
        lang,
        actionType,
        title: intl.formatMessage({
          id:
            actionType === 'copy'
              ? 'pages.process.drawer.title.copy'
              : actionType === 'createVersion'
                ? 'pages.button.createVersion'
                : 'pages.process.drawer.title.create',
          defaultMessage:
            actionType === 'copy'
              ? 'Copy'
              : actionType === 'createVersion'
                ? 'Create Version'
                : 'Create Process',
        }),
        sourceId: id,
        sourceVersion: version,
        newVersion,
        importData,
        onCreated: reloadFromFirstPage,
      });
      return;
    }
    setDrawerVisible(true);
  };
  const consumedImportRef = useRef<typeof importData>(undefined);
  useEffect(() => {
    if (!importData?.length || embeddedInWorkspace || consumedImportRef.current === importData)
      return;
    consumedImportRef.current = importData;
    openCreate();
    if (workspaceMounted && !disableWorkspace) onClose();
  }, [importData, embeddedInWorkspace, workspaceMounted, disableWorkspace]);
  useEffect(() => {
    if (!drawerVisible) {
      baselineRef.current = '';
      editedRef.current = false;
      onClose();
      formRefCreate.current?.resetFields();
      setInitData(undefined);
      setFromData(undefined);
      setExchangeDataSource([]);
      return;
    }
    if (importData && importData.length > 0) {
      const formData = genProcessFromData(importData[0].processDataSet);
      setInitData(formData);
      setFromData(formData);
      setExchangeDataSource(formData?.exchanges?.exchange ?? []);
      formRefCreate.current?.setFieldsValue(formData);
      return;
    }

    if (actionType === 'copy' || actionType === 'createVersion') {
      getFormDetail();
      return;
    }

    const currentDateTime = formatDateTime(new Date());
    const newData = {
      administrativeInformation: {
        dataEntryBy: {
          'common:timeStamp': currentDateTime,
        },
        publicationAndOwnership: {
          'common:dataSetVersion': '01.01.000',
          'common:permanentDataSetURI': intl.formatMessage({
            id: 'pages.process.view.administrativeInformation.permanentDataSetURI.default',
            defaultMessage: 'Automatically generated',
          }),
        },
      },
      modellingAndValidation: {
        complianceDeclarations: {
          // compliance: [
          //   {
          //     'common:approvalOfOverallCompliance': 'Fully compliant',
          //     'common:nomenclatureCompliance': 'Fully compliant',
          //     'common:methodologicalCompliance': 'Fully compliant',
          //     'common:reviewCompliance': 'Fully compliant',
          //     'common:documentationCompliance': 'Fully compliant',
          //     'common:qualityCompliance': 'Fully compliant',
          //   },
          // ],
        },
        // validation: {
        //   review: [
        //     {
        //       'common:scope': [{}],
        //     },
        //   ],
        // },
      },
    };
    const newId = v4();
    setInitData({ ...newData, id: newId } as FormProcessWithId);
    // formRefCreate.current?.resetFields();
    const currentData = formRefCreate.current?.getFieldsValue(true);
    formRefCreate.current?.setFieldsValue({ ...currentData, ...newData });
    setFromData({ ...newData, id: newId } as FormProcessWithId);
    setExchangeDataSource([]);
  }, [drawerVisible]);

  useEffect(() => {
    setFromData({ ...fromData, exchanges: { exchange: exchangeDataSource } } as FormProcessWithId);
  }, [exchangeDataSource]);

  const saveDraft = async (): Promise<boolean> => {
    setSpinning(true);
    try {
      const paramsId = actionType === 'createVersion' ? (id ?? '') : (importedId ?? v4());
      const problems = await verifyAllocationProductProblems(exchangeDataSource);
      setAllocationProblems(problems);
      const retainDraft =
        problems.length > 0 &&
        !problems.some((problem) => problem.code === 'unverified') &&
        canRetainAllocationDraft(
          initData?.exchanges?.exchange as ProcessExchangeData[] | undefined,
          exchangeDataSource,
        );
      if (problems.length && !retainDraft) {
        message.error(allocationProblemText(problems, exchangeDataSource, lang, intl));
        return false;
      }

      const processPayload = {
        ...fromData,
        ...formRefCreate.current?.getFieldsValue(true),
        exchanges: { exchange: exchangeDataSource },
      };
      const result =
        actionType === 'createVersion'
          ? retainDraft
            ? await createProcessVersion(id ?? '', version ?? '', processPayload, undefined, {
                allocationDraft: true,
              })
            : await createProcessVersion(id ?? '', version ?? '', processPayload)
          : retainDraft
            ? await createProcess(paramsId, processPayload, undefined, {
                allocationDraft: true,
              })
            : await createProcess(paramsId, processPayload);
      if (result.data) {
        if (retainDraft)
          message.warning(
            intl.formatMessage({
              id: 'pages.process.allocation.draftRetained',
              defaultMessage:
                'Saved as a draft with existing allocation issues. Repair these before validation, review or calculation.',
            }),
          );
        message.success(
          intl.formatMessage({
            id: 'pages.button.create.success',
            defaultMessage: 'Created successfully!',
          }),
        );
        if (embeddedInWorkspace && workspaceTabKey) {
          const createdVersion =
            newVersion ??
            formRefCreate.current?.getFieldValue([
              'administrativeInformation',
              'publicationAndOwnership',
              'common:dataSetVersion',
            ]) ??
            version ??
            '';
          invalidateEntityCache('process', paramsId, createdVersion);
          try {
            await workspaceActions.getCreateCallbacks(workspaceTabKey)?.onCreated?.();
          } catch (error) {
            message.error(resolveActionErrorMessage(error, intl));
          } finally {
            workspaceActions.closeTab(workspaceTabKey);
          }
          return true;
        }
        formRefCreate.current?.resetFields();
        setDrawerVisible(false);
        await reloadFromFirstPage();
      } else {
        message.error(
          isSupabaseDuplicateKeyError(result.error)
            ? intl.formatMessage({
                id: 'pages.button.create.error.duplicateId',
                defaultMessage: 'Data with the same ID and version already exists.',
              })
            : resolveActionErrorMessage(result.error, intl),
        );
      }
      return embeddedInWorkspace ? Boolean(result.data) : true;
    } catch (err) {
      message.error(resolveActionErrorMessage(err, intl));
      return false;
    } finally {
      setSpinning(false);
    }
  };

  const controllerRef = useRef<DraftController | null>(null);
  controllerRef.current = {
    save: async () => {
      if (spinning || !initData || !formRefCreate.current) return false;
      try {
        await formRefCreate.current.validateFields();
      } catch (error) {
        onFinishFailed(error as any);
        return false;
      }
      return saveDraft();
    },

    getExchanges: () => exchangeDataSource,
    getExchange: (internalId) =>
      exchangeDataSource.find((row) => String(row['@dataSetInternalID']) === internalId),
    replaceExchanges: (rows) => {
      if (!spinning && initData) {
        editedRef.current = true;
        setExchangeDataSource(rows);
      }
    },
    updateExchange: (internalId, patch) => {
      if (spinning || !initData) return;
      editedRef.current = true;
      setExchangeDataSource((rows) =>
        rows.map((row) => {
          if (String(row['@dataSetInternalID']) === internalId)
            return { ...row, ...patch, '@dataSetInternalID': row['@dataSetInternalID'] };
          return patch.quantitativeReference === true
            ? { ...row, quantitativeReference: false }
            : row;
        }),
      );
    },
    getProcessContext: () => ({ lang, disabled: spinning || !initData }),
  };
  useEffect(() => {
    if (!workspaceTabKey) return;
    const controller = Object.fromEntries(
      Object.keys(controllerRef.current!).map((method) => [
        method,
        (...args: any[]) => {
          const handler = controllerRef.current?.[method as keyof DraftController] as
            ((...values: any[]) => any) | undefined;
          return handler?.(...args);
        },
      ]),
    ) as DraftController;
    return workspaceActions.registerController(workspaceTabKey, controller);
  }, [workspaceTabKey]);

  const requestedSection = workspace?.tab.activeSection;
  useEffect(() => {
    if (requestedSection && workspaceSections.includes(requestedSection as TabKeysType)) {
      setActiveTabKey(requestedSection as TabKeysType);
    } else if (workspaceTabKey) workspaceActions.setActiveSection(workspaceTabKey, activeTabKey);
  }, [requestedSection, workspaceTabKey]);
  const draftSnapshot = serializeDraftSnapshot({
    ...fromData,
    ...formRefCreate.current?.getFieldsValue(true),
    exchanges: { exchange: exchangeDataSource },
  });
  useEffect(() => {
    if (initData && !editedRef.current) baselineRef.current = draftSnapshot;
  }, [initData, draftSnapshot]);
  const metadataJson = JSON.stringify({
    dirty: Boolean(initData && editedRef.current && baselineRef.current !== draftSnapshot),
    draftSignature: draftSnapshot,
    sections: workspaceSections.map((key) => ({
      key,
      label: formatDatasetTabLabel(intl, 'process data set', key),
      advanced: ['lciaResults', 'validation', 'complianceDeclarations'].includes(key),
    })),
  });
  useEffect(() => {
    if (workspaceTabKey) workspaceActions.updateTabMeta(workspaceTabKey, JSON.parse(metadataJson));
  }, [workspaceTabKey, metadataJson]);
  const closeCreator = () => {
    if (workspaceTabKey) workspaceActions.closeTab(workspaceTabKey);
    else setDrawerVisible(false);
  };

  const creatorActions = (
    <Space size={'middle'} className={embeddedInWorkspace ? undefined : styles.footer_right}>
      <Button disabled={spinning} onClick={closeCreator}>
        {' '}
        <FormattedMessage id='pages.button.cancel' defaultMessage='Cancel' />
      </Button>
      <Button
        disabled={spinning}
        onClick={
          embeddedInWorkspace
            ? () => void workspaceActions.saveTab(workspaceTabKey!)
            : () => formRefCreate.current?.submit()
        }
        type='primary'
      >
        <FormattedMessage id='pages.button.save' defaultMessage='Save' />
      </Button>
    </Space>
  );
  const creatorContent = (
    <Spin spinning={spinning}>
      <ProForm
        formRef={formRefCreate}
        initialValues={embeddedInWorkspace ? undefined : initData}
        onValuesChange={async () => {
          editedRef.current = true;
          const allValues = formRefCreate.current!.getFieldsValue(true);
          if (activeTabKey === 'validation') {
            await setFromData({
              ...fromData,
              modellingAndValidation: {
                ...fromData?.modellingAndValidation,
                validation: { ...allValues?.modellingAndValidation?.validation },
              },
            } as FormProcessWithId);
          } else if (activeTabKey === 'complianceDeclarations') {
            await setFromData({
              ...fromData,
              modellingAndValidation: {
                ...fromData?.modellingAndValidation,
                complianceDeclarations: {
                  ...allValues?.modellingAndValidation?.complianceDeclarations,
                },
              },
            } as FormProcessWithId);
          } else {
            await setFromData({
              ...fromData,
              [activeTabKey]: allValues[activeTabKey] ?? {},
            } as FormProcessWithId);
          }
        }}
        submitter={{
          render: () => {
            return [];
          },
        }}
        onFinishFailed={onFinishFailed}
        onFinish={saveDraft}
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
              formType={actionType}
              lang={lang}
              activeTabKey={activeTabKey}
              formRef={formRefCreate}
              onData={handletFromData}
              onExchangeData={handletExchangeData}
              onExchangeDataCreate={handletExchangeDataCreate}
              onTabChange={(key) => onTabChange(key as TabKeysType)}
              exchangeDataSource={exchangeDataSource}
              lciaResults={jsonToList(fromData?.LCIAResults?.LCIAResult) as LCIAResultTable[]}
              lciaCalculationEvidence={fromData?.LCIAResults?.['common:other']}
            />
          </Suspense>
        ) : (
          <ProcessForm
            formType={actionType}
            lang={lang}
            activeTabKey={activeTabKey}
            formRef={formRefCreate}
            onData={handletFromData}
            onExchangeData={handletExchangeData}
            onExchangeDataCreate={handletExchangeDataCreate}
            onTabChange={(key) => onTabChange(key as TabKeysType)}
            exchangeDataSource={exchangeDataSource}
            lciaResults={jsonToList(fromData?.LCIAResults?.LCIAResult) as LCIAResultTable[]}
            lciaCalculationEvidence={fromData?.LCIAResults?.['common:other']}
          />
        )}
      </ProForm>
    </Spin>
  );

  return (
    <>
      {!embeddedInWorkspace &&
        (actionType === 'copy' ? (
          <Tooltip title={<FormattedMessage id='pages.button.copy' defaultMessage='Copy' />}>
            <Button
              shape='circle'
              icon={<CopyOutlined />}
              size='small'
              onClick={() => {
                openCreate();
              }}
            ></Button>
          </Tooltip>
        ) : (
          <ToolBarButton
            icon={<PlusOutlined />}
            tooltip={
              actionType === 'createVersion' ? (
                <FormattedMessage id='pages.button.createVersion' defaultMessage='Create Version' />
              ) : (
                <FormattedMessage id='pages.button.create' defaultMessage='Create' />
              )
            }
            onClick={() => {
              openCreate();
            }}
          />
        ))}
      {embeddedInWorkspace ? (
        <>
          {creatorContent}
          {workspace?.surface === 'peek' && (
            <WorkspaceActionBar
              wide={activeTabKey === 'exchanges' || activeTabKey === 'lciaResults'}
            >
              {creatorActions}
            </WorkspaceActionBar>
          )}
        </>
      ) : (
        <Drawer
          destroyOnHidden
          getContainer={() => document.body}
          title={
            actionType === 'copy' ? (
              <FormattedMessage
                id='pages.process.drawer.title.copy'
                defaultMessage='Copy process'
              />
            ) : actionType === 'createVersion' ? (
              <FormattedMessage
                id='pages.process.drawer.title.createVersion'
                defaultMessage='Create Version'
              />
            ) : (
              <FormattedMessage
                id='pages.process.drawer.title.create'
                defaultMessage='Create process'
              />
            )
          }
          size='90%'
          closable={false}
          extra={
            <Button
              icon={<CloseOutlined />}
              style={{ border: 0 }}
              onClick={() => setDrawerVisible(false)}
            />
          }
          mask={{ closable: false }}
          open={drawerVisible}
          onClose={() => setDrawerVisible(false)}
          footer={creatorActions}
        >
          {creatorContent}
        </Drawer>
      )}
    </>
  );
};

const ProcessCreate: FC<CreateProps> = (props) => <ProcessCreator {...props} />;
export function ProcessCreateWorkspace({ tab, surface }: EntityRendererProps) {
  const config = tab.createConfig;
  return (
    <ProcessCreator
      lang={tab.lang}
      actionType={config?.actionType ?? 'create'}
      id={config?.sourceId}
      version={config?.sourceVersion}
      newVersion={config?.newVersion}
      importData={config?.importData as ProcessImportData | undefined}
      workspace={{ tab, surface }}
    />
  );
}

export default ProcessCreate;
