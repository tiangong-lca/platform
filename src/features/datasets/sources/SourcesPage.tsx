import type { ColumnDef } from '@tanstack/react-table';
import { useCallback, useMemo } from 'react';
import { FormattedMessage } from 'react-intl';

import { Badge } from '@/components/ui/badge';
import {
  DatasetListWorkbench,
  type DatasetWorkbenchFetchParams,
} from '@/features/datasets/shared/DatasetListWorkbench';
import { dispatchDatasetSearch, formatDateCell } from '@/features/datasets/shared/datasetFormUtils';
import { ALL_VERSIONS_COLUMNS_SQL } from '@/features/datasets/shared/datasetOptions';
import { getOpenDataCatalogArgs } from '@/services/openDataCatalog/types';
import {
  deleteSource,
  getSourceDetail,
  getSourceTableAll,
  getSourceTablePgroongaSearch,
  getSourceTableUuidMentionSearch,
  source_hybrid_search,
} from '@/services/sources/api';
import type { SourceTable } from '@/services/sources/data';

import { SourceFormSheet } from './SourceFormSheet';
import { SourceViewSheet } from './SourceViewSheet';

export function SourcesPage() {
  const columns = useMemo<ColumnDef<SourceTable, unknown>[]>(
    () => [
      {
        accessorKey: 'shortName',
        header: () => <FormattedMessage id='pages.table.title.name' defaultMessage='Name' />,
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
        accessorKey: 'publicationType',
        header: () => (
          <FormattedMessage id='pages.source.publicationType' defaultMessage='Publication type' />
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

  const fetchRows = useCallback((q: DatasetWorkbenchFetchParams) => {
    const params = { current: q.page, pageSize: q.pageSize, classification: q.classification };
    const openDataArgs = getOpenDataCatalogArgs(q.dataSource);
    const tidArg: string | [] = q.tid || [];
    return dispatchDatasetSearch(q.searchMode, q.keyword, {
      all: () =>
        getSourceTableAll(
          params,
          q.sort,
          q.lang,
          q.dataSource,
          tidArg,
          q.stateCode,
          ...openDataArgs,
        ),
      pgroonga: (kw) =>
        getSourceTablePgroongaSearch(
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
        source_hybrid_search(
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
        getSourceTableUuidMentionSearch(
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
    <DatasetListWorkbench<SourceTable>
      tableName='sources'
      rootRefType='source data set'
      classificationCategory='Source'
      allVersionsColumnsSql={ALL_VERSIONS_COLUMNS_SQL.sources}
      domainTitle={<FormattedMessage id='menu.tgdata.sources' defaultMessage='Sources' />}
      columns={columns}
      fetchRows={fetchRows}
      loadDetailForContribute={(id, version) =>
        getSourceDetail(id, version).then((r) => r?.data?.json)
      }
      deleteDataset={deleteSource}
      renderFormSheet={({ state, onClose, onSaved }) => (
        <SourceFormSheet state={state} onClose={onClose} onSaved={onSaved} />
      )}
      renderViewSheet={({ target, onClose }) => (
        <SourceViewSheet target={target} onClose={onClose} />
      )}
    />
  );
}
