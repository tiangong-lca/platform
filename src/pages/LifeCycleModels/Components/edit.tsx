import type { EntityRendererProps } from '@/components/EntityWorkspace/WorkspaceEntityRenderer';
import { useWorkspaceHost } from '@/contexts/workspaceHostContext';
import { workspaceActions } from '@/services/workspace/workspaceStore';
import { lazy, Suspense } from 'react';
import X6GraphComponent from '@/components/X6Graph';
import { GraphProvider } from '@/contexts/graphContext';
import type { refDataType } from '@/pages/Utils/review';
import { CloseOutlined, FormOutlined } from '@ant-design/icons';
import { ActionType } from '@ant-design/pro-components';
import { Button, Drawer, Layout, theme, Tooltip } from 'antd';
import type { FC } from 'react';
import { useCallback, useEffect, useState } from 'react';
import { FormattedMessage } from 'umi';
import { lifeCycleModelConnectionOptions } from './graphConnectionOptions';
import ToolbarEdit from './toolbar/editIndex';

type Props = {
  disableWorkspace?: boolean;
  id: string | undefined;
  version: string | undefined;
  buttonType: 'icon' | 'text' | 'toolIcon';
  lang: string;
  actionRef?: React.RefObject<ActionType | undefined>;
  disabled?: boolean;
  hideReviewButton?: boolean;
  updateNodeCb?: (ref: refDataType) => Promise<void>;
  autoOpen?: boolean;
  autoCheckRequired?: boolean;
  onDrawerClose?: () => void;
};
const Studio = lazy(() => import('./studio/LifeCycleModelStudio'));

const LifeCycleModelEdit: FC<Props> = ({
  disableWorkspace = false,
  id,
  version,
  buttonType,
  lang,
  actionRef,
  disabled = false,
  hideReviewButton = false,
  updateNodeCb,
  autoOpen = false,
  autoCheckRequired = false,
  onDrawerClose,
}) => {
  const { mounted: hasWorkspaceHost } = useWorkspaceHost();
  const [isSave, setIsSave] = useState(false);
  const [drawerVisible, setDrawerVisible] = useState(false);

  const { token } = theme.useToken();

  const { Sider, Content } = Layout;

  const onEdit = useCallback(() => {
    if (hasWorkspaceHost && !disableWorkspace && id && version) {
      workspaceActions.openEntity({
        type: 'lifecyclemodel',
        id,
        version,
        lang,
        mode: 'edit',
        disabled,
        hideReviewButton,
      });
      return;
    }
    setDrawerVisible(true);
  }, [hasWorkspaceHost, disableWorkspace, id, version, lang, disabled, hideReviewButton]);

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

  const reload = useCallback(() => {
    actionRef?.current?.reload();
  }, [actionRef]);

  const handleSubmitReviewSuccess = useCallback(() => {
    setIsSave(true);
    reload();
    setDrawerVisible(false);
    onDrawerClose?.();
  }, [onDrawerClose, reload]);

  useEffect(() => {
    if (autoOpen && id && version) {
      onEdit();
    }
  }, [autoOpen, id, version, onEdit]);

  const closeDrawer = useCallback(() => {
    if (isSave) reload();
    setDrawerVisible(false);
    onDrawerClose?.();
  }, [isSave, onDrawerClose, reload]);

  return (
    <>
      {!autoOpen &&
        (buttonType === 'toolIcon' ? (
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
              icon={<FormOutlined />}
              onClick={onEdit}
              disabled={disabled}
            />
          </Tooltip>
        ) : buttonType === 'icon' ? (
          <Tooltip title={<FormattedMessage id='pages.button.edit' defaultMessage='Edit' />}>
            <Button
              disabled={disabled}
              shape='circle'
              icon={<FormOutlined />}
              size='small'
              onClick={onEdit}
            />
          </Tooltip>
        ) : (
          <Button disabled={disabled} onClick={onEdit}>
            <FormattedMessage id='pages.button.edit' defaultMessage='Edit' />
          </Button>
        ))}
      <Drawer
        getContainer={() => document.body}
        title={
          <FormattedMessage
            id={'pages.flow.model.drawer.title.edit'}
            defaultMessage={'Edit Model'}
          />
        }
        size='100%'
        closable={false}
        extra={<Button icon={<CloseOutlined />} style={{ border: 0 }} onClick={closeDrawer} />}
        mask={{ closable: false }}
        open={drawerVisible}
        onClose={closeDrawer}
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
                id={id ?? ''}
                version={version ?? ''}
                lang={lang}
                drawerVisible={drawerVisible}
                autoCheckRequired={autoCheckRequired}
                isSave={isSave}
                setIsSave={setIsSave}
                action={'edit'}
                hideReviewButton={hideReviewButton}
                updateNodeCb={updateNodeCb}
                onSubmitReviewSuccess={handleSubmitReviewSuccess}
              />
            </Sider>
          </Layout>
        </GraphProvider>
      </Drawer>
    </>
  );
};

export default LifeCycleModelEdit;

export function LifeCycleModelEditWorkspace(props: EntityRendererProps) {
  return (
    <Suspense fallback={null}>
      <Studio {...props} />
    </Suspense>
  );
}
