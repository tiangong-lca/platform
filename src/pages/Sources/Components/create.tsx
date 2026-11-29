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
import { createSource, createSourceVersion, getSourceDetail } from '@/services/sources/api';
import {
  FormSource,
  SourceDataSetObjectKeys,
  SourceDetailResponse,
  SourceImportData,
} from '@/services/sources/data';
import { genSourceFromData } from '@/services/sources/util';
import type { SupabaseMutationResult } from '@/services/supabase/data';
import { supabaseStorageBucket } from '@/services/supabase/key';
import { getManagedFileRemovalKeys } from '@/services/supabase/fileLocator';
import { getThumbFileUrls, removeFile, uploadFile } from '@/services/supabase/storage';
import styles from '@/style/custom.less';
import { CloseOutlined, CopyOutlined, PlusOutlined } from '@ant-design/icons';
import { ActionType, ProForm, ProFormInstance } from '@ant-design/pro-components';
import { Button, Drawer, Space, Spin, Tooltip, App } from 'antd';
import type { RcFile, UploadFile } from 'antd/es/upload';
import path from 'path';
import type { FC } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FormattedMessage, useIntl } from 'umi';
import { v4 } from 'uuid';
import { SourceForm } from './form';

type Props = {
  actionRef: React.RefObject<ActionType | undefined>;
  lang: string;
  actionType?: 'create' | 'copy' | 'createVersion';
  id?: string;
  version?: string;
  importData?: SourceImportData | null;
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

const SourceCreate: FC<CreateProps> = ({
  actionRef,
  lang,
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
  const [fromData, setFromData] = useState<FormSource>();
  const [initData, setInitData] = useState<FormSource>();
  const [activeTabKey, setActiveTabKey] = useState<SourceDataSetObjectKeys>('sourceInformation');
  const [fileList0, setFileList0] = useState<UploadFile[]>([]);
  const [fileList, setFileList] = useState<UploadFile[]>([]);
  const [loadFiles, setLoadFiles] = useState<RcFile[]>([]);
  const [spinning, setSpinning] = useState<boolean>(false);
  const intl = useIntl();
  const onFinishFailed = useFormValidationFeedback({
    datasetType: 'source data set',
    validTabs: ['sourceInformation', 'administrativeInformation'],
    activeTabKey,
    setActiveTabKey,
    formRef: formRefCreate,
    intl,
    message,
    open: drawerVisible,
  });

  const importedId = getImportedId(importData?.[0]);

  type FilePath = { '@uri': string };
  type FileWithUid = UploadFile & { newUid?: string };

  const handletFromData = () => {
    if (fromData)
      setFromData({
        ...fromData,
        [activeTabKey]: formRefCreate.current?.getFieldsValue(true)?.[activeTabKey] ?? {},
      });
  };

  const onTabChange = (key: SourceDataSetObjectKeys) => {
    setActiveTabKey(key);
  };

  const reloadFromFirstPage = useCallback(async () => {
    await actionRef.current?.reload(true);
  }, [actionRef]);

  const onSubmit = async () => {
    setSpinning(true);
    try {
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
          if (error) {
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

      const paramsId = actionType === 'createVersion' ? id! : (importedId ?? v4());
      const formFieldsValue = formRefCreate.current?.getFieldsValue(true);
      const sourcePayload = {
        ...formFieldsValue,
        sourceInformation: {
          ...fromData?.sourceInformation,
          dataSetInformation: {
            ...fromData?.sourceInformation?.dataSetInformation,
            referenceToDigitalFile: filePaths,
          },
        },
      };
      const result: SupabaseMutationResult<unknown> =
        actionType === 'createVersion'
          ? await createSourceVersion(id ?? '', version ?? '', sourcePayload)
          : await createSource(paramsId, sourcePayload);

      if (result?.data) {
        if (fileListWithUUID.length > 0) {
          fileListWithUUID.forEach(async (file) => {
            if (file.newUid) {
              const thisFile = loadFiles.find((f) => f.uid === file.uid);
              await uploadFile(file.newUid.replace(`../${supabaseStorageBucket}/`, ''), thisFile);
            }
          });
        }
        message.success(
          intl.formatMessage({
            id: 'pages.button.create.success',
            defaultMessage: 'Created successfully!',
          }),
        );
        setFromData(undefined);
        formRefCreate.current?.resetFields();
        formRefCreate.current?.setFieldsValue({});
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
  };

  const initFormDetail = async (dataSet: FormSource) => {
    setInitData(dataSet);
    setFromData(dataSet);

    formRefCreate.current?.validateFields();
    formRefCreate.current?.setFieldsValue({ ...dataSet });

    const initFile = await getThumbFileUrls(
      dataSet.sourceInformation?.dataSetInformation?.referenceToDigitalFile,
    );
    await setFileList0(initFile);
    await setFileList(initFile);
  };

  const getFormDetail = async (detailId: string, detailVersion: string) => {
    setSpinning(true);
    getSourceDetail(detailId, detailVersion).then(async (result: SourceDetailResponse) => {
      const dataSet = genSourceFromData(result.data?.json?.sourceDataSet ?? {});
      if (actionType === 'createVersion' && newVersion) {
        dataSet.administrativeInformation.publicationAndOwnership['common:dataSetVersion'] =
          newVersion;
      }
      await initFormDetail(dataSet);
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
      formRefCreate.current?.resetFields();
      setFromData(undefined);
      setInitData(undefined);
      setFileList([]);
      setFileList0([]);
      return;
    }
    if (importData && importData.length > 0) {
      const formData = genSourceFromData(importData[0].sourceDataSet);
      initFormDetail(formData);
      return;
    }
    if (actionType === 'copy' || actionType === 'createVersion') {
      getFormDetail(id!, version!);
      return;
    }

    // const referenceToDataSetFormatId = 'a97a0155-0234-4b87-b4ce-a45da52f2a40';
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
      administrativeInformation: {
        dataEntryBy: {
          'common:timeStamp': currentDateTime,
          // 'common:referenceToDataSetFormat': referenceToDataSetFormat,
        },
        publicationAndOwnership: {
          'common:dataSetVersion': initVersion,
          'common:permanentDataSetURI': intl.formatMessage({
            id: 'pages.source.edit.administrativeInformation.permanentDataSetURI.default',
            defaultMessage: 'Automatically generated',
          }),
        },
      },
    };
    setInitData(newData as FormSource);
    // formRefCreate.current?.resetFields();
    const currentData = formRefCreate.current?.getFieldsValue(true);
    formRefCreate.current?.setFieldsValue({ ...currentData, ...newData });
    setFromData(newData as FormSource);
    setFileList0([]);
    setFileList([]);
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
            setDrawerVisible(true);
          }}
        />
      )}
      {/* {buttonType === 'icon' ? (
                    <Button shape="circle" icon={<PlusOutlined />} size="small" onClick={() => setDrawerVisible(true)} />
                ) : (
                    <Button onClick={() => setDrawerVisible(true)}>
                        <FormattedMessage id="options.create" defaultMessage="Edit" />
                    </Button>
                )} */}
      <Drawer
        destroyOnHidden
        getContainer={() => document.body}
        title={
          actionType === 'copy' ? (
            <FormattedMessage id='pages.source.drawer.title.copy' defaultMessage='Copy Source' />
          ) : actionType === 'createVersion' ? (
            <FormattedMessage
              id='pages.source.drawer.title.createVersion'
              defaultMessage='Create Version'
            />
          ) : (
            <FormattedMessage
              id='pages.source.drawer.title.create'
              defaultMessage='Create Source'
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
              } as FormSource);
            }}
            submitter={{
              render: () => {
                return [];
              },
            }}
            onFinishFailed={onFinishFailed}
            onFinish={onSubmit}
          >
            <SourceForm
              formType={actionType}
              lang={lang}
              activeTabKey={activeTabKey}
              formRef={formRefCreate}
              onData={handletFromData}
              onTabChange={(key) => onTabChange(key as SourceDataSetObjectKeys)}
              loadFiles={loadFiles}
              setLoadFiles={setLoadFiles}
              fileList={fileList}
              setFileList={setFileList}
            />
          </ProForm>
        </Spin>
      </Drawer>
    </>
  );
};

export default SourceCreate;
