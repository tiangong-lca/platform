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
import { useCallback, useEffect, useRef, useState } from 'react';
import { FormattedMessage, useIntl } from 'umi';
import { v4 } from 'uuid';
import { UnitGroupForm } from './form';

type Props = {
  lang: string;
  actionRef: React.RefObject<ActionType | undefined>;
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

const UnitGroupCreate: FC<CreateProps> = ({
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
  const { message } = App.useApp();
  const [drawerVisible, setDrawerVisible] = useState(false);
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
    await actionRef.current?.reload(true);
  }, [actionRef]);

  const handletFromData = () => {
    if (fromData)
      setFromData({
        ...fromData,
        [activeTabKey]: formRefCreate.current?.getFieldsValue(true)?.[activeTabKey] ?? {},
      });
  };

  const handletUnitDataCreate = (data: UnitDraft) => {
    if (fromData)
      setUnitDataSource([
        ...unitDataSource,
        { ...data, '@dataSetInternalID': unitDataSource.length.toString() } as UnitItem,
      ]);
  };

  const handletUnitData = (data: UnitItem[]) => {
    if (fromData) setUnitDataSource([...data]);
  };

  const onTabChange = (key: UnitGroupDataSetObjectKeys) => {
    setActiveTabKey(key);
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
        ...genUnitGroupFromData(result.data?.json?.unitGroupDataSet ?? {}),
        id: id,
      });
      setUnitDataSource(
        (genUnitGroupFromData(result.data?.json?.unitGroupDataSet ?? {})?.units?.unit ??
          []) as UnitItem[],
      );
      formRefCreate.current?.resetFields();
      formRefCreate.current?.setFieldsValue({
        ...genUnitGroupFromData(result.data?.json?.unitGroupDataSet ?? {}),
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
        footer={
          <Space size={'middle'} className={styles.footer_right}>
            <Button
              onClick={() => {
                setDrawerVisible(false);
              }}
            >
              <FormattedMessage id='pages.button.cancel' defaultMessage='Cancel'></FormattedMessage>
            </Button>
            <Button
              onClick={() => {
                formRefCreate.current?.submit();
              }}
              type='primary'
            >
              <FormattedMessage id='pages.button.save' defaultMessage='Save'></FormattedMessage>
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
            onFinish={async () => {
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
                return true;
              } catch (err) {
                message.error(resolveActionErrorMessage(err, intl));
                return false;
              } finally {
                setSpinning(false);
              }
            }}
          >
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
          </ProForm>
        </Spin>
      </Drawer>
    </>
  );
};

export default UnitGroupCreate;
