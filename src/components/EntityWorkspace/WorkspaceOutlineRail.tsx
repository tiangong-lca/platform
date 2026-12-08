import type { WorkspaceTab } from '@/services/workspace/types';
import {
  isAuthoringMode,
  useWorkspaceStore,
  workspaceActions,
} from '@/services/workspace/workspaceStore';
import {
  AppstoreOutlined,
  AuditOutlined,
  BarChartOutlined,
  BarsOutlined,
  ExperimentOutlined,
  FileTextOutlined,
  ProfileOutlined,
  SafetyCertificateOutlined,
  SlidersOutlined,
  SwapOutlined,
} from '@ant-design/icons';
import { Badge, Button, Grid, Tooltip, theme } from 'antd';
import { type CSSProperties, useEffect, useState } from 'react';
import { useIntl } from 'umi';
import styles from './WorkspaceOutlineRail.less';

const clampWidth = (value: number) => Math.min(400, Math.max(210, value));

function SidebarToggleIcon({ collapsed }: { collapsed: boolean }) {
  return (
    <svg
      width='16'
      height='16'
      viewBox='0 0 16 16'
      fill='none'
      stroke='currentColor'
      strokeWidth='1.4'
      strokeLinecap='round'
      strokeLinejoin='round'
      aria-hidden='true'
    >
      <rect x='1.75' y='2.5' width='12.5' height='11' rx='2' />
      <line x1='5.75' y1='2.5' x2='5.75' y2='13.5' />
      <polyline points={collapsed ? '8.5,6.25 10.5,8 8.5,9.75' : '10.25,6.25 8.25,8 10.25,9.75'} />
    </svg>
  );
}

function getSectionIcon(key: string) {
  if (key.endsWith('Information')) {
    return <FileTextOutlined aria-hidden />;
  }
  switch (key) {
    case 'modellingAndValidation':
      return <ExperimentOutlined aria-hidden />;
    case 'administrativeInformation':
      return <ProfileOutlined aria-hidden />;
    case 'exchanges':
      return <SwapOutlined aria-hidden />;
    case 'lciaResults':
    case 'LCIAResults':
      return <BarChartOutlined aria-hidden />;
    case 'flowProperties':
      return <SlidersOutlined aria-hidden />;
    case 'units':
      return <AppstoreOutlined aria-hidden />;
    case 'validation':
      return <AuditOutlined aria-hidden />;
    case 'complianceDeclarations':
      return <SafetyCertificateOutlined aria-hidden />;
    default:
      return <BarsOutlined aria-hidden />;
  }
}

