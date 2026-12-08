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
import ToolBarButton from '@/components/ToolBarButton';
import { initVersion } from '@/services/general/data';
import {
  formatDateTime,
  getImportedId,
  isSupabaseDuplicateKeyError,
} from '@/services/general/util';
import {
  createUnitGroup,
  createUnitGroupVersion,
  getUnitGroupDetail,
} from '@/services/unitgroups/api';
import {
  FormUnitGroup,
  UnitDraft,
  UnitGroupDataSetObjectKeys,
  UnitGroupDetailResponse,
  UnitGroupFormState,
  UnitGroupImportItem,
  UnitItem,
} from '@/services/unitgroups/data';
import { genUnitGroupFromData } from '@/services/unitgroups/util';
import styles from '@/style/custom.less';
import { CloseOutlined, CopyOutlined, PlusOutlined } from '@ant-design/icons';
import { ActionType, ProForm, ProFormInstance } from '@ant-design/pro-components';
import { Button, Drawer, Space, Spin, Tooltip, App } from 'antd';
import type { FC } from 'react';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { FormattedMessage, useIntl } from 'umi';
import { v4 } from 'uuid';
import { UnitGroupForm } from './form';

const UnitGroupWorkspaceForm = lazy(() =>
  import('./workspaceForm').then((module) => ({ default: module.UnitGroupWorkspaceForm })),
);

