import type { ColumnDef } from '@tanstack/react-table';
import { useCallback, useMemo, useState } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';

import { formatMetadataValue, TruncatedCell } from '@/components/shared/TruncatedCell';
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
import {
  dispatchDatasetSearch,
  formatCellText,
  formatDateCell,
} from '@/features/datasets/shared/datasetFormUtils';
import {
  ALL_VERSIONS_COLUMNS_SQL,
  FLOW_TYPE_OPTIONS,
  formatLocalizedOption,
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
        cell: ({ row }) => (
          <TruncatedCell
            text={formatCellText(row.original.name)}
            description={row.original.synonyms}
            className='font-medium'
          />
        ),
      },
      {
        accessorKey: 'locationOfSupply',
        cell: ({ row }) => (
          <TruncatedCell
            text={formatMetadataValue(row.original.locationOfSupply)}
            fallback='—'
            as='span'
            className='text-foreground/85 text-sm'
          />
        ),
      },
      {
        accessorKey: 'flowType',
        cell: ({ row }) => (
          <TruncatedCell
            text={formatLocalizedOption(FLOW_TYPE_OPTIONS, row.original.flowType, intl)}
            fallback='—'
            as='span'
            className='text-foreground/85 text-sm'
          />
        ),
      },
      {
        id: 'version',
        accessorKey: 'version',
        header: () => <FormattedMessage id='pages.table.title.version' defaultMessage='Version' />,
        cell: ({ row }) => (
          <Badge variant='outline' className='font-mono text-[0.8125rem]'>
            {row.original.version}
          </Badge>
        ),
      },
      {
        accessorKey: 'CASNumber',
        meta: { widthRem: 8.5 },
        header: () => <FormattedMessage id='pages.flow.CASNumber' defaultMessage='CAS Number' />,
        cell: ({ row }) => (
          <TruncatedCell
            text={formatMetadataValue(row.original.CASNumber)}
            fallback='—'
            as='span'
            className='text-foreground/85 font-mono text-[0.8125rem]'
          />
        ),
      },
      {
        id: 'modifiedAt',
        accessorKey: 'modifiedAt',
        header: () => (
          <FormattedMessage id='pages.table.title.modifiedAt' defaultMessage='Updated at' />
        ),
        cell: ({ row }) => (
          <TruncatedCell
            text={formatDateCell(row.original.modifiedAt)}
            fallback='—'
            as='span'
            className='text-muted-foreground text-[0.8125rem] tabular-nums'
          />
        ),
      },
    ],
    [intl],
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
      onResetExtraFilter={() => setFlowTypeFilter('all')}
      extraFilterKey={flowTypeFilter}
      extraFilter={
        <Select value={flowTypeFilter} onValueChange={setFlowTypeFilter}>
          <SelectTrigger
            className='h-9 w-auto min-w-[8.5rem] max-w-[10.5rem] shrink-0 2xl:max-w-[15rem]'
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
                id='pages.table.filter.all.flowType'
                defaultMessage='All flow types'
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
