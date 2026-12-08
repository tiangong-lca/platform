import { processtypeOfDataSetOptions } from '@/pages/Processes/Components/optiondata';
import { getContentLanguageAwareTableParams } from '@/services/general/data';
import { getProcessesByIdAndVersion } from '@/services/processes/api';
import type { ProcessTable } from '@/services/processes/data';
import { workspaceActions } from '@/services/workspace/workspaceStore';
import { EditOutlined, ExportOutlined } from '@ant-design/icons';
import { Alert, Button, Empty, Input, Space, Spin, Tag } from 'antd';
import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { useIntl } from 'umi';
import styles from './LifeCycleModelStudio.less';
import ModelResultDetail from './ModelResultDetail';

export type ModelResultItem = { id: string; version: string; label?: string; type?: string };
type Props = {
  items: ModelResultItem[];
  lang: string;
  fromTabKey: string;
  showPreviousResultNotice?: boolean;
  variant?: 'dock' | 'page';
  authoring?: boolean;
};

type ResolvedResultEntry = {
  key: string;
  groupType: 'primary' | 'secondary';
  heading: string;
  item: ModelResultItem;
  row?: ProcessTable;
  title: string;
  metaNodes: ReactNode[];
};

const cleanMetaValue = (value?: string | null) => {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  return trimmed && trimmed !== '-' && trimmed !== '—' ? trimmed : undefined;
};

const formatModifiedDate = (value: unknown, locale: string) => {
  if (!value || value === '-') return undefined;
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return undefined;
  return date.toLocaleDateString(locale);
};

function renderMetaLine(nodes: ReactNode[]) {
  if (!nodes.length) return null;
  return nodes.map((node, index) => (
    <Fragment key={index}>
      {index > 0 ? ' · ' : null}
      {node}
    </Fragment>
  ));
}

