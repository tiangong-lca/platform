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
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FormattedMessage, useIntl } from 'umi';
import { v4 } from 'uuid';
import { FlowForm } from './form';

type Props = {
  lang: string;
  actionRef: React.RefObject<ActionType | undefined>;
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

const FlowsCreate: FC<CreateProps> = ({
  lang,
  actionRef,
  actionType = 'create',
  newVersion,
  id,
  version,
  importData,
  onClose = () => {},
}) => {
  const { message } = App.useApp();
  const [drawerVisible, setDrawerVisible] = useState(false);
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
    await actionRef.current?.reload(true);
  }, [actionRef]);

  const onTabChange = (key: FlowDataSetObjectKeys) => {
    setActiveTabKey(key);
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
        [activeTabKey]: formRefCreate.current?.getFieldsValue(true)?.[activeTabKey] ?? {},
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

  useEffect(() => {
    if (importData && importData.length > 0 && !drawerVisible) {
      setDrawerVisible(true);
    }
  }, [importData]);

  useEffect(() => {
    if (!drawerVisible) {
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

  return (
    <>
      {actionType === 'copy' ? (
        <Tooltip title={<FormattedMessage id='pages.button.copy' defaultMessage='Copy' />}>
          <Button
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
            submitter={{
              render: () => {
                return [];
              },
            }}
            onValuesChange={() => {
              const allValues = formRefCreate.current!.getFieldsValue(true);
              setFromData({
                ...fromData,
                [activeTabKey]: allValues[activeTabKey] ?? {},
              } as FormFlow);
            }}
            onFinishFailed={onFinishFailed}
            onFinish={async () => {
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
                return true;
              } catch (err) {
                message.error(resolveActionErrorMessage(err, intl));
                return false;
              } finally {
                setSpinning(false);
              }
            }}
          >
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
          </ProForm>
        </Spin>
      </Drawer>
    </>
  );
};
export default FlowsCreate;
