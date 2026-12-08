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
import { createFlows, createFlowsVersion, getFlowDetail } from '@/services/flows/api';
import { genFlowFromData } from '@/services/flows/util';
import {
  formatDateTime,
  getImportedId,
  isSupabaseDuplicateKeyError,
} from '@/services/general/util';
// import { getSourceDetail } from '@/services/sources/api';
// import { genSourceFromData } from '@/services/sources/util';
import ToolBarButton from '@/components/ToolBarButton';
import {
  FlowDataSetObjectKeys,
  FlowDetailResponse,
  FlowImportData,
  FlowPropertyData,
  FormFlow,
  FormFlowWithId,
} from '@/services/flows/data';
import styles from '@/style/custom.less';
import { CloseOutlined, CopyOutlined, PlusOutlined } from '@ant-design/icons';
import { ActionType, ProForm, ProFormInstance } from '@ant-design/pro-components';
import { Button, Drawer, Space, Spin, Tooltip, App } from 'antd';
import type { FC } from 'react';
import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { FormattedMessage, useIntl } from 'umi';
import { v4 } from 'uuid';
import { FlowForm } from './form';

const FlowWorkspaceForm = lazy(() =>
  import('./workspaceForm').then((module) => ({ default: module.FlowWorkspaceForm })),
);

