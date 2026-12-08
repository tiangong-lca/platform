import type { EntityRendererProps } from '@/components/EntityWorkspace/WorkspaceEntityRenderer';
import { useWorkspaceHost } from '@/contexts/workspaceHostContext';
import { workspaceActions } from '@/services/workspace/workspaceStore';
import { lazy, Suspense } from 'react';
import DatasetDetailFeedback, { type DetailReadProblem } from '@/components/DatasetDetailFeedback';
import X6GraphComponent from '@/components/X6Graph';
import { GraphProvider } from '@/contexts/graphContext';
import { AppstoreOutlined, CloseOutlined, ProfileOutlined } from '@ant-design/icons';
import { ActionType } from '@ant-design/pro-components';
import { Button, Drawer, Layout, theme, Tooltip } from 'antd';
import type { ButtonType } from 'antd/es/button';
import type { FC } from 'react';
import { useCallback, useEffect, useState } from 'react';
import { FormattedMessage } from 'umi';
import { lifeCycleModelConnectionOptions } from './graphConnectionOptions';
import ToolbarView from './toolbar/viewIndex';
type Props = {
  disableWorkspace?: boolean;
  id: string;
  version: string;
  buttonType: string;
  lang: string;
  actionRef?: React.RefObject<ActionType | undefined>;
  buttonTypeProp?: ButtonType;
  tooltipTitle?: string;
  disabled?: boolean;
  autoOpen?: boolean;
  onDrawerClose?: () => void;
};
const Studio = lazy(() => import('./studio/LifeCycleModelStudio'));

const LifeCycleModelView: FC<Props> = ({
  disableWorkspace = false,
  id,
  version,
  buttonType,
  lang,
  actionRef,
  buttonTypeProp = 'default',
  tooltipTitle,
  disabled = false,
  autoOpen = false,
  onDrawerClose,
}) => {
  const { mounted: hasWorkspaceHost } = useWorkspaceHost();
  const [drawerVisible, setDrawerVisible] = useState(false);
  const [readProblem, setReadProblem] = useState<DetailReadProblem | null>(null);
  const [readAttempt, setReadAttempt] = useState(0);
  const { token } = theme.useToken();

  const { Sider, Content } = Layout;

  const onView = useCallback(() => {
    if (hasWorkspaceHost && !disableWorkspace) {
      workspaceActions.openEntity({ type: 'lifecyclemodel', id, version, lang, mode: 'view' });
      return;
    }
    setReadProblem(null);
    setDrawerVisible(true);
  }, [hasWorkspaceHost, disableWorkspace, id, version, lang]);

  const closeDrawer = useCallback(() => {
    setDrawerVisible(false);
    onDrawerClose?.();
  }, [onDrawerClose]);

  useEffect(() => {
    if (autoOpen && id && version) {
      onView();
    }
  }, [autoOpen, id, onView, version]);

  const siderStyle: React.CSSProperties = {
    paddingTop: 8,
    textAlign: 'center',
    backgroundColor: token.colorBgBase,
  };

  const layoutStyle = {
    borderRadius: 8,
    flex: '1 1 auto',
    overflow: 'hidden',
    width: '100%',
    minWidth: 0,
    maxWidth: '100%',
    height: 'auto',
    minHeight: 0,
    maxHeight: '100%',
  };

  return (
    <>
      {!autoOpen && buttonType === 'toolIcon' ? (
        <Tooltip
          title={
            <FormattedMessage
              id='pages.lifeCycleModel.view.lifeCycleModelInformation'
              defaultMessage='Life cycle model information'
            ></FormattedMessage>
          }
          placement='left'
        >
          <Button
            type='primary'
            size='small'
            style={{ boxShadow: 'none' }}
            icon={<ProfileOutlined />}
            onClick={onView}
            disabled={disabled}
          />
        </Tooltip>
      ) : !autoOpen && buttonType === 'icon' ? (
        <Tooltip
          title={tooltipTitle ?? <FormattedMessage id='pages.button.view' defaultMessage='View' />}
        >
          <Button
            shape='circle'
            type={buttonTypeProp}
            icon={<ProfileOutlined />}
            size='small'
            onClick={onView}
          />
        </Tooltip>
      ) : !autoOpen && buttonType === 'iconModel' ? (
        <Tooltip
          title={<FormattedMessage id='pages.button.view.model' defaultMessage='View Model' />}
        >
          <Button
            disabled={disabled}
            shape='circle'
            type={buttonTypeProp}
            icon={<AppstoreOutlined />}
            size='small'
            onClick={onView}
          />
        </Tooltip>
      ) : !autoOpen ? (
        <Button onClick={onView}>
          <FormattedMessage id='pages.button.view' defaultMessage='View' />
        </Button>
      ) : null}
      <Drawer
        classNames={{
          body: 'tg-lifecycle-model-drawer-body',
          section: 'tg-lifecycle-model-drawer-section',
          wrapper: 'tg-lifecycle-model-drawer-wrapper',
        }}
        destroyOnHidden
        getContainer={() => document.body}
        title={
          <FormattedMessage id='pages.flow.model.drawer.title.view' defaultMessage='View Model' />
        }
        size='100vw'
        closable={false}
        extra={<Button icon={<CloseOutlined />} style={{ border: 0 }} onClick={closeDrawer} />}
        mask={{ closable: true }}
        open={drawerVisible}
        onClose={closeDrawer}
        rootStyle={{ maxWidth: '100vw', overflow: 'hidden' }}
        styles={{
          body: { display: 'flex', minHeight: 0, minWidth: 0, overflow: 'hidden' },
          section: { minWidth: 0, overflow: 'hidden', width: '100%' },
          wrapper: { maxWidth: '100vw', overflow: 'hidden', width: '100vw' },
        }}
      >
        <GraphProvider key={JSON.stringify([id, version])}>
          <Layout style={layoutStyle}>
            <Layout style={{ height: '100%', minHeight: 0, minWidth: 0, overflow: 'hidden' }}>
              <Content
                style={{
                  height: '100%',
                  minHeight: 0,
                  minWidth: 0,
                  overflow: 'hidden',
                  position: 'relative',
                }}
              >
                {readProblem ? (
                  <DatasetDetailFeedback
                    problem={readProblem}
                    id={id}
                    version={version}
                    onRetry={() => {
                      setReadProblem(null);
                      setReadAttempt((attempt) => attempt + 1);
                    }}
                  />
                ) : (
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
                      color: undefined,
                      thickness: 1,
                      visible: true,
                    }}
                    transformOptions={{
                      resizing: {
                        enabled: true,
                        orthogonal: false,
                      },
                    }}
                  />
                )}
              </Content>
            </Layout>
            <Sider
              width='50px'
              style={{ ...siderStyle, display: readProblem ? 'none' : undefined }}
            >
              <ToolbarView
                id={id}
                version={version}
                lang={lang}
                drawerVisible={drawerVisible}
                readAttempt={readAttempt}
                onReadProblem={setReadProblem}
                actionRef={actionRef}
              />
            </Sider>
          </Layout>
        </GraphProvider>
      </Drawer>
    </>
  );
};

export default LifeCycleModelView;

export function LifeCycleModelViewWorkspace(props: EntityRendererProps) {
  return (
    <Suspense fallback={null}>
      <Studio {...props} />
    </Suspense>
  );
}