type Props = {
  disableWorkspace?: boolean;
  lang: string;
  actionRef?: React.RefObject<ActionType | undefined>;
  actionType?: 'create' | 'copy' | 'createVersion';
  id?: string;
  version?: string;
  importData?: UnitGroupImportItem[] | null;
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

const workspaceSections: UnitGroupDataSetObjectKeys[] = [
  'unitGroupInformation',
  'modellingAndValidation',
  'administrativeInformation',
  'units',
];

const UnitGroupCreator: FC<Props & { workspace?: EntityRendererProps }> = ({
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
  const [activeTabKey, setActiveTabKey] =
    useState<UnitGroupDataSetObjectKeys>('unitGroupInformation');
  const [fromData, setFromData] = useState<UnitGroupFormState>();
  const [initData, setInitData] = useState<UnitGroupFormState>();
  const [unitDataSource, setUnitDataSource] = useState<UnitItem[]>([]);
  const [spinning, setSpinning] = useState<boolean>(false);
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

  const handletUnitDataCreate = (data: UnitDraft) => {
    editedRef.current = true;
    if (fromData)
      setUnitDataSource([
        ...unitDataSource,
        { ...data, '@dataSetInternalID': unitDataSource.length.toString() } as UnitItem,
      ]);
  };

  const handletUnitData = (data: UnitItem[]) => {
    editedRef.current = true;
    if (fromData) setUnitDataSource([...data]);
  };

  const onTabChange = (key: UnitGroupDataSetObjectKeys) => {
    setActiveTabKey(key);
    if (workspaceTabKey) workspaceActions.setActiveSection(workspaceTabKey, key);
  };

  const getFormDetail = () => {
    if (!id || !version) return;
    setSpinning(true);
    getUnitGroupDetail(id, version).then(async (result: UnitGroupDetailResponse) => {
      const dataset = genUnitGroupFromData(result.data?.json?.unitGroupDataSet ?? {});
      if (actionType === 'createVersion' && newVersion) {
        dataset.administrativeInformation.publicationAndOwnership['common:dataSetVersion'] =
          newVersion;
      }
      setInitData({ ...dataset, id: id });
      setFromData({
        ...dataset,
        id: id,
      });
      setUnitDataSource(
        (genUnitGroupFromData(result.data?.json?.unitGroupDataSet ?? {})?.units?.unit ??
          []) as UnitItem[],
      );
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
        type: 'unitgroup',
        lang,
        actionType,
        title: intl.formatMessage({
          id:
            actionType === 'copy'
              ? 'pages.unitgroup.drawer.title.copy'
              : actionType === 'createVersion'
                ? 'pages.button.createVersion'
                : 'pages.unitgroup.drawer.title.create',
          defaultMessage:
            actionType === 'copy'
              ? 'Copy'
              : actionType === 'createVersion'
                ? 'Create Version'
                : 'Create Unit Group',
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
      setInitData(undefined);
      setFromData(undefined);
      setUnitDataSource([]);
      formRefCreate.current?.resetFields();
      return;
    }
    if (importData && importData.length > 0) {
      const formData = genUnitGroupFromData(importData[0].unitGroupDataSet ?? {});
      setInitData(formData);
      setFromData(formData);
      setUnitDataSource((formData?.units?.unit ?? []) as UnitItem[]);
      formRefCreate.current?.resetFields();
      formRefCreate.current?.setFieldsValue(formData);
      return;
    }
    if (actionType === 'copy' || actionType === 'createVersion') {
      getFormDetail();
      return;
    }
    const currentDateTime = formatDateTime(new Date());
    const newData = {
      modellingAndValidation: {
        complianceDeclarations: {
          compliance: {
            'common:approvalOfOverallCompliance': 'Fully compliant',
          },
        },
      },
      administrativeInformation: {
        dataEntryBy: {
          'common:timeStamp': currentDateTime,
        },
        publicationAndOwnership: {
          'common:dataSetVersion': initVersion,
        },
      },
    };
    setInitData(newData as FormUnitGroup);
    const currentData = formRefCreate.current?.getFieldsValue(true);
    formRefCreate.current?.setFieldsValue({ ...currentData, ...newData });
    setFromData(newData as FormUnitGroup);
    setUnitDataSource([]);
  }, [drawerVisible]);

  useEffect(() => {
    setFromData({ ...(fromData ?? {}), units: { unit: unitDataSource } } as UnitGroupFormState);
  }, [unitDataSource]);

  const saveDraft = async (): Promise<boolean> => {
    setSpinning(true);
    try {
      const paramsId = actionType === 'createVersion' ? (id ?? '') : (importedId ?? v4());
      const units = fromData?.units;
      const formFieldsValue = {
        ...formRefCreate.current?.getFieldsValue(true),
        units,
      };
      const result =
        actionType === 'createVersion'
          ? await createUnitGroupVersion(id ?? '', version ?? '', formFieldsValue)
          : await createUnitGroup(paramsId, formFieldsValue);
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
          invalidateEntityCache('unitgroup', paramsId, createdVersion);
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

    getUnits: () => unitDataSource,
    getUnit: (internalId) =>
      unitDataSource.find((row) => String(row['@dataSetInternalID']) === internalId),
    addUnit: (data) => {
      if (spinning || !initData) return;
      editedRef.current = true;
      setUnitDataSource((rows) => {
        const nextId = String(
          Math.max(
            -1,
            ...rows.map((row) => Number(row['@dataSetInternalID'])).filter(Number.isFinite),
          ) + 1,
        );
        return [...rows, { ...data, '@dataSetInternalID': nextId }];
      });
    },
    updateUnit: (internalId, patch) => {
      if (spinning || !initData) return;
      editedRef.current = true;
      setUnitDataSource((rows) =>
        rows.map((row) =>
          String(row['@dataSetInternalID']) === internalId
            ? { ...row, ...patch, '@dataSetInternalID': row['@dataSetInternalID'] }
            : row,
        ),
      );
    },
    getUnitGroupContext: () => ({ lang, disabled: spinning || !initData }),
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
      workspaceSections.includes(requestedSection as UnitGroupDataSetObjectKeys)
    ) {
      setActiveTabKey(requestedSection as UnitGroupDataSetObjectKeys);
    } else if (workspaceTabKey) workspaceActions.setActiveSection(workspaceTabKey, activeTabKey);
  }, [requestedSection, workspaceTabKey]);
  const draftSnapshot = serializeDraftSnapshot({
    ...fromData,
    ...formRefCreate.current?.getFieldsValue(true),
    units: { unit: unitDataSource },
  });
  useEffect(() => {
    if (initData && !editedRef.current) baselineRef.current = draftSnapshot;
  }, [initData, draftSnapshot]);
  const metadataJson = JSON.stringify({
    dirty: Boolean(initData && editedRef.current && baselineRef.current !== draftSnapshot),
    draftSignature: draftSnapshot,
    sections: workspaceSections.map((key) => ({
      key,
      label: formatDatasetTabLabel(intl, 'unit group data set', key),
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
    <Space size='middle' className={embeddedInWorkspace ? undefined : styles.footer_right}>
      <Button disabled={spinning} onClick={closeCreator}>
        <FormattedMessage id='pages.button.cancel' defaultMessage='Cancel' />
      </Button>
      <Button
        disabled={spinning}
        type='primary'
        onClick={
          embeddedInWorkspace
            ? () => void workspaceActions.saveTab(workspaceTabKey!)
            : () => formRefCreate.current?.submit()
        }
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
          const nextSlice = allValues[activeTabKey] ?? {};
          const applyUpdate = () => {
            setFromData(
              (prev) =>
                ({
                  ...prev,
                  [activeTabKey]: nextSlice,
                }) as FormUnitGroup,
            );
          };

          if (typeof globalThis.queueMicrotask === 'function') {
            globalThis.queueMicrotask(applyUpdate);
          } else {
            Promise.resolve().then(applyUpdate);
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
        {embeddedInWorkspace ? (
          <Suspense fallback={<Spin />}>
            <UnitGroupWorkspaceForm
              embeddedInWorkspace={embeddedInWorkspace}
              workspaceTabKey={workspaceTabKey}
              formType={actionType}
              lang={lang}
              activeTabKey={activeTabKey}
              formRef={formRefCreate}
              onData={handletFromData}
              onUnitData={handletUnitData}
              onUnitDataCreate={handletUnitDataCreate}
              onTabChange={(key) => onTabChange(key as UnitGroupDataSetObjectKeys)}
              unitDataSource={unitDataSource}
            />
          </Suspense>
        ) : (
          <UnitGroupForm
            formType={actionType}
            lang={lang}
            activeTabKey={activeTabKey}
            formRef={formRefCreate}
            onData={handletFromData}
            onUnitData={handletUnitData}
            onUnitDataCreate={handletUnitDataCreate}
            onTabChange={(key) => onTabChange(key as UnitGroupDataSetObjectKeys)}
            unitDataSource={unitDataSource}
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
            <WorkspaceActionBar wide={activeTabKey === 'units'}>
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
                id='pages.unitgroup.drawer.title.copy'
                defaultMessage='Copy Unit group'
              />
            ) : actionType === 'createVersion' ? (
              <FormattedMessage
                id='pages.unitgroup.drawer.title.createVersion'
                defaultMessage='Create version'
              />
            ) : (
              <FormattedMessage
                id='pages.unitgroup.drawer.title.create'
                defaultMessage='Create Unit group'
              />
            )
          }
          size='90%'
          closable={false}
          extra={
            <Button
              icon={<CloseOutlined />}
              style={{ border: 0 }}
              onClick={() => {
                setDrawerVisible(false);
              }}
            ></Button>
          }
          mask={{ closable: false }}
          open={drawerVisible}
          onClose={() => {
            setDrawerVisible(false);
          }}
          footer={creatorActions}
        >
          {creatorContent}
        </Drawer>
      )}
    </>
  );
};

const UnitGroupCreate: FC<CreateProps> = (props) => <UnitGroupCreator {...props} />;
export function UnitGroupCreateWorkspace({ tab, surface }: EntityRendererProps) {
  const config = tab.createConfig;
  return (
    <UnitGroupCreator
      lang={tab.lang}
      actionType={config?.actionType ?? 'create'}
      id={config?.sourceId}
      version={config?.sourceVersion}
      newVersion={config?.newVersion}
      importData={config?.importData as UnitGroupImportItem[] | undefined}
      workspace={{ tab, surface }}
    />
  );
}

export default UnitGroupCreate;
