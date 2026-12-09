import type { ColumnDef } from '@tanstack/react-table';
import { BarChart3, Calculator } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import { useLocation, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';

import { resolveActiveScope } from '@/app/navigation';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  DatasetListWorkbench,
  type DatasetFormOpenState,
  type DatasetWorkbenchFetchParams,
} from '@/features/datasets/shared/DatasetListWorkbench';
import {
  dispatchDatasetSearch,
  formatCellText,
  formatDateCell,
} from '@/features/datasets/shared/datasetFormUtils';
import { getDefaultLcaDataScopeForPath } from '@/pages/Processes/Components/lcaAnalysisShared';
import { getDataSource } from '@/services/general/util';
import { DEFAULT_LCA_SCOPE } from '@/services/lca/scope';
import { submitLcaTask } from '@/services/lca/taskCenter';
import { getOpenDataCatalogArgs } from '@/services/openDataCatalog/types';
import {
  deleteProcess,
  getProcessDetail,
  getProcessTableAll,
  getProcessTablePgroongaSearch,
  getProcessTableUuidMentionSearch,
  process_hybrid_search,
} from '@/services/processes/api';
import type { ProcessTable } from '@/services/processes/data';
import { ProcessFormSheet } from './ProcessFormSheet';
import { ProcessViewSheet } from './ProcessViewSheet';
import {
  PROCESS_ALL_VERSIONS_COLUMNS_SQL,
  PROCESS_TYPE_OF_DATASET_OPTIONS,
} from './processOptions';

