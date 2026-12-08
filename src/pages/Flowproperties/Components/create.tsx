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
  createFlowproperties,
  createFlowpropertiesVersion,
  getFlowpropertyDetail,
} from '@/services/flowproperties/api';
import { genFlowpropertyFromData } from '@/services/flowproperties/util';
// import { langOptions } from '@/services/general/data';
import styles from '@/style/custom.less';
import { CloseOutlined, CopyOutlined, PlusOutlined } from '@ant-design/icons';
import { ActionType } from '@ant-design/pro-components';
import {
  Button,
  // DatePicker,
  Drawer,
  // Select,
  Space,
  Spin,
  Tooltip,
  App,
} from 'antd';
import type { FC } from 'react';
import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { FormattedMessage, useIntl } from 'umi';
// import UnitgroupsFrom from '@/pages/Unitgroups/Components/Unit/edit';
import ToolBarButton from '@/components/ToolBarButton';
import type {
  FlowpropertyDetailResponse,
  FlowpropertyImportData,
} from '@/services/flowproperties/data';
import { FlowPropertyDataSetObjectKeys, FormFlowProperty } from '@/services/flowproperties/data';
import { initVersion } from '@/services/general/data';
import {
  formatDateTime,
  getImportedId,
  isSupabaseDuplicateKeyError,
} from '@/services/general/util';
import type { SupabaseMutationResult } from '@/services/supabase/data';
import { ProForm, ProFormInstance } from '@ant-design/pro-components';
import { v4 } from 'uuid';
import { FlowpropertyForm } from './form';

const FlowpropertyWorkspaceForm = lazy(() =>
  import('./workspaceForm').then((module) => ({ default: module.FlowpropertyWorkspaceForm })),
);

