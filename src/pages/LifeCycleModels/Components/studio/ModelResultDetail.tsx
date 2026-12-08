import AlignedNumber from '@/components/AlignedNumber';
import { flowTypeOptions } from '@/pages/Flows/Components/optiondata';
import FinalSourceResults from '@/pages/Processes/Components/finalResultsPanel';
import LcaProfileSummary from '@/pages/Processes/Components/lcaProfileSummary';
import { getContentLanguageAwareTableParams } from '@/services/general/data';
import { getUnitData, jsonToList } from '@/services/general/util';
import type { LCIAResultTable } from '@/services/lciaMethods/data';
import { getProcessDetail } from '@/services/processes/api';
import type { ProcessExchangeTable } from '@/services/processes/data';
import { genProcessExchangeTableData, genProcessFromData } from '@/services/processes/util';
import { makeEntityKey } from '@/services/workspace/entityCache';
import { workspaceActions } from '@/services/workspace/workspaceStore';
import { SearchOutlined } from '@ant-design/icons';
import { Alert, Button, Empty, Input, Segmented, Spin, Table, Tag, Tooltip } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useEffect, useState } from 'react';
import { useIntl } from 'umi';
import styles from './LifeCycleModelStudio.less';

type Props = {
  id: string;
  version: string;
  lang: string;
};

type LoadedDetail = {
  key: string;
  rows: ProcessExchangeTable[];
  lciaRows: LCIAResultTable[];
  isPublished: boolean;
  baseName: unknown;
  failed?: boolean;
};

type DirectionFilter = 'all' | 'INPUT' | 'OUTPUT';
type DetailMode = 'lci' | 'lcia';

const cleanText = (value?: string | null) => {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  return trimmed && trimmed !== '-' && trimmed !== '—' ? trimmed : undefined;
};

const flowTypeLabel = (typeCode?: string) => {
  const clean = cleanText(typeCode);
  if (!clean) return '—';
  return flowTypeOptions.find((option) => option.value === clean)?.label ?? clean;
};

const sortExchanges = (rows: ProcessExchangeTable[]) =>
  rows
    .map((row, index) => ({ row, index }))
    .sort((left, right) => {
      if (Boolean(left.row.quantitativeReference) !== Boolean(right.row.quantitativeReference)) {
        return left.row.quantitativeReference ? -1 : 1;
      }
      return left.index - right.index;
    })
    .map((item) => item.row);

const isInputRow = (row: ProcessExchangeTable) =>
  String(row.exchangeDirection ?? '')
    .trim()
    .toUpperCase() === 'INPUT';

const openFlowPeek = (row: ProcessExchangeTable, lang: string) => {
  const flowId = cleanText(row.referenceToFlowDataSetId);
  const flowVersion = cleanText(row.referenceToFlowDataSetVersion) ?? '';
  if (!flowId) return;
  workspaceActions.openPeek({
    kind: 'entity',
    entityKey: makeEntityKey('flow', flowId, flowVersion),
    type: 'flow',
    id: flowId,
    version: flowVersion,
    lang,
    mode: 'view',
    label: cleanText(row.referenceToFlowDataSet) ?? flowId,
  });
};

