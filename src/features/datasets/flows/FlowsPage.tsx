import type { ColumnDef } from '@tanstack/react-table';
import { useCallback, useMemo, useState } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';

import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  DatasetListWorkbench,
  type DatasetWorkbenchFetchParams,
} from '@/features/datasets/shared/DatasetListWorkbench';
import { dispatchDatasetSearch, formatDateCell } from '@/features/datasets/shared/datasetFormUtils';
import {
  ALL_VERSIONS_COLUMNS_SQL,
  FLOW_TYPE_OPTIONS,
} from '@/features/datasets/shared/datasetOptions';
import {
  deleteFlows,
  flow_hybrid_search,
  getFlowDetail,
  getFlowTableAll,
  getFlowTablePgroongaSearch,
  getFlowTableUuidMentionSearch,
} from '@/services/flows/api';
import type { FlowTable } from '@/services/flows/data';
import { getOpenDataCatalogArgs } from '@/services/openDataCatalog/types';

import { FlowFormSheet } from './FlowFormSheet';
import { FlowViewSheet } from './FlowViewSheet';

export function FlowsPage() {
  const intl = useIntl();
  const [flowTypeFilter, setFlowTypeFilter] = useState<string>('all');

  const columns = useMemo<ColumnDef<FlowTable, unknown>[]>(
    () => [
      {
        accessorKey: 'name',
        header: () => <FormattedMessage id='pages.table.title.name' defaultMessage='Name' />,
      },
      {
        accessorKey: 'flowType',
        header: () => <FormattedMessage id='pages.flow.flowType' defaultMessage='Flow type' />,
        cell: ({ row }) => (
          <Badge variant='secondary' className='text-xs'>
            {row.original.flowType}
          </Badge>
        ),
      },
      {
        accessorKey: 'classification',
        header: () => (
          <FormattedMessage id='pages.table.title.classification' defaultMessage='Classification' />
        ),
        cell: ({ row }) => {
          const text = row.original.classification || '-';
          return (
            <span
              className='text-muted-foreground line-clamp-2 max-w-[220px] text-xs leading-snug'
              title={text}
            >
              {text}
            </span>
          );
        },
      },
      {
        accessorKey: 'CASNumber',
        header: () => <FormattedMessage id='pages.flow.CASNumber' defaultMessage='CAS Number' />,
      },
      {
        accessorKey: 'locationOfSupply',
        header: () => (
          <FormattedMessage id='pages.flow.locationOfSupply' defaultMessage='Location of supply' />
        ),
      },
      {
        id: 'version',
        accessorKey: 'version',
        header: () => <FormattedMessage id='pages.table.title.version' defaultMessage='Version' />,
        cell: ({ row }) => (
          <Badge variant='outline' className='font-mono text-xs'>
            {row.original.version}
          </Badge>
        ),
      },
      {
        id: 'modifiedAt',
        accessorKey: 'modifiedAt',
        header: () => (
          <FormattedMessage id='pages.table.title.modifiedAt' defaultMessage='Updated at' />
        ),
        cell: ({ row }) => (
          <span className='text-muted-foreground text-xs'>
            {formatDateCell(row.original.modifiedAt)}
          </span>
        ),
      },
    ],
    [],
  );

  const fetchRows = useCallback(
    (q: DatasetWorkbenchFetchParams) => {
      const params = { current: q.page, pageSize: q.pageSize, classification: q.classification };
      const flowFilters = flowTypeFilter !== 'all' ? { flowType: flowTypeFilter } : {};
      const openDataArgs = getOpenDataCatalogArgs(q.dataSource);
      const tidArg: string | [] = q.tid || [];
      return dispatchDatasetSearch(q.searchMode, q.keyword, {
        all: () =>
          getFlowTableAll(
            params,
            q.sort,
            q.lang,
            q.dataSource,
            tidArg,
            flowFilters,
            q.stateCode,
            ...openDataArgs,
          ),
        pgroonga: (kw) =>
          getFlowTablePgroongaSearch(
            params,
            q.lang,
            q.dataSource,
            kw,
            flowFilters,
            q.stateCode,
            undefined,
            tidArg,
            ...openDataArgs,
          ),
        hybrid: (kw) =>
          flow_hybrid_search(
            params,
            q.lang,
            q.dataSource,
            kw,
            flowFilters,
            q.stateCode,
            tidArg,
            ...openDataArgs,
          ),
        uuidMention: (uuid) =>
          getFlowTableUuidMentionSearch(
            params,
            q.lang,
            q.dataSource,
            uuid,
            q.stateCode,
            tidArg,
            ...openDataArgs,
          ),
      });
    },
    [flowTypeFilter],
  );

  return (
    <DatasetListWorkbench<FlowTable>
      tableName='flows'
      rootRefType='flow data set'
      classificationCategory='Flow'
      allVersionsColumnsSql={ALL_VERSIONS_COLUMNS_SQL.flows}
      domainTitle={<FormattedMessage id='menu.tgdata.flows' defaultMessage='Flows' />}
      columns={columns}
      fetchRows={fetchRows}
      loadDetailForContribute={(id, version) =>
        getFlowDetail(id, version).then((r) => r?.data?.json)
      }
      deleteDataset={deleteFlows}
      extraFilterKey={flowTypeFilter}
      extraFilter={
        <Select value={flowTypeFilter} onValueChange={setFlowTypeFilter}>
          <SelectTrigger
            className='h-9 w-44 text-xs'
            aria-label={intl.formatMessage({
              id: 'pages.flow.flowType',
              defaultMessage: 'Flow type',
            })}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value='all'>
              <FormattedMessage
                id='pages.table.filter.all.datasetType'
                defaultMessage='Type of data set'
              />
            </SelectItem>
            {FLOW_TYPE_OPTIONS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                <FormattedMessage id={opt.id} defaultMessage={opt.defaultMessage} />
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      }
      renderFormSheet={({ state, onClose, onSaved }) => (
        <FlowFormSheet state={state} onClose={onClose} onSaved={onSaved} />
      )}
      renderViewSheet={({ target, onClose }) => <FlowViewSheet target={target} onClose={onClose} />}
    />
  );
}
