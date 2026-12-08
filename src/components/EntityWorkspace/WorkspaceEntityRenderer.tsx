import {
  extractEntitySummary,
  fetchEntityDetailCached,
  getEntityCacheRevision,
  makeEntityKey,
  subscribeEntityCache,
} from '@/services/workspace/entityCache';
import type { DatasetEntityType, WorkspaceTab, WorkspaceTabMode } from '@/services/workspace/types';
import { workspaceActions } from '@/services/workspace/workspaceStore';
import { ExportOutlined, RightOutlined } from '@ant-design/icons';
import { Alert, Button, Empty, Space, Spin, Typography, theme } from 'antd';
import {
  EntityDot,
  EntityTypeBadge,
  formatEntityTypeLabel,
  sortReferencesByPriority,
} from './entityTheme';
import {
  createElement,
  lazy,
  Suspense,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { useIntl } from 'umi';

export type EntityIdentity = Pick<WorkspaceTab, 'type' | 'id' | 'version' | 'lang'>;
export type EntityRendererProps = { tab: WorkspaceTab; surface: 'tab' | 'peek' };
export type EntityRendererFn = (props: EntityRendererProps) => ReactNode;

const renderers = new Map<string, EntityRendererFn>();
const listeners = new Set<() => void>();
let registryRevision = 0;
const notifyRegistry = () => {
  registryRevision += 1;
  listeners.forEach((listener) => listener());
};

/** Register at the page integration boundary. Cleanup cannot remove a newer registration. */
export function registerEntityRenderer(
  type: DatasetEntityType,
  mode: WorkspaceTabMode,
  renderer: EntityRendererFn,
) {
  const key = `${type}:${mode}`;
  renderers.set(key, renderer);
  notifyRegistry();
  return () => {
    if (renderers.get(key) === renderer) {
      renderers.delete(key);
      notifyRegistry();
    }
  };
}

const LifeCycleModelViewRenderer = lazy(() =>
  import('@/pages/LifeCycleModels/Components/view').then((module) => ({
    default: module.LifeCycleModelViewWorkspace,
  })),
);
const LifeCycleModelEditRenderer = lazy(() =>
  import('@/pages/LifeCycleModels/Components/edit').then((module) => ({
    default: module.LifeCycleModelEditWorkspace,
  })),
);
const LifeCycleModelCreateRenderer = lazy(() =>
  import('@/pages/LifeCycleModels/Components/create').then((module) => ({
    default: module.LifeCycleModelCreateWorkspace,
  })),
);

const ProcessEditRenderer = lazy(() =>
  import('@/pages/Processes/Components/edit').then((module) => ({
    default: module.ProcessEditWorkspace,
  })),
);
const ProcessViewRenderer = lazy(() =>
  import('@/pages/Processes/Components/view').then((module) => ({
    default: module.ProcessViewWorkspace,
  })),
);
const FlowEditRenderer = lazy(() =>
  import('@/pages/Flows/Components/edit').then((module) => ({
    default: module.FlowsEditWorkspace,
  })),
);
const FlowViewRenderer = lazy(() =>
  import('@/pages/Flows/Components/view').then((module) => ({
    default: module.FlowsViewWorkspace,
  })),
);
const FlowpropertyEditRenderer = lazy(() =>
  import('@/pages/Flowproperties/Components/edit').then((module) => ({
    default: module.FlowpropertiesEditWorkspace,
  })),
);
const FlowpropertyViewRenderer = lazy(() =>
  import('@/pages/Flowproperties/Components/view').then((module) => ({
    default: module.FlowpropertyViewWorkspace,
  })),
);
const UnitgroupEditRenderer = lazy(() =>
  import('@/pages/Unitgroups/Components/edit').then((module) => ({
    default: module.UnitGroupEditWorkspace,
  })),
);
const UnitgroupViewRenderer = lazy(() =>
  import('@/pages/Unitgroups/Components/view').then((module) => ({
    default: module.UnitGroupViewWorkspace,
  })),
);
const ContactEditRenderer = lazy(() =>
  import('@/pages/Contacts/Components/edit').then((module) => ({
    default: module.ContactEditWorkspace,
  })),
);
const ContactViewRenderer = lazy(() =>
  import('@/pages/Contacts/Components/view').then((module) => ({
    default: module.ContactViewWorkspace,
  })),
);
const SourceEditRenderer = lazy(() =>
  import('@/pages/Sources/Components/edit').then((module) => ({
    default: module.SourceEditWorkspace,
  })),
);
const SourceViewRenderer = lazy(() =>
  import('@/pages/Sources/Components/view').then((module) => ({
    default: module.SourceViewWorkspace,
  })),
);
let builtinsRegistered = false;

const ProcessCreateRenderer = lazy(() =>
  import('@/pages/Processes/Components/create').then((module) => ({
    default: module.ProcessCreateWorkspace,
  })),
);
const FlowsCreateRenderer = lazy(() =>
  import('@/pages/Flows/Components/create').then((module) => ({
    default: module.FlowsCreateWorkspace,
  })),
);
const FlowpropertiesCreateRenderer = lazy(() =>
  import('@/pages/Flowproperties/Components/create').then((module) => ({
    default: module.FlowpropertiesCreateWorkspace,
  })),
);
const UnitGroupCreateRenderer = lazy(() =>
  import('@/pages/Unitgroups/Components/create').then((module) => ({
    default: module.UnitGroupCreateWorkspace,
  })),
);
const ContactCreateRenderer = lazy(() =>
  import('@/pages/Contacts/Components/create').then((module) => ({
    default: module.ContactCreateWorkspace,
  })),
);
const SourceCreateRenderer = lazy(() =>
  import('@/pages/Sources/Components/create').then((module) => ({
    default: module.SourceCreateWorkspace,
  })),
);

export function registerBuiltinEntityRenderers() {
  registerEntityRenderer('lifecyclemodel', 'view', (props) => (
    <Suspense fallback={<Spin />}>
      <LifeCycleModelViewRenderer {...props} />
    </Suspense>
  ));
  registerEntityRenderer('lifecyclemodel', 'edit', (props) => (
    <Suspense fallback={<Spin />}>
      <LifeCycleModelEditRenderer {...props} />
    </Suspense>
  ));
  registerEntityRenderer('lifecyclemodel', 'create', (props) => (
    <Suspense fallback={<Spin />}>
      <LifeCycleModelCreateRenderer {...props} />
    </Suspense>
  ));
  registerEntityRenderer('process', 'create', (props) => (
    <Suspense fallback={<Spin />}>
      <ProcessCreateRenderer {...props} />
    </Suspense>
  ));
  registerEntityRenderer('flow', 'create', (props) => (
    <Suspense fallback={<Spin />}>
      <FlowsCreateRenderer {...props} />
    </Suspense>
  ));
  registerEntityRenderer('flowproperty', 'create', (props) => (
    <Suspense fallback={<Spin />}>
      <FlowpropertiesCreateRenderer {...props} />
    </Suspense>
  ));
  registerEntityRenderer('unitgroup', 'create', (props) => (
    <Suspense fallback={<Spin />}>
      <UnitGroupCreateRenderer {...props} />
    </Suspense>
  ));
  registerEntityRenderer('contact', 'create', (props) => (
    <Suspense fallback={<Spin />}>
      <ContactCreateRenderer {...props} />
    </Suspense>
  ));
  registerEntityRenderer('source', 'create', (props) => (
    <Suspense fallback={<Spin />}>
      <SourceCreateRenderer {...props} />
    </Suspense>
  ));

  if (builtinsRegistered) return;
  builtinsRegistered = true;
  registerEntityRenderer('process', 'edit', (props) => (
    <Suspense fallback={<Spin />}>
      <ProcessEditRenderer {...props} />
    </Suspense>
  ));
  registerEntityRenderer('process', 'view', (props) => (
    <Suspense fallback={<Spin />}>
      <ProcessViewRenderer {...props} />
    </Suspense>
  ));
  registerEntityRenderer('flow', 'edit', (props) => (
    <Suspense fallback={<Spin />}>
      <FlowEditRenderer {...props} />
    </Suspense>
  ));
  registerEntityRenderer('flow', 'view', (props) => (
    <Suspense fallback={<Spin />}>
      <FlowViewRenderer {...props} />
    </Suspense>
  ));
  registerEntityRenderer('flowproperty', 'edit', (props) => (
    <Suspense fallback={<Spin />}>
      <FlowpropertyEditRenderer {...props} />
    </Suspense>
  ));
  registerEntityRenderer('flowproperty', 'view', (props) => (
    <Suspense fallback={<Spin />}>
      <FlowpropertyViewRenderer {...props} />
    </Suspense>
  ));
  registerEntityRenderer('unitgroup', 'edit', (props) => (
    <Suspense fallback={<Spin />}>
      <UnitgroupEditRenderer {...props} />
    </Suspense>
  ));
  registerEntityRenderer('unitgroup', 'view', (props) => (
    <Suspense fallback={<Spin />}>
      <UnitgroupViewRenderer {...props} />
    </Suspense>
  ));
  registerEntityRenderer('contact', 'edit', (props) => (
    <Suspense fallback={<Spin />}>
      <ContactEditRenderer {...props} />
    </Suspense>
  ));
  registerEntityRenderer('contact', 'view', (props) => (
    <Suspense fallback={<Spin />}>
      <ContactViewRenderer {...props} />
    </Suspense>
  ));
  registerEntityRenderer('source', 'edit', (props) => (
    <Suspense fallback={<Spin />}>
      <SourceEditRenderer {...props} />
    </Suspense>
  ));
  registerEntityRenderer('source', 'view', (props) => (
    <Suspense fallback={<Spin />}>
      <SourceViewRenderer {...props} />
    </Suspense>
  ));
}

export function useEntitySummary({ type, id, version, lang }: EntityIdentity) {
  const revision = useSyncExternalStore(subscribeEntityCache, getEntityCacheRevision, () => 0);
  const [attempt, setAttempt] = useState(0);
  const key = `${makeEntityKey(type, id, version)}:${lang}:${revision}:${attempt}`;
  const [result, setResult] = useState<{
    key: string;
    summary: ReturnType<typeof extractEntitySummary> | null;
  }>();
  useEffect(() => {
    let current = true;
    if (id && version) {
      void fetchEntityDetailCached(type, id, version).then((detail) => {
        if (current)
          setResult({
            key,
            summary: detail.success ? extractEntitySummary(type, detail, lang) : null,
          });
      });
    } else setResult({ key, summary: null });
    return () => {
      current = false;
    };
  }, [type, id, version, lang, key]);
  return {
    summary: result?.key === key ? result.summary : null,
    loading: result?.key !== key,
    retry: () => setAttempt((value) => value + 1),
  };
}

export { formatEntityTypeLabel } from './entityTheme';

export function EntitySummaryCard({
  entity,
  onPeek,
  onTab,
  showReferences = true,
}: {
  entity: EntityIdentity;
  onPeek?: () => void;
  onTab?: () => void;
  showReferences?: boolean;
}) {
  const intl = useIntl();
  const { token } = theme.useToken();
  const { summary, loading, retry } = useEntitySummary(entity);
  return (
    <div
      style={{
        minWidth: 0,
        background: token.colorBgContainer,
        borderRadius: 12,
        border: `1px solid ${token.colorBorderSecondary}`,
        padding: 14,
        boxShadow: token.boxShadowTertiary,
      }}
    >
      <Space orientation='vertical' style={{ width: '100%' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <EntityTypeBadge type={entity.type} />
          <Typography.Text
            type='secondary'
            style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 12 }}
          >
            {entity.version}
          </Typography.Text>
        </div>
        <div>
          {loading ? (
            <Spin
              aria-label={intl.formatMessage({
                id: 'component.entityWorkspace.loading',
                defaultMessage: 'Loading…',
              })}
            />
          ) : summary ? (
            <>
              <Typography.Text strong style={{ display: 'block', fontSize: 15, lineHeight: 1.4 }}>
                {summary.name}
              </Typography.Text>
              {summary.metadata && (
                <Typography.Text
                  type='secondary'
                  style={{ display: 'block', fontSize: 12, marginTop: 2 }}
                >
                  {summary.metadata}
                </Typography.Text>
              )}
            </>
          ) : (
            <Alert
              type='warning'
              title={intl.formatMessage({
                id: 'component.entityWorkspace.loadFailed',
                defaultMessage: 'Could not load the dataset. Please retry.',
              })}
              action={
                <Button onClick={retry}>
                  {intl.formatMessage({
                    id: 'component.entityWorkspace.retry',
                    defaultMessage: 'Retry',
                  })}
                </Button>
              }
            />
          )}
        </div>
        <Typography.Text
          style={{
            display: 'block',
            overflowWrap: 'anywhere',
            fontSize: 11,
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
            color: token.colorTextTertiary,
          }}
        >
          {entity.id}
        </Typography.Text>
        {(onPeek || onTab) && (
          <Space wrap>
            {onPeek && (
              <Button size='small' onClick={onPeek}>
                {intl.formatMessage({
                  id: 'component.entityWorkspace.peekPreview',
                  defaultMessage: 'Quick preview',
                })}
              </Button>
            )}
            {onTab && (
              <Button
                size='small'
                type='text'
                icon={<ExportOutlined aria-hidden />}
                onClick={onTab}
              >
                {intl.formatMessage({
                  id: 'component.entityWorkspace.promoteToTab',
                  defaultMessage: 'Open in tab',
                })}
              </Button>
            )}
          </Space>
        )}
        {showReferences && !!summary?.references.length && (
          <div
            style={{
              paddingTop: 10,
              marginTop: 4,
              borderTop: `1px solid ${token.colorBorderSecondary}`,
            }}
          >
            {sortReferencesByPriority(summary.references).map((ref) => (
              <Button
                key={`${ref.roleKey}:${makeEntityKey(ref.type, ref.id, ref.version)}`}
                type='text'
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  width: '100%',
                  maxWidth: '100%',
                  height: 36,
                  borderRadius: 8,
                  paddingInline: 8,
                  textAlign: 'start',
                }}
                onClick={() =>
                  workspaceActions.pushPeek({
                    kind: 'entity',
                    ...ref,
                    entityKey: makeEntityKey(ref.type, ref.id, ref.version),
                    lang: entity.lang,
                    mode: 'view',
                  })
                }
              >
                <EntityDot type={ref.type} />
                <span style={{ flexShrink: 0, color: token.colorTextSecondary }}>
                  {formatEntityTypeLabel(intl, ref.type)}
                </span>
                <Typography.Text
                  ellipsis={{ tooltip: ref.label }}
                  style={{ flex: 1, minWidth: 0, textAlign: 'end' }}
                >
                  {ref.label}
                </Typography.Text>
                <RightOutlined
                  aria-hidden
                  style={{ flexShrink: 0, color: token.colorTextTertiary }}
                />
              </Button>
            ))}
          </div>
        )}
      </Space>
    </div>
  );
}

export function WorkspaceEntityRenderer({
  tab,
  surface = 'tab',
}: {
  tab: WorkspaceTab;
  surface?: 'tab' | 'peek';
}) {
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => registryRevision,
    () => 0,
  );
  const Renderer = renderers.get(`${tab.type}:${tab.mode}`);
  return Renderer ? createElement(Renderer, { tab, surface }) : <EntitySummaryCard entity={tab} />;
}

export function WorkspaceEmpty() {
  const intl = useIntl();
  return (
    <Empty
      description={intl.formatMessage({
        id: 'component.entityWorkspace.emptyWorkspace',
        defaultMessage: 'Search for a dataset and open it to get started.',
      })}
    />
  );
}
