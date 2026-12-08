import { setWorkspaceUiMode, useWorkspaceUiMode } from '@/services/workspace/workspacePreference';
import { getWorkspaceSnapshot, workspaceActions } from '@/services/workspace/workspaceStore';
import { AppstoreOutlined, RollbackOutlined } from '@ant-design/icons';
import { App, Button, Space, Tooltip, theme } from 'antd';
import type { CSSProperties, FC } from 'react';
import { useIntl } from 'umi';
import styles from './WorkspaceUiModeSwitch.less';

export function useSwitchWorkspaceUiMode() {
  const intl = useIntl();
  const { message, modal } = App.useApp();
  const uiMode = useWorkspaceUiMode();

  const switchToWorkspace = () => {
    setWorkspaceUiMode('workspace');
    void message.success(
      intl.formatMessage({
        id: 'component.workspaceUiMode.switchedToWorkspace',
        defaultMessage: 'Switched to the new Entity Workspace',
      }),
    );
  };

  const completeSwitchToClassic = () => {
    workspaceActions.resetWorkspace({ preserveFormMode: true });
    setWorkspaceUiMode('classic');
    void message.info(
      intl.formatMessage({
        id: 'component.workspaceUiMode.switchedToClassic',
        defaultMessage: 'Switched back to Classic UI',
      }),
    );
  };

  const switchToClassic = () => {
    const dirtyTabs = getWorkspaceSnapshot().tabs.filter((tab) => tab.dirty);
    if (dirtyTabs.length === 0) {
      completeSwitchToClassic();
      return;
    }

    const dialog = modal.confirm({
      title: intl.formatMessage({
        id: 'component.workspaceUiMode.dirtySwitchTitle',
        defaultMessage: 'Switch back to Classic UI?',
      }),
      content: intl.formatMessage(
        {
          id: 'component.workspaceUiMode.dirtySwitchConfirm',
          defaultMessage:
            'You have {count} unsaved draft(s) in the new workspace. Switching back to Classic UI will close the workspace and discard unsaved changes.',
        },
        { count: dirtyTabs.length },
      ),
      okText: intl.formatMessage({
        id: 'component.workspaceUiMode.saveAllAndSwitch',
        defaultMessage: 'Save all and switch',
      }),
      cancelText: intl.formatMessage({
        id: 'component.workspaceUiMode.stayInNew',
        defaultMessage: 'Stay in new UI',
      }),
      onOk: (closeDialog: () => void) => {
        dialog.update({ okButtonProps: { loading: true }, cancelButtonProps: { disabled: true } });
        void workspaceActions.saveAllDirtyTabs().then((result) => {
          const remainingDirty = getWorkspaceSnapshot().tabs.filter((tab) => tab.dirty).length;
          if (result.failed === 0 && remainingDirty === 0) {
            completeSwitchToClassic();
            closeDialog();
            return;
          }
          dialog.update({
            okButtonProps: { loading: false },
            cancelButtonProps: { disabled: false },
          });
          void message.warning(
            intl.formatMessage(
              {
                id: 'component.entityWorkspace.saveAllResult',
                defaultMessage: 'Saved: {saved}. Failed: {failed}.',
              },
              result,
            ),
          );
        });
      },
      footer: (_, { OkBtn, CancelBtn }) => (
        <Space wrap>
          <CancelBtn />
          <Button
            danger
            disabled={getWorkspaceSnapshot().tabs.some((tab) => tab.saving)}
            onClick={() => {
              completeSwitchToClassic();
              dialog.destroy();
            }}
          >
            {intl.formatMessage({
              id: 'component.workspaceUiMode.discardAndSwitch',
              defaultMessage: 'Discard and switch',
            })}
          </Button>
          <OkBtn />
        </Space>
      ),
    });
  };

  return {
    uiMode,
    switchToWorkspace,
    switchToClassic,
  };
}

export type WorkspaceUiModeSwitchProps = {
  variant?: 'header' | 'workspace';
};

export const WorkspaceUiModeSwitch: FC<WorkspaceUiModeSwitchProps> = ({ variant = 'header' }) => {
  const intl = useIntl();
  const { token } = theme.useToken();
  const { uiMode, switchToWorkspace, switchToClassic } = useSwitchWorkspaceUiMode();

  const tryNewLabel = intl.formatMessage({
    id: 'component.workspaceUiMode.tryNew',
    defaultMessage: 'New UI',
  });
  const tryNewTooltip = intl.formatMessage({
    id: 'component.workspaceUiMode.tryNewTooltip',
    defaultMessage: 'Switch to the new multi-tab Entity Workspace',
  });
  const switchToClassicLabel = intl.formatMessage({
    id: 'component.workspaceUiMode.switchToClassic',
    defaultMessage: 'Classic UI',
  });
  const switchToClassicTooltip = intl.formatMessage({
    id: 'component.workspaceUiMode.switchToClassicTooltip',
    defaultMessage: 'Switch back to the classic drawer interface',
  });

  if (variant === 'workspace') {
    return (
      <Tooltip title={switchToClassicTooltip}>
        <Button
          className={styles.workspaceIconButton}
          icon={<RollbackOutlined aria-hidden />}
          aria-label={switchToClassicTooltip}
          onClick={switchToClassic}
        />
      </Tooltip>
    );
  }

  const isClassic = uiMode === 'classic';
  const tooltip = isClassic ? tryNewTooltip : switchToClassicTooltip;
  const label = isClassic ? tryNewLabel : switchToClassicLabel;
  const themeVars = {
    '--ws-switch-primary': token.colorPrimary,
    '--ws-switch-primary-bg': `color-mix(in srgb, ${token.colorPrimary} 10%, ${token.colorBgContainer})`,
    '--ws-switch-primary-border': `color-mix(in srgb, ${token.colorPrimary} 28%, transparent)`,
    '--ws-switch-text-secondary': token.colorTextSecondary,
    '--ws-switch-text': token.colorText,
    '--ws-switch-fill-tertiary': token.colorFillTertiary,
    '--ws-switch-border-secondary': token.colorBorderSecondary,
  } as CSSProperties;

  return (
    <Tooltip title={tooltip}>
      <button
        type='button'
        className={isClassic ? styles.headerButtonNew : styles.headerButtonClassic}
        style={themeVars}
        aria-label={tooltip}
        onClick={isClassic ? switchToWorkspace : switchToClassic}
      >
        {isClassic ? <AppstoreOutlined aria-hidden /> : <RollbackOutlined aria-hidden />}
        <span className={styles.headerLabel}>{label}</span>
      </button>
    </Tooltip>
  );
};

export default WorkspaceUiModeSwitch;