export default function ModelResultsPanel({
  items,
  lang,
  fromTabKey,
  showPreviousResultNotice,
  variant = 'dock',
  authoring = false,
}: Props) {
  const intl = useIntl();
  const contentLanguage = getContentLanguageAwareTableParams(lang).contentLanguage;
  const [keyword, setKeyword] = useState('');
  const [query, setQuery] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const requestKey = JSON.stringify([items, contentLanguage, query, attempt]);
  const [result, setResult] = useState<{ key: string; rows: ProcessTable[]; failed?: boolean }>();
  useEffect(() => {
    const timer = setTimeout(() => setQuery(keyword.trim()), 250);
    return () => clearTimeout(timer);
  }, [keyword]);
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const response = await getProcessesByIdAndVersion(
          items.map(({ id, version }) => ({ id, version })),
          contentLanguage,
          { keyword: query },
        );
        if (!cancelled)
          setResult({
            key: requestKey,
            rows: response?.data ?? [],
            failed: response?.success === false,
          });
      } catch {
        if (!cancelled) setResult({ key: requestKey, rows: [], failed: true });
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [requestKey]);
  const loading = result?.key !== requestKey;
  const rows = loading ? [] : result.rows;
  const openTab = (item: ModelResultItem, mode: 'view' | 'edit' = 'view') => {
    workspaceActions.openEntity({
      type: 'process',
      id: item.id,
      version: item.version,
      lang,
      mode,
      actionFrom: 'modelResult',
      fromTabKey,
    });
  };

  const groups = (['primary', 'secondary'] as const).flatMap((groupType) => {
    const group = items.filter(
      (item) => (item.type === 'secondary' ? 'secondary' : 'primary') === groupType,
    );
    if (!group.length) return [];
    const heading =
      groupType === 'secondary'
        ? intl.formatMessage({ id: 'component.entityWorkspace.studio.secondaryResult' })
        : intl.formatMessage({ id: 'component.entityWorkspace.studio.primaryResult' });
    const entries: ResolvedResultEntry[] = group.flatMap((item) => {
      const row = rows.find(
        (candidate) => candidate.id === item.id && candidate.version === item.version,
      );
      // Missing details remain navigable, while keyword searches use server matches only.
      if (query && !row) return [];
      const title = cleanMetaValue(row?.name) || cleanMetaValue(item.label) || item.id;
      const typeCode = cleanMetaValue(row?.typeOfDataSet);
      const typeLabel = typeCode
        ? (processtypeOfDataSetOptions.find((option) => option.value === typeCode)?.label ??
          typeCode)
        : undefined;
      const rawMetaNodes: ReactNode[] = [
        typeLabel,
        cleanMetaValue(row?.location),
        cleanMetaValue(row?.referenceYear),
        formatModifiedDate(row?.modifiedAt, intl.locale),
      ];
      const metaNodes = rawMetaNodes.filter((part): part is ReactNode => Boolean(part));
      return [
        {
          key: `${item.id}:${item.version}`,
          groupType,
          heading,
          item,
          row,
          title,
          metaNodes,
        },
      ];
    });
    return [{ groupType, heading, entries }];
  });

  const orderedEntries = groups.flatMap((group) => group.entries);
  const selectedEntry =
    orderedEntries.find((entry) => entry.key === selectedKey) ?? orderedEntries[0];

  const renderHeroAndDetail = (entry: ResolvedResultEntry) => (
    <>
      <div className={styles.resultHero}>
        <div className={styles.resultHeroMain}>
          <div className={styles.resultHeroTitleRow}>
            <Tag color={entry.groupType === 'primary' ? 'purple' : 'default'}>{entry.heading}</Tag>
            <h3 className={styles.resultHeroTitle}>{entry.title}</h3>
          </div>
          <div className={styles.resultHeroMeta}>
            <span>v{entry.item.version}</span>
            {entry.metaNodes.length > 0 && (
              <>
                <span>·</span>
                <span>{renderMetaLine(entry.metaNodes)}</span>
              </>
            )}
          </div>
        </div>
        <Space size={8} wrap>
          {authoring && (
            <Button
              size='small'
              icon={<EditOutlined aria-hidden />}
              onClick={() => openTab(entry.item, 'edit')}
            >
              {intl.formatMessage({ id: 'pages.button.edit' })}
            </Button>
          )}
          <Button
            size='small'
            icon={<ExportOutlined aria-hidden />}
            onClick={() => openTab(entry.item, 'view')}
          >
            {intl.formatMessage({ id: 'component.entityWorkspace.studio.openFullProcess' })}
          </Button>
        </Space>
      </div>
      <div className={styles.resultDetailPane}>
        <ModelResultDetail
          key={entry.key}
          id={entry.item.id}
          version={entry.item.version}
          lang={lang}
        />
      </div>
    </>
  );

  const searchInput = (
    <Input
      size='small'
      allowClear
      value={keyword}
      aria-label={intl.formatMessage({ id: 'component.entityWorkspace.studio.searchResults' })}
      placeholder={intl.formatMessage({ id: 'component.entityWorkspace.studio.searchResults' })}
      onChange={(event) => setKeyword(event.target.value)}
    />
  );

  const previousNotice = showPreviousResultNotice && items.length > 0 && (
    <Alert
      type='info'
      showIcon
      title={intl.formatMessage({ id: 'component.entityWorkspace.studio.previousResults' })}
    />
  );

  return (
    <section
      className={styles.resultsPanel}
      aria-label={intl.formatMessage({ id: 'component.entityWorkspace.studio.results' })}
    >
      {previousNotice}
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
      ) : !items.length ? (
        <Empty
          description={intl.formatMessage({ id: 'component.entityWorkspace.studio.noResults' })}
        />
      ) : variant === 'page' ? (
        items.length === 1 && selectedEntry ? (
          <div className={styles.resultsSinglePage}>{renderHeroAndDetail(selectedEntry)}</div>
        ) : (
          <div className={styles.resultsMasterDetail}>
            <div className={styles.resultMasterRail}>
              {searchInput}
              {groups.map((group) => (
                <section key={group.groupType} className={styles.resultMasterGroup}>
                  <h4>
                    {group.heading} ({group.entries.length})
                  </h4>
                  {!group.entries.length && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />}
                  {group.entries.map((entry) => {
                    const active = selectedEntry?.key === entry.key;
                    return (
                      <button
                        key={entry.key}
                        type='button'
                        className={`${styles.resultMasterItem} ${active ? styles.resultMasterItemActive : ''}`}
                        aria-pressed={active}
                        aria-label={`${group.heading}: ${entry.title}`}
                        onClick={() => setSelectedKey(entry.key)}
                      >
                        <div className={styles.resultMasterItemTitle}>{entry.title}</div>
                        <div className={styles.resultMasterMeta}>
                          <span>v{entry.item.version}</span>
                          {entry.metaNodes.length > 0 && (
                            <>
                              <span>·</span>
                              <span>{renderMetaLine(entry.metaNodes)}</span>
                            </>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </section>
              ))}
            </div>
            <div className={styles.resultDetailColumn}>
              {selectedEntry ? (
                renderHeroAndDetail(selectedEntry)
              ) : (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />
              )}
            </div>
          </div>
        )
      ) : (
        <>
          {items.length > 1 && searchInput}
          <div className={styles.resultGroups}>
            {groups.map((group) => (
              <section key={group.groupType} className={styles.resultGroup}>
                <h4>{group.heading}</h4>
                {!group.entries.length && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />}
                {group.entries.map((entry) => (
                  <article key={entry.key} className={styles.resultRow}>
                    <div className={styles.resultIdentity}>
                      <strong>{entry.title}</strong>
                      {entry.metaNodes.length > 0 && (
                        <small>{renderMetaLine(entry.metaNodes)}</small>
                      )}
                    </div>
                    <Tag>{entry.item.version}</Tag>
                    <Space size={4}>
                      {authoring && (
                        <Button
                          size='small'
                          icon={<EditOutlined aria-hidden />}
                          onClick={() => openTab(entry.item, 'edit')}
                        >
                          {intl.formatMessage({ id: 'pages.button.edit' })}
                        </Button>
                      )}
                      <Button
                        size='small'
                        icon={<ExportOutlined aria-hidden />}
                        aria-label={`${group.heading}: ${entry.title}`}
                        onClick={() => openTab(entry.item, 'view')}
                      >
                        {intl.formatMessage({ id: 'component.entityWorkspace.studio.openInTab' })}
                      </Button>
                    </Space>
                  </article>
                ))}
              </section>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
