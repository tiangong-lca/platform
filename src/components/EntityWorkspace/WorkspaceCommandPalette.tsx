import { CANONICAL_CONTENT_LANGUAGE } from '@/services/general/contentLanguageRegistry';
import {
  listRecentEntities,
  makeEntityKey,
  searchEntitiesQuick,
} from '@/services/workspace/entityCache';
import type { DatasetEntityType, QuickEntityOption } from '@/services/workspace/types';
import { useWorkspaceStore, workspaceActions } from '@/services/workspace/workspaceStore';
import { ExportOutlined, EyeOutlined, SearchOutlined } from '@ant-design/icons';
import { Alert, Button, Empty, Input, Modal, Select, Spin, Typography, theme } from 'antd';
import { EntityTypeBadge } from './entityTheme';
import styles from './WorkspaceCommandPalette.less';
import { useEffect, useId, useState, type CSSProperties } from 'react';
import { useIntl } from 'umi';
import { formatEntityTypeLabel } from './WorkspaceEntityRenderer';

export const workspaceEntityTypes: DatasetEntityType[] = [
  'lifecyclemodel',
  'process',
  'flow',
  'flowproperty',
  'unitgroup',
  'contact',
  'source',
];

export function WorkspaceCommandPalette() {
  const intl = useIntl();
  const { token } = theme.useToken();
  const titleId = useId();
  const { tabs, activeTabKey, cmdkOpen } = useWorkspaceStore();
  const activeTab = tabs.find((tab) => tab.key === activeTabKey);
  const lang = activeTab?.lang ?? CANONICAL_CONTENT_LANGUAGE;
  const [keyword, setKeyword] = useState('');
  const [type, setType] = useState<DatasetEntityType>('process');
  const [result, setResult] = useState<{
    scope: string;
    data: QuickEntityOption[];
    success: boolean;
  }>();
  const scope = JSON.stringify([type, keyword, lang, cmdkOpen]);
  useEffect(() => {
    if (!cmdkOpen) return;
    let current = true;
    const timer = setTimeout(() => {
      void searchEntitiesQuick(type, keyword, lang).then((next) => {
        if (current) setResult({ ...next, scope });
      });
    }, 250);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [type, keyword, lang, cmdkOpen, scope]);
  const current = result?.scope === scope ? result : undefined;
  const options = current?.data ?? (!keyword.trim() ? listRecentEntities(type, lang) : []);
  const matchingTabs = tabs.filter((tab) =>
    `${tab.title} ${tab.id}`.toLocaleLowerCase().includes(keyword.toLocaleLowerCase()),
  );
  const open = (
    entity: { type: DatasetEntityType; id: string; version: string; lang: string; name: string },
    peek: boolean,
  ) => {
    if (peek)
      workspaceActions.openPeek({
        kind: 'entity',
        ...entity,
        label: entity.name,
        entityKey: makeEntityKey(entity.type, entity.id, entity.version),
        mode: 'view',
      });
    else workspaceActions.openEntity({ ...entity, title: entity.name, mode: 'view' });
    workspaceActions.setCmdkOpen(false);
  };
  const row = (entity: {
    type: DatasetEntityType;
    id: string;
    version: string;
    lang: string;
    name: string;
  }) => (
    <div key={makeEntityKey(entity.type, entity.id, entity.version)} className={styles.paletteRow}>
      <EntityTypeBadge type={entity.type} compact />
      <div style={{ flex: 1, minWidth: 0 }}>
        <Typography.Text strong ellipsis={{ tooltip: entity.name }} style={{ display: 'block' }}>
          {entity.name}
        </Typography.Text>
        <div>
          <Typography.Text
            type='secondary'
            style={{ fontSize: 12, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}
          >
            {entity.version}
          </Typography.Text>
        </div>
      </div>
      <Button
        className={styles.rowAction}
        type='text'
        size='small'
        icon={<EyeOutlined aria-hidden />}
        onClick={() => open(entity, true)}
      >
        {intl.formatMessage({
          id: 'component.entityWorkspace.peekPreview',
          defaultMessage: 'Quick preview',
        })}
      </Button>
      <Button
        className={styles.rowAction}
        type='text'
        size='small'
        icon={<ExportOutlined aria-hidden />}
        onClick={() => open(entity, false)}
      >
        {intl.formatMessage({
          id: 'component.entityWorkspace.promoteToTab',
          defaultMessage: 'Open in tab',
        })}
      </Button>
    </div>
  );
  return (
    <Modal
      open={cmdkOpen}
      title={null}
      closable={false}
      modalRender={(content) => (
        <div
          ref={(element) => {
            // The pinned dialog panel drops aria props when title is null.
            // Label its actual dialog rather than introducing a nested dialog.
            element?.closest('[role="dialog"]')?.setAttribute('aria-labelledby', titleId);
          }}
        >
          {content}
        </div>
      )}
      className={styles.palette}
      styles={{ body: { padding: 0 }, container: { padding: 0, overflow: 'hidden' } }}
      footer={null}
      onCancel={() => workspaceActions.setCmdkOpen(false)}
      width={680}
    >
      <h2 id={titleId} className={styles.srOnly}>
        {intl.formatMessage({
          id: 'component.entityWorkspace.cmdk',
          defaultMessage: 'Command palette',
        })}
      </h2>
      <div
        className={styles.spotlightBar}
        style={{ borderBottom: `1px solid ${token.colorBorderSecondary}` }}
      >
        <SearchOutlined aria-hidden style={{ color: token.colorTextTertiary }} />
        <Select
          variant='borderless'
          aria-label={intl.formatMessage({
            id: 'component.entityWorkspace.search',
            defaultMessage: 'Search datasets',
          })}
          style={{ width: 150, flexShrink: 0 }}
          value={type}
          onChange={setType}
          options={workspaceEntityTypes.map((value) => ({
            value,
            label: formatEntityTypeLabel(intl, value),
          }))}
        />
        <Input
          variant='borderless'
          style={{ flex: 1, minWidth: 0 }}
          autoFocus
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          placeholder={intl.formatMessage({
            id: 'component.entityWorkspace.searchPlaceholder',
            defaultMessage: 'Search datasets by name…',
          })}
          allowClear
        />
        <kbd
          style={{
            color: token.colorTextTertiary,
            background: token.colorFillQuaternary,
            border: `1px solid ${token.colorBorderSecondary}`,
            borderRadius: 5,
            padding: '1px 5px',
            fontSize: 11,
          }}
        >
          ESC
        </kbd>
      </div>
      <div
        className={styles.results}
        style={
          {
            '--palette-hover': token.colorFillTertiary,
            '--palette-border': token.colorBorderSecondary,
            '--palette-text-secondary': token.colorTextSecondary,
          } as CSSProperties
        }
      >
        {matchingTabs.map((tab) => row({ ...tab, name: tab.title }))}
        <div className={styles.sectionLabel}>
          {keyword.trim()
            ? intl.formatMessage({
                id: 'component.entityWorkspace.search',
                defaultMessage: 'Search datasets',
              })
            : intl.formatMessage({
                id: 'component.entityWorkspace.recentEntities',
                defaultMessage: 'Recently viewed',
              })}
        </div>
        {!current && <Spin size='small' />}
        {current?.success === false && (
          <Alert
            type='warning'
            title={intl.formatMessage({
              id: 'component.entityWorkspace.loadFailed',
              defaultMessage: 'Could not load the dataset. Please retry.',
            })}
          />
        )}
        {options
          .filter(
            (option) =>
              !matchingTabs.some(
                (tab) =>
                  tab.type === type && tab.id === option.id && tab.version === option.version,
              ),
          )
          .map((option) => row({ ...option, type, lang }))}
        {current?.success && !options.length && !matchingTabs.length && (
          <Empty
            description={intl.formatMessage({
              id: 'component.entityWorkspace.noResults',
              defaultMessage: 'No datasets found',
            })}
          />
        )}
      </div>
    </Modal>
  );
}