type Props = {
  actionRef?: React.RefObject<ActionType | undefined>;
  disableWorkspace?: boolean;
  lang: string;
  actionType?: 'create' | 'copy' | 'createVersion';
  id?: string;
  version?: string;
  importData?: FlowpropertyImportData | null;
  onClose?: () => void;
  disabled?: boolean;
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
const workspaceSections: FlowPropertyDataSetObjectKeys[] = [
  'flowPropertiesInformation',
  'modellingAndValidation',
  'administrativeInformation',
];

const FlowpropertiesCreator: FC<Props & { workspace?: EntityRendererProps }> = ({
  workspace,
  disableWorkspace = false,
  actionRef,
  lang,
  actionType = 'create',
  newVersion,
  id,
  version,
  importData,
  onClose = () => {},
  disabled = false,
}) => {
  const { mounted: workspaceMounted } = useWorkspaceHost();
  const embeddedInWorkspace = Boolean(workspace);
  const workspaceTabKey = workspace?.tab.key;
  const baselineRef = useRef('');
  const editedRef = useRef(false);
  const { message } = App.useApp();
  const [drawerVisible, setDrawerVisible] = useState(embeddedInWorkspace);
  const formRefCreate = useRef<ProFormInstance | undefined>(undefined);
  const [activeTabKey, setActiveTabKey] = useState<FlowPropertyDataSetObjectKeys>(
    'flowPropertiesInformation',
  );
  const [initData, setInitData] = useState<FormFlowProperty & { id?: string }>();
  const [fromData, setFromData] = useState<FormFlowProperty & { id?: string }>();
  const [spinning, setSpinning] = useState<boolean>(false);
  const intl = useIntl();
  const onFinishFailed = useFormValidationFeedback({
    datasetType: 'flow property data set',
    validTabs: ['flowPropertiesInformation', 'modellingAndValidation', 'administrativeInformation'],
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

  const handletFromData = () => {
    editedRef.current = true;
    if (fromData)
      setFromData({
        ...fromData,
        [activeTabKey]: formRefCreate.current?.getFieldsValue(true)?.[activeTabKey] ?? {},
      });
  };

  const onTabChange = (key: FlowPropertyDataSetObjectKeys) => {
    setActiveTabKey(key);
    if (workspaceTabKey) workspaceActions.setActiveSection(workspaceTabKey, key);
  };

  const getFormDetail = () => {
    setSpinning(true);
    formRefCreate.current?.resetFields();
    getFlowpropertyDetail(id!, version!).then((result: FlowpropertyDetailResponse) => {
      const dataset = genFlowpropertyFromData(result.data?.json?.flowPropertyDataSet ?? {});
      if (actionType === 'createVersion' && newVersion) {
        dataset.administrativeInformation.publicationAndOwnership['common:dataSetVersion'] =
          newVersion;
      }
      setInitData({
        ...dataset,
        id: id,
      });
      formRefCreate.current?.setFieldsValue({
        ...dataset,
        id: id,
      });
      setFromData({
        ...dataset,
        id: id,
      });

      setSpinning(false);
    });
  };

  const openCreate = () => {
    if (!embeddedInWorkspace && workspaceMounted && !disableWorkspace) {
      workspaceActions.openCreateDraft({
        type: 'flowproperty',
        lang,
        actionType,
        title: intl.formatMessage({
          id:
            actionType === 'copy'
              ? 'pages.flowproperty.drawer.title.copy'
              : actionType === 'createVersion'
                ? 'pages.button.createVersion'
                : 'pages.flowproperty.drawer.title.create',
          defaultMessage:
            actionType === 'copy'
              ? 'Copy'
              : actionType === 'createVersion'
                ? 'Create Version'
                : 'Create Flow Property',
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
    if (drawerVisible === false) {
      baselineRef.current = '';
      editedRef.current = false;
      onClose();
      formRefCreate.current?.resetFields();
      setInitData(undefined);
      setFromData(undefined);
      return;
    }
    if (importData && importData.length > 0) {
      const formData = genFlowpropertyFromData(importData[0].flowPropertyDataSet);
      setInitData(formData);
      formRefCreate.current?.setFieldsValue(formData);
      setFromData(formData);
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
          'common:dataSetVersion': initVersion,
          'common:permanentDataSetURI': intl.formatMessage({
            id: 'pages.FlowProperties.view.administrativeInformation.permanentDataSetURI.default',
            defaultMessage: 'Automatically generated',
          }),
        },
      },
      modellingAndValidation: {
        complianceDeclarations: {
          compliance: {
            'common:approvalOfOverallCompliance': 'Fully compliant',
          },
        },
      },
    };

    setInitData(newData as FormFlowProperty);
    const currentData = formRefCreate.current?.getFieldsValue(true);
    formRefCreate.current?.setFieldsValue({ ...currentData, ...newData });
    setFromData(newData as FormFlowProperty);
  }, [drawerVisible]);

  const saveDraft = async (): Promise<boolean> => {
    setSpinning(true);
    try {
      const paramsId = actionType === 'createVersion' ? id! : (importedId ?? v4());
      const formFieldsValue = formRefCreate.current?.getFieldsValue(true);
      const result: SupabaseMutationResult<unknown> =
        actionType === 'createVersion'
          ? await createFlowpropertiesVersion(id ?? '', version ?? '', formFieldsValue)
          : await createFlowproperties(paramsId, formFieldsValue);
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
          invalidateEntityCache('flowproperty', paramsId, createdVersion);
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
        setActiveTabKey('flowPropertiesInformation');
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
    if (
      requestedSection &&
      workspaceSections.includes(requestedSection as FlowPropertyDataSetObjectKeys)
    ) {
      setActiveTabKey(requestedSection as FlowPropertyDataSetObjectKeys);
    } else if (workspaceTabKey) workspaceActions.setActiveSection(workspaceTabKey, activeTabKey);
  }, [requestedSection, workspaceTabKey]);
  const draftSnapshot = serializeDraftSnapshot({
    ...fromData,
    ...formRefCreate.current?.getFieldsValue(true),
  });
  useEffect(() => {
    if (initData && !editedRef.current) baselineRef.current = draftSnapshot;
  }, [initData, draftSnapshot]);
  const metadataJson = JSON.stringify({
    dirty: Boolean(initData && editedRef.current && baselineRef.current !== draftSnapshot),
    draftSignature: draftSnapshot,
    sections: workspaceSections.map((key) => ({
      key,
      label: formatDatasetTabLabel(intl, 'flow property data set', key),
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
        onValuesChange={() => {
          editedRef.current = true;
          const allValues = formRefCreate.current!.getFieldsValue(true);
          setFromData({
            ...fromData,
            [activeTabKey]: allValues[activeTabKey] ?? {},
          } as FormFlowProperty);
        }}
        submitter={{
          render: () => {
            return [];
          },
        }}
        onFinishFailed={onFinishFailed}
        onFinish={saveDraft}
      >
        {embeddedInWorkspace ? (
          <Suspense fallback={<Spin />}>
            <FlowpropertyWorkspaceForm
              embeddedInWorkspace={embeddedInWorkspace}
              lang={lang}
              activeTabKey={activeTabKey}
              drawerVisible={drawerVisible}
              formRef={formRefCreate}
              onData={handletFromData}
              onTabChange={(key) => onTabChange(key as FlowPropertyDataSetObjectKeys)}
              formType={actionType}
            />
          </Suspense>
        ) : (
          <FlowpropertyForm
            lang={lang}
            activeTabKey={activeTabKey}
            drawerVisible={drawerVisible}
            formRef={formRefCreate}
            onData={handletFromData}
            onTabChange={(key) => onTabChange(key as FlowPropertyDataSetObjectKeys)}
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
              disabled={disabled}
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
            disabled={disabled}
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
            <WorkspaceActionBar>{creatorActions}</WorkspaceActionBar>
          )}
        </>
      ) : (
        <Drawer
          destroyOnHidden
          getContainer={() => document.body}
          title={
            actionType === 'copy' ? (
              <FormattedMessage
                id='pages.flowproperty.drawer.title.copy'
                defaultMessage='Copy Flow property'
              />
            ) : actionType === 'createVersion' ? (
              <FormattedMessage
                id='pages.flowproperty.drawer.title.createVersion'
                defaultMessage='Create version'
              />
            ) : (
              <FormattedMessage
                id='pages.flowproperty.drawer.title.create'
                defaultMessage='Create Flow property'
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

const FlowpropertiesCreate: FC<CreateProps> = (props) => <FlowpropertiesCreator {...props} />;
export function FlowpropertiesCreateWorkspace({ tab, surface }: EntityRendererProps) {
  const config = tab.createConfig;
  return (
    <FlowpropertiesCreator
      lang={tab.lang}
      actionType={config?.actionType ?? 'create'}
      id={config?.sourceId}
      version={config?.sourceVersion}
      newVersion={config?.newVersion}
      importData={config?.importData as FlowpropertyImportData | undefined}
      workspace={{ tab, surface }}
    />
  );
}

export default FlowpropertiesCreate;
