import { WorkspaceHostProvider, WorkspaceSurfaceProvider } from '@/contexts/workspaceHostContext';
import type { WorkspaceFormMode, WorkspaceTab } from '@/services/workspace/types';
import {
  getWorkspaceSnapshot,
  isAuthoringMode,
  useWorkspaceStore,
  workspaceActions,
} from '@/services/workspace/workspaceStore';
import {
  ArrowLeftOutlined,
  AuditOutlined,
  BulbOutlined,
  CheckCircleOutlined,
  CloseOutlined,
  CloudUploadOutlined,
  DownOutlined,
  EllipsisOutlined,
  ExclamationCircleOutlined,
  FileTextOutlined,
  LeftOutlined,
  RightOutlined,
  SaveOutlined,
  SearchOutlined,
  SyncOutlined,
} from '@ant-design/icons';
import {
  Alert,
  App,
  Badge,
  Breadcrumb,
  Button,
  Dropdown,
  type MenuProps,
  Popover,
  Space,
  Segmented,
  Tooltip,
  theme,
} from 'antd';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { useIntl } from 'umi';
import { WorkspaceCommandPalette } from './WorkspaceCommandPalette';
import {
  formatEntityTypeLabel,
  WorkspaceEmpty,
  WorkspaceEntityRenderer,
} from './WorkspaceEntityRenderer';
import { WorkspaceOutlineRail } from './WorkspaceOutlineRail';
import { WorkspacePeekPanel } from './WorkspacePeekPanel';
import { WorkspaceProblemsPanel } from './WorkspaceProblemsPanel';
import { WorkspaceUiModeSwitch } from './WorkspaceUiModeSwitch';
import { WorkspaceVersionSwitcher } from './WorkspaceVersionSwitcher';
import styles from './EntityWorkspaceShell.less';
import { EntityDot, useEntityVisual } from './entityTheme';

function WorkspaceTabPill({
  tab,
  selected,
  close,
}: {
  tab: WorkspaceTab;
  selected: boolean;
  close: () => void;
}) {
  const intl = useIntl();
  const { token } = theme.useToken();
  const visual = useEntityVisual(tab.type);
  return (
    <div
      className={`${styles.tabPill} ${selected ? styles.tabPillActive : ''}`}
      style={{
        background: selected ? visual.bg : 'transparent',
        border: `1px solid ${selected ? visual.border : 'transparent'}`,
        fontWeight: selected ? 600 : 400,
      }}
    >
      <Button
        role='tab'
        className={styles.tabButton}
        id={`workspace-tab-${tab.key}`}
        aria-selected={selected}
        aria-controls={`workspace-pane-${tab.key}`}
        type='text'
        onClick={() => workspaceActions.setActiveTab(tab.key)}
      >
        <span className={styles.tabInner}>
          <EntityDot type={tab.type} size={7} />
          <span
            style={{
              color: token.colorTextSecondary,
              flexShrink: 0,
              fontSize: 12,
              fontWeight: 400,
            }}
          >
            {formatEntityTypeLabel(intl, tab.type)}
          </span>
          <Tooltip title={tab.title}>
            <span className={styles.tabTitle}>{tab.title}</span>
          </Tooltip>
          {tab.dirty && (
            <Badge
              color={token.colorWarning}
              aria-label={intl.formatMessage(
                {
                  id: 'component.entityWorkspace.unsavedDrafts',
                  defaultMessage: '{count} unsaved drafts',
                },
                { count: 1 },
              )}
            />
          )}
          <Badge size='small' count={tab.issues.length} />
        </span>
      </Button>
      <Button
        type='text'
        size='small'
        shape='circle'
        className={styles.tabClose}
        icon={<CloseOutlined aria-hidden />}
        style={{ flexShrink: 0, width: 22, minWidth: 22, height: 22 }}
        disabled={tab.saving}
        aria-label={`${intl.formatMessage({ id: 'component.entityWorkspace.closeTab', defaultMessage: 'Close tab' })}: ${tab.title}`}
        onClick={close}
      />
    </div>
  );
}

