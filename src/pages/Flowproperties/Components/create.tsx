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
import React, { useCallback, useEffect, useRef, useState } from 'react';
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

type Props = {
  actionRef: React.RefObject<ActionType | undefined>;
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
const FlowpropertiesCreate: FC<CreateProps> = ({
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
  const { message } = App.useApp();
  const [drawerVisible, setDrawerVisible] = useState(false);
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
    await actionRef.current?.reload(true);
  }, [actionRef]);

  const handletFromData = () => {
    if (fromData?.id)
      setFromData({
        ...fromData,
        [activeTabKey]: formRefCreate.current?.getFieldsValue(true)?.[activeTabKey] ?? {},
      });
  };

  const onTabChange = (key: FlowPropertyDataSetObjectKeys) => {
    setActiveTabKey(key);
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

  useEffect(() => {
    if (importData && importData.length > 0 && !drawerVisible) {
      setDrawerVisible(true);
    }
  }, [importData]);

  useEffect(() => {
    if (drawerVisible === false) {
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

  return (
    <>
      {actionType === 'copy' ? (
        <Tooltip title={<FormattedMessage id='pages.button.copy' defaultMessage='Copy' />}>
          <Button
            disabled={disabled}
            shape='circle'
            icon={<CopyOutlined />}
            size='small'
            onClick={() => {
              setDrawerVisible(true);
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
            setDrawerVisible(true);
          }}
        />
      )}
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
        footer={
          <Space size={'middle'} className={styles.footer_right}>
            <Button onClick={() => setDrawerVisible(false)}>
              {' '}
              <FormattedMessage id='pages.button.cancel' defaultMessage='Cancel' />
            </Button>
            <Button onClick={() => formRefCreate.current?.submit()} type='primary'>
              <FormattedMessage id='pages.button.save' defaultMessage='Save' />
            </Button>
          </Space>
        }
      >
        <Spin spinning={spinning}>
          <ProForm
            formRef={formRefCreate}
            initialValues={initData}
            onValuesChange={() => {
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
            onFinish={async () => {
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
                return true;
              } catch (err) {
                message.error(resolveActionErrorMessage(err, intl));
                return false;
              } finally {
                setSpinning(false);
              }
            }}
          >
            <FlowpropertyForm
              lang={lang}
              activeTabKey={activeTabKey}
              drawerVisible={drawerVisible}
              formRef={formRefCreate}
              onData={handletFromData}
              onTabChange={(key) => onTabChange(key as FlowPropertyDataSetObjectKeys)}
              formType={actionType}
            />
          </ProForm>
        </Spin>
      </Drawer>
    </>
  );
};
export default FlowpropertiesCreate;
