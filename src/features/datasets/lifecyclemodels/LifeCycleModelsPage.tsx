import type { ColumnDef } from '@tanstack/react-table';
import { useCallback, useMemo } from 'react';
import { FormattedMessage } from 'react-intl';
import { useLocation, useNavigate, useParams } from 'react-router';

import { resolveActiveScope } from '@/app/navigation';
import { Badge } from '@/components/ui/badge';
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
  type DatasetFormOpenState,
  type DatasetWorkbenchFetchParams,
} from '../shared/DatasetListWorkbench';
import { dispatchDatasetSearch, formatDateCell } from '../shared/datasetFormUtils';
import { LIFECYCLE_MODEL_ALL_VERSIONS_COLUMNS_SQL } from './lifecycleModelGraphUtils';
import { ModelEditorWorkspace } from './ModelEditorWorkspace';
import { ModelViewWorkspace } from './ModelViewWorkspace';

export function LifeCycleModelsPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const scope = resolveActiveScope(location.pathname);
  const columns = useMemo<ColumnDef<LifeCycleModelTable, unknown>[]>(
    () => [
      {
        accessorKey: 'name',
        header: () => <FormattedMessage id='pages.table.title.name' defaultMessage='Name' />,
        cell: ({ row }) => (
          <div className='max-w-[200px] xl:max-w-[270px] 2xl:max-w-[400px]'>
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
          <span
            className='text-muted-foreground block max-w-[140px] truncate text-xs xl:max-w-[180px] 2xl:max-w-[240px]'
            title={row.original.classification || ''}
          >
            {row.original.classification || '-'}
          </span>
        ),
      },
      {
        accessorKey: 'version',
        header: () => <FormattedMessage id='pages.table.title.version' defaultMessage='Version' />,
        cell: ({ row }) => (
          <Badge variant='outline' className='font-mono text-xs'>
            {row.original.version}
          </Badge>
        ),
      },
      {
        accessorKey: 'modifiedAt',
        header: () => (
          <FormattedMessage id='pages.table.title.updatedAt' defaultMessage='Updated at' />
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
      onOpenView={(target) =>
        navigate(
          `/${scope}/models/${encodeURIComponent(target.id)}/${encodeURIComponent(target.version)}`,
        )
      }
      onOpenForm={(next) => {
        if (next.id && next.version) {
          navigate(
            `/${scope}/models/${encodeURIComponent(next.id)}/${encodeURIComponent(next.version)}/edit`,
            { state: next },
          );
          return;
        }
        navigate(`/${scope}/models/new`, { state: next });
      }}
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

export function ModelViewRoutePage() {
  const { id, version } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const scope = resolveActiveScope(location.pathname);
  return (
    <ModelViewWorkspace
      presentation='page'
      id={id ?? null}
      version={version ?? null}
      onClose={() => navigate(`/${scope}/models`)}
    />
  );
}

export function ModelEditorRoutePage() {
  const { id, version } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const scope = resolveActiveScope(location.pathname);
  const routeState = (location.state as DatasetFormOpenState | null) ?? null;
  const formState = useMemo<DatasetFormOpenState>(
    () => routeState ?? (id && version ? { action: 'edit', id, version } : { action: 'create' }),
    [id, routeState, version],
  );
  const goBack = () => navigate(`/${scope}/models`);
  return (
    <ModelEditorWorkspace presentation='page' state={formState} onClose={goBack} onSaved={goBack} />
  );
}

export default LifeCycleModelsPage;