export function EntityWorkspaceShell({ children }: { children?: ReactNode }) {
  const intl = useIntl();
  const { token } = theme.useToken();
  const { modal, message } = App.useApp();
  const state = useWorkspaceStore();
  const { tabs, activeTabKey, formMode, isOpen } = state;
  const hasWorkspace = tabs.length > 0 || state.peekStack.length > 0;
  const active = tabs.find((tab) => tab.key === activeTabKey);
  const dirty = tabs.filter((tab) => tab.dirty);
  const issueCount = tabs.reduce((count, tab) => count + tab.issues.length, 0);
  const [checkingTabKey, setCheckingTabKey] = useState<string | null>(null);
  const tabListRef = useRef<HTMLDivElement>(null);
  const [tabOverflow, setTabOverflow] = useState({ left: false, right: false });
  const syncTabOverflow = useCallback(() => {
    const el = tabListRef.current;
    if (!el) {
      setTabOverflow((prev) => (prev.left || prev.right ? { left: false, right: false } : prev));
      return;
    }
    const left = el.scrollLeft > 1;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
    setTabOverflow((prev) => (prev.left === left && prev.right === right ? prev : { left, right }));
  }, []);
  const scrollTabs = useCallback(
    (delta: number) => {
      const el = tabListRef.current;
      if (!el) return;
      if (typeof el.scrollBy === 'function') {
        el.scrollBy({ left: delta, behavior: 'smooth' });
      } else {
        el.scrollLeft += delta;
      }
      syncTabOverflow();
    },
    [syncTabOverflow],
  );
  const saveFailed = () =>
    message.error(
      intl.formatMessage({
        id: 'component.entityWorkspace.saveFailed',
        defaultMessage: 'Could not save. Please retry.',
      }),
    );
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        workspaceActions.setCmdkOpen(!getWorkspaceSnapshot().cmdkOpen);
      }
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);
  useEffect(() => {
    if (!isOpen || !hasWorkspace) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [isOpen, hasWorkspace]);
  useEffect(() => {
    syncTabOverflow();
    const el = tabListRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(syncTabOverflow);
    observer.observe(el);
    return () => observer.disconnect();
  }, [tabs.length, activeTabKey, isOpen, syncTabOverflow]);
  useEffect(() => {
    if (isOpen) {
      const tabButton = document.getElementById(`workspace-tab-${activeTabKey}`);
      (tabButton?.parentElement ?? tabButton)?.scrollIntoView?.({
        block: 'nearest',
        inline: 'nearest',
      });
      syncTabOverflow();
    }
  }, [activeTabKey, isOpen, syncTabOverflow]);
  const close = (tab: WorkspaceTab) => {
    if (!tab.dirty) {
      workspaceActions.closeTab(tab.key);
      return;
    }
    const dialog = modal.confirm({
      title: intl.formatMessage({
        id: 'component.entityWorkspace.dirtyCloseTitle',
        defaultMessage: 'Close unsaved draft?',
      }),
      content: intl.formatMessage(
        {
          id: 'component.entityWorkspace.dirtyCloseConfirm',
          defaultMessage: '“{title}” has unsaved changes. Closing it will discard them.',
        },
        { title: tab.title },
      ),
      okText: intl.formatMessage({
        id: 'component.entityWorkspace.saveAndClose',
        defaultMessage: 'Save and close',
      }),
      cancelText: intl.formatMessage({
        id: 'component.entityWorkspace.keepEditing',
        defaultMessage: 'Keep editing',
      }),
      onOk: (closeDialog: () => void) => {
        const pending = workspaceActions.saveTab(tab.key);
        dialog.update({ okButtonProps: { loading: true }, cancelButtonProps: { disabled: true } });
        void pending.then((saved) => {
          if (
            !saved ||
            getWorkspaceSnapshot().tabs.some((item) => item.key === tab.key && item.dirty)
          ) {
            dialog.update({
              okButtonProps: { loading: false },
              cancelButtonProps: { disabled: false },
            });
            if (!saved) void saveFailed();
            else
              void message.warning(
                intl.formatMessage(
                  {
                    id: 'component.entityWorkspace.unsavedDrafts',
                    defaultMessage: '{count} unsaved drafts',
                  },
                  { count: 1 },
                ),
              );
            return;
          }
          workspaceActions.closeTab(tab.key);
          closeDialog();
        });
      },
      footer: (_, { OkBtn, CancelBtn }) => (
        <Space wrap>
          <CancelBtn />
          <Button
            danger
            disabled={getWorkspaceSnapshot().tabs.some(
              (item) => item.key === tab.key && item.saving,
            )}
            onClick={() => {
              workspaceActions.closeTab(tab.key);
              dialog.destroy();
            }}
          >
            {intl.formatMessage({
              id: 'component.entityWorkspace.discardChanges',
              defaultMessage: 'Discard changes',
            })}
          </Button>
          <OkBtn />
        </Space>
      ),
    });
  };
  const activeController = active ? workspaceActions.getController(active.key) : undefined;
  const showEntityActions = Boolean(
    active && isAuthoringMode(active.mode) && active.type !== 'lifecyclemodel',
  );
  const actionBusy = Boolean(
    active?.actionState?.busy || active?.saving || (active && checkingTabKey === active.key),
  );
  const searchLabel = intl.formatMessage({
    id: 'component.entityWorkspace.search',
    defaultMessage: 'Search datasets',
  });
  const unsavedDraftsLabel = intl.formatMessage(
    {
      id: 'component.entityWorkspace.unsavedDrafts',
      defaultMessage: '{count} unsaved drafts',
    },
    { count: dirty.length },
  );
  const problemsLabel = intl.formatMessage({
    id: 'component.entityWorkspace.problems',
    defaultMessage: 'Problems',
  });
  const moreActionsLabel = intl.formatMessage({
    id: 'component.entityWorkspace.moreActions',
    defaultMessage: 'More actions',
  });
  const moreMenuItems: NonNullable<MenuProps['items']> = [];
  if (showEntityActions && active && activeController) {
    if (activeController.runAISuggestion && active.actionState?.canAiCheck) {
      moreMenuItems.push({
        key: 'aiCheck',
        icon: <BulbOutlined aria-hidden />,
        label: intl.formatMessage({
          id: 'component.aiSuggestion.button.aiCheck',
          defaultMessage: 'AI Check',
        }),
        disabled: actionBusy,
        onClick: () => activeController.runAISuggestion?.(),
      });
    }
    if (
      activeController.submitReview &&
      !active.hideReviewButton &&
      !active.actionState?.hideReview
    ) {
      moreMenuItems.push({
        key: 'submitReview',
        icon: <AuditOutlined aria-hidden />,
        label: intl.formatMessage({
          id: 'pages.button.review',
          defaultMessage: 'Submit for Review',
        }),
        disabled: actionBusy || Boolean(active.actionState?.reviewDisabled),
        onClick: () => void activeController.submitReview?.(),
      });
    }
    if (activeController.updateReference) {
      moreMenuItems.push({
        key: 'updateReference',
        icon: <SyncOutlined aria-hidden />,
        label: intl.formatMessage({
          id: 'pages.button.updateReference',
          defaultMessage: 'Update Reference',
        }),
        disabled: actionBusy,
        onClick: () => void activeController.updateReference?.(),
      });
    }
    if (activeController.syncOpenData && active.actionState?.canSyncOpenData) {
      moreMenuItems.push({
        key: 'syncOpenData',
        icon: <CloudUploadOutlined aria-hidden />,
        label: intl.formatMessage({
          id: 'pages.button.syncToOpenData',
          defaultMessage: 'Sync to Open Data',
        }),
        disabled: actionBusy || Boolean(active.actionState?.syncOpenDataDisabled),
        onClick: () => void activeController.syncOpenData?.(),
      });
    }
  }
  return (
    <WorkspaceHostProvider>
      <div inert={isOpen && hasWorkspace ? true : undefined}>{children}</div>
      {!isOpen && hasWorkspace && (
        <Button
          type='primary'
          shape='round'
          style={{
            position: 'fixed',
            right: 24,
            bottom: 24,
            zIndex: 900,
            boxShadow: token.boxShadow,
            background: token.colorPrimary,
            color: token.colorTextLightSolid,
          }}
          onClick={() => workspaceActions.restoreWorkspace()}
        >
          {intl.formatMessage({
            id: 'component.entityWorkspace.restoreWorkspace',
            defaultMessage: 'Restore workspace',
          })}{' '}
          ({tabs.length} ·{' '}
          {intl.formatMessage(
            {
              id: 'component.entityWorkspace.unsavedDrafts',
              defaultMessage: '{count} unsaved drafts',
            },
            { count: dirty.length },
          )}
          )
        </Button>
      )}
      {hasWorkspace && (
        <div
          role='dialog'
          aria-modal={isOpen ? true : undefined}
          aria-label={intl.formatMessage({
            id: 'component.entityWorkspace.title',
            defaultMessage: 'Entity workspace',
          })}
          className={styles.workspace}
          style={
            {
              '--ws-primary': token.colorPrimary,
              '--ws-primary-soft': `color-mix(in srgb, ${token.colorPrimary} 9%, ${token.colorBgContainer})`,
              '--ws-primary-soft-border': `color-mix(in srgb, ${token.colorPrimary} 26%, transparent)`,
              '--ws-primary-bg': `color-mix(in srgb, ${token.colorPrimary} 9%, ${token.colorBgContainer})`,
              '--ws-primary-border': `color-mix(in srgb, ${token.colorPrimary} 26%, transparent)`,
              '--ws-border': token.colorBorder,
              '--ws-text': token.colorText,
              '--ws-rail-bg': `color-mix(in srgb, ${token.colorPrimary} 5%, ${token.colorBgLayout})`,
              '--ws-bg-container': token.colorBgContainer,
              '--ws-bg-layout': token.colorBgLayout,
              '--ws-fill-tertiary': token.colorFillTertiary,
              '--ws-fill-quaternary': token.colorFillQuaternary,
              '--ws-border-secondary': token.colorBorderSecondary,
              '--ws-text-secondary': token.colorTextSecondary,
              '--ws-text-tertiary': token.colorTextTertiary,
              '--ws-shadow': token.boxShadowSecondary,
              position: 'fixed',
              inset: 0,
              zIndex: 900,
              display: isOpen ? 'flex' : 'none',
              flexDirection: 'column',
              background: token.colorBgContainer,
              color: token.colorText,
            } as CSSProperties
          }
        >
          <header
            className={styles.header}
            style={{
              display: 'flex',
              flexWrap: 'nowrap',
              alignItems: 'center',
              gap: 8,
              height: 48,
              flexShrink: 0,
              padding: '0 12px',
              background: token.colorBgContainer,
              borderBottom: `1px solid ${token.colorBorderSecondary}`,
            }}
          >
            <Button
              type='text'
              className={styles.backButton}
              icon={<ArrowLeftOutlined aria-hidden />}
              onClick={() => workspaceActions.minimizeWorkspace()}
            >
              {intl.formatMessage({
                id: 'component.entityWorkspace.backToList',
                defaultMessage: 'Back to list',
              })}
            </Button>
            <span aria-hidden className={styles.headerDivider} />
            <div className={styles.tabStrip}>
              <div
                ref={tabListRef}
                role='tablist'
                aria-label={intl.formatMessage({
                  id: 'component.entityWorkspace.title',
                  defaultMessage: 'Entity workspace',
                })}
                className={[
                  styles.tabList,
                  tabOverflow.left && tabOverflow.right
                    ? styles.tabListFadeBoth
                    : tabOverflow.left
                      ? styles.tabListFadeLeft
                      : tabOverflow.right
                        ? styles.tabListFadeRight
                        : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onScroll={syncTabOverflow}
                onWheel={(event) => {
                  const el = tabListRef.current;
                  if (
                    !el ||
                    el.scrollWidth <= el.clientWidth ||
                    Math.abs(event.deltaY) <= Math.abs(event.deltaX)
                  )
                    return;
                  el.scrollLeft += event.deltaY;
                  syncTabOverflow();
                }}
              >
                {tabs.map((tab) => (
                  <WorkspaceTabPill
                    key={tab.key}
                    tab={tab}
                    selected={tab.key === activeTabKey}
                    close={() => close(tab)}
                  />
                ))}
              </div>
              {(tabOverflow.left || tabOverflow.right) && (
                <>
                  <Button
                    type='text'
                    size='small'
                    className={styles.tabScrollBtn}
                    disabled={!tabOverflow.left}
                    icon={<LeftOutlined aria-hidden />}
                    aria-label={intl.formatMessage({
                      id: 'component.entityWorkspace.scrollTabsLeft',
                      defaultMessage: 'Scroll tabs left',
                    })}
                    onClick={() => scrollTabs(-180)}
                  />
                  <Button
                    type='text'
                    size='small'
                    className={styles.tabScrollBtn}
                    disabled={!tabOverflow.right}
                    icon={<RightOutlined aria-hidden />}
                    aria-label={intl.formatMessage({
                      id: 'component.entityWorkspace.scrollTabsRight',
                      defaultMessage: 'Scroll tabs right',
                    })}
                    onClick={() => scrollTabs(180)}
                  />
                  <Dropdown
                    trigger={['click']}
                    menu={{
                      selectedKeys: activeTabKey ? [activeTabKey] : [],
                      items: tabs.map((item) => ({
                        key: item.key,
                        label: (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6,
                              maxWidth: 260,
                            }}
                          >
                            <EntityDot type={item.type} size={7} />
                            <span
                              style={{
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {item.title}
                            </span>
                            {item.dirty && <Badge color={token.colorWarning} />}
                          </span>
                        ),
                        onClick: () => workspaceActions.setActiveTab(item.key),
                      })),
                    }}
                  >
                    <Button
                      type='text'
                      size='small'
                      className={styles.tabScrollBtn}
                      icon={<DownOutlined aria-hidden />}
                      aria-label={intl.formatMessage({
                        id: 'component.entityWorkspace.allTabs',
                        defaultMessage: 'All open tabs',
                      })}
                    />
                  </Dropdown>
                </>
              )}
              {active &&
                active.mode !== 'create' &&
                Boolean(active.id) &&
                Boolean(active.version) && <span aria-hidden className={styles.headerDivider} />}
              {active && <WorkspaceVersionSwitcher tab={active} />}
            </div>
            <div className={styles.headerActions}>
              {isAuthoringMode(active?.mode) &&
                (active?.type !== 'lifecyclemodel' || active.studioView === 'info') && (
                  <Segmented<WorkspaceFormMode>
                    size='middle'
                    className={styles.modeSwitch}
                    aria-label={intl.formatMessage({
                      id: 'component.entityWorkspace.formMode',
                      defaultMessage: 'Form mode',
                    })}
                    value={formMode}
                    onChange={(mode) => workspaceActions.setFormMode(mode)}
                    options={[
                      {
                        value: 'compact',
                        label: intl.formatMessage({
                          id: 'component.entityWorkspace.compactMode',
                          defaultMessage: 'Compact',
                        }),
                      },
                      {
                        value: 'pro',
                        label: intl.formatMessage({
                          id: 'component.entityWorkspace.proMode',
                          defaultMessage: 'Pro',
                        }),
                      },
                    ]}
                  />
                )}
              <Tooltip title={`${searchLabel} (⌘K)`}>
                <Button
                  className={styles.compactTrigger}
                  icon={<SearchOutlined aria-hidden />}
                  aria-label={`${searchLabel} (⌘K)`}
                  onClick={() => workspaceActions.setCmdkOpen(true)}
                >
                  <span className={styles.kbdHint}>⌘K</span>
                </Button>
              </Tooltip>
              <Popover
                trigger='click'
                content={
                  <Space orientation='vertical' style={{ maxWidth: 420 }}>
                    <Alert
                      type='info'
                      showIcon
                      title={intl.formatMessage({
                        id: 'component.entityWorkspace.transactionNotice',
                        defaultMessage:
                          'Each dataset is saved separately. A failed save does not undo changes already saved.',
                      })}
                      description={intl.formatMessage({
                        id: 'component.entityWorkspace.draftNotice',
                        defaultMessage:
                          'Drafts are kept in this page’s memory. Closing or refreshing the page loses unsaved changes.',
                      })}
                    />
                    {dirty.map((tab) => (
                      <Space key={tab.key}>
                        <Button type='link' onClick={() => workspaceActions.setActiveTab(tab.key)}>
                          {tab.title}
                        </Button>
                        <Button
                          loading={tab.saving}
                          onClick={async () => {
                            if (!(await workspaceActions.saveTab(tab.key))) void saveFailed();
                          }}
                        >
                          {intl.formatMessage({
                            id: 'component.entityWorkspace.save',
                            defaultMessage: 'Save',
                          })}
                        </Button>
                      </Space>
                    ))}
                    <Button
                      disabled={!dirty.length}
                      onClick={async () => {
                        const result = await workspaceActions.saveAllDirtyTabs();
                        void message.info(
                          intl.formatMessage(
                            {
                              id: 'component.entityWorkspace.saveAllResult',
                              defaultMessage: 'Saved: {saved}. Failed: {failed}.',
                            },
                            result,
                          ),
                        );
                      }}
                    >
                      {intl.formatMessage({
                        id: 'component.entityWorkspace.saveAll',
                        defaultMessage: 'Save all drafts',
                      })}
                    </Button>
                  </Space>
                }
              >
                <span style={{ display: 'inline-flex' }}>
                  <Tooltip title={unsavedDraftsLabel}>
                    <Button
                      className={styles.compactTrigger}
                      aria-label={unsavedDraftsLabel}
                      style={{
                        color: dirty.length ? token.colorWarningText : undefined,
                        background: dirty.length ? token.colorWarningBg : undefined,
                        borderColor: dirty.length ? token.colorWarningBorder : undefined,
                      }}
                    >
                      {dirty.length > 0 ? (
                        <Badge color={token.colorWarning} />
                      ) : (
                        <FileTextOutlined aria-hidden className={styles.mutedIcon} />
                      )}
                      <span className={styles.countNum}>{dirty.length}</span>
                    </Button>
                  </Tooltip>
                </span>
              </Popover>
              <Tooltip title={`${problemsLabel} (${issueCount})`}>
                <Button
                  className={styles.compactTrigger}
                  aria-label={`${problemsLabel} (${issueCount})`}
                  style={
                    issueCount
                      ? {
                          background: token.colorErrorBg,
                          borderColor: token.colorErrorBorder,
                          color: token.colorErrorText,
                        }
                      : undefined
                  }
                  aria-pressed={state.problemsOpen}
                  onClick={() => workspaceActions.setProblemsOpen(!state.problemsOpen)}
                >
                  <ExclamationCircleOutlined
                    aria-hidden
                    className={issueCount ? undefined : styles.mutedIcon}
                  />
                  <span className={styles.countNum}>{issueCount}</span>
                </Button>
              </Tooltip>
              <WorkspaceUiModeSwitch variant='workspace' />
              {isAuthoringMode(active?.mode) && (
                <span aria-hidden className={styles.headerDivider} />
              )}
              {showEntityActions && activeController?.runCheck && (
                <Button
                  icon={<CheckCircleOutlined aria-hidden />}
                  disabled={Boolean(active?.actionState?.busy || active?.saving)}
                  loading={checkingTabKey === active?.key}
                  onClick={async () => {
                    if (!active) return;
                    setCheckingTabKey(active.key);
                    try {
                      await activeController.runCheck?.();
                    } finally {
                      setCheckingTabKey((current) => (current === active.key ? null : current));
                    }
                  }}
                >
                  {intl.formatMessage({
                    id: 'pages.button.check',
                    defaultMessage: 'Data Check',
                  })}
                </Button>
              )}
              {showEntityActions && moreMenuItems.length > 0 && (
                <Dropdown
                  menu={{ items: moreMenuItems }}
                  trigger={['click']}
                  placement='bottomRight'
                >
                  <span style={{ display: 'inline-flex' }}>
                    <Tooltip title={moreActionsLabel}>
                      <Button
                        className={styles.iconActionButton}
                        icon={<EllipsisOutlined aria-hidden />}
                        aria-label={moreActionsLabel}
                        disabled={actionBusy}
                      />
                    </Tooltip>
                  </span>
                </Dropdown>
              )}
              {isAuthoringMode(active?.mode) && (
                <Button
                  type='primary'
                  icon={<SaveOutlined aria-hidden />}
                  disabled={Boolean(active.actionState?.busy || checkingTabKey === active.key)}
                  loading={active.saving}
                  onClick={async () => {
                    if (!(await workspaceActions.saveTab(active.key))) void saveFailed();
                  }}
                >
                  {intl.formatMessage({
                    id: 'component.entityWorkspace.save',
                    defaultMessage: 'Save',
                  })}
                </Button>
              )}
            </div>
          </header>
          {state.breadcrumb.length > 1 && (
            <div className={styles.breadcrumbBar}>
              <Tooltip title={state.breadcrumb[state.breadcrumb.length - 2].label}>
                <Button
                  type='text'
                  size='small'
                  className={styles.breadcrumbBack}
                  icon={<ArrowLeftOutlined aria-hidden />}
                  aria-label={state.breadcrumb[state.breadcrumb.length - 2].label}
                  onClick={() =>
                    workspaceActions.setActiveTab(
                      state.breadcrumb[state.breadcrumb.length - 2].entityKey,
                    )
                  }
                />
              </Tooltip>
              <Breadcrumb
                className={styles.breadcrumb}
                items={state.breadcrumb.map((item, idx) => ({
                  title:
                    idx < state.breadcrumb.length - 1 ? (
                      <Tooltip title={item.label}>
                        <Button
                          type='text'
                          size='small'
                          className={styles.breadcrumbLink}
                          onClick={() => workspaceActions.setActiveTab(item.entityKey)}
                        >
                          <span className={styles.breadcrumbItemInner}>
                            <EntityDot type={item.type} size={6} />
                            <span className={styles.breadcrumbText}>{item.label}</span>
                          </span>
                        </Button>
                      </Tooltip>
                    ) : (
                      <Tooltip title={item.label}>
                        <span className={styles.breadcrumbCurrent} aria-current='page'>
                          <EntityDot type={item.type} size={6} />
                          <span className={styles.breadcrumbText}>{item.label}</span>
                        </span>
                      </Tooltip>
                    ),
                }))}
              />
            </div>
          )}

          <div style={{ display: 'flex', flex: 1, minHeight: 0, minWidth: 0, overflow: 'auto' }}>
            {active && (active.type !== 'lifecyclemodel' || active.studioView === 'info') && (
              <WorkspaceOutlineRail tab={active} />
            )}
            <main style={{ display: 'flex', flex: 1, minWidth: 0, overflow: 'auto' }}>
              <WorkspaceSurfaceProvider surface='tab'>
                {!tabs.length && <WorkspaceEmpty />}
                {tabs.map((tab) => (
                  <section
                    key={tab.key}
                    id={`workspace-pane-${tab.key}`}
                    role='tabpanel'
                    aria-labelledby={`workspace-tab-${tab.key}`}
                    aria-hidden={tab.key !== activeTabKey}
                    style={{
                      display: tab.key === activeTabKey ? 'block' : 'none',
                      flex: '1 1 0',
                      width: '100%',
                      minWidth: 0,
                      overflow: 'auto',
                      padding: '20px 24px',
                      ...(tab.type === 'lifecyclemodel'
                        ? {
                            minHeight: 0,
                            display: tab.key === activeTabKey ? 'flex' : 'none',
                            flexDirection: 'column',
                            ...((tab.studioView ?? 'canvas') !== 'info'
                              ? { padding: 0, overflow: 'hidden' }
                              : {}),
                          }
                        : {}),
                      background: token.colorBgContainer,
                    }}
                  >
                    <WorkspaceEntityRenderer tab={tab} />
                  </section>
                ))}
              </WorkspaceSurfaceProvider>
            </main>
            <WorkspaceSurfaceProvider surface='peek'>
              <WorkspacePeekPanel />
            </WorkspaceSurfaceProvider>
          </div>
          <WorkspaceProblemsPanel />
        </div>
      )}
      <WorkspaceCommandPalette />
    </WorkspaceHostProvider>
  );
}

export default EntityWorkspaceShell;
