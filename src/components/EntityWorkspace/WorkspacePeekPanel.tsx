import type { WorkspaceTab } from '@/services/workspace/types';
import { useWorkspaceStore, workspaceActions } from '@/services/workspace/workspaceStore';
import {
  ArrowLeftOutlined,
  CloseOutlined,
  DownOutlined,
  ExportOutlined,
  UpOutlined,
} from '@ant-design/icons';
import { Button, Space, Spin, Tooltip } from 'antd';
import { EntityDot } from './entityTheme';
import styles from './WorkspacePeekPanel.less';
import { lazy, Suspense, useState, type ComponentType } from 'react';
import { useIntl } from 'umi';
import { EntitySummaryCard, WorkspaceEntityRenderer } from './WorkspaceEntityRenderer';
import { WorkspaceExchangeInspector } from './WorkspaceExchangeInspector';

type PeekInspectors = {
  flowProperty?: ComponentType<{
    flowTabKey: string;
    internalId?: string;
    mode: 'view' | 'edit' | 'create';
  }>;
  unit?: ComponentType<{
    unitGroupTabKey: string;
    internalId?: string;
    mode: 'view' | 'edit' | 'create';
  }>;
};

const peekInspectors: PeekInspectors = {};

export function registerPeekInspectors(next: PeekInspectors) {
  Object.assign(peekInspectors, next);
}

const LazyFlowPropertyInspector = lazy(() =>
  import('./WorkspaceFlowPropertyInspector').then((module) => ({
    default: module.WorkspaceFlowPropertyInspector,
  })),
);
const LazyUnitInspector = lazy(() =>
  import('./WorkspaceUnitInspector').then((module) => ({
    default: module.WorkspaceUnitInspector,
  })),
);

export function WorkspacePeekPanel() {
  const intl = useIntl();
  const { peekStack, tabs, activeTabKey } = useWorkspaceStore();
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const FlowPropertyInspector = peekInspectors.flowProperty ?? LazyFlowPropertyInspector;
  const UnitInspector = peekInspectors.unit ?? LazyUnitInspector;
  const item = peekStack[peekStack.length - 1];
  if (!item) return null;
  const existing =
    item.kind === 'entity' ? tabs.find((tab) => tab.key === item.entityKey) : undefined;
  const previewTab: WorkspaceTab | undefined =
    item.kind === 'entity'
      ? {
          key: item.entityKey,
          type: item.type,
          id: item.id,
          version: item.version,
          lang: item.lang,
          mode: 'view',
          title: item.label,
          dirty: false,
          saving: false,
          activeSection: '',
          sections: [],
          issues: [],
          dependencies: [],
        }
      : undefined;
  return (
    <aside
      className={styles.peekPanel}
      aria-label={intl.formatMessage({
        id: 'component.entityWorkspace.peekPreview',
        defaultMessage: 'Quick preview',
      })}
      style={{
        width: 400,
        maxWidth: '90vw',
        flexShrink: 0,
        overflow: 'auto',
        padding: 16,
      }}
    >
      <div className={styles.peekHeader}>
        {peekStack.length > 1 && (
          <Button
            type='text'
            size='small'
            icon={<ArrowLeftOutlined aria-hidden />}
            aria-label={intl.formatMessage({
              id: 'component.entityWorkspace.backToPrevious',
              defaultMessage: 'Back',
            })}
            onClick={() => workspaceActions.popPeekTo(peekStack.length - 2)}
          >
            {intl.formatMessage({
              id: 'component.entityWorkspace.backToPrevious',
              defaultMessage: 'Back',
            })}
          </Button>
        )}
        {item.kind === 'entity' && <EntityDot type={item.type} />}
        <Tooltip title={item.label}>
          <span
            style={{
              flex: 1,
              fontWeight: 600,
              minWidth: 0,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {item.label}
          </span>
        </Tooltip>
        <Button
          type='text'
          size='small'
          icon={<CloseOutlined aria-hidden />}
          style={{ flexShrink: 0 }}
          aria-label={intl.formatMessage({
            id: 'component.entityWorkspace.closePreview',
            defaultMessage: 'Close preview',
          })}
          onClick={() => workspaceActions.closePeek()}
        />
      </div>
      {item.kind === 'exchange' ? (
        <WorkspaceExchangeInspector
          key={`${item.processTabKey}:${item.internalId}`}
          processTabKey={item.processTabKey}
          internalId={item.internalId}
        />
      ) : item.kind === 'flowProperty' ? (
        <Suspense fallback={<Spin />}>
          <FlowPropertyInspector
            key={`${item.flowTabKey}:${item.internalId ?? 'new'}:${item.mode}`}
            flowTabKey={item.flowTabKey}
            internalId={item.internalId}
            mode={item.mode}
          />
        </Suspense>
      ) : item.kind === 'unit' ? (
        <Suspense fallback={<Spin />}>
          <UnitInspector
            key={`${item.unitGroupTabKey}:${item.internalId ?? 'new'}:${item.mode}`}
            unitGroupTabKey={item.unitGroupTabKey}
            internalId={item.internalId}
            mode={item.mode}
          />
        </Suspense>
      ) : (
        <Space orientation='vertical' style={{ width: '100%' }}>
          <Space wrap>
            <Button
              shape='round'
              icon={<ExportOutlined aria-hidden />}
              onClick={() =>
                workspaceActions.openEntity({
                  ...item,
                  mode: existing?.mode ?? item.mode,
                  title: item.label,
                  fromTabKey: activeTabKey ?? undefined,
                })
              }
            >
              {intl.formatMessage({
                id: 'component.entityWorkspace.promoteToTab',
                defaultMessage: 'Open in tab',
              })}
            </Button>
          </Space>
          {previewTab && <EntitySummaryCard entity={previewTab} showReferences />}
          <Button
            block
            shape='round'
            icon={
              expandedKey === item.entityKey ? (
                <UpOutlined aria-hidden />
              ) : (
                <DownOutlined aria-hidden />
              )
            }
            style={{ background: 'var(--ws-fill-quaternary)' }}
            onClick={() => setExpandedKey(expandedKey === item.entityKey ? null : item.entityKey)}
          >
            {expandedKey === item.entityKey
              ? intl.formatMessage({
                  id: 'component.entityWorkspace.hideFullDetails',
                  defaultMessage: 'Hide full details',
                })
              : intl.formatMessage({
                  id: 'component.entityWorkspace.showFullDetails',
                  defaultMessage: 'Show full details',
                })}
          </Button>
          {previewTab && expandedKey === item.entityKey && (
            <WorkspaceEntityRenderer
              key={`${item.entityKey}:${item.lang}`}
              tab={existing ? { ...existing, mode: 'view' } : previewTab}
              surface='peek'
            />
          )}
        </Space>
      )}
    </aside>
  );
}
