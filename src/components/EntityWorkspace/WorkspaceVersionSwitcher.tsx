import { getAllVersions } from '@/services/general/api';
import { isDataUnderReview } from '@/services/general/util';
import { getNextDataSetVersionFromRows, sortDataSetVersionRows } from '@/services/general/version';
import type { WorkspaceTab } from '@/services/workspace/types';
import { workspaceActions } from '@/services/workspace/workspaceStore';
import { DownOutlined, PlusOutlined } from '@ant-design/icons';
import { Badge, Button, Popover, Space, Spin, Tag, theme } from 'antd';
import { useEffect, useState } from 'react';
import { useIntl } from 'umi';
import styles from './EntityWorkspaceShell.less';

const tableNames = {
  lifecyclemodel: 'lifecyclemodels',
  process: 'processes',
  flow: 'flows',
  flowproperty: 'flowproperties',
  unitgroup: 'unitgroups',
  contact: 'contacts',
  source: 'sources',
} satisfies Record<WorkspaceTab['type'], string>;

type VersionRow = {
  version: string;
  stateCode?: number;
  modifiedAt?: string | Date | null;
  createdAt?: string | Date | null;
};

function VersionPopover({ tab }: { tab: WorkspaceTab }) {
  const intl = useIntl();
  const { token } = theme.useToken();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<VersionRow[]>([]);
  const [status, setStatus] = useState<'idle' | 'loading' | 'loaded' | 'error'>('idle');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const load = async () => {
      setStatus('loading');
      const request = (dataSource: string) =>
        getAllVersions(
          'state_code, team_id',
          tableNames[tab.type],
          tab.id,
          { pageSize: 50, current: 1 },
          { version: 'descend' },
          tab.lang,
          dataSource,
        );
      try {
        let result = await request(tab.dataSource ?? 'my');
        if (cancelled) return;
        if (tab.dataSource === undefined && !result?.data?.length) {
          result = await request('tg');
        }
        if (cancelled) return;
        if (
          !result ||
          result.success === false ||
          ('error' in result && result.error) ||
          !Array.isArray(result.data)
        ) {
          setStatus('error');
          return;
        }
        setRows(
          sortDataSetVersionRows(
            result.data.filter(
              (row: VersionRow) => typeof row?.version === 'string' && row.version,
            ),
          ),
        );
        setStatus('loaded');
      } catch {
        if (!cancelled) setStatus('error');
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [open, retry, tab.type, tab.id, tab.lang, tab.dataSource]);

  const stateBadge = (stateCode?: number) => {
    if (stateCode === 100) {
      return (
        <Badge
          status='success'
          text={intl.formatMessage({ id: 'component.entityWorkspace.versionPublished' })}
        />
      );
    }
    if (stateCode === 200) {
      return (
        <Badge
          status='processing'
          text={intl.formatMessage({ id: 'component.entityWorkspace.versionShared' })}
        />
      );
    }
    if (isDataUnderReview(stateCode)) {
      return (
        <Badge
          status='warning'
          text={intl.formatMessage({ id: 'component.entityWorkspace.versionUnderReview' })}
        />
      );
    }
    return (
      <Badge
        status='default'
        text={intl.formatMessage({ id: 'component.entityWorkspace.versionDraft' })}
      />
    );
  };

  return (
    <Popover
      trigger='click'
      placement='bottomLeft'
      getPopupContainer={(trigger) =>
        trigger.closest<HTMLElement>('[role="dialog"]') ?? document.body
      }
      open={open}
      onOpenChange={(nextOpen) => {
        if (nextOpen) setStatus('loading');
        setOpen(nextOpen);
      }}
      styles={{ root: { width: 360, maxWidth: 'calc(100vw - 24px)' } }}
      title={intl.formatMessage({ id: 'component.entityWorkspace.versionTitle' })}
      content={
        <div>
          {status === 'loading' || status === 'idle' ? (
            <div className={styles.versionFeedback} role='status'>
              <Space>
                <Spin size='small' />
                {intl.formatMessage({ id: 'component.entityWorkspace.versionLoading' })}
              </Space>
            </div>
          ) : status === 'error' ? (
            <div className={styles.versionFeedback} role='alert'>
              <div>{intl.formatMessage({ id: 'component.entityWorkspace.versionLoadFailed' })}</div>
              <Button size='small' onClick={() => setRetry((value) => value + 1)}>
                {intl.formatMessage({ id: 'component.entityWorkspace.versionRetry' })}
              </Button>
            </div>
          ) : (
            <div className={styles.versionList}>
              {rows.length === 0 && (
                <div className={styles.versionFeedback}>
                  {intl.formatMessage({ id: 'component.entityWorkspace.versionEmpty' })}
                </div>
              )}
              {rows.map((row) => {
                const current = row.version === tab.version;
                const dateValue = row.modifiedAt ?? row.createdAt;
                const date = dateValue ? new Date(dateValue) : null;
                return (
                  <Button
                    key={row.version}
                    type='text'
                    block
                    className={styles.versionRow}
                    disabled={current}
                    onClick={() => {
                      workspaceActions.openEntity({
                        type: tab.type,
                        id: tab.id,
                        version: row.version,
                        lang: tab.lang,
                        mode:
                          tab.mode === 'edit' && !isDataUnderReview(row.stateCode)
                            ? 'edit'
                            : 'view',
                        dataSource: tab.dataSource,
                        fromTabKey: tab.key,
                      });
                      setOpen(false);
                    }}
                  >
                    <span className={styles.versionRowInner}>
                      <span className={styles.versionRowHeading}>
                        <span className={styles.versionNumber}>{row.version}</span>
                        {current && (
                          <Tag color='blue'>
                            {intl.formatMessage({ id: 'component.entityWorkspace.versionCurrent' })}
                          </Tag>
                        )}
                      </span>
                      <span className={styles.versionRowHeading}>
                        {stateBadge(row.stateCode)}
                        {date && !Number.isNaN(date.getTime()) && (
                          <span style={{ color: token.colorTextSecondary, fontSize: 12 }}>
                            {date.toLocaleDateString(intl.locale)}
                          </span>
                        )}
                      </span>
                    </span>
                  </Button>
                );
              })}
            </div>
          )}
          {(tab.dataSource === 'my' || tab.canEdit !== false) && (
            <div
              className={styles.versionFooter}
              style={{ borderColor: token.colorBorderSecondary }}
            >
              <Button
                type='text'
                block
                icon={<PlusOutlined aria-hidden />}
                disabled={status !== 'loaded'}
                onClick={() => {
                  workspaceActions.openCreateDraft({
                    type: tab.type,
                    actionType: 'createVersion',
                    sourceId: tab.id,
                    sourceVersion: tab.version,
                    newVersion: getNextDataSetVersionFromRows(rows),
                    lang: tab.lang,
                    title: tab.title,
                    fromTabKey: tab.key,
                  });
                  setOpen(false);
                }}
              >
                {intl.formatMessage({ id: 'component.entityWorkspace.versionCreate' })}
              </Button>
            </div>
          )}
        </div>
      }
    >
      <Button size='small' className={styles.versionTrigger}>
        v{tab.version} <DownOutlined aria-hidden />
      </Button>
    </Popover>
  );
}

export function WorkspaceVersionSwitcher({ tab }: { tab: WorkspaceTab }) {
  if (tab.mode === 'create' || !tab.id || !tab.version) return null;
  return (
    <VersionPopover
      key={JSON.stringify([tab.key, tab.type, tab.id, tab.lang, tab.dataSource])}
      tab={tab}
    />
  );
}
