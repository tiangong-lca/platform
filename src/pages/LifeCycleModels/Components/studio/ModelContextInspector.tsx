import { useGraphStore } from '@/contexts/graphContext';
import { toBigNumberOrZero } from '@/services/general/bignumber';
import type { ReferenceItem } from '@/services/general/data';
import { getLangText, getUnitData } from '@/services/general/util';
import type {
  LifeCycleModelGraphEdge,
  LifeCycleModelGraphNode,
} from '@/services/lifeCycleModels/data';
import { genLifeCycleModelNodeName } from '@/services/lifeCycleModels/util';
import { getProcessDetail } from '@/services/processes/api';
import type { ProcessExchangeData, ProcessExchangeTable } from '@/services/processes/data';
import { genProcessExchangeTableData, genProcessFromData } from '@/services/processes/util';
import { makeEntityKey } from '@/services/workspace/entityCache';
import { useWorkspaceStore, workspaceActions } from '@/services/workspace/workspaceStore';
import { AimOutlined, CloseOutlined, RightOutlined } from '@ant-design/icons';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Empty,
  Input,
  Segmented,
  Space,
  Spin,
  Tag,
  theme,
} from 'antd';
import { useEffect, useRef, useState } from 'react';
import { useIntl } from 'umi';
import { buildPortSelectionUpdate } from '../toolbar/utils/editGraph';
import styles from './LifeCycleModelStudio.less';

export type ConnectablePort = { id: string; version: string; label?: string };
type Props = {
  lang: string;
  title: string;
  version: string;
  nodes: LifeCycleModelGraphNode[];
  edges: LifeCycleModelGraphEdge[];
  selectedNode?: LifeCycleModelGraphNode;
  selectedEdge?: LifeCycleModelGraphEdge;
  authoring: boolean;
  disabled?: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onInfo: () => void;
  onSelectNode: (node: LifeCycleModelGraphNode) => void;
  onSetReference: (node: LifeCycleModelGraphNode) => void;
  onOpenNode: (node: LifeCycleModelGraphNode, peek: boolean) => void;
  onConnectable: (port: ConnectablePort) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  markDirty: () => void;
  portsTemplate: LifeCycleModelGraphNode['ports'];
  portDirection?: { nodeId: string; direction: 'Input' | 'Output'; request: number };
  targetFocusRequest?: number;
};

const flowReference = (exchange?: ProcessExchangeData) =>
  Array.isArray(exchange?.referenceToFlowDataSet)
    ? exchange.referenceToFlowDataSet[0]
    : exchange?.referenceToFlowDataSet;

const nodeTitle = (node: LifeCycleModelGraphNode, lang: string) => {
  const formatted = genLifeCycleModelNodeName(node.data, lang);
  if (formatted && formatted !== '-' && formatted !== node.data?.id) {
    return formatted;
  }
  const label = getLangText(node.data?.label, lang);
  return label && label !== '-' ? label : node.data?.id;
};

function FlowChip({ flow, lang }: { flow?: ReferenceItem; lang: string }) {
  if (!flow?.['@refObjectId']) return <span>—</span>;
  const id = flow['@refObjectId'];
  const version = flow['@version'] ?? '';
  const name = getLangText(flow['common:shortDescription'], lang);
  const label = name && name !== '-' ? name : id;
  return (
    <Button
      size='small'
      type='link'
      className={styles.flowChip}
      onClick={() =>
        workspaceActions.openPeek({
          kind: 'entity',
          entityKey: makeEntityKey('flow', id, version),
          type: 'flow',
          id,
          version,
          lang,
          mode: 'view',
          label,
        })
      }
    >
      {label}
    </Button>
  );
}