export default function ModelResultDetail({ id, version, lang }: Props) {
  const intl = useIntl();
  const contentLanguage = getContentLanguageAwareTableParams(lang).contentLanguage;
  const [attempt, setAttempt] = useState(0);
  const [direction, setDirection] = useState<DirectionFilter>('all');
  const [keyword, setKeyword] = useState('');
  const [mode, setMode] = useState<DetailMode>('lci');
  const requestKey = JSON.stringify([id, version, contentLanguage, attempt]);
  const [state, setState] = useState<LoadedDetail>();

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const response = await getProcessDetail(id, version);
        if (cancelled) return;
        if (response?.success === false || !response?.data) {
          setState({
            key: requestKey,
            rows: [],
            lciaRows: [],
            isPublished: false,
            baseName: undefined,
            failed: true,
          });
          return;
        }
        const formData = genProcessFromData(response.data.json?.processDataSet ?? {});
        const rawExchanges = (genProcessExchangeTableData(
          formData?.exchanges?.exchange ?? [],
          contentLanguage,
        ) ?? []) as ProcessExchangeTable[];
        let enriched = rawExchanges;
        if (rawExchanges.length > 0) {
          try {
            const unitData = (await getUnitData('flow', rawExchanges)) as
              ProcessExchangeTable[] | undefined;
            if (Array.isArray(unitData)) enriched = unitData;
          } catch {
            enriched = rawExchanges;
          }
        }
        if (cancelled) return;
        setState({
          key: requestKey,
          rows: sortExchanges(enriched),
          lciaRows: jsonToList(formData?.LCIAResults?.LCIAResult) as LCIAResultTable[],
          isPublished:
            typeof response.data.stateCode === 'number' && response.data.stateCode >= 100,
          baseName: formData?.processInformation?.dataSetInformation?.name?.baseName,
        });
      } catch {
        if (!cancelled) {
          setState({
            key: requestKey,
            rows: [],
            lciaRows: [],
            isPublished: false,
            baseName: undefined,
            failed: true,
          });
        }
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [requestKey]);

  const loading = state?.key !== requestKey;

  if (loading) {
    return (
      <div className={styles.resultDetailState}>
        <Spin />
      </div>
    );
  }

  if (state.failed) {
    return (
      <Alert
        type='error'
        showIcon
        title={intl.formatMessage({ id: 'component.entityWorkspace.loadFailed' })}
        action={
          <Button size='small' onClick={() => setAttempt((value) => value + 1)}>
            {intl.formatMessage({ id: 'component.entityWorkspace.retry' })}
          </Button>
        }
      />
    );
  }

  const rows = state.rows;
  const inputCount = rows.filter(isInputRow).length;
  const outputCount = rows.length - inputCount;
  const referenceRow = rows.find((row) => row.quantitativeReference);
  const referenceName =
    cleanText(referenceRow?.referenceToFlowDataSet) ??
    cleanText(referenceRow?.referenceToFlowDataSetId);
  const referenceAmount =
    cleanText(referenceRow?.resultingAmount) ?? cleanText(referenceRow?.meanAmount);
  const referenceUnit = cleanText(referenceRow?.refUnitRes?.refUnitName);
  const hasLcia = state.isPublished || state.lciaRows.length > 0;
  const activeTab: DetailMode = hasLcia ? mode : 'lci';

  const normalizedQuery = keyword.trim().toLowerCase();
  const filteredRows = rows.filter((row) => {
    if (direction === 'INPUT' && !isInputRow(row)) return false;
    if (direction === 'OUTPUT' && isInputRow(row)) return false;
    if (!normalizedQuery) return true;
    return [
      row.referenceToFlowDataSet,
      row.typeOfDataSet,
      row.refUnitRes?.refUnitName,
      row.referenceToFlowDataSetVersion,
    ]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(normalizedQuery));
  });

  const columns: ColumnsType<ProcessExchangeTable> = [
    {
      title: intl.formatMessage({ id: 'component.entityWorkspace.studio.direction' }),
      dataIndex: 'exchangeDirection',
      width: 92,
      render: (_, row) => {
        const input = isInputRow(row);
        return (
          <Tag color={input ? 'blue' : 'green'}>
            {intl.formatMessage({
              id: input ? 'pages.process.exchange.input' : 'pages.process.exchange.output',
            })}
          </Tag>
        );
      },
    },
    {
      title: intl.formatMessage({ id: 'processExchange.referenceToFlowDataSet' }),
      dataIndex: 'referenceToFlowDataSet',
      minWidth: 220,
      render: (_, row) => {
        const flowLabel =
          cleanText(row.referenceToFlowDataSet) ?? cleanText(row.referenceToFlowDataSetId) ?? '—';
        const flowId = cleanText(row.referenceToFlowDataSetId);
        const comment = cleanText(row.generalComment);
        const nameNode = flowId ? (
          <Button
            type='link'
            size='small'
            className={styles.flowChip}
            onClick={() => openFlowPeek(row, lang)}
          >
            {flowLabel}
          </Button>
        ) : (
          <span>{flowLabel}</span>
        );
        return (
          <div className={styles.resultFlowCell}>
            {comment ? <Tooltip title={comment}>{nameNode}</Tooltip> : nameNode}
            {row.quantitativeReference && (
              <Tag color='gold'>
                {intl.formatMessage({ id: 'component.entityWorkspace.studio.referenceFlow' })}
              </Tag>
            )}
          </div>
        );
      },
    },
    {
      title: intl.formatMessage({ id: 'processExchange.typeOfDataSet' }),
      dataIndex: 'typeOfDataSet',
      width: 120,
      render: (_, row) => flowTypeLabel(row.typeOfDataSet),
    },
    {
      title: intl.formatMessage({ id: 'component.entityWorkspace.studio.meanAmount' }),
      dataIndex: 'meanAmount',
      align: 'right',
      width: 130,
      render: (_, row) =>
        cleanText(row.meanAmount) ? <AlignedNumber value={row.meanAmount} /> : '—',
    },
    {
      title: intl.formatMessage({ id: 'component.entityWorkspace.studio.resultingAmount' }),
      dataIndex: 'resultingAmount',
      align: 'right',
      width: 130,
      render: (_, row) =>
        cleanText(row.resultingAmount) ? <AlignedNumber value={row.resultingAmount} /> : '—',
    },
    {
      title: intl.formatMessage({ id: 'component.entityWorkspace.studio.unit' }),
      dataIndex: 'refUnitRes',
      width: 92,
      render: (_, row) => cleanText(row.refUnitRes?.refUnitName) ?? '—',
    },
    {
      title: intl.formatMessage({ id: 'pages.table.title.version' }),
      dataIndex: 'referenceToFlowDataSetVersion',
      width: 108,
      render: (_, row) => cleanText(row.referenceToFlowDataSetVersion) ?? '—',
    },
  ];

  return (
    <div className={styles.resultDetailBody}>
      <dl className={styles.resultMetrics}>
        <div className={styles.resultMetricPrimary}>
          <dt>{intl.formatMessage({ id: 'component.entityWorkspace.studio.referenceFlow' })}</dt>
          <dd className={styles.resultMetricValue}>
            {referenceRow && referenceName ? (
              cleanText(referenceRow.referenceToFlowDataSetId) ? (
                <Button
                  type='link'
                  size='small'
                  className={styles.flowChip}
                  onClick={() => openFlowPeek(referenceRow, lang)}
                >
                  {referenceName}
                </Button>
              ) : (
                referenceName
              )
            ) : (
              '—'
            )}
          </dd>
          {referenceRow && (referenceAmount || referenceUnit) && (
            <div className={styles.resultMetricSub}>
              {referenceAmount ? <AlignedNumber value={referenceAmount} /> : null}
              {referenceAmount && referenceUnit ? ' ' : null}
              {referenceUnit}
            </div>
          )}
        </div>
        <div className={styles.resultMetricCard}>
          <dt>{intl.formatMessage({ id: 'component.entityWorkspace.studio.inputFlows' })}</dt>
          <dd className={styles.resultMetricValue}>{inputCount}</dd>
        </div>
        <div className={styles.resultMetricCard}>
          <dt>{intl.formatMessage({ id: 'component.entityWorkspace.studio.outputFlows' })}</dt>
          <dd className={styles.resultMetricValue}>{outputCount}</dd>
        </div>
      </dl>

      {hasLcia && (
        <div>
          <Segmented<DetailMode>
            value={activeTab}
            onChange={setMode}
            options={[
              {
                value: 'lci',
                label: intl.formatMessage({ id: 'component.entityWorkspace.studio.lciInventory' }),
              },
              {
                value: 'lcia',
                label: intl.formatMessage({
                  id: state.isPublished
                    ? 'pages.process.view.calculationResults'
                    : 'pages.process.view.lciaresults',
                }),
              },
            ]}
          />
        </div>
      )}

      {activeTab === 'lcia' ? (
        state.isPublished ? (
          <div className={styles.resultTableCard}>
            <FinalSourceResults
              key={`${id}@${version}`}
              id={id}
              version={version}
              name={state.baseName}
            />
          </div>
        ) : (
          <LcaProfileSummary rows={state.lciaRows} lang={lang} />
        )
      ) : (
        <>
          <div className={styles.resultToolbar}>
            <Segmented<DirectionFilter>
              size='small'
              value={direction}
              onChange={setDirection}
              options={[
                {
                  value: 'all',
                  label: `${intl.formatMessage({ id: 'component.entityWorkspace.studio.allFlows' })} (${rows.length})`,
                },
                {
                  value: 'INPUT',
                  label: `${intl.formatMessage({ id: 'pages.process.exchange.input' })} (${inputCount})`,
                },
                {
                  value: 'OUTPUT',
                  label: `${intl.formatMessage({ id: 'pages.process.exchange.output' })} (${outputCount})`,
                },
              ]}
            />
            <Input
              size='small'
              allowClear
              prefix={<SearchOutlined aria-hidden />}
              value={keyword}
              aria-label={intl.formatMessage({
                id: 'component.entityWorkspace.studio.filterPorts',
              })}
              placeholder={intl.formatMessage({
                id: 'component.entityWorkspace.studio.filterPorts',
              })}
              onChange={(event) => setKeyword(event.target.value)}
            />
          </div>
          <div className={styles.resultTableCard}>
            <Table<ProcessExchangeTable>
              size='small'
              columns={columns}
              dataSource={filteredRows}
              rowKey={(row, index) => `${row.key}:${row.dataSetInternalID}:${index}`}
              pagination={{ pageSize: 20, hideOnSinglePage: true, showSizeChanger: false }}
              scroll={{ x: 'max-content' }}
              locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} /> }}
            />
          </div>
        </>
      )}
    </div>
  );
}
