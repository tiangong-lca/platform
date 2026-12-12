import type { ColumnDef } from '@tanstack/react-table';
import { useCallback, useMemo } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';

import { TruncatedCell } from '@/components/shared/TruncatedCell';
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
import {
  ALL_VERSIONS_COLUMNS_SQL,
  formatLocalizedOption,
  PUBLICATION_TYPE_OPTIONS,
} from '@/features/datasets/shared/datasetOptions';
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
  const intl = useIntl();
  const columns = useMemo<ColumnDef<SourceTable, unknown>[]>(
    () => [
      {
        accessorKey: 'shortName',
        cell: ({ row }) => (
          <TruncatedCell text={formatCellText(row.original.shortName)} className='font-medium' />
        ),
      },
      {
        accessorKey: 'publicationType',
        meta: { widthRem: 11.5 },
        header: () => (
          <FormattedMessage id='pages.source.publicationType' defaultMessage='Publication type' />
        ),
        cell: ({ row }) => (
          <TruncatedCell
            text={formatLocalizedOption(
              PUBLICATION_TYPE_OPTIONS,
              row.original.publicationType,
              intl,
            )}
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
