import DatasetClassificationFilter from '@/components/DatasetClassificationFilter';
import { getContentLanguageAwareTableParams, type DataTabKey } from '@/services/general/data';
import type { DatasetClassificationFilterValue } from '@/services/general/datasetClassification';
import {
  getConnectableProcessesTable,
  getProcessTableAll,
  getProcessTablePgroongaSearch,
  process_hybrid_search,
} from '@/services/processes/api';
import type { ProcessTable } from '@/services/processes/data';
import { workspaceActions } from '@/services/workspace/workspaceStore';
import { CloseOutlined, PlusOutlined } from '@ant-design/icons';
import { Alert, Button, Empty, Input, Pagination, Segmented, Space, Spin, Switch, Tag } from 'antd';
import { useEffect, useState } from 'react';
import { useIntl } from 'umi';
import type { ConnectablePort } from './ModelContextInspector';
import styles from './LifeCycleModelStudio.less';

type Props = {
  lang: string;
  mode: 'browse' | 'connectable';
  port?: ConnectablePort;
  fromTabKey?: string;
  disabled?: boolean;
  readOnly?: boolean;
  onBrowse: () => void;
  onClose: () => void;
  onAddProcess: (refs: { id: string; version: string }[]) => void | Promise<void>;
};

export default function ModelNodeLibraryDock({
  lang,
  mode,
  port,
  fromTabKey,
  disabled,
  readOnly,
  onBrowse,
  onClose,
  onAddProcess,
}: Props) {
  const intl = useIntl();
  const [scope, setScope] = useState<DataTabKey>('tg');
  const [keyword, setKeyword] = useState('');
  const [query, setQuery] = useState('');
  const [smart, setSmart] = useState(false);
  const [classification, setClassification] = useState<DatasetClassificationFilterValue[]>([]);
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [adding, setAdding] = useState(false);
  const contentLanguage = getContentLanguageAwareTableParams(lang).contentLanguage;
  const teamId = new URLSearchParams(location.search).get('tid') ?? '';
  const requestKey = JSON.stringify([
    mode,
    port?.id,
    port?.version,
    scope,
    query,
    smart,
    classification,
    page,
    contentLanguage,
    teamId,
    attempt,
  ]);
  const [result, setResult] = useState<{
    key: string;
    rows: ProcessTable[];
    total: number;
    failed?: boolean;
  }>();
  const loading = result?.key !== requestKey;
  const rows = loading ? [] : result.rows;
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(keyword.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [keyword]);
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const params = { current: page, pageSize: 12, classification };
        const response =
          mode === 'connectable' && port
            ? await getConnectableProcessesTable(
                params,
                {},
                contentLanguage,
                scope,
                teamId,
                port.id,
                port.version,
              )
            : query
              ? smart
                ? await process_hybrid_search(
                    params,
                    contentLanguage,
                    scope,
                    query,
                    {},
                    undefined,
                    undefined,
                    teamId,
                  )
                : await getProcessTablePgroongaSearch(
                    params,
                    contentLanguage,
                    scope,
                    query,
                    {},
                    undefined,
                    undefined,
                    undefined,
                    teamId,
                  )
              : await getProcessTableAll(params, {}, contentLanguage, scope, teamId);
        if (!cancelled)
          setResult({
            key: requestKey,
            rows: response?.data ?? [],
            total: response?.total ?? response?.data?.length ?? 0,
            failed: response?.success === false,
          });
      } catch {
        if (!cancelled) setResult({ key: requestKey, rows: [], total: 0, failed: true });
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [requestKey]);
  const sourceOptions: { value: DataTabKey; label: string }[] = [
    { value: 'tg', label: intl.formatMessage({ id: 'component.entityWorkspace.studio.scopeTg' }) },
    { value: 'my', label: intl.formatMessage({ id: 'component.entityWorkspace.studio.scopeMy' }) },
    { value: 'te', label: intl.formatMessage({ id: 'component.entityWorkspace.studio.scopeTe' }) },
    { value: 'co', label: intl.formatMessage({ id: 'component.entityWorkspace.studio.scopeCo' }) },
  ];
  return (
    <aside
      className={styles.library}
      aria-label={intl.formatMessage({ id: 'component.entityWorkspace.studio.nodeLibrary' })}
    >
      <header className={styles.dockHeader}>
        <strong>
          {intl.formatMessage({ id: 'component.entityWorkspace.studio.nodeLibrary' })}
        </strong>
        <Button
          type='text'
          size='small'
          icon={<CloseOutlined />}
          aria-label={intl.formatMessage({
            id: 'component.entityWorkspace.studio.collapseLibrary',
          })}
          onClick={onClose}
        />
      </header>
      <div className={styles.libraryFilters}>
        {mode === 'connectable' && port && (
          <div className={styles.connectableBanner}>
            <Tag>
              {port.id.split(':')[0]?.toUpperCase() === 'INPUT'
                ? intl.formatMessage({ id: 'pages.button.input' })
                : intl.formatMessage({ id: 'pages.button.output' })}
            </Tag>
            <strong>{port.label || port.id.split(':').pop()}</strong>
            <small>
              {port.id.split(':').pop()} · {port.version}
            </small>
            <Button
              size='small'
              type='link'
              onClick={() => {
                setPage(1);
                onBrowse();
              }}
            >
              {intl.formatMessage({ id: 'component.entityWorkspace.studio.allProcesses' })}
            </Button>
          </div>
        )}
        <Segmented<DataTabKey>
          block
          size='small'
          value={scope}
          options={sourceOptions}
          onChange={(value) => {
            setScope(value);
            setPage(1);
          }}
        />
        {mode === 'browse' && (
          <>
            <Input
              size='small'
              allowClear
              value={keyword}
              placeholder={intl.formatMessage({
                id: 'component.entityWorkspace.studio.searchProcesses',
              })}
              aria-label={intl.formatMessage({
                id: 'component.entityWorkspace.studio.searchProcesses',
              })}
              onChange={(event) => setKeyword(event.target.value)}
            />
            <Space className={styles.filterActions}>
              <label className={styles.smartSearch}>
                <Switch
                  size='small'
                  checked={smart}
                  onChange={(checked) => {
                    setSmart(checked);
                    setPage(1);
                  }}
                />
                {intl.formatMessage({ id: 'component.entityWorkspace.studio.smartSearch' })}
              </label>
              <DatasetClassificationFilter
                datasetKind='process'
                lang={lang}
                value={classification}
                onChange={(value) => {
                  setClassification(value);
                  setPage(1);
                }}
              />
            </Space>
          </>
        )}
      </div>
      <div className={styles.libraryList} aria-busy={loading}>
        {loading ? (
          <Spin />
        ) : result.failed ? (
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
        ) : !rows.length ? (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />
        ) : (
          rows.map((row) => (
            <article key={`${row.id}:${row.version}`} className={styles.libraryRow}>
              <strong>{row.name || row.id}</strong>
              <small>
                {[row.location, row.referenceYear, row.version].filter(Boolean).join(' · ')}
              </small>
              <div className={styles.rowTitle}>
                <span className={styles.muted}>{row.classification}</span>
                {!readOnly && (
                  <Button
                    size='small'
                    icon={<PlusOutlined aria-hidden />}
                    disabled={disabled || adding}
                    onClick={async () => {
                      setAdding(true);
                      try {
                        await onAddProcess([{ id: row.id, version: row.version }]);
                      } finally {
                        setAdding(false);
                      }
                    }}
                  >
                    {intl.formatMessage({ id: 'component.entityWorkspace.studio.addProcess' })}
                  </Button>
                )}
              </div>
            </article>
          ))
        )}
      </div>
      <footer className={styles.libraryFooter}>
        <Pagination
          simple
          size='small'
          current={page}
          pageSize={12}
          total={loading ? 0 : result.total}
          onChange={setPage}
          hideOnSinglePage
        />
        {!readOnly && (
          <Button
            block
            type='text'
            size='small'
            icon={<PlusOutlined aria-hidden />}
            disabled={disabled}
            onClick={() =>
              workspaceActions.openCreateDraft({
                type: 'process',
                lang,
                title: intl.formatMessage({ id: 'component.entityWorkspace.studio.createProcess' }),
                actionType: 'create',
                fromTabKey,
                onCreated: () => {
                  setAttempt((value) => value + 1);
                },
              })
            }
          >
            {intl.formatMessage({ id: 'component.entityWorkspace.studio.createProcess' })}
          </Button>
        )}
      </footer>
    </aside>
  );
}
