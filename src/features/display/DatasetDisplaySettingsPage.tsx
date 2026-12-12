import { Eye, EyeOff } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import { toast } from 'sonner';

import { useAuthSession } from '@/app/providers/AuthSessionProvider';
import { DataTable } from '@/components/shared/DataTable';
import { normalizeDataListColumns } from '@/components/shared/dataListColumns';
import { formatMetadataValue, TruncatedCell } from '@/components/shared/TruncatedCell';
import { Alert, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  DatasetClassificationPicker,
  DatasetKindFilter,
  formatDatasetKindLabel,
} from '@/features/display/DatasetDisplayControls';
import { AccessDeniedPage } from '@/features/system/AccessDeniedPage';
import {
  datasetDisplayKey,
  listDatasetDisplay,
  setDatasetDisplay,
  type DatasetDisplayRow,
  type DatasetKindFilter as Kind,
  type VisibilityFilter,
} from '@/services/datasetDisplay/api';
import type { DatasetClassificationFilterValue } from '@/services/general/datasetClassification';
import { getLang } from '@/services/general/util';

export function DatasetDisplaySettingsPage() {
  const intl = useIntl();
  const lang = getLang(intl.locale);
  const { access } = useAuthSession();
  const canConfigure = access.canDataProductManager;
  const requestEpoch = useRef(0);

  const [datasetKind, setDatasetKind] = useState<Kind>('all');
  const [classification, setClassification] = useState<DatasetClassificationFilterValue[]>([]);
  const [visibility, setVisibility] = useState<VisibilityFilter>('all');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);

  const [rows, setRows] = useState<DatasetDisplayRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [selectedRows, setSelectedRows] = useState<DatasetDisplayRow[]>([]);
  const [pending, setPending] = useState(false);

  const clearSelection = useCallback(() => {
    setSelectedKeys([]);
    setSelectedRows([]);
  }, []);

  const loadRows = useCallback(async () => {
    const token = ++requestEpoch.current;
    setLoading(true);
    setLoadFailed(false);
    try {
      const result = await listDatasetDisplay(
        {
          current: page,
          pageSize,
          datasetKind,
          classification,
          visibility,
          query,
        },
        lang,
        true,
      );
      if (token !== requestEpoch.current) return;
      if (result.success) {
        setRows(result.data);
        setTotal(result.total);
      } else {
        setRows([]);
        setTotal(0);
        clearSelection();
        setLoadFailed(true);
      }
    } catch {
      if (token !== requestEpoch.current) return;
      setRows([]);
      setTotal(0);
      clearSelection();
      setLoadFailed(true);
    } finally {
      if (token === requestEpoch.current) setLoading(false);
    }
  }, [classification, clearSelection, datasetKind, lang, page, pageSize, query, visibility]);

  useEffect(() => {
    if (canConfigure) void loadRows();
    return () => {
      requestEpoch.current += 1;
    };
  }, [canConfigure, loadRows]);

  useEffect(() => {
    clearSelection();
  }, [canConfigure, clearSelection, lang]);

  if (!canConfigure) {
    return <AccessDeniedPage />;
  }

  const handleApplyVisibility = async (isVisible: boolean) => {
    setPending(true);
    try {
      const result = await setDatasetDisplay(
        selectedRows.map(({ datasetKind: kind, id, version }) => ({
          datasetKind: kind,
          id,
          version,
        })),
        isVisible,
      );
      toast.success(
        intl.formatMessage(
          {
            id: 'pages.datasetDisplay.success',
            defaultMessage: 'Updated {count} items; {unchanged} were already configured.',
          },
          { count: result.changedCount, unchanged: result.unchangedCount },
        ),
      );
      clearSelection();
      void loadRows();
    } catch {
      toast.error(
        intl.formatMessage({
          id: 'pages.datasetDisplay.updateError',
          defaultMessage: 'Failed to update display settings. Please retry.',
        }),
      );
    } finally {
      setPending(false);
    }
  };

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
        id: 'isVisible',
        meta: { widthRem: 9.5 },
        header: () => (
          <FormattedMessage id='pages.datasetDisplay.visibility' defaultMessage='Visibility' />
        ),
        cell: ({ row }) => (
          <Badge variant={row.original.isVisible ? 'default' : 'secondary'}>
            <FormattedMessage
              id={
                row.original.isVisible
                  ? 'pages.datasetDisplay.visible'
                  : 'pages.datasetDisplay.hidden'
              }
              defaultMessage={row.original.isVisible ? 'Displayed' : 'Not displayed'}
            />
          </Badge>
        ),
      },
    ],
    { page, pageSize },
  );

  return (
    <div className='flex h-[calc(100dvh-5.5rem)] min-h-[30rem] flex-col gap-3'>
      <div>
        <h1 className='font-heading text-2xl font-semibold tracking-tight'>
          <FormattedMessage id='pages.datasetDisplay.settings' defaultMessage='Display settings' />
        </h1>
      </div>

      {loadFailed && (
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
        failed={loadFailed}
        pageSizeOptions={[20, 50, 100]}
        selectable='multiple'
        selectedRowKeys={selectedKeys}
        onSelectionChange={(keys, nextRows) => {
          setSelectedKeys(keys);
          setSelectedRows(nextRows);
        }}
        getRowId={(row) => datasetDisplayKey(row)}
        searchPlaceholder={intl.formatMessage({
          id: 'pages.datasetDisplay.search',
          defaultMessage: 'Search by name or UUID',
        })}
        searchValue={query}
        onSearch={(keyword) => {
          clearSelection();
          setPage(1);
          setQuery(keyword);
        }}
        onPageChange={(nextPage, nextSize) => {
          clearSelection();
          setPage(nextPage);
          setPageSize(nextSize);
        }}
        onRefresh={() => void loadRows()}
        toolbarStart={
          <>
            <DatasetKindFilter
              value={datasetKind}
              disabled={pending}
              onChange={(kind) => {
                clearSelection();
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
                disabled={pending}
                onChange={(next) => {
                  clearSelection();
                  setPage(1);
                  setClassification(next);
                }}
              />
            )}
            <Select
              value={visibility}
              disabled={pending}
              onValueChange={(next) => {
                clearSelection();
                setPage(1);
                setVisibility(next as VisibilityFilter);
              }}
            >
              <SelectTrigger
                className='w-36'
                aria-label={intl.formatMessage({
                  id: 'pages.datasetDisplay.visibility',
                  defaultMessage: 'Visibility',
                })}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='all'>
                  <FormattedMessage id='pages.datasetDisplay.allVisibility' defaultMessage='All' />
                </SelectItem>
                <SelectItem value='visible'>
                  <FormattedMessage id='pages.datasetDisplay.visible' defaultMessage='Displayed' />
                </SelectItem>
                <SelectItem value='hidden'>
                  <FormattedMessage
                    id='pages.datasetDisplay.hidden'
                    defaultMessage='Not displayed'
                  />
                </SelectItem>
              </SelectContent>
            </Select>
          </>
        }
        toolbarEnd={
          <>
            <Button
              disabled={selectedRows.length === 0 || pending}
              onClick={() => void handleApplyVisibility(true)}
            >
              <Eye className='size-4' />
              <FormattedMessage
                id='pages.datasetDisplay.showSelected'
                defaultMessage='Show selected ({count})'
                values={{ count: selectedRows.length }}
              />
            </Button>
            <Button
              variant='outline'
              disabled={selectedRows.length === 0 || pending}
              onClick={() => void handleApplyVisibility(false)}
            >
              <EyeOff className='size-4' />
              <FormattedMessage
                id='pages.datasetDisplay.hideSelected'
                defaultMessage='Hide selected ({count})'
                values={{ count: selectedRows.length }}
              />
            </Button>
          </>
        }
      />
    </div>
  );
}
