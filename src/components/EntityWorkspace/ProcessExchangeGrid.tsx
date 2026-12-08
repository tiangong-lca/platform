import { CANONICAL_CONTENT_LANGUAGE } from '@/services/general/contentLanguageRegistry';
import AllocationBatch from '@/pages/Processes/Components/Exchange/allocationBatch';
import AllocationIssues from '@/pages/Processes/Components/Exchange/allocationIssues';
import { getLangText, jsonToList } from '@/services/general/util';
import {
  allocationEntries,
  collectAllocationProblems,
  isLegacyAllocation,
} from '@/services/processes/allocation';
import { verifyAllocationProductProblems } from '@/services/processes/allocationTargets';
import type { ProcessExchangeData } from '@/services/processes/data';
import { makeEntityKey, searchEntitiesQuick } from '@/services/workspace/entityCache';
import {
  getWorkspaceSnapshot,
  isAuthoringMode,
  useWorkspaceStore,
  workspaceActions,
} from '@/services/workspace/workspaceStore';
import { CopyOutlined, EyeOutlined, PlusOutlined } from '@ant-design/icons';
import {
  Alert,
  App,
  Button,
  Collapse,
  Input,
  InputNumber,
  Popover,
  Select,
  Space,
  Switch,
  Table,
  Tooltip,
  theme,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useIntl } from 'umi';
import { EntityDot, useEntityVisual } from './entityTheme';
import styles from './ProcessExchangeGrid.less';

export const exchangeReference = (exchange: ProcessExchangeData) =>
  jsonToList(exchange.referenceToFlowDataSet)[0];
export const exchangeDisplayName = (exchange: ProcessExchangeData, lang: string) => {
  const reference = exchangeReference(exchange);
  const name = getLangText(reference?.['common:shortDescription'], lang);
  return (
    (name !== '-' ? name : '') ||
    reference?.['@refObjectId'] ||
    `#${exchange['@dataSetInternalID']}`
  );
};

/** Same exclusivity rule as ProcessEdit, without importing the page into the workspace. */
export function normalizeWorkspaceQuantitativeReference(
  exchanges: ProcessExchangeData[],
  selectedId: string,
) {
  if (
    !exchanges.find((exchange) => exchange['@dataSetInternalID'] === selectedId)
      ?.quantitativeReference
  )
    return exchanges;
  return exchanges.map((exchange) => ({
    ...exchange,
    quantitativeReference: exchange['@dataSetInternalID'] === selectedId,
  }));
}

export function patchWorkspaceExchange(
  processTabKey: string,
  internalId: string,
  patch: Partial<ProcessExchangeData>,
) {
  const controller = workspaceActions.getController(processTabKey);
  if (!controller?.updateExchange) return;
  controller.updateExchange(internalId, patch);
  if (patch.quantitativeReference === true) {
    const exchanges = controller.getExchanges?.() ?? [];
    for (const exchange of exchanges) {
      const id = exchange['@dataSetInternalID'];
      if (id !== undefined && id !== internalId && exchange.quantitativeReference)
        controller.updateExchange(id, { quantitativeReference: false });
    }
  }
  workspaceActions.updateTabMeta(processTabKey, { dirty: true });
}

