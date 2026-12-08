import {
  ResponsiveDataListViewport,
  dataListPagination,
  dataListText,
  orderDataListColumns,
  responsiveDataListTableProps,
} from '@/components/ResponsiveDataList';
import { renderTableSelectionClearAction } from '@/components/TableSelectionAlert';
import { useWorkspaceHost } from '@/contexts/workspaceHostContext';
import { getLang, getLangText } from '@/services/general/util';
import { CloseOutlined } from '@ant-design/icons';
import { ActionType, ProTable } from '@ant-design/pro-components';
import { Button, Drawer, Modal, Space, Tag } from 'antd';
import type { FC } from 'react';
import { useRef, useState } from 'react';
import { FormattedMessage, useIntl } from 'umi';

type Props = {
  open: boolean;
  loading?: boolean;
  dataSource: RefVersionItem[];
  onCancel: () => void;
  onKeep: () => void;
  onUpdate: (rows: RefVersionItem[]) => void;
};
export type RefVersionItem = {
  key: string;
  id: string;
  type: string;
  currentVersion: string;
  newVersion: string;
  description?: any[];
  newDescription?: any[];
};

const RefsOfNewVersionDrawer: FC<Props> = ({
  open,
  loading = false,
  dataSource,
  onCancel,
  onKeep,
  onUpdate,
}) => {
  const actionRef = useRef<ActionType | undefined>(undefined);
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
  const [selectedRows, setSelectedRows] = useState<RefVersionItem[]>([]);
  const intl = useIntl();
  const { mounted: workspaceMounted } = useWorkspaceHost();
  const lang = getLang(intl.locale);
  const tableAlertOptionRender = renderTableSelectionClearAction(
    <FormattedMessage id='pages.searchTable.clearSelection' defaultMessage='Clear selection' />,
  );
  const displayColumns = orderDataListColumns<RefVersionItem>(
    [
      {
        title: (
          <FormattedMessage id={'component.refsOfNewVersionDrawer.col.id'} defaultMessage={'ID'} />
        ),
        dataIndex: 'id',
        width: 280,
      },
      {
        title: (
          <FormattedMessage
            id={'component.refsOfNewVersionDrawer.col.type'}
            defaultMessage={'Type'}
          />
        ),
        dataIndex: 'dataType',
        render: (_, row) => row.type,
        width: 120,
      },
      {
        title: (
          <FormattedMessage
            id={'component.refsOfNewVersionDrawer.col.desc'}
            defaultMessage={'Description'}
          />
        ),
        dataIndex: 'name',
        ellipsis: true,
        render: (_, r) => {
          return dataListText(getLangText(r.description, lang));
        },
      },
      {
        title: (
          <FormattedMessage
            id={'component.refsOfNewVersionDrawer.col.current'}
            defaultMessage={'Current version'}
          />
        ),
        dataIndex: 'version',
        render: (_, row) =>
          workspaceMounted ? (
            <span style={{ fontFamily: 'monospace' }}>{row.currentVersion}</span>
          ) : (
            row.currentVersion
          ),
      },
      {
        title: (
          <FormattedMessage
            id={'component.refsOfNewVersionDrawer.col.new'}
            defaultMessage={'New version'}
          />
        ),
        dataIndex: 'newVersion',
        ...(workspaceMounted
          ? {
              render: (_, row) => (
                <Tag color='green' style={{ fontFamily: 'monospace' }}>
                  {row.newVersion}
                </Tag>
              ),
            }
          : {}),
      },
    ],
    {
      titles: {
        version: (
          <FormattedMessage
            id='component.refsOfNewVersionDrawer.col.current'
            defaultMessage='Current version'
          />
        ),
      },
    },
  );
  const drawerTitle = (
    <FormattedMessage
      id={'component.refsOfNewVersionDrawer.title'}
      defaultMessage='References with newer versions'
    />
  );
  const drawerFooter = (
    <Space>
      <Button onClick={onKeep}>
        <FormattedMessage
          id={'component.refsOfNewVersionDrawer.keep'}
          defaultMessage={'Keep current versions'}
        />
      </Button>
      <Button
        type='primary'
        onClick={() => onUpdate(selectedRows)}
        disabled={selectedRows.length === 0}
      >
        <FormattedMessage
          id={'component.refsOfNewVersionDrawer.update'}
          defaultMessage={'Update to latest versions'}
        />
      </Button>
    </Space>
  );
  const drawerContent = open ? (
    <ResponsiveDataListViewport columns={displayColumns}>
      {({ scroll }) => (
        <ProTable<RefVersionItem>
          {...responsiveDataListTableProps}
          scroll={scroll}
          rowKey='key'
          actionRef={actionRef}
          search={false}
          options={false}
          loading={loading}
          dataSource={dataSource}
          pagination={dataListPagination}
          tableAlertOptionRender={tableAlertOptionRender}
          rowSelection={{
            selectedRowKeys,
            onSelect: (record, selected) => {
              const currentKey = record.key;
              const currentId = record.id;
              if (selected) {
                const filteredRows = (selectedRows as RefVersionItem[]).filter(
                  (r) => r.id !== currentId,
                );
                const filteredKeys = selectedRowKeys.filter(
                  (k) =>
                    !(selectedRows as RefVersionItem[]).some(
                      (sr) => sr.key === k && sr.id === currentId,
                    ),
                );
                const newRows = [...filteredRows, record as RefVersionItem];
                const newKeys = [...filteredKeys, currentKey];
                setSelectedRows(newRows);
                setSelectedRowKeys(newKeys);
              } else {
                const newRows = (selectedRows as RefVersionItem[]).filter(
                  (r) => r.key !== currentKey,
                );
                const newKeys = selectedRowKeys.filter((k) => k !== currentKey);
                setSelectedRows(newRows);
                setSelectedRowKeys(newKeys);
              }
            },
            onSelectAll: (selected, selectedRowsAll) => {
              if (selected) {
                const byId = new Map<string, RefVersionItem>();
                // 确保同 id 仅一条
                (selectedRowsAll as RefVersionItem[]).forEach((r) => {
                  byId.set(r.id, r);
                });
                const uniqueRows = Array.from(byId.values());
                setSelectedRows(uniqueRows);
                setSelectedRowKeys(uniqueRows.map((r) => r.key));
              } else {
                setSelectedRows([]);
                setSelectedRowKeys([]);
              }
            },
          }}
          columns={displayColumns}
        />
      )}
    </ResponsiveDataListViewport>
  ) : null;

  if (!workspaceMounted) {
    return (
      <Drawer
        getContainer={() => document.body}
        destroyOnHidden
        size={800}
        open={open}
        closable={false}
        extra={<Button icon={<CloseOutlined />} style={{ border: 0 }} onClick={onCancel} />}
        title={drawerTitle}
        onClose={onCancel}
        footer={drawerFooter}
      >
        {drawerContent}
      </Drawer>
    );
  }

  return (
    <Modal
      getContainer={() => document.body}
      destroyOnHidden
      centered
      width={860}
      styles={{ body: { maxHeight: '68vh', overflowY: 'auto', paddingTop: 12 } }}
      open={open}
      title={drawerTitle}
      onCancel={onCancel}
      footer={drawerFooter}
    >
      {drawerContent}
    </Modal>
  );
};

export default RefsOfNewVersionDrawer;