type Props = {
  disableWorkspace?: boolean;
  lang: string;
  actionRef?: React.RefObject<ActionType | undefined>;
  actionType?: 'create' | 'copy' | 'createVersion';
  id?: string;
  version?: string;
  importData?: FlowImportData | null;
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

const workspaceSections: FlowDataSetObjectKeys[] = [
  'flowInformation',
  'modellingAndValidation',
  'administrativeInformation',
  'flowProperties',
];

const FlowsCreator: FC<Props & { workspace?: EntityRendererProps }> = ({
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
  const [activeTabKey, setActiveTabKey] = useState<FlowDataSetObjectKeys>('flowInformation');
  const [initData, setInitData] = useState<FormFlowWithId>();
  const [fromData, setFromData] = useState<FormFlowWithId>();
  const [propertyDataSource, setPropertyDataSource] = useState<FlowPropertyData[]>([]);
  const [spinning, setSpinning] = useState<boolean>(false);
  const [flowType, setFlowType] = useState<string | undefined>(undefined);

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
    formRef: formRefCreate,
    intl,
    message,
    open: drawerVisible,
  });

  const importedId = getImportedId(importData?.[0]);

  const reloadFromFirstPage = useCallback(async () => {
    await actionRef?.current?.reload(true);
  }, [actionRef]);

  const onTabChange = (key: FlowDataSetObjectKeys) => {
    setActiveTabKey(key);
    if (workspaceTabKey) workspaceActions.setActiveSection(workspaceTabKey, key);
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
    editedRef.current = true;
    if (fromData)
      setFromData({
        ...fromData,
        [activeTabKey]: formRefCreate.current?.getFieldsValue(true)?.[activeTabKey] ?? {},
      });
  };

  const handletPropertyData = (data: FlowPropertyData[]) => {
    editedRef.current = true;
    if (fromData) setPropertyDataSource([...data]);
  };

  const handletPropertyDataCreate = (data: FlowPropertyData) => {
    editedRef.current = true;
    if (fromData)
      setPropertyDataSource([
        ...propertyDataSource,
        { ...data, '@dataSetInternalID': propertyDataSource.length.toString() },
      ]);
  };

  useEffect(() => {
    setFromData({
      ...fromData,
      flowProperties: {
        flowProperty: [...propertyDataSource],
      },
    } as FormFlowWithId);
  }, [propertyDataSource]);

  const getFormDetail = () => {
    if (!id || !version) return;
    setSpinning(true);
    getFlowDetail(id, version).then(async (result: FlowDetailResponse) => {
      const dataset = await genFlowFromData(result.data?.json?.flowDataSet ?? {});
      if (actionType === 'createVersion' && newVersion) {
        dataset.administrativeInformation = dataset.administrativeInformation ?? {};
        dataset.administrativeInformation.publicationAndOwnership =
          dataset.administrativeInformation.publicationAndOwnership ?? {};
        dataset.administrativeInformation.publicationAndOwnership['common:dataSetVersion'] =
          newVersion;
      }
      setInitData({ ...dataset, id: id });
      setPropertyDataSource(toFlowPropertyList(dataset?.flowProperties?.flowProperty));
      setFromData({ ...dataset, id: id });
      setFlowType(dataset?.modellingAndValidation?.LCIMethod?.typeOfDataSet);
      formRefCreate.current?.resetFields();
      formRefCreate.current?.setFieldsValue({
        ...dataset,
        id: id,
      });
      setSpinning(false);
    });
  };

  const openCreate = () => {
    if (!embeddedInWorkspace && workspaceMounted && !disableWorkspace) {
      workspaceActions.openCreateDraft({
        type: 'flow',
        lang,
        actionType,
        title: intl.formatMessage({
          id:
            actionType === 'copy'
              ? 'pages.flow.drawer.title.copy'
              : actionType === 'createVersion'
                ? 'pages.button.createVersion'
                : 'pages.flow.drawer.title.create',
          defaultMessage:
            actionType === 'copy'
              ? 'Copy'
              : actionType === 'createVersion'
                ? 'Create Version'
                : 'Create Flow',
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
      setInitData(undefined);
      setPropertyDataSource([]);
      setFromData(undefined);
      setFlowType(undefined);
      formRefCreate.current?.resetFields();
      return;
    }
    if (importData && importData.length > 0) {
      const formData = genFlowFromData(importData[0].flowDataSet);
      setInitData(formData);
      setPropertyDataSource(toFlowPropertyList(formData?.flowProperties?.flowProperty));
      setFromData(formData);
      setFlowType(formData?.modellingAndValidation?.LCIMethod?.typeOfDataSet);
      formRefCreate.current?.setFieldsValue(formData);
      return;
    }
    if (actionType === 'copy' || actionType === 'createVersion') {
      getFormDetail();
      return;
    }

    // const referenceToComplianceSystemId = '9ba3ac1e-6797-4cc0-afd5-1b8f7bf28c6a';
    // const referenceToDataSetFormatId = 'a97a0155-0234-4b87-b4ce-a45da52f2a40';

    // getSourceDetail(referenceToComplianceSystemId, '').then(async (result1) => {
    //   const referenceToComplianceSystemData = genSourceFromData(
    //     result1.data?.json?.sourceDataSet ?? {},
    //   );
    //   const referenceToComplianceSystem = {
    //     '@refObjectId': referenceToComplianceSystemId,
    //     '@type': 'source data set',
    //     '@uri': `../sources/${referenceToComplianceSystemId}.xml`,
    //     '@version': result1.data?.version,
    //     'common:shortDescription':
    //       referenceToComplianceSystemData?.sourceInformation?.dataSetInformation?.[
    //         'common:shortName'
    //       ] ?? [],
    //   };

    // getSourceDetail(referenceToDataSetFormatId, '').then(async (result2) => {
    // const referenceToDataSetFormatData = genSourceFromData(
    //   result2.data?.json?.sourceDataSet ?? {},
    // );
    // const referenceToDataSetFormat = {
    //   '@refObjectId': referenceToDataSetFormatId,
    //   '@type': 'source data set',
    //   '@uri': `../sources/${referenceToDataSetFormatId}.xml`,
    //   '@version': result2.data?.version,
    //   'common:shortDescription':
    //     referenceToDataSetFormatData?.sourceInformation?.dataSetInformation?.[
    //       'common:shortName'
    //     ] ?? [],
    // };

    const currentDateTime = formatDateTime(new Date());
    const newData = {
      modellingAndValidation: {
        complianceDeclarations: {
          compliance: {
            // 'common:referenceToComplianceSystem': referenceToComplianceSystem,
            'common:approvalOfOverallCompliance': 'Fully compliant',
          },
        },
      },
      administrativeInformation: {
        dataEntryBy: {
          'common:timeStamp': currentDateTime,
          // 'common:referenceToDataSetFormat': referenceToDataSetFormat,
        },
        publicationAndOwnership: {
          'common:dataSetVersion': '01.01.000',
          'common:permanentDataSetURI': intl.formatMessage({
            id: 'pages.flow.view.administrativeInformation.permanentDataSetURI.default',
            defaultMessage: 'Automatically generated',
          }),
        },
      },
    };

    setInitData(newData as FormFlow);

    setPropertyDataSource([]);
    // formRefCreate.current?.resetFields();
    const currentData = formRefCreate.current?.getFieldsValue(true);
    formRefCreate.current?.setFieldsValue({ ...currentData, ...newData });
    setFromData(newData as FormFlow);
    // });
    // });
  }, [drawerVisible]);

  const saveDraft = async (): Promise<boolean> => {
    setSpinning(true);
    try {
      const paramsId = actionType === 'createVersion' ? id! : (importedId ?? v4());
      const fieldsValue = formRefCreate.current?.getFieldsValue(true);
      const flowProperties = fromData?.flowProperties;
      // if (
      //   !flowProperties ||
      //   !flowProperties?.flowProperty ||
      //   flowProperties?.flowProperty?.length === 0
      // ) {
      //   message.error(
      //     intl.formatMessage({
      //       id: 'pages.flow.validator.flowProperties.required',
      //       defaultMessage: 'Please select flow properties',
      //     }),
      //   );
      //   return true;
      // } else if (
      //   flowProperties.flowProperty.filter((item) => item?.quantitativeReference)
      //     .length !== 1
      // ) {
      //   message.error(
      //     intl.formatMessage({
      //       id: 'pages.flow.validator.flowProperties.quantitativeReference.required',
      //       defaultMessage:
      //         'Flow property needs to have exactly one quantitative reference open',
      //     }),
      //   );
      //   return false;
      // }
      const flowPayload = {
        ...fieldsValue,
        flowProperties,
      };
      const result =
        actionType === 'createVersion'
          ? await createFlowsVersion(id ?? '', version ?? '', flowPayload)
          : await createFlows(paramsId, flowPayload);
      if (result.data) {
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
          invalidateEntityCache('flow', paramsId, createdVersion);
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
        setActiveTabKey('flowInformation');
        setFromData(undefined);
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

    getFlowProperties: () => propertyDataSource,
    getFlowProperty: (internalId) =>
      propertyDataSource.find((row) => String(row['@dataSetInternalID']) === internalId),
    addFlowProperty: (data) => {
      if (spinning || !initData) return;
      editedRef.current = true;
      setPropertyDataSource((rows) => {
        const nextId = String(
          Math.max(
            -1,
            ...rows.map((row) => Number(row['@dataSetInternalID'])).filter(Number.isFinite),
          ) + 1,
        );
        return [...rows, { ...data, '@dataSetInternalID': nextId }];
      });
    },
    updateFlowProperty: (internalId, patch) => {
      if (spinning || !initData) return;
      editedRef.current = true;
      setPropertyDataSource((rows) =>
        rows.map((row) =>
          String(row['@dataSetInternalID']) === internalId
            ? { ...row, ...patch, '@dataSetInternalID': row['@dataSetInternalID'] }
            : row,
        ),
      );
    },
    getFlowContext: () => ({ lang, disabled: spinning || !initData }),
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
    if (requestedSection && workspaceSections.includes(requestedSection as FlowDataSetObjectKeys)) {
      setActiveTabKey(requestedSection as FlowDataSetObjectKeys);
    } else if (workspaceTabKey) workspaceActions.setActiveSection(workspaceTabKey, activeTabKey);
  }, [requestedSection, workspaceTabKey]);
  const draftSnapshot = serializeDraftSnapshot({
    ...fromData,
    ...formRefCreate.current?.getFieldsValue(true),
    flowProperties: { flowProperty: propertyDataSource },
  });
  useEffect(() => {
    if (initData && !editedRef.current) baselineRef.current = draftSnapshot;
  }, [initData, draftSnapshot]);
  const metadataJson = JSON.stringify({
    dirty: Boolean(initData && editedRef.current && baselineRef.current !== draftSnapshot),
    draftSignature: draftSnapshot,
    sections: workspaceSections.map((key) => ({
      key,
      label: formatDatasetTabLabel(intl, 'flow data set', key),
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
        submitter={{
          render: () => {
            return [];
          },
        }}
        onValuesChange={() => {
          editedRef.current = true;
          const allValues = formRefCreate.current!.getFieldsValue(true);
          setFromData({
            ...fromData,
            [activeTabKey]: allValues[activeTabKey] ?? {},
          } as FormFlow);
        }}
        onFinishFailed={onFinishFailed}
        onFinish={saveDraft}
      >
        {embeddedInWorkspace ? (
          <Suspense fallback={<Spin />}>
            <FlowWorkspaceForm
              embeddedInWorkspace={embeddedInWorkspace}
              workspaceTabKey={workspaceTabKey}
              lang={lang}
              activeTabKey={activeTabKey}
              drawerVisible={drawerVisible}
              formRef={formRefCreate}
              onData={handletFromData}
              flowType={flowType}
              onTabChange={onTabChange}
              propertyDataSource={propertyDataSource}
              onPropertyData={handletPropertyData}
              onPropertyDataCreate={handletPropertyDataCreate}
              formType={actionType}
            />
          </Suspense>
        ) : (
          <FlowForm
            lang={lang}
            activeTabKey={activeTabKey}
            drawerVisible={drawerVisible}
            formRef={formRefCreate}
            onData={handletFromData}
            flowType={flowType}
            onTabChange={onTabChange}
            propertyDataSource={propertyDataSource}
            onPropertyData={handletPropertyData}
            onPropertyDataCreate={handletPropertyDataCreate}
            formType={actionType}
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
            <WorkspaceActionBar wide={activeTabKey === 'flowProperties'}>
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
              <FormattedMessage id='pages.flow.drawer.title.copy' defaultMessage='Copy Flow' />
            ) : actionType === 'createVersion' ? (
              <FormattedMessage
                id='pages.flow.drawer.title.createVersion'
                defaultMessage='Create Version'
              />
            ) : (
              <FormattedMessage id='pages.flow.drawer.title.create' defaultMessage='Create Flow' />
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

const FlowsCreate: FC<CreateProps> = (props) => <FlowsCreator {...props} />;
export function FlowsCreateWorkspace({ tab, surface }: EntityRendererProps) {
  const config = tab.createConfig;
  return (
    <FlowsCreator
      lang={tab.lang}
      actionType={config?.actionType ?? 'create'}
      id={config?.sourceId}
      version={config?.sourceVersion}
      newVersion={config?.newVersion}
      importData={config?.importData as FlowImportData | undefined}
      workspace={{ tab, surface }}
    />
  );
}

export default FlowsCreate;