function FlowCell({
  exchange,
  lang,
  disabled,
  onChange,
}: {
  exchange: ProcessExchangeData;
  lang: string;
  disabled: boolean;
  onChange: (patch: Partial<ProcessExchangeData>) => void;
}) {
  const intl = useIntl();
  const reference = exchangeReference(exchange);
  const visual = useEntityVisual('flow');
  const [keyword, setKeyword] = useState('');
  const [open, setOpen] = useState(false);
  const [changing, setChanging] = useState(false);
  const [options, setOptions] = useState<Awaited<ReturnType<typeof searchEntitiesQuick>>['data']>(
    [],
  );
  useEffect(() => {
    if (!open && !changing) return;
    let current = true;
    const timer = setTimeout(() => {
      void searchEntitiesQuick('flow', keyword, lang).then((result) => {
        if (current) setOptions(result.data);
      });
    }, 250);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [keyword, lang, open, changing]);
  const search = (
    <Select
      variant='borderless'
      className={styles.cellControl}
      size='small'
      aria-label={intl.formatMessage({
        id: 'component.entityWorkspace.entityType.flow',
        defaultMessage: 'Flow',
      })}
      style={{ width: '100%', minWidth: 140 }}
      placeholder={intl.formatMessage({ id: 'pages.button.select', defaultMessage: 'Select' })}
      value={undefined}
      onOpenChange={setOpen}
      showSearch={{ filterOption: false, onSearch: setKeyword }}
      options={options.map((option) => ({
        value: makeEntityKey('flow', option.id, option.version),
        label: `${option.name} · ${option.version}`,
      }))}
      onChange={(key) => {
        const option = options.find((item) => makeEntityKey('flow', item.id, item.version) === key);
        if (option) {
          onChange({
            referenceToFlowDataSet: {
              '@refObjectId': option.id,
              '@type': 'flow data set',
              '@uri': `../flows/${option.id}.xml`,
              '@version': option.version,
              'common:shortDescription': [{ '@xml:lang': lang, '#text': option.name }],
            },
          });
          setChanging(false);
          setOpen(false);
        }
      }}
    />
  );
  return (
    <div className={styles.flowCell}>
      <EntityDot type='flow' />
      {reference?.['@refObjectId'] && (
        <Tooltip title={exchangeDisplayName(exchange, lang)}>
          <Button
            type='link'
            style={{
              padding: 0,
              flex: 1,
              minWidth: 0,
              color: visual.color,
              maxWidth: '100%',
              height: 'auto',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              display: 'block',
              textAlign: 'start',
            }}
            onClick={() =>
              workspaceActions.openPeek({
                kind: 'entity',
                entityKey: makeEntityKey('flow', reference['@refObjectId'], reference['@version']),
                type: 'flow',
                id: reference['@refObjectId'],
                version: reference['@version'],
                lang,
                mode: 'view',
                label: exchangeDisplayName(exchange, lang),
              })
            }
          >
            {exchangeDisplayName(exchange, lang)}
          </Button>
        </Tooltip>
      )}
      {!disabled &&
        (reference?.['@refObjectId'] ? (
          <Popover
            trigger='click'
            open={changing}
            onOpenChange={setChanging}
            content={
              <div
                style={{ width: 300, maxWidth: '80vw' }}
                onClick={(event) => event.stopPropagation()}
              >
                {search}
              </div>
            }
          >
            <Button
              size='small'
              type='text'
              style={{ paddingInline: 4, flexShrink: 0, color: visual.color }}
            >
              {intl.formatMessage({ id: 'pages.button.reselect', defaultMessage: 'Reselect' })}
            </Button>
          </Popover>
        ) : (
          search
        ))}
    </div>
  );
}

export type ProcessExchangeGridProps = {
  processTabKey: string;
  exchanges?: ProcessExchangeData[];
  onChange?: (next: ProcessExchangeData[]) => void;
  lang?: string;
  disabled?: boolean;
};

export function ProcessExchangeGrid({
  processTabKey,
  exchanges: supplied,
  onChange,
  lang: suppliedLang,
  disabled = false,
}: ProcessExchangeGridProps) {
  const intl = useIntl();
  const { message } = App.useApp();
  const { token } = theme.useToken();
  const state = useWorkspaceStore();
  const tab = state.tabs.find((item) => item.key === processTabKey);
  const controller = workspaceActions.getController(processTabKey);
  const context = controller?.getProcessContext?.();
  const lang = suppliedLang ?? context?.lang ?? tab?.lang ?? CANONICAL_CONTENT_LANGUAGE;
  const exchanges: ProcessExchangeData[] = supplied ?? controller?.getExchanges?.() ?? [];
  const readonly =
    disabled ||
    tab?.mode === 'view' ||
    tab?.disabled === true ||
    tab?.canEdit === false ||
    context?.disabled === true ||
    (!onChange && !controller?.replaceExchanges);
  const liveGrid = useRef({ exchanges, readonly, controller, onChange });
  liveGrid.current = { exchanges, readonly, controller, onChange };
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const [paste, setPaste] = useState('');
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteError, setPasteError] = useState(false);
  const [pasting, setPasting] = useState(false);
  const [verified, setVerified] = useState<{
    key: string;
    problems: ReturnType<typeof collectAllocationProblems>;
  }>();
  const allocationKey = JSON.stringify(
    exchanges.map((exchange) => ({
      id: exchange['@dataSetInternalID'],
      reference: exchange.referenceToFlowDataSet,
      direction: exchange.exchangeDirection,
      allocations: exchange.allocations,
    })),
  );
  useEffect(() => {
    let current = true;
    void verifyAllocationProductProblems(exchanges).then((problems) => {
      if (current) setVerified({ key: allocationKey, problems });
    });
    return () => {
      current = false;
    };
  }, [allocationKey]);
  const problems =
    verified?.key === allocationKey ? verified.problems : collectAllocationProblems(exchanges);
  const commit = (next: ProcessExchangeData[]) => {
    const current = liveGrid.current;
    if (!mounted.current || current.readonly) return;
    if (current.onChange) current.onChange(next);
    else current.controller?.replaceExchanges?.(next);
    workspaceActions.updateTabMeta(processTabKey, { dirty: true });
  };
  const patch = (id: string, value: Partial<ProcessExchangeData>) => {
    if (readonly) return;
    const live = onChange ? exchanges : (controller?.getExchanges?.() ?? exchanges);
    const next = live.map((exchange) =>
      exchange['@dataSetInternalID'] === id ? { ...exchange, ...value } : exchange,
    );
    commit(value.quantitativeReference ? normalizeWorkspaceQuantitativeReference(next, id) : next);
  };
  const append = (rows: Partial<ProcessExchangeData>[]) => {
    const current = liveGrid.current;
    const live = current.onChange
      ? current.exchanges
      : (current.controller?.getExchanges?.() ?? current.exchanges);
    let nextId = 1;
    const ids = new Set(live.map((exchange) => String(exchange['@dataSetInternalID'])));
    commit([
      ...live,
      ...rows.map((row) => {
        while (ids.has(String(nextId))) nextId += 1;
        const id = String(nextId++);
        ids.add(id);
        return {
          '@dataSetInternalID': id,
          exchangeDirection: 'INPUT',
          quantitativeReference: false,
          ...row,
        };
      }),
    ]);
  };
  const pasteRows = async () => {
    setPasting(true);
    setPasteError(false);
    // Parse/resolve every row before writing anything: ambiguous names, malformed
    // numbers and partial backend failures cannot silently create broken refs.
    try {
      const lines = paste
        .replace(/\r\n?/g, '\n')
        .replace(/^\n+|\n+$/g, '')
        .split('\n');
      if (!paste.trim() || lines.length > 500) throw new Error('Invalid TSV');
      const rows: Partial<ProcessExchangeData>[] = [];
      for (const line of lines) {
        const cells = line.split('\t');
        const numeric = (raw: string) => {
          const text = raw.trim();
          if (
            !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text) ||
            !Number.isFinite(Number(text))
          )
            throw new Error('Invalid amount');
          return text;
        };
        if (cells.length === 2) {
          rows.push({
            exchangeDirection: 'INPUT',
            meanAmount: numeric(cells[0]),
            resultingAmount: numeric(cells[0]),
            generalComment: [{ '@xml:lang': lang, '#text': cells[1] }],
          });
        } else if (
          cells.length === 3 &&
          /^(input|output)$/i.test(cells[0].trim()) &&
          cells[1].trim()
        ) {
          const amount = numeric(cells[2]);
          const query = cells[1].trim();
          const result = await searchEntitiesQuick('flow', query, lang);
          const candidates = result.data.filter(
            (option) =>
              option.id === query || option.name.toLocaleLowerCase() === query.toLocaleLowerCase(),
          );
          if (!result.success || candidates.length !== 1) throw new Error('Unresolved flow');
          const flow = candidates[0];
          rows.push({
            exchangeDirection: cells[0].trim().toUpperCase(),
            meanAmount: amount,
            resultingAmount: amount,
            referenceToFlowDataSet: {
              '@refObjectId': flow.id,
              '@version': flow.version,
              '@type': 'flow data set',
              '@uri': `../flows/${flow.id}.xml`,
              'common:shortDescription': [{ '@xml:lang': lang, '#text': flow.name }],
            },
          });
        } else throw new Error('Invalid TSV');
      }
      // Do not apply an async paste into a closed, replaced or disabled draft.
      if (!mounted.current || liveGrid.current.readonly) return;
      const currentTab = getWorkspaceSnapshot().tabs.find((item) => item.key === processTabKey);
      if (
        tab &&
        (!currentTab ||
          !isAuthoringMode(currentTab.mode) ||
          currentTab.disabled ||
          workspaceActions.getController(processTabKey) !== controller)
      )
        return;
      append(rows);
      setPaste('');
      setPasteOpen(false);
    } catch {
      setPasteError(true);
    } finally {
      setPasting(false);
    }
  };
  const openExchange = (exchange: ProcessExchangeData) =>
    workspaceActions.openPeek({
      kind: 'exchange',
      processTabKey,
      internalId: String(exchange['@dataSetInternalID']),
      label: exchangeDisplayName(exchange, lang),
    });
  const directionOptions = [
    {
      value: 'INPUT',
      label: intl.formatMessage({ id: 'pages.button.input', defaultMessage: 'Input' }),
    },
    {
      value: 'OUTPUT',
      label: intl.formatMessage({ id: 'pages.button.output', defaultMessage: 'Output' }),
    },
  ];
  const amountLabel = (field: 'meanAmount' | 'resultingAmount') =>
    field === 'meanAmount'
      ? intl.formatMessage({
          id: 'pages.process.exchange.meanAmount',
          defaultMessage: 'Mean amount',
        })
      : intl.formatMessage({
          id: 'pages.process.exchange.resultingAmount',
          defaultMessage: 'Resulting amount',
        });
  const amountColumn = (
    field: 'meanAmount' | 'resultingAmount',
  ): ColumnsType<ProcessExchangeData>[number] => ({
    title: amountLabel(field),
    width: 130,
    align: 'right',
    render: (_, exchange) => (
      <InputNumber
        variant='borderless'
        className={`${styles.cellControl} ${styles.numeric}`}
        stringMode
        disabled={readonly}
        aria-label={`${amountLabel(field)} #${exchange['@dataSetInternalID']}`}
        style={{ width: '100%' }}
        value={exchange[field] === undefined ? null : String(exchange[field])}
        onChange={(value) =>
          patch(String(exchange['@dataSetInternalID']), { [field]: value ?? undefined })
        }
      />
    ),
  });
  const detailsLabel = intl.formatMessage({
    id: 'component.entityWorkspace.details',
    defaultMessage: 'Details',
  });
  const columns: ColumnsType<ProcessExchangeData> = [
    {
      title: intl.formatMessage({
        id: 'pages.process.view.exchange.exchangeDirection',
        defaultMessage: 'Exchange direction',
      }),
      width: 130,
      render: (_, exchange) => (
        <Select
          variant='borderless'
          className={`${styles.cellControl} ${styles.direction}`}
          style={{
            background:
              exchange.exchangeDirection?.toUpperCase() === 'OUTPUT'
                ? `color-mix(in srgb, ${token.colorPrimary} 10%, ${token.colorBgContainer})`
                : `color-mix(in srgb, ${token.cyan6} 10%, ${token.colorBgContainer})`,
            color:
              exchange.exchangeDirection?.toUpperCase() === 'OUTPUT'
                ? token.colorPrimary
                : token.cyan6,
            borderRadius: 999,
          }}
          disabled={readonly}
          aria-label={`${intl.formatMessage({ id: 'pages.process.view.exchange.exchangeDirection', defaultMessage: 'Exchange direction' })} #${exchange['@dataSetInternalID']}`}
          value={exchange.exchangeDirection?.toUpperCase()}
          options={directionOptions}
          onChange={(value) =>
            patch(String(exchange['@dataSetInternalID']), { exchangeDirection: value })
          }
        />
      ),
    },
    {
      title: intl.formatMessage({
        id: 'component.entityWorkspace.entityType.flow',
        defaultMessage: 'Flow',
      }),
      width: 230,
      render: (_, exchange) => (
        <FlowCell
          exchange={exchange}
          lang={lang}
          disabled={readonly}
          onChange={(value) => patch(String(exchange['@dataSetInternalID']), value)}
        />
      ),
    },
    amountColumn('meanAmount'),
    amountColumn('resultingAmount'),
    {
      title: intl.formatMessage({
        id: 'pages.process.view.exchange.allocatedFraction',
        defaultMessage: 'Allocated fraction',
      }),
      width: 150,
      align: 'right',
      render: (_, exchange) => {
        if (exchange.exchangeDirection?.toUpperCase() !== 'OUTPUT') return null;
        const value = exchange.allocations?.allocation;
        const entries = allocationEntries(value);
        const displayedEntries = entries.length ? entries : [{}];
        return (
          <Space orientation='vertical' size={4}>
            {displayedEntries.map((entry, index) => (
              <div key={index}>
                {entry['@internalReferenceToCoProduct'] !== undefined && (
                  <span style={{ color: token.colorTextSecondary }}>
                    #{entry['@internalReferenceToCoProduct']}{' '}
                  </span>
                )}
                <InputNumber
                  variant='borderless'
                  className={`${styles.cellControl} ${styles.numeric}`}
                  style={{ width: '100%' }}
                  stringMode
                  min='0'
                  max='100'
                  suffix='%'
                  disabled={readonly}
                  aria-label={`${intl.formatMessage({ id: 'pages.process.view.exchange.allocatedFraction', defaultMessage: 'Allocated fraction' })} #${exchange['@dataSetInternalID']}${displayedEntries.length > 1 ? ` [${index}]` : ''}`}
                  value={
                    entry['@allocatedFraction'] === undefined
                      ? null
                      : String(entry['@allocatedFraction']).replace('%', '')
                  }
                  onChange={(nextValue) => {
                    const next = displayedEntries.map((item, position) =>
                      position === index
                        ? { ...item, '@allocatedFraction': nextValue ?? undefined }
                        : item,
                    );
                    patch(String(exchange['@dataSetInternalID']), {
                      allocations: {
                        ...exchange.allocations,
                        allocation: Array.isArray(value) ? next : next[0],
                      },
                    });
                  }}
                />
              </div>
            ))}
            {(entries.length > 1 || (entries.length > 0 && !isLegacyAllocation(value))) && (
              <Button size='small' onClick={() => openExchange(exchange)}>
                {intl.formatMessage({
                  id: 'pages.process.view.exchange.allocation',
                  defaultMessage: 'Allocation',
                })}
              </Button>
            )}
          </Space>
        );
      },
    },
    {
      title: intl.formatMessage({
        id: 'pages.process.exchange.quantitativeReference',
        defaultMessage: 'Quantitative reference',
      }),
      width: 120,
      render: (_, exchange) => (
        <Switch
          disabled={readonly}
          aria-label={`${intl.formatMessage({ id: 'pages.process.exchange.quantitativeReference', defaultMessage: 'Quantitative reference' })} #${exchange['@dataSetInternalID']}`}
          checked={exchange.quantitativeReference === true}
          onChange={(value) =>
            patch(String(exchange['@dataSetInternalID']), { quantitativeReference: value })
          }
        />
      ),
    },
    {
      title: detailsLabel,
      width: 76,
      align: 'center',
      fixed: 'right',
      render: (_, exchange) => (
        <Button
          size='small'
          type='text'
          icon={<EyeOutlined aria-hidden />}
          aria-label={`${detailsLabel} #${exchange['@dataSetInternalID']}`}
          onClick={() => openExchange(exchange)}
        />
      ),
    },
  ];
  const selected = [...state.peekStack]
    .reverse()
    .find((item) => item.kind === 'exchange' && item.processTabKey === processTabKey);
  return (
    <Space
      className={styles.grid}
      orientation='vertical'
      style={
        {
          width: '100%',
          '--exchange-primary-soft': `color-mix(in srgb, ${token.colorPrimary} 9%, ${token.colorBgContainer})`,
        } as CSSProperties
      }
    >
      <Space wrap>
        <Button
          shape='round'
          icon={<PlusOutlined aria-hidden />}
          disabled={readonly || pasting}
          onClick={() => append([{ exchangeDirection: 'INPUT' }])}
        >
          {intl.formatMessage({
            id: 'component.entityWorkspace.addInput',
            defaultMessage: 'Add input',
          })}
        </Button>
        <Button
          shape='round'
          icon={<PlusOutlined aria-hidden />}
          disabled={readonly || pasting}
          onClick={() => append([{ exchangeDirection: 'OUTPUT' }])}
        >
          {intl.formatMessage({
            id: 'component.entityWorkspace.addOutput',
            defaultMessage: 'Add output',
          })}
        </Button>
        <Popover
          trigger='click'
          open={pasteOpen}
          onOpenChange={setPasteOpen}
          content={
            <Space orientation='vertical' style={{ width: 320, maxWidth: '80vw' }}>
              <Input.TextArea
                rows={6}
                value={paste}
                onChange={(event) => {
                  setPaste(event.target.value);
                  setPasteError(false);
                }}
                placeholder={intl.formatMessage({
                  id: 'component.entityWorkspace.pasteTsvHint',
                  defaultMessage: 'Copy rows from a spreadsheet and paste them here.',
                })}
              />
              {pasteError && (
                <Alert
                  type='error'
                  title={intl.formatMessage({
                    id: 'component.entityWorkspace.pasteTsvInvalid',
                    defaultMessage: 'Could not read the pasted data. Check the column format.',
                  })}
                />
              )}
              <Button
                type='primary'
                loading={pasting}
                disabled={readonly}
                onClick={() => {
                  void pasteRows().catch(() => {
                    void message.error(
                      intl.formatMessage({
                        id: 'component.entityWorkspace.pasteTsvInvalid',
                        defaultMessage: 'Could not read the pasted data. Check the column format.',
                      }),
                    );
                  });
                }}
              >
                {intl.formatMessage({
                  id: 'component.entityWorkspace.confirm',
                  defaultMessage: 'Confirm',
                })}
              </Button>
            </Space>
          }
        >
          <Button shape='round' icon={<CopyOutlined aria-hidden />} disabled={readonly}>
            {intl.formatMessage({
              id: 'component.entityWorkspace.pasteTsv',
              defaultMessage: 'Paste tab-separated data',
            })}
          </Button>
        </Popover>
        <AllocationBatch exchanges={exchanges} lang={lang} onData={commit} disabled={readonly} />
      </Space>
      <AllocationIssues problems={problems} exchanges={exchanges} lang={lang} />
      <Collapse
        ghost
        defaultActiveKey={['INPUT', 'OUTPUT']}
        items={['INPUT', 'OUTPUT'].map((direction) => ({
          key: direction,
          label: (
            <span className={styles.sectionLabel}>
              <EntityDot type={direction === 'INPUT' ? 'flow' : 'process'} />
              {`${direction === 'INPUT' ? intl.formatMessage({ id: 'component.entityWorkspace.inputs', defaultMessage: 'Inputs' }) : intl.formatMessage({ id: 'component.entityWorkspace.outputs', defaultMessage: 'Outputs' })} (${exchanges.filter((exchange) => (exchange.exchangeDirection?.toUpperCase() === 'OUTPUT' ? 'OUTPUT' : 'INPUT') === direction).length})`}
            </span>
          ),
          children: (
            <Table
              size='small'
              rowClassName={(exchange) =>
                selected?.kind === 'exchange' &&
                selected.internalId === exchange['@dataSetInternalID']
                  ? styles.selectedRow
                  : ''
              }
              rowKey='@dataSetInternalID'
              columns={columns}
              dataSource={exchanges.filter(
                (exchange) =>
                  (exchange.exchangeDirection?.toUpperCase() === 'OUTPUT' ? 'OUTPUT' : 'INPUT') ===
                  direction,
              )}
              pagination={false}
              scroll={{ x: 820 }}
              onRow={(exchange) => ({
                tabIndex: 0,
                'aria-label': `${intl.formatMessage({ id: 'component.entityWorkspace.exchanges', defaultMessage: 'Exchanges' })} #${exchange['@dataSetInternalID']}`,
                style: {
                  background:
                    selected?.kind === 'exchange' &&
                    selected.internalId === exchange['@dataSetInternalID']
                      ? `var(--ws-primary-soft, color-mix(in srgb, ${token.colorPrimary} 9%, ${token.colorBgContainer}))`
                      : undefined,
                  cursor: 'pointer',
                },
                onClick: (event) => {
                  if (
                    !(event.target as HTMLElement).closest(
                      'button,input,textarea,[role="combobox"],[role="switch"],.ant-select',
                    )
                  )
                    openExchange(exchange);
                },
                onKeyDown: (event) => {
                  if (
                    event.target === event.currentTarget &&
                    (event.key === 'Enter' || event.key === ' ')
                  ) {
                    event.preventDefault();
                    openExchange(exchange);
                  }
                },
              })}
            />
          ),
        }))}
      />
    </Space>
  );
}

export default ProcessExchangeGrid;
