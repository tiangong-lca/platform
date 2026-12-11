import type { ColumnDef } from '@tanstack/react-table';
import { useCallback, useMemo } from 'react';
import { FormattedMessage } from 'react-intl';

import { formatMetadataValue, TruncatedCell } from '@/components/shared/TruncatedCell';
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
        cell: ({ row }) => (
          <TruncatedCell
            text={formatCellText(row.original.name)}
            description={row.original.generalComment}
            className='font-medium'
          />
        ),
      },
      {
        accessorKey: 'refUnitGroup',
        meta: { widthRem: 14.5 },
        header: () => (
          <FormattedMessage
            id='pages.flowproperty.referenceToReferenceUnitGroup'
            defaultMessage='Reference unit'
          />
        ),
        cell: ({ row }) => (
          <TruncatedCell
            text={formatMetadataValue(row.original.refUnitGroup)}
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