export function WorkspaceOutlineRail({ tab }: { tab: WorkspaceTab }) {
  const intl = useIntl();
  const { token } = theme.useToken();
  const screens = Grid.useBreakpoint();
  const formMode = useWorkspaceStore((state) => state.formMode);
  const compact = isAuthoringMode(tab.mode) && formMode === 'compact';
  const sections = compact
    ? tab.sections.filter((section) => !section.advanced || (section.issueCount ?? 0) > 0)
    : tab.sections;
  const [expanded, setExpanded] = useState<boolean>();
  const [width, setWidth] = useState(240);
  const [drag, setDrag] = useState<{
    pointerId: number;
    startX: number;
    startWidth: number;
    direction: number;
  }>();
  const collapsed = !(expanded ?? screens.lg);
  useEffect(() => {
    if (!drag) return;
    if (collapsed) {
      setDrag(undefined);
      return;
    }
    const move = (event: PointerEvent) => {
      if (event.pointerId === drag.pointerId)
        setWidth(clampWidth(drag.startWidth + (event.clientX - drag.startX) * drag.direction));
    };
    const stop = (event: PointerEvent) => {
      if (event.pointerId === drag.pointerId) setDrag(undefined);
    };
    const cancel = () => setDrag(undefined);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
    window.addEventListener('blur', cancel);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
      window.removeEventListener('blur', cancel);
    };
  }, [drag, collapsed]);

  const sectionsTitle = intl.formatMessage({
    id: 'component.entityWorkspace.outline',
    defaultMessage: 'Sections',
  });
  const toggleLabel = intl.formatMessage({
    id: collapsed
      ? 'component.entityWorkspace.expandSidebar'
      : 'component.entityWorkspace.collapseSidebar',
    defaultMessage: collapsed ? 'Expand sections' : 'Collapse sections',
  });

  return (
    <aside
      className={[
        styles.rail,
        collapsed ? styles.railCollapsed : '',
        drag ? styles.railDragging : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={
        {
          '--ws-primary': token.colorPrimary,
          '--ws-primary-soft': `color-mix(in srgb, ${token.colorPrimary} 9%, ${token.colorBgContainer})`,
          '--ws-rail-bg': `color-mix(in srgb, ${token.colorPrimary} 5%, ${token.colorBgLayout})`,
          '--ws-bg-layout': token.colorBgLayout,
          '--ws-fill-tertiary': token.colorFillTertiary,
          '--ws-border-secondary': token.colorBorderSecondary,
          '--ws-text': token.colorText,
          '--ws-text-secondary': token.colorTextSecondary,
          width: collapsed ? 48 : width,
          flexShrink: 0,
          overflow: 'auto',
          borderInlineEnd: `1px solid ${token.colorBorderSecondary}`,
          padding: collapsed ? '10px 7px' : '10px 12px',
        } as CSSProperties
      }
    >
      <div
        className={[styles.railHeader, collapsed ? styles.railHeaderCollapsed : '']
          .filter(Boolean)
          .join(' ')}
      >
        {!collapsed && <span className={styles.railTitle}>{sectionsTitle}</span>}
        <Tooltip title={toggleLabel} placement='right'>
          <Button
            type='text'
            size='small'
            className={styles.toggleButton}
            icon={<SidebarToggleIcon collapsed={collapsed} />}
            aria-expanded={!collapsed}
            aria-label={toggleLabel}
            onClick={() => {
              setDrag(undefined);
              setExpanded(collapsed);
            }}
          />
        </Tooltip>
      </div>
      <nav
        aria-label={sectionsTitle}
        className={[styles.navList, collapsed ? styles.navListCollapsed : '']
          .filter(Boolean)
          .join(' ')}
      >
        {sections.map((section) => {
          const isActive = tab.activeSection === section.key;
          const issueCount = section.issueCount ?? 0;
          const icon = getSectionIcon(section.key);

          if (collapsed) {
            return (
              <Tooltip
                key={section.key}
                title={issueCount > 0 ? `${section.label} (${issueCount})` : section.label}
                placement='right'
              >
                <Button
                  type='text'
                  className={[
                    styles.navItem,
                    styles.navItemCollapsed,
                    isActive ? styles.navItemActive : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  aria-label={section.label}
                  aria-current={isActive ? 'location' : undefined}
                  onClick={() => workspaceActions.setActiveSection(tab.key, section.key)}
                >
                  {issueCount > 0 ? (
                    <Badge dot offset={[-1, 1]}>
                      <span className={styles.navIcon}>{icon}</span>
                    </Badge>
                  ) : (
                    <span className={styles.navIcon}>{icon}</span>
                  )}
                </Button>
              </Tooltip>
            );
          }

          return (
            <Button
              key={section.key}
              type='text'
              className={[styles.navItem, isActive ? styles.navItemActive : '']
                .filter(Boolean)
                .join(' ')}
              aria-current={isActive ? 'location' : undefined}
              onClick={() => workspaceActions.setActiveSection(tab.key, section.key)}
            >
              <span className={styles.navIcon}>{icon}</span>
              <span className={styles.navLabel}>{section.label}</span>
              <Badge count={issueCount} />
            </Button>
          );
        })}
      </nav>
      {!collapsed && compact && (
        <div className={styles.compactNotice}>
          <span>
            {intl.formatMessage({
              id: 'component.entityWorkspace.compactModeHint',
              defaultMessage: 'Compact mode shows essential fields. Switch to Pro for all fields.',
            })}
          </span>
          <Button type='link' size='small' onClick={() => workspaceActions.setFormMode('pro')}>
            {intl.formatMessage({
              id: 'component.entityWorkspace.switchToProMode',
              defaultMessage: 'Switch to Pro',
            })}
          </Button>
        </div>
      )}
      {!collapsed && (
        <div
          role='separator'
          aria-orientation='vertical'
          aria-label={intl.formatMessage({
            id: 'component.entityWorkspace.resizeSidebar',
            defaultMessage: 'Resize sidebar',
          })}
          aria-valuemin={210}
          aria-valuemax={400}
          aria-valuenow={width}
          tabIndex={0}
          className={`${styles.resizeHandle} ${drag ? styles.resizeHandleActive : ''}`}
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            event.preventDefault();
            event.currentTarget.focus();
            setDrag({
              pointerId: event.pointerId,
              startX: event.clientX,
              startWidth: width,
              direction: window.getComputedStyle(event.currentTarget).direction === 'rtl' ? -1 : 1,
            });
          }}
          onKeyDown={(event) => {
            const direction =
              window.getComputedStyle(event.currentTarget).direction === 'rtl' ? -1 : 1;
            if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
              event.preventDefault();
              setWidth((value) =>
                clampWidth(value + (event.key === 'ArrowRight' ? 10 : -10) * direction),
              );
            } else if (event.key === 'Home' || event.key === 'End') {
              event.preventDefault();
              setWidth(event.key === 'Home' ? 210 : 400);
            }
          }}
        />
      )}
    </aside>
  );
}
