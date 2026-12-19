import { Loader2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';

import { DataTable } from '@/components/shared/DataTable';
import { normalizeDataListColumns } from '@/components/shared/dataListColumns';
import { formatMetadataValue, TruncatedCell } from '@/components/shared/TruncatedCell';
import { Alert, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  DatasetClassificationPicker,
  DatasetKindFilter,
  formatDatasetKindLabel,
} from '@/features/display/DatasetDisplayControls';
import type { PublishedLciaExactValue } from '@/services/dataProducts';
import {
  getPublishedClimateResults,
  publishedProcessKey,
} from '@/services/dataProducts/publishedClimate';
import {
  datasetDisplayKey,
  listDatasetDisplay,
  type DatasetDisplayRow,
  type DatasetKindFilter as Kind,
} from '@/services/datasetDisplay/api';
import type { DatasetClassificationFilterValue } from '@/services/general/datasetClassification';
import { getLang } from '@/services/general/util';

export function DisplayedDatasetsPage() {
  const intl = useIntl();
  const lang = getLang(intl.locale);
  const requestEpoch = useRef(0);

  const [datasetKind, setDatasetKind] = useState<Kind>('all');
  const [classification, setClassification] = useState<DatasetClassificationFilterValue[]>([]);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);

  const [rows, setRows] = useState<DatasetDisplayRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [listFailed, setListFailed] = useState(false);
  const [climateState, setClimateState] = useState<{
    status: 'idle' | 'loading' | 'ready' | 'error';
    values: Map<string, PublishedLciaExactValue>;
  }>({ status: 'idle', values: new Map() });

  const loadRows = useCallback(async () => {
    const token = ++requestEpoch.current;
    setLoading(true);
    setListFailed(false);
    setClimateState({ status: 'loading', values: new Map() });
    let result;
    try {
      result = await listDatasetDisplay(
        { current: page, pageSize, datasetKind, query, classification },
        lang,
        false,
      );
    } catch {
      if (requestEpoch.current === token) {
        setLoading(false);
        setListFailed(true);
        setRows([]);
        setTotal(0);
        setClimateState({ status: 'idle', values: new Map() });
      }
      return;
    }
    if (requestEpoch.current !== token) return;
    setLoading(false);
    setListFailed(!result.success);
    setRows(result.success ? result.data : []);
    setTotal(result.success ? result.total : 0);

    const processes = result.success
      ? result.data
          .filter((row) => row.datasetKind === 'process')
          .map(({ id, version }) => ({ id, version }))
      : [];
    if (processes.length === 0) {
      setClimateState({ status: 'idle', values: new Map() });
      return;
    }
    try {
      const values = await getPublishedClimateResults(processes);
      if (requestEpoch.current === token) {
        setClimateState({ status: 'ready', values });
      }
    } catch {
      if (requestEpoch.current === token) {
        setClimateState({ status: 'error', values: new Map() });
      }
    }
  }, [classification, datasetKind, lang, page, pageSize, query]);

  useEffect(() => {
    void loadRows();
    return () => {
      requestEpoch.current += 1;
    };
  }, [loadRows]);

  const columns = normalizeDataListColumns<DatasetDisplayRow>(
    [
      {
        id: 'name',
        cell: ({ row }) => (
          <TruncatedCell text={row.original.name} lines={1} as='span' className='font-medium' />
        ),
      },
      {
        id: 'location',
        cell: ({ row }) => (
          <TruncatedCell
            text={formatMetadataValue(row.original.location)}
            fallback='—'
            as='span'
            className='text-foreground/85 text-sm'
          />
        ),
      },
      {
        id: 'referenceYear',
        cell: ({ row }) => (
          <TruncatedCell
            text={formatMetadataValue(row.original.referenceYear)}
            fallback='—'
            as='span'
            className='text-foreground/85 text-sm tabular-nums'
          />
        ),
      },
      {
        id: 'datasetKind',
        cell: ({ row }) => (
          <TruncatedCell
            text={formatDatasetKindLabel(
              intl,
              row.original.datasetKind,
              row.original.typeOfDataSet,
            )}
            fallback='—'
            as='span'
            className='text-foreground/85 text-sm'
          />
        ),
      },
      {
        id: 'version',
        header: () => <FormattedMessage id='pages.table.title.version' defaultMessage='Version' />,
        cell: ({ row }) => (
          <span className='font-mono text-[0.8125rem]'>{row.original.version}</span>
        ),
      },
      {
        id: 'calculationResult',
        meta: { widthRem: 12 },
        header: () => (
          <FormattedMessage
            id='pages.process.published.table.calculationResult'
            defaultMessage='Calculation result ({unit})'
            values={{ unit: 'kg CO2 Equivalents' }}
          />
        ),
        cell: ({ row }) => {
          const record = row.original;
          if (record.datasetKind !== 'process')
            return (
              <span className='text-xs text-muted-foreground'>
                <FormattedMessage id='pages.process.published.na' defaultMessage='Not applicable' />
              </span>
            );
          if (climateState.status === 'loading') {
            return <Loader2 className='text-muted-foreground size-4 animate-spin' />;
          }
          if (climateState.status === 'error') {
            return (
              <span className='text-destructive text-xs'>
                <FormattedMessage
                  id='pages.process.published.climate.error'
                  defaultMessage='Failed to load'
                />
              </span>
            );
          }
          const entry = climateState.values.get(publishedProcessKey(record));
          if (!entry || entry.status === 'missing') {
            return (
              <span
                className='text-muted-foreground'
                title={intl.formatMessage({
                  id: 'pages.process.published.climate.missing',
                  defaultMessage: 'No result for this version in the current publication',
                })}
              >
                <FormattedMessage
                  id='pages.process.published.unavailable'
                  defaultMessage='Not published'
                />
              </span>
            );
          }
          return <span className='font-mono text-xs tabular-nums'>{String(entry.value)}</span>;
        },
      },
    ],
    { page, pageSize },
  );

  return (
    <div className='flex h-[calc(100dvh-5.5rem)] min-h-[30rem] flex-col gap-3'>
      <div>
        <h1 className='font-heading text-2xl font-semibold tracking-tight'>
          <FormattedMessage id='pages.datasetDisplay.title' defaultMessage='Displayed datasets' />
        </h1>
      </div>

      {climateState.status === 'error' && (
        <Alert variant='warning'>
          <AlertTitle className='flex flex-wrap items-center justify-between gap-2'>
            <FormattedMessage
              id='pages.publishedResults.error'
              defaultMessage='Published results could not be loaded. Please retry.'
            />
            <Button variant='outline' size='sm' onClick={() => void loadRows()}>
              <FormattedMessage id='pages.publishedResults.retry' defaultMessage='Retry' />
            </Button>
          </AlertTitle>
        </Alert>
      )}
      {listFailed && (
        <Alert variant='destructive'>
          <AlertTitle>
            <FormattedMessage
              id='pages.datasetDisplay.loadError'
              defaultMessage='Failed to load datasets. Please refresh.'
            />
          </AlertTitle>
        </Alert>
      )}

      <DataTable
        className='min-h-0 flex-1 [&>[data-slot=table-frame]]:flex-1'
        columns={columns}
        tableLayout='fixed'
        data={rows}
        total={total}
        page={page}
        pageSize={pageSize}
        loading={loading}
        failed={listFailed}
        pageSizeOptions={[20, 50, 100]}
        getRowId={(row) => datasetDisplayKey(row)}
        searchPlaceholder={intl.formatMessage({
          id: 'pages.datasetDisplay.search',
          defaultMessage: 'Search by name or UUID',
        })}
        searchValue={query}
        onSearch={(keyword) => {
          setPage(1);
          setQuery(keyword);
        }}
        onPageChange={(nextPage, nextSize) => {
          setPage(nextPage);
          setPageSize(nextSize);
        }}
        onRefresh={() => void loadRows()}
        toolbarStart={
          <>
            <DatasetKindFilter
              value={datasetKind}
              onChange={(kind) => {
                setClassification([]);
                setPage(1);
                setDatasetKind(kind);
              }}
            />
            {datasetKind !== 'all' && (
              <DatasetClassificationPicker
                datasetKind={datasetKind}
                lang={lang}
                value={classification}
                onChange={(next) => {
                  setPage(1);
                  setClassification(next);
                }}
              />
            )}
          </>
        }
      />
    </div>
  );
}
