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
import { createContact, createContactVersion, getContactDetail } from '@/services/contacts/api';
import {
  ContactDataSetObjectKeys,
  ContactDetailResponse,
  ContactImportData,
  FormContact,
} from '@/services/contacts/data';
import { genContactFromData } from '@/services/contacts/util';
import { initVersion } from '@/services/general/data';
import {
  formatDateTime,
  getImportedId,
  isSupabaseDuplicateKeyError,
} from '@/services/general/util';
import type { SupabaseMutationResult } from '@/services/supabase/data';
import styles from '@/style/custom.less';
import { CloseOutlined, CopyOutlined, PlusOutlined } from '@ant-design/icons';
import { ActionType, ProForm, ProFormInstance } from '@ant-design/pro-components';
import { Button, Drawer, Space, Spin, Tooltip, App } from 'antd';
import type { FC } from 'react';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { FormattedMessage, useIntl } from 'umi';
import { v4 } from 'uuid';
import { ContactForm } from './form';

const ContactWorkspaceForm = lazy(() =>
  import('./workspaceForm').then((module) => ({ default: module.ContactWorkspaceForm })),
);

type Props = {
  disableWorkspace?: boolean;
  lang: string;
  actionRef?: React.RefObject<ActionType | undefined>;
  actionType?: 'create' | 'copy' | 'createVersion';
  id?: string;
  version?: string;
  importData?: ContactImportData | null;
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

const workspaceSections: ContactDataSetObjectKeys[] = [
  'contactInformation',
  'administrativeInformation',
];

const ContactCreator: FC<Props & { workspace?: EntityRendererProps }> = ({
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
  const [fromData, setFromData] = useState<FormContact>();
  const [initData, setInitData] = useState<FormContact>();
  const formRefCreate = useRef<ProFormInstance | undefined>(undefined);
  const [activeTabKey, setActiveTabKey] = useState<ContactDataSetObjectKeys>('contactInformation');
  const [spinning, setSpinning] = useState<boolean>(false);
  const intl = useIntl();
  const onFinishFailed = useFormValidationFeedback({
    datasetType: 'contact data set',
    validTabs: ['contactInformation', 'administrativeInformation'],
    activeTabKey,
    setActiveTabKey,
    formRef: formRefCreate,
    intl,
    message,
    open: drawerVisible,
  });

  const importedId = getImportedId(importData?.[0]);

  const handletFromData = () => {
    editedRef.current = true;
    if (fromData)
      setFromData({
        ...fromData,
        [activeTabKey]: formRefCreate.current?.getFieldsValue(true)?.[activeTabKey] ?? {},
      });
  };

  const onTabChange = (key: ContactDataSetObjectKeys) => {
    setActiveTabKey(key);
    if (workspaceTabKey) workspaceActions.setActiveSection(workspaceTabKey, key);
  };

  const reloadFromFirstPage = useCallback(async () => {
    await actionRef?.current?.reload(true);
  }, [actionRef]);

  const getFormDetail = () => {
    if (!id || !version) return;
    setSpinning(true);
    getContactDetail(id, version).then(async (result: ContactDetailResponse) => {
      const contactFromData = genContactFromData(result.data?.json?.contactDataSet ?? {});
      if (actionType === 'createVersion' && newVersion && contactFromData) {
        contactFromData.administrativeInformation.publicationAndOwnership['common:dataSetVersion'] =
          newVersion;
      }
      setInitData(contactFromData);
      formRefCreate.current?.resetFields();
      formRefCreate.current?.setFieldsValue({ ...contactFromData });
      setFromData(contactFromData);
      setSpinning(false);
    });
  };

  const openCreate = () => {
    if (!embeddedInWorkspace && workspaceMounted && !disableWorkspace) {
      workspaceActions.openCreateDraft({
        type: 'contact',
        lang,
        actionType,
        title: intl.formatMessage({
          id:
            actionType === 'copy'
              ? 'pages.contact.drawer.title.copy'
              : actionType === 'createVersion'
                ? 'pages.button.createVersion'
                : 'pages.contact.drawer.title.create',
          defaultMessage:
            actionType === 'copy'
              ? 'Copy'
              : actionType === 'createVersion'
                ? 'Create Version'
                : 'Create Contact',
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
      return;
    }
    if (importData && importData.length > 0) {
      const importFormData = genContactFromData(importData[0].contactDataSet);
      if (importFormData) {
        setInitData(importFormData);
        formRefCreate.current?.setFieldsValue({ ...importFormData });
        setFromData({ ...importFormData });
      }
      return;
    }
    if (actionType === 'copy' || actionType === 'createVersion') {
      getFormDetail();
      return;
    }
    // create
    const currentDateTime = formatDateTime(new Date());
    const newData = {
      administrativeInformation: {
        dataEntryBy: {
          'common:timeStamp': currentDateTime,
        },
        publicationAndOwnership: {
          'common:dataSetVersion': initVersion,
          'common:permanentDataSetURI': intl.formatMessage({
            id: 'pages.contact.permanentDataSetURI.default',
            defaultMessage: 'Automatically generated',
          }),
        },
      },
    };
    // const newId = v4();
    setInitData(newData as FormContact);
    // formRefCreate.current?.resetFields();
    const currentData = formRefCreate.current?.getFieldsValue(true);
    formRefCreate.current?.setFieldsValue({ ...currentData, ...newData });
    setFromData(newData as FormContact);
  }, [drawerVisible]);

  const saveDraft = async (): Promise<boolean> => {
    setSpinning(true);
    try {
      const paramsId = actionType === 'createVersion' ? (id ?? '') : (importedId ?? v4());
      const formFieldsValue = formRefCreate.current?.getFieldsValue(true);
      const result: SupabaseMutationResult<unknown> =
        actionType === 'createVersion'
          ? await createContactVersion(id ?? '', version ?? '', formFieldsValue)
          : await createContact(paramsId, formFieldsValue);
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
          invalidateEntityCache('contact', paramsId, createdVersion);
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
      workspaceSections.includes(requestedSection as ContactDataSetObjectKeys)
    ) {
      setActiveTabKey(requestedSection as ContactDataSetObjectKeys);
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
      label: formatDatasetTabLabel(intl, 'contact data set', key),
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
      <ProForm<FormContact>
        formRef={formRefCreate}
        initialValues={embeddedInWorkspace ? undefined : initData}
        onValuesChange={() => {
          editedRef.current = true;
          const allValues = formRefCreate.current!.getFieldsValue(true);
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
        onFinishFailed={onFinishFailed}
        onFinish={saveDraft}
      >
        {embeddedInWorkspace ? (
          <Suspense fallback={<Spin />}>
            <ContactWorkspaceForm
              embeddedInWorkspace={embeddedInWorkspace}
              formType={actionType}
              lang={lang}
              activeTabKey={activeTabKey}
              formRef={formRefCreate}
              onData={handletFromData}
              onTabChange={(key) => onTabChange(key as ContactDataSetObjectKeys)}
            />
          </Suspense>
        ) : (
          <ContactForm
            formType={actionType}
            lang={lang}
            activeTabKey={activeTabKey}
            formRef={formRefCreate}
            onData={handletFromData}
            onTabChange={(key) => onTabChange(key as ContactDataSetObjectKeys)}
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
              size='small'
              shape='circle'
              icon={<CopyOutlined />}
              onClick={() => {
                openCreate();
              }}
            />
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
                id='pages.contact.drawer.title.copy'
                defaultMessage='Copy Contact'
              />
            ) : actionType === 'createVersion' ? (
              <FormattedMessage
                id='pages.contact.drawer.title.createVersion'
                defaultMessage='Create Version'
              />
            ) : (
              <FormattedMessage
                id='pages.contact.drawer.title.create'
                defaultMessage='Create Contact'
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

const ContactCreate: FC<CreateProps> = (props) => <ContactCreator {...props} />;
export function ContactCreateWorkspace({ tab, surface }: EntityRendererProps) {
  const config = tab.createConfig;
  return (
    <ContactCreator
      lang={tab.lang}
      actionType={config?.actionType ?? 'create'}
      id={config?.sourceId}
      version={config?.sourceVersion}
      newVersion={config?.newVersion}
      importData={config?.importData as ContactImportData | undefined}
      workspace={{ tab, surface }}
    />
  );
}

export default ContactCreate;