function useExchanges(id: string, version: string, lang: string) {
  const key = JSON.stringify([id, version, lang]);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    exchanges: ProcessExchangeData[];
    rows: ProcessExchangeTable[];
    failed?: boolean;
  }>();
  useEffect(() => {
    let cancelled = false;
    if (!id) return;
    const load = async () => {
      try {
        const detail = await getProcessDetail(id, version);
        if (!detail?.data?.json) throw new Error('PROCESS_READ_FAILED');
        const process = genProcessFromData(detail.data.json.processDataSet ?? {});
        const exchanges = (process.exchanges?.exchange ?? []).map((exchange) => ({
          ...exchange,
          referenceToFlowDataSet: flowReference(exchange),
        }));
        const rows = genProcessExchangeTableData(exchanges, lang);
        if (!cancelled) setResult({ key, exchanges, rows });
        // Keep exchange editing usable while reference units are being resolved.
        if (rows.length) {
          const withUnits = (await getUnitData('flow', rows)) as ProcessExchangeTable[];
          if (!cancelled) setResult({ key, exchanges, rows: withUnits ?? rows });
        }
      } catch {
        if (!cancelled) setResult({ key, exchanges: [], rows: [], failed: true });
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [key, attempt]);
  return {
    exchanges: result?.key === key ? result.exchanges : [],
    rows: result?.key === key ? result.rows : [],
    loading: !!id && result?.key !== key,
    failed: result?.key === key && result.failed,
    retry: () => setAttempt((value) => value + 1),
  };
}

function ExchangeReadError({ retry }: { retry: () => void }) {
  const intl = useIntl();
  return (
    <Alert
      type='error'
      showIcon
      title={intl.formatMessage({ id: 'component.entityWorkspace.loadFailed' })}
      action={
        <Button size='small' onClick={retry}>
          {intl.formatMessage({ id: 'component.entityWorkspace.retry' })}
        </Button>
      }
    />
  );
}

function NodeInspector(props: Props & { selectedNode: LifeCycleModelGraphNode }) {
  const { selectedNode: node, lang, authoring, disabled, markDirty } = props;
  const intl = useIntl();
  const { token } = theme.useToken();
  const context = useGraphStore((value) => value);
  const detail = useExchanges(node.data?.id ?? '', node.data?.version ?? '', lang);
  const [direction, setDirection] = useState<'Input' | 'Output'>('Input');
  const [keyword, setKeyword] = useState('');
  const targetInput = useRef<React.ComponentRef<typeof Input>>(null);
  const reference = detail.exchanges.find((exchange) => exchange.quantitativeReference);
  const originalAmount = node.data?.originalAmount ?? reference?.meanAmount ?? '0';
  const targetAmount = node.data?.targetAmount ?? reference?.meanAmount ?? '';
  const original = toBigNumberOrZero(originalAmount);
  const scalingFactor = original.isZero()
    ? '0'
    : toBigNumberOrZero(targetAmount).dividedBy(original).toString();
  const referenceNode = node.data?.quantitativeReference === '1';
  useEffect(() => {
    if (props.portDirection && props.portDirection.nodeId === node.id) {
      setDirection(props.portDirection.direction);
      setKeyword('');
    }
  }, [props.portDirection]);
  useEffect(() => {
    if (props.targetFocusRequest && referenceNode && !detail.loading) targetInput.current?.focus();
  }, [props.targetFocusRequest, referenceNode, detail.loading]);

  const activePort = (flowId: string) =>
    node.ports?.items?.find(
      (port) =>
        port.id.split(':')[0]?.toUpperCase() === direction.toUpperCase() &&
        port.id.split(':').pop() === flowId,
    );
  const togglePort = (row: ProcessExchangeTable, checked: boolean) => {
    if (!authoring || disabled || !node.id) return;
    const selectedRowData = detail.exchanges.filter((exchange) => {
      const flow = flowReference(exchange)?.['@refObjectId'] ?? '';
      return (
        exchange.exchangeDirection?.toUpperCase() === direction.toUpperCase() &&
        (flow === row.referenceToFlowDataSetId ? checked : !!activePort(flow))
      );
    });
    const patch = buildPortSelectionUpdate({
      selectedNode: {
        ...node,
        size: node.size ?? { width: node.width ?? 350, height: node.height ?? 80 },
      },
      direction,
      payload: { selectedRowData },
      lang,
      token,
      portsTemplate: props.portsTemplate,
    });
    if (patch) {
      context.updateNode(node.id, patch);
      markDirty();
    }
  };
  const rows = detail.rows.filter(
    (row) =>
      row.exchangeDirection?.toUpperCase() === direction.toUpperCase() &&
      `${row.referenceToFlowDataSet} ${row.referenceToFlowDataSetId}`
        .toLocaleLowerCase()
        .includes(keyword.toLocaleLowerCase()),
  );
  return (
    <>
      <div className={styles.panelHeading}>
        <h3>{nodeTitle(node, lang)}</h3>
        <Tag>{node.data?.version}</Tag>
      </div>
      {authoring ? (
        <Button
          block
          size='small'
          type={referenceNode ? 'primary' : 'default'}
          disabled={disabled || referenceNode}
          onClick={() => props.onSetReference(node)}
        >
          {intl.formatMessage({ id: 'component.entityWorkspace.studio.referenceProcess' })}
        </Button>
      ) : referenceNode ? (
        <Tag color='gold'>
          {intl.formatMessage({ id: 'component.entityWorkspace.studio.referenceProcess' })}
        </Tag>
      ) : null}
      <Space wrap>
        <Button size='small' onClick={() => props.onOpenNode(node, true)}>
          {intl.formatMessage({ id: 'component.entityWorkspace.peekPreview' })}
        </Button>
        <Button size='small' onClick={() => props.onOpenNode(node, false)}>
          {intl.formatMessage({ id: 'component.entityWorkspace.studio.openInTab' })}
        </Button>
      </Space>
      {detail.loading && <Spin />}
      {detail.failed && <ExchangeReadError retry={detail.retry} />}
      {referenceNode && (
        <Card
          size='small'
          data-studio-target-amount
          title={intl.formatMessage({ id: 'pages.lifeCycleModel.targetAmount' })}
        >
          <label className={styles.inputLabel}>
            {intl.formatMessage({ id: 'pages.lifeCycleModel.targetAmount' })}
            <Input
              ref={targetInput}
              value={targetAmount}
              inputMode='decimal'
              readOnly={!authoring}
              disabled={disabled || detail.loading || detail.failed || !reference}
              onChange={(event) => {
                if (!authoring || disabled || !node.id) return;
                const target = event.target.value;
                context.updateNode(node.id, {
                  data: {
                    ...node.data,
                    targetAmount: target,
                    originalAmount,
                    scalingFactor: original.isZero()
                      ? '0'
                      : toBigNumberOrZero(target).dividedBy(original).toString(),
                  },
                });
                markDirty();
              }}
            />
          </label>
          <dl className={styles.metrics}>
            <div>
              <dt>{intl.formatMessage({ id: 'pages.lifeCycleModel.originalAmount' })}</dt>
              <dd>{String(originalAmount)}</dd>
            </div>
            <div>
              <dt>{intl.formatMessage({ id: 'pages.lifeCycleModel.scalingFactor' })}</dt>
              <dd>{scalingFactor}</dd>
            </div>
          </dl>
          <FlowChip flow={flowReference(reference)} lang={lang} />
        </Card>
      )}
      <section className={styles.portList}>
        <h4>{intl.formatMessage({ id: 'component.entityWorkspace.studio.ioPorts' })}</h4>
        <Segmented
          block
          size='small'
          value={direction}
          onChange={setDirection}
          options={[
            { value: 'Input', label: intl.formatMessage({ id: 'pages.button.input' }) },
            { value: 'Output', label: intl.formatMessage({ id: 'pages.button.output' }) },
          ]}
        />
        <Input
          size='small'
          allowClear
          aria-label={intl.formatMessage({ id: 'component.entityWorkspace.studio.filterPorts' })}
          placeholder={intl.formatMessage({ id: 'component.entityWorkspace.studio.filterPorts' })}
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
        />
        {!detail.loading && !detail.failed && !rows.length && (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />
        )}
        {rows.map((row) => {
          const port = activePort(row.referenceToFlowDataSetId);
          return (
            <article className={styles.exchangeRow} key={`${row.key}:${row.dataSetInternalID}`}>
              <div className={styles.rowTitle}>
                {authoring && (
                  <Checkbox
                    aria-label={row.referenceToFlowDataSet}
                    checked={!!port}
                    disabled={disabled}
                    onChange={(event) => togglePort(row, event.target.checked)}
                  />
                )}
                <span>{row.referenceToFlowDataSet}</span>
                {row.quantitativeReference && (
                  <Tag color='gold'>
                    {intl.formatMessage({ id: 'component.entityWorkspace.studio.referenceFlow' })}
                  </Tag>
                )}
              </div>
              <dl className={styles.metrics}>
                <div>
                  <dt>
                    {intl.formatMessage({ id: 'component.entityWorkspace.studio.meanAmount' })}
                  </dt>
                  <dd>{String(row.meanAmount ?? '—')}</dd>
                </div>
                <div>
                  <dt>
                    {intl.formatMessage({ id: 'component.entityWorkspace.studio.resultingAmount' })}
                  </dt>
                  <dd>{String(row.resultingAmount ?? '—')}</dd>
                </div>
                <div>
                  <dt>{intl.formatMessage({ id: 'component.entityWorkspace.studio.unit' })}</dt>
                  <dd>{row.refUnitRes?.refUnitName ?? '—'}</dd>
                </div>
              </dl>
              {port && (
                <Button
                  size='small'
                  type='text'
                  onClick={() =>
                    props.onConnectable({
                      id: port.id,
                      version: row.referenceToFlowDataSetVersion,
                      label: row.referenceToFlowDataSet,
                    })
                  }
                >
                  {intl.formatMessage({ id: 'component.entityWorkspace.studio.findConnectable' })}
                </Button>
              )}
            </article>
          );
        })}
      </section>
      {authoring && (
        <Space className={styles.panelFooter} wrap>
          <Button size='small' disabled={disabled} onClick={props.onDuplicate}>
            {intl.formatMessage({ id: 'component.entityWorkspace.studio.duplicateNode' })}
          </Button>
          <Button size='small' danger disabled={disabled} onClick={props.onDelete}>
            {intl.formatMessage({ id: 'component.entityWorkspace.studio.deleteSelected' })}
          </Button>
        </Space>
      )}
    </>
  );
}

function EdgeInspector({
  selectedEdge: edge,
  lang,
  authoring,
  disabled,
  onDelete,
}: Props & { selectedEdge: LifeCycleModelGraphEdge }) {
  const intl = useIntl();
  const node = edge.data?.node;
  const connection = edge.data?.connection;
  const source = useExchanges(node?.sourceProcessId ?? '', node?.sourceProcessVersion ?? '', lang);
  const target = useExchanges(node?.targetProcessId ?? '', node?.targetProcessVersion ?? '', lang);
  const amount = connection?.unbalancedAmount;
  const balance = toBigNumberOrZero(amount);
  const status =
    amount === undefined || amount === null
      ? intl.formatMessage({ id: 'component.entityWorkspace.studio.notCalculated' })
      : balance.isZero()
        ? intl.formatMessage({ id: 'pages.button.model.edgeStatus.balanced' })
        : balance.isNegative()
          ? intl.formatMessage({ id: 'pages.button.model.edgeStatus.deficit' })
          : intl.formatMessage({ id: 'pages.button.model.edgeStatus.surplus' });
  return (
    <>
      <h3>{intl.formatMessage({ id: 'component.entityWorkspace.studio.connection' })}</h3>
      <div>
        <Tag
          color={
            amount === null || amount === undefined
              ? 'default'
              : balance.isZero()
                ? 'success'
                : 'warning'
          }
        >
          {status}
        </Tag>
        <span>{amount === null || amount === undefined ? '—' : String(amount)}</span>
      </div>
      {[
        {
          detail: source,
          direction: 'Output',
          flowId: connection?.outputExchange?.['@flowUUID'],
          title: intl.formatMessage({ id: 'component.entityWorkspace.studio.sourceOutput' }),
        },
        {
          detail: target,
          direction: 'Input',
          flowId: connection?.outputExchange?.downstreamProcess?.['@flowUUID'],
          title: intl.formatMessage({ id: 'component.entityWorkspace.studio.targetInput' }),
        },
      ].map(({ detail, direction, flowId, title }) => {
        const exchange = detail.exchanges.find(
          (item) =>
            item.exchangeDirection?.toUpperCase() === direction.toUpperCase() &&
            flowReference(item)?.['@refObjectId'] === flowId,
        );
        const row = detail.rows.find(
          (item) =>
            item.exchangeDirection?.toUpperCase() === direction.toUpperCase() &&
            item.referenceToFlowDataSetId === flowId,
        );
        return (
          <Card key={direction} size='small' title={title}>
            {detail.loading ? (
              <Spin />
            ) : detail.failed ? (
              <ExchangeReadError retry={detail.retry} />
            ) : (
              <>
                <FlowChip flow={flowReference(exchange)} lang={lang} />
                <dl className={styles.metrics}>
                  <div>
                    <dt>
                      {intl.formatMessage({ id: 'component.entityWorkspace.studio.meanAmount' })}
                    </dt>
                    <dd>{String(exchange?.meanAmount ?? '—')}</dd>
                  </div>
                  <div>
                    <dt>
                      {intl.formatMessage({
                        id: 'component.entityWorkspace.studio.resultingAmount',
                      })}
                    </dt>
                    <dd>{String(exchange?.resultingAmount ?? '—')}</dd>
                  </div>
                  <div>
                    <dt>{intl.formatMessage({ id: 'component.entityWorkspace.studio.unit' })}</dt>
                    <dd>{row?.refUnitRes?.refUnitName ?? '—'}</dd>
                  </div>
                </dl>
              </>
            )}
          </Card>
        );
      })}
      {authoring && (
        <Button size='small' danger disabled={disabled} onClick={onDelete}>
          {intl.formatMessage({ id: 'component.entityWorkspace.studio.deleteEdge' })}
        </Button>
      )}
    </>
  );
}

export default function ModelContextInspector(props: Props) {
  const intl = useIntl();
  const hasPeek = useWorkspaceStore((state) => state.peekStack.length > 0);
  const reference = props.nodes.find((node) => node.data?.quantitativeReference === '1');
  if (hasPeek || !props.open)
    return (
      <Button
        className={styles.inspectorResume}
        size='small'
        icon={<RightOutlined aria-hidden />}
        onClick={() => {
          if (hasPeek) workspaceActions.closePeek();
          props.onOpenChange(true);
        }}
      >
        {hasPeek
          ? intl.formatMessage({ id: 'component.entityWorkspace.studio.resumeInspector' })
          : intl.formatMessage({ id: 'component.entityWorkspace.studio.inspector' })}
      </Button>
    );
  return (
    <aside
      className={styles.inspector}
      aria-label={intl.formatMessage({ id: 'component.entityWorkspace.studio.inspector' })}
    >
      <header className={styles.dockHeader}>
        <strong>{intl.formatMessage({ id: 'component.entityWorkspace.studio.inspector' })}</strong>
        <Button
          type='text'
          size='small'
          icon={<CloseOutlined />}
          aria-label={intl.formatMessage({
            id: 'component.entityWorkspace.studio.collapseInspector',
          })}
          onClick={() => props.onOpenChange(false)}
        />
      </header>
      <div className={styles.dockBody}>
        {props.selectedEdge ? (
          <EdgeInspector {...props} selectedEdge={props.selectedEdge} />
        ) : props.selectedNode ? (
          <NodeInspector key={props.selectedNode.id} {...props} selectedNode={props.selectedNode} />
        ) : (
          <>
            <h3>{intl.formatMessage({ id: 'component.entityWorkspace.studio.overview' })}</h3>
            <div className={styles.panelHeading}>
              <h3>{props.title}</h3>
            </div>
            <dl className={styles.overviewMetrics}>
              <div>
                <dt>{intl.formatMessage({ id: 'component.entityWorkspace.studio.nodeCount' })}</dt>
                <dd>{props.nodes.length}</dd>
              </div>
              <div>
                <dt>{intl.formatMessage({ id: 'component.entityWorkspace.studio.edgeCount' })}</dt>
                <dd>{props.edges.length}</dd>
              </div>
              <div>
                <dt>
                  {intl.formatMessage({ id: 'component.entityWorkspace.studio.unbalancedEdges' })}
                </dt>
                <dd>
                  {
                    props.edges.filter(
                      (edge) =>
                        !toBigNumberOrZero(edge.data?.connection?.unbalancedAmount).isZero(),
                    ).length
                  }
                </dd>
              </div>
            </dl>
            {reference &&
              (() => {
                const referenceTitle = nodeTitle(reference, props.lang);
                const referenceMetaParts = [
                  reference.data?.version ? `v${reference.data.version}` : null,
                  reference.data?.targetAmount !== undefined &&
                  reference.data?.targetAmount !== null &&
                  reference.data?.targetAmount !== ''
                    ? intl.formatMessage(
                        { id: 'component.entityWorkspace.studio.targetAmountSummary' },
                        { amount: String(reference.data.targetAmount) },
                      )
                    : null,
                ].filter(Boolean);
                return (
                  <Card
                    size='small'
                    title={intl.formatMessage({
                      id: 'component.entityWorkspace.studio.referenceProcess',
                    })}
                    extra={
                      <Button
                        size='small'
                        type='link'
                        icon={<AimOutlined aria-hidden />}
                        onClick={() => props.onSelectNode(reference)}
                      >
                        {intl.formatMessage({
                          id: 'component.entityWorkspace.studio.locateReference',
                        })}
                      </Button>
                    }
                  >
                    <div className={styles.referenceName} title={referenceTitle}>
                      {referenceTitle}
                    </div>
                    {referenceMetaParts.length > 0 && (
                      <div className={styles.referenceMeta}>{referenceMetaParts.join(' · ')}</div>
                    )}
                  </Card>
                );
              })()}
            <Button type='primary' onClick={props.onInfo}>
              {props.authoring
                ? intl.formatMessage({ id: 'component.entityWorkspace.studio.editInfo' })
                : intl.formatMessage({ id: 'component.entityWorkspace.studio.viewInfo' })}
            </Button>
          </>
        )}
      </div>
    </aside>
  );
}
