import type { EntityRendererProps } from '@/components/EntityWorkspace/WorkspaceEntityRenderer';
import { useWorkspaceHost } from '@/contexts/workspaceHostContext';
import { workspaceActions } from '@/services/workspace/workspaceStore';
import { lazy, Suspense } from 'react';
import ToolBarButton from '@/components/ToolBarButton';
import X6GraphComponent from '@/components/X6Graph';
import { GraphProvider } from '@/contexts/graphContext';
import type { LifeCycleModelImportData } from '@/services/lifeCycleModels/data';
import { CloseOutlined, CopyOutlined, PlusOutlined } from '@ant-design/icons';
import { ActionType } from '@ant-design/pro-components';
import { Button, Drawer, Layout, theme, Tooltip } from 'antd';
import type { FC } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FormattedMessage } from 'umi';
import { lifeCycleModelConnectionOptions } from './graphConnectionOptions';
import ToolbarEdit from './toolbar/editIndex';

type Props = {
  disableWorkspace?: boolean;
  buttonType: string;
  lang: string;
  actionRef: React.RefObject<ActionType | undefined>;
  actionType?: 'create' | 'copy' | 'createVersion';
  id?: string;
  version?: string;
  importData?: LifeCycleModelImportData | null;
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

const Studio = lazy(() => import('./studio/LifeCycleModelStudio'));

const LifeCycleModelCreate: FC<CreateProps> = ({
  disableWorkspace = false,
  buttonType,
  lang,
  actionRef,
  actionType,
  newVersion,
  id,
  version,
  importData,
  onClose = () => {},
}) => {
  const { mounted: hasWorkspaceHost } = useWorkspaceHost();
  const [isSave, setIsSave] = useState(false);
  const [drawerVisible, setDrawerVisible] = useState(false);
  const [toolEditAction, setToolEditAction] = useState('create');

  useEffect(() => {
    if (drawerVisible) {
      setToolEditAction('create');
    } else {
      setToolEditAction('');
    }
  }, [drawerVisible]);

  const { token } = theme.useToken();

  const { Sider, Content } = Layout;

  const onCreate = useCallback(() => {
    if (hasWorkspaceHost && !disableWorkspace) {
      workspaceActions.openCreateDraft({
        type: 'lifecyclemodel',
        lang,
        title: '',
        actionType: actionType ?? 'create',
        sourceId: id,
        sourceVersion: version,
        newVersion,
        importData,
        onCreated: async () => {
          await actionRef.current?.reload(true);
        },
      });
      return;
    }
    setDrawerVisible(true);
  }, [
    hasWorkspaceHost,
    disableWorkspace,
    lang,
    actionType,
    id,
    version,
    newVersion,
    importData,
    actionRef,
  ]);
  const consumedImport = useRef<LifeCycleModelImportData | null>(null);
  useEffect(() => {
    if (!importData?.length || consumedImport.current === importData) return;
    consumedImport.current = importData;
    onCreate();
    if (hasWorkspaceHost && !disableWorkspace) onClose();
  }, [importData, onCreate, hasWorkspaceHost, disableWorkspace, onClose]);

  const siderStyle: React.CSSProperties = {
    paddingTop: 8,
    textAlign: 'center',
    backgroundColor: token.colorBgBase,
  };

  const layoutStyle = {
    borderRadius: 8,
    overflow: 'hidden',
    width: 'calc(100%)',
    minWidth: 'calc(100%)',
    maxWidth: 'calc(100%)',
    height: 'calc(100%)',
    minHeight: 'calc(100%)',
    maxHeight: 'calc(100%)',
  };

  const handleClose = useCallback(async () => {
    if (isSave) {
      await actionRef.current?.reload(true);
      setIsSave(false);
    }
    setDrawerVisible(false);
  }, [actionRef, isSave]);

  return (
    <>
      {buttonType === 'icon' ? (
        actionType === 'copy' ? (
          <Tooltip title={<FormattedMessage id='pages.button.copy' defaultMessage='Copy' />}>
            <Button shape='circle' icon={<CopyOutlined />} size='small' onClick={onCreate}></Button>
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
            onClick={onCreate}
          />
        )
      ) : (
        <Button onClick={onCreate}>
          <FormattedMessage id='pages.button.create' defaultMessage='Create' />
        </Button>
      )}
      <Drawer
        getContainer={() => document.body}
        title={
          actionType === 'copy' ? (
            <FormattedMessage id='pages.flow.model.drawer.title.copy' defaultMessage='Copy Model' />
          ) : actionType === 'createVersion' ? (
            <FormattedMessage
              id='pages.flow.model.drawer.title.createVersion'
              defaultMessage='Create Version'
            />
          ) : (
            <FormattedMessage
              id='pages.lifeCycleModel.drawer.title.create'
              defaultMessage='Create Model'
            />
          )
        }
        size='100%'
        closable={false}
        extra={<Button icon={<CloseOutlined />} style={{ border: 0 }} onClick={handleClose} />}
        mask={{ closable: false }}
        open={drawerVisible}
        onClose={handleClose}
      >
        <GraphProvider>
          <Layout style={layoutStyle}>
            <Layout>
              <Content>
                <X6GraphComponent
                  selectOptions={{
                    enabled: true,
                  }}
                  zoomable
                  pannable
                  minScale={0.5}
                  connectionOptions={lifeCycleModelConnectionOptions}
                  gridOptions={{
                    type: 'dot',
                    thickness: 1,
                    visible: true,
                  }}
                  transformOptions={{
                    resizing: {
                      enabled: true,
                      orthogonal: false,
                    },
                  }}
                  historyOptions={{
                    enabled: true,
                  }}
                  clipboardOptions={{
                    enabled: true,
                    useLocalStorage: false,
                  }}
                  keyboardOptions={{
                    enabled: true,
                  }}
                />
              </Content>
            </Layout>
            <Sider width='50px' style={siderStyle}>
              <ToolbarEdit
                newVersion={newVersion}
                actionType={actionType}
                id={id ?? ''}
                version={version ?? ''}
                lang={lang}
                drawerVisible={drawerVisible}
                isSave={isSave}
                setIsSave={setIsSave}
                action={toolEditAction}
                importData={importData}
                onClose={onClose}
              />
            </Sider>
          </Layout>
        </GraphProvider>
      </Drawer>
    </>
  );
};

export default LifeCycleModelCreate;

export function LifeCycleModelCreateWorkspace(props: EntityRendererProps) {
  return (
    <Suspense fallback={null}>
      <Studio {...props} />
    </Suspense>
  );
}
