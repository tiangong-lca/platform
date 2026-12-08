import type { ColumnDef } from '@tanstack/react-table';
import { useCallback, useMemo } from 'react';
import { FormattedMessage } from 'react-intl';

import {
  deleteLifeCycleModel,
  getLifeCycleModelDetail,
  getLifeCycleModelTableAll,
  getLifeCycleModelTablePgroongaSearch,
  getLifeCycleModelTableUuidMentionSearch,
  lifeCycleModel_hybrid_search,
} from '@/services/lifeCycleModels/api';
import type { LifeCycleModelTable } from '@/services/lifeCycleModels/data';
import { getOpenDataCatalogArgs } from '@/services/openDataCatalog/types';
import {
  DatasetListWorkbench,
  type DatasetWorkbenchFetchParams,
} from '../shared/DatasetListWorkbench';
import { dispatchDatasetSearch, formatDateCell } from '../shared/datasetFormUtils';
import { LIFECYCLE_MODEL_ALL_VERSIONS_COLUMNS_SQL } from './lifecycleModelGraphUtils';
import { ModelEditorWorkspace } from './ModelEditorWorkspace';
import { ModelViewWorkspace } from './ModelViewWorkspace';

export function LifeCycleModelsPage() {
  const columns = useMemo<ColumnDef<LifeCycleModelTable, unknown>[]>(
    () => [
      {
        accessorKey: 'name',
        header: () => <FormattedMessage id='pages.table.title.name' defaultMessage='Name' />,
        cell: ({ row }) => (
          <div className='max-w-[360px]'>
            <div className='truncate font-medium' title={row.original.name}>
              {row.original.name || '-'}
            </div>
            {row.original.generalComment && (
              <div
                className='text-muted-foreground truncate text-xs'
                title={row.original.generalComment}
              >
                {row.original.generalComment}
              </div>
            )}
          </div>
        ),
      },
      {
        accessorKey: 'classification',
        header: () => (
          <FormattedMessage id='pages.table.title.classification' defaultMessage='Classification' />
        ),
        cell: ({ row }) => (
          <span className='text-muted-foreground block max-w-[240px] truncate text-xs'>
            {row.original.classification || '-'}
          </span>
        ),
      },
      {
        accessorKey: 'version',
        header: () => <FormattedMessage id='pages.table.title.version' defaultMessage='Version' />,
        cell: ({ row }) => <span className='font-mono text-xs'>{row.original.version}</span>,
      },
      {
        accessorKey: 'modifiedAt',
        header: () => (
          <FormattedMessage id='pages.table.title.updatedAt' defaultMessage='Updated at' />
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
    const params = {
      current: q.page,
      pageSize: q.pageSize,
      classification: q.classification,
    };
    const openDataArgs = getOpenDataCatalogArgs(q.dataSource);
    const tidArg: string | [] = q.tid || [];
    return dispatchDatasetSearch(q.searchMode, q.keyword, {
      all: () =>
        getLifeCycleModelTableAll(
          params,
          q.sort,
          q.lang,
          q.dataSource,
          q.tid,
          q.stateCode,
          ...openDataArgs,
        ),
      pgroonga: (kw) =>
        getLifeCycleModelTablePgroongaSearch(
          params,
          q.lang,
          q.dataSource,
          kw,
          {},
          q.stateCode,
          undefined,
          tidArg,
          ...openDataArgs,
        ),
      hybrid: (kw) =>
        lifeCycleModel_hybrid_search(
          params,
          q.lang,
          q.dataSource,
          kw,
          {},
          q.stateCode,
          ...openDataArgs,
          tidArg,
        ),
      uuidMention: (uuid) =>
        getLifeCycleModelTableUuidMentionSearch(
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

  const handleDelete = useCallback(async (id: string, version: string) => {
    const res = await deleteLifeCycleModel(id, version);
    return res.ok ? { error: null } : { error: { message: res.message } };
  }, []);

  return (
    <DatasetListWorkbench<LifeCycleModelTable>
      tableName='lifecyclemodels'
      rootRefType='lifeCycleModel data set'
      classificationCategory='LifeCycleModel'
      allVersionsColumnsSql={LIFECYCLE_MODEL_ALL_VERSIONS_COLUMNS_SQL}
      domainTitle={<FormattedMessage id='menu.tgdata.models' defaultMessage='Models' />}
      columns={columns}
      sortableColumns={['name', 'modifiedAt', 'version']}
      fetchRows={fetchRows}
      loadDetailForContribute={(id, version) => getLifeCycleModelDetail(id, version)}
      deleteDataset={handleDelete}
      renderFormSheet={({ state, onClose, onSaved }) => (
        <ModelEditorWorkspace state={state} onClose={onClose} onSaved={onSaved} />
      )}
      renderViewSheet={({ target, onClose }) => (
        <ModelViewWorkspace
          id={target?.id ?? null}
          version={target?.version ?? null}
          onClose={onClose}
        />
      )}
    />
  );
}

export default LifeCycleModelsPage;
