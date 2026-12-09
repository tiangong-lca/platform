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
import { getOpenDataCatalogArgs } from '@/services/openDataCatalog/types';
import {
  deleteUnitGroup,
  getUnitGroupDetail,
  getUnitGroupTableAll,
  getUnitGroupTablePgroongaSearch,
  getUnitGroupTableUuidMentionSearch,
  unitgroup_hybrid_search,
} from '@/services/unitgroups/api';
import type { UnitGroupTable } from '@/services/unitgroups/data';

import { UnitgroupFormSheet } from './UnitgroupFormSheet';
import { UnitgroupViewSheet } from './UnitgroupViewSheet';

export function UnitgroupsPage() {
  const columns = useMemo<ColumnDef<UnitGroupTable, unknown>[]>(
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
        accessorKey: 'refUnitName',
        header: () => (
          <FormattedMessage
            id='pages.unitgroup.unit.quantitativeReference'
            defaultMessage='Quantitative reference'
          />
        ),
        cell: ({ row }) => {
          const text = formatCellText(row.original.refUnitName);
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
        getUnitGroupTableAll(
          params,
          q.sort,
          q.lang,
          q.dataSource,
          tidArg,
          q.stateCode,
          ...openDataArgs,
        ),
      pgroonga: (kw) =>
        getUnitGroupTablePgroongaSearch(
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
        unitgroup_hybrid_search(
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
        getUnitGroupTableUuidMentionSearch(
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
    <DatasetListWorkbench<UnitGroupTable>
      tableName='unitgroups'
      rootRefType='unit group data set'
      classificationCategory='UnitGroup'
      allVersionsColumnsSql={ALL_VERSIONS_COLUMNS_SQL.unitgroups}
      domainTitle={<FormattedMessage id='menu.tgdata.unitgroups' defaultMessage='Unit Groups' />}
      domainSubtitle={
        <FormattedMessage
          id='pages.unitgroup.title.tips'
          defaultMessage='Need to add or supplement unit groups? Contact an administrator.'
        />
      }
      columns={columns}
      fetchRows={fetchRows}
      loadDetailForContribute={(id, version) =>
        getUnitGroupDetail(id, version).then((r) => r?.data?.json)
      }
      deleteDataset={deleteUnitGroup}
      renderFormSheet={({ state, onClose, onSaved }) => (
        <UnitgroupFormSheet state={state} onClose={onClose} onSaved={onSaved} />
      )}
      renderViewSheet={({ target, onClose }) => (
        <UnitgroupViewSheet target={target} onClose={onClose} />
      )}
    />
  );
}
