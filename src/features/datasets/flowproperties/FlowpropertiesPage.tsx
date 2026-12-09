import type { ColumnDef } from '@tanstack/react-table';
import { useCallback, useMemo } from 'react';
import { FormattedMessage } from 'react-intl';

import { Badge } from '@/components/ui/badge';
import {
  DatasetListWorkbench,
  type DatasetWorkbenchFetchParams,
} from '@/features/datasets/shared/DatasetListWorkbench';
import {
  dispatchDatasetSearch,
  formatCellText,
  formatDateCell,
} from '@/features/datasets/shared/datasetFormUtils';
import { ALL_VERSIONS_COLUMNS_SQL } from '@/features/datasets/shared/datasetOptions';
import {
  deleteFlowproperties,
  flowproperty_hybrid_search,
  getFlowpropertyDetail,
  getFlowpropertyTableAll,
  getFlowpropertyTablePgroongaSearch,
  getFlowpropertyTableUuidMentionSearch,
} from '@/services/flowproperties/api';
import type { FlowpropertyTable } from '@/services/flowproperties/data';
import { getOpenDataCatalogArgs } from '@/services/openDataCatalog/types';

import { FlowpropertyFormSheet } from './FlowpropertyFormSheet';
import { FlowpropertyViewSheet } from './FlowpropertyViewSheet';

export function FlowpropertiesPage() {
  const columns = useMemo<ColumnDef<FlowpropertyTable, unknown>[]>(
    () => [
      {
        accessorKey: 'name',
        header: () => <FormattedMessage id='pages.table.title.name' defaultMessage='Name' />,
        cell: ({ row }) => {
          const text = formatCellText(row.original.name);
          return (
            <div
              className='line-clamp-2 max-w-[200px] leading-snug font-medium xl:max-w-[260px] 2xl:max-w-[380px]'
              title={text}
            >
              {text}
            </div>
          );
        },
      },
      {
        accessorKey: 'classification',
        header: () => (
          <FormattedMessage id='pages.table.title.classification' defaultMessage='Classification' />
        ),
        cell: ({ row }) => {
          const text = formatCellText(row.original.classification);
          return (
            <span
              className='text-muted-foreground line-clamp-2 max-w-[140px] text-xs leading-snug xl:max-w-[180px] 2xl:max-w-[240px]'
              title={text}
            >
              {text}
            </span>
          );
        },
      },
      {
        accessorKey: 'refUnitGroup',
        header: () => (
          <FormattedMessage
            id='pages.flowproperty.referenceToReferenceUnitGroup'
            defaultMessage='Reference unit'
          />
        ),
        cell: ({ row }) => {
          const text = formatCellText(row.original.refUnitGroup);
          return (
            <span className='block max-w-[140px] truncate text-xs xl:max-w-[190px]' title={text}>
              {text}
            </span>
          );
        },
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
          <span className='text-muted-foreground text-xs whitespace-nowrap'>
            {formatDateCell(row.original.modifiedAt)}
          </span>
        ),
      },
    ],
    [],
  );

  const fetchRows = useCallback((q: DatasetWorkbenchFetchParams) => {
    const params = { current: q.page, pageSize: q.pageSize, classification: q.classification };
    const openDataArgs = getOpenDataCatalogArgs(q.dataSource);
    const tidArg: string | [] = q.tid || [];
    return dispatchDatasetSearch(q.searchMode, q.keyword, {
      all: () =>
        getFlowpropertyTableAll(
          params,
          q.sort,
          q.lang,
          q.dataSource,
          tidArg,
          q.stateCode,
          ...openDataArgs,
        ),
      pgroonga: (kw) =>
        getFlowpropertyTablePgroongaSearch(
          params,
          q.lang,
          q.dataSource,
          kw,
          {},
          q.stateCode,
          tidArg,
          ...openDataArgs,
        ),
      hybrid: (kw) =>
        flowproperty_hybrid_search(
          params,
          q.lang,
          q.dataSource,
          kw,
          {},
          q.stateCode,
          tidArg,
          ...openDataArgs,
        ),
      uuidMention: (uuid) =>
        getFlowpropertyTableUuidMentionSearch(
          params,
          q.lang,
          q.dataSource,
          uuid,
          q.stateCode,
          tidArg,
          ...openDataArgs,
        ),
    });
  }, []);

  return (
    <DatasetListWorkbench<FlowpropertyTable>
      tableName='flowproperties'
      rootRefType='flow property data set'
      classificationCategory='FlowProperty'
      allVersionsColumnsSql={ALL_VERSIONS_COLUMNS_SQL.flowproperties}
      domainTitle={
        <FormattedMessage id='menu.tgdata.flowproperties' defaultMessage='Flow Properties' />
      }
      domainSubtitle={
        <FormattedMessage
          id='pages.flowproperty.title.tips'
          defaultMessage='Need to add or supplement flow properties? Contact an administrator.'
        />
      }
      columns={columns}
      fetchRows={fetchRows}
      loadDetailForContribute={(id, version) =>
        getFlowpropertyDetail(id, version).then((r) => r?.data?.json)
      }
      deleteDataset={deleteFlowproperties}
      renderFormSheet={({ state, onClose, onSaved }) => (
        <FlowpropertyFormSheet state={state} onClose={onClose} onSaved={onSaved} />
      )}
      renderViewSheet={({ target, onClose }) => (
        <FlowpropertyViewSheet target={target} onClose={onClose} />
      )}
    />
  );
}