export function ProcessesPage() {
  const intl = useIntl();
  const location = useLocation();
  const navigate = useNavigate();
  const dataSource = getDataSource(location.pathname);
  const dataScope = getDefaultLcaDataScopeForPath(location.pathname);

  const [typeOfDataSet, setTypeOfDataSet] = useState('all');
  const [solveDialogOpen, setSolveDialogOpen] = useState(false);

  const typeLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const opt of PROCESS_TYPE_OF_DATASET_OPTIONS) {
      map.set(opt.value, intl.formatMessage({ id: opt.id, defaultMessage: opt.defaultMessage }));
    }
    return map;
  }, [intl]);

  const columns = useMemo<ColumnDef<ProcessTable, unknown>[]>(
    () => [
      {
        accessorKey: 'name',
        header: () => <FormattedMessage id='pages.table.title.name' defaultMessage='Name' />,
        cell: ({ row }) => (
          <div className='min-w-[130px] max-w-[165px] xl:max-w-[200px] 2xl:max-w-[400px]'>
            <div className='line-clamp-2 leading-snug font-medium' title={row.original.name || ''}>
              {row.original.name || '-'}
            </div>
            {row.original.modelId && (
              <Badge variant='outline' className='mt-0.5 text-[10px]'>
                <FormattedMessage id='pages.button.model' defaultMessage='Model' />
              </Badge>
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
            className='text-muted-foreground line-clamp-2 min-w-[84px] max-w-[115px] text-xs leading-snug xl:max-w-[135px] 2xl:max-w-[220px]'
            title={row.original.classification || ''}
          >
            {row.original.classification || '-'}
          </span>
        ),
      },
      {
        accessorKey: 'typeOfDataSet',
        header: () => (
          <FormattedMessage
            id='pages.process.view.modellingAndValidation.typeOfDataSet'
            defaultMessage='Dataset type'
          />
        ),
        cell: ({ row }) => {
          const text =
            typeLabelMap.get(row.original.typeOfDataSet) ?? (row.original.typeOfDataSet || '-');
          return (
            <span
              className='line-clamp-2 max-w-[100px] text-xs leading-snug xl:max-w-[125px] 2xl:max-w-[160px]'
              title={text}
            >
              {text}
            </span>
          );
        },
      },
      {
        accessorKey: 'referenceYear',
        header: () => (
          <FormattedMessage
            id='pages.process.view.processInformation.referenceYear'
            defaultMessage='Reference year'
          />
        ),
        cell: ({ row }) => (
          <span className='text-xs whitespace-nowrap tabular-nums'>
            {formatCellText(row.original.referenceYear)}
          </span>
        ),
      },
      {
        accessorKey: 'location',
        header: () => (
          <FormattedMessage
            id='pages.process.view.processInformation.location'
            defaultMessage='Location'
          />
        ),
        cell: ({ row }) => {
          const text = formatCellText(row.original.location);
          return (
            <span className='block max-w-[72px] truncate text-xs xl:max-w-[96px]' title={text}>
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
    [typeLabelMap],
  );

  const fetchRows = useCallback(
    (q: DatasetWorkbenchFetchParams) => {
      const params = {
        current: q.page,
        pageSize: q.pageSize,
        classification: q.classification,
      };
      const openDataArgs = getOpenDataCatalogArgs(q.dataSource);
      const tidArg: string | [] = q.tid || [];
      return dispatchDatasetSearch(q.searchMode, q.keyword, {
        all: () =>
          getProcessTableAll(
            params,
            q.sort,
            q.lang,
            q.dataSource,
            tidArg,
            q.stateCode,
            typeOfDataSet,
            ...openDataArgs,
          ),
        pgroonga: (kw) =>
          getProcessTablePgroongaSearch(
            params,
            q.lang,
            q.dataSource,
            kw,
            {},
            q.stateCode,
            typeOfDataSet,
            undefined,
            tidArg,
            false,
            ...openDataArgs,
          ),
        hybrid: (kw) =>
          process_hybrid_search(
            params,
            q.lang,
            q.dataSource,
            kw,
            {},
            q.stateCode,
            typeOfDataSet,
            tidArg,
            ...openDataArgs,
          ),
        uuidMention: (uuid) =>
          getProcessTableUuidMentionSearch(
            params,
            q.lang,
            q.dataSource,
            uuid,
            q.stateCode,
            typeOfDataSet,
            tidArg,
            ...openDataArgs,
          ),
      });
    },
    [typeOfDataSet],
  );

  const handleSubmitAllUnitSolve = () => {
    try {
      const task = submitLcaTask({
        scope: DEFAULT_LCA_SCOPE,
        demand_mode: 'all_unit',
        solve: { return_x: false, return_g: false, return_h: true },
        print_level: 0,
      });
      toast.success(
        intl.formatMessage(
          {
            id: 'pages.process.lca.message.taskSubmitted',
            defaultMessage:
              'Task submitted ({taskId}). Track progress in the task center at the top right.',
          },
          { taskId: task.id },
        ),
      );
      setSolveDialogOpen(false);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      toast.error(
        intl.formatMessage(
          {
            id: 'pages.process.lca.message.requestFailed',
            defaultMessage: 'Failed to submit the calculation request: {message}',
          },
          { message },
        ),
      );
    }
  };

  const extraFilter = (
    <Select value={typeOfDataSet} onValueChange={setTypeOfDataSet}>
      <SelectTrigger
        className='h-9 w-auto min-w-[8.5rem] max-w-[10.5rem] shrink-0 2xl:max-w-[16rem]'
        aria-label={intl.formatMessage({
          id: 'pages.process.view.modellingAndValidation.typeOfDataSet',
          defaultMessage: 'Dataset type',
        })}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value='all'>
          <FormattedMessage
            id='pages.table.filter.all.processType'
            defaultMessage='All dataset types'
          />
        </SelectItem>
        {PROCESS_TYPE_OF_DATASET_OPTIONS.map((opt) => (
          <SelectItem key={opt.value} value={opt.value}>
            <FormattedMessage id={opt.id} defaultMessage={opt.defaultMessage} />
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  const headerActions =
    dataSource === 'my' ? (
      <>
        <Button type='button' variant='outline' onClick={() => setSolveDialogOpen(true)}>
          <Calculator className='size-4' />
          <FormattedMessage id='pages.process.lca.toolbar.tooltip' defaultMessage='Run LCA' />
        </Button>
        <Button
          type='button'
          variant='outline'
          onClick={() => navigate('/mydata/processes/analysis')}
        >
          <BarChart3 className='size-4' />
          <FormattedMessage id='pages.process.lca.page.title' defaultMessage='LCA Analysis' />
        </Button>
      </>
    ) : undefined;

  const scope = resolveActiveScope(location.pathname);

  return (
    <>
      <DatasetListWorkbench<ProcessTable>
        tableName='processes'
        rootRefType='process data set'
        classificationCategory='Process'
        allVersionsColumnsSql={PROCESS_ALL_VERSIONS_COLUMNS_SQL}
        domainTitle={<FormattedMessage id='menu.tgdata.processes' defaultMessage='Processes' />}
        columns={columns}
        sortableColumns={['version', 'modifiedAt']}
        fetchRows={fetchRows}
        loadDetailForContribute={getProcessDetail}
        deleteDataset={deleteProcess}
        extraFilter={extraFilter}
        extraFilterKey={typeOfDataSet}
        headerActions={headerActions}
        onOpenForm={(next) => {
          if (next.id && next.version) {
            navigate(
              `/${scope}/processes/${encodeURIComponent(next.id)}/${encodeURIComponent(next.version)}/edit`,
              { state: next },
            );
            return;
          }
          navigate(`/${scope}/processes/new`, { state: next });
        }}
        renderFormSheet={({ state, onClose, onSaved }) => (
          <ProcessFormSheet state={state} onClose={onClose} onSaved={onSaved} />
        )}
        renderViewSheet={({ target, onClose }) => (
          <ProcessViewSheet
            id={target?.id ?? null}
            version={target?.version ?? null}
            dataScope={dataScope}
            onOpenFullPage={
              target
                ? () => {
                    onClose();
                    navigate(
                      `/${scope}/processes/${encodeURIComponent(target.id)}/${encodeURIComponent(target.version)}`,
                    );
                  }
                : undefined
            }
            onEdit={
              dataSource === 'my' && target
                ? () => {
                    onClose();
                    navigate(
                      `/${scope}/processes/${encodeURIComponent(target.id)}/${encodeURIComponent(target.version)}/edit`,
                      { state: { action: 'edit', id: target.id, version: target.version } },
                    );
                  }
                : undefined
            }
            onClose={onClose}
          />
        )}
      />

      <Dialog
        open={solveDialogOpen}
        onOpenChange={(next) => {
          if (!next) setSolveDialogOpen(false);
        }}
      >
        <DialogContent className='max-w-md'>
          <DialogHeader>
            <DialogTitle>
              <FormattedMessage
                id='pages.process.lca.modal.title'
                defaultMessage='Run LCA Calculation'
              />
            </DialogTitle>
            <DialogDescription className='text-xs'>
              <FormattedMessage
                id='pages.process.lca.modeHint.all_unit.detail'
                defaultMessage='Calculate all processes in the current snapshot with a fixed demand of 1 reference flow.'
              />
            </DialogDescription>
          </DialogHeader>
          <div className='rounded-md border p-3 text-xs'>
            <div className='font-medium'>
              <FormattedMessage
                id='pages.process.lca.mode.allUnit'
                defaultMessage='All Processes (Reference Flow = 1)'
              />
            </div>
            <p className='text-muted-foreground mt-1'>
              <FormattedMessage
                id='pages.process.lca.taskCenter.hint'
                defaultMessage='Progress is shown in the task center at the top right.'
              />
            </p>
          </div>
          <DialogFooter>
            <Button type='button' variant='outline' onClick={() => setSolveDialogOpen(false)}>
              <FormattedMessage id='pages.process.lca.modal.cancel' defaultMessage='Close' />
            </Button>
            <Button type='button' onClick={handleSubmitAllUnitSolve}>
              <FormattedMessage id='pages.process.lca.modal.ok' defaultMessage='Run Calculation' />
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function ProcessViewRoutePage() {
  const { id, version } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const scope = resolveActiveScope(location.pathname);
  const dataScope = getDefaultLcaDataScopeForPath(location.pathname);
  const dataSource = getDataSource(location.pathname);
  return (
    <ProcessViewSheet
      presentation='page'
      id={id ?? null}
      version={version ?? null}
      dataScope={dataScope}
      onEdit={
        dataSource === 'my' && id && version
          ? () =>
              navigate(
                `/${scope}/processes/${encodeURIComponent(id)}/${encodeURIComponent(version)}/edit`,
                { state: { action: 'edit', id, version } },
              )
          : undefined
      }
      onClose={() => navigate(`/${scope}/processes`)}
    />
  );
}

export function ProcessEditorRoutePage() {
  const { id, version } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const scope = resolveActiveScope(location.pathname);
  const routeState = (location.state as DatasetFormOpenState | null) ?? null;
  const formState = useMemo<DatasetFormOpenState>(
    () => routeState ?? (id && version ? { action: 'edit', id, version } : { action: 'create' }),
    [id, routeState, version],
  );
  const goBack = () => navigate(`/${scope}/processes`);
  return (
    <ProcessFormSheet presentation='page' state={formState} onClose={goBack} onSaved={goBack} />
  );
}

export default ProcessesPage;
