import { History, X } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';

import { useLoadingSurface } from './useDelayedLoading';
import { cn } from '@/lib/cn';
import {
  TableLoadFailure,
  TablePagination,
  TablePlaceholderRows,
  rowRevealStyle,
} from './DataTable';
import { useDatasetPage, type DatasetPage } from './useDatasetPage';
import { getNextDataSetVersionFromRows } from '@/services/general/version';
import { formatMetadataValue, TruncatedCell } from '@/components/shared/TruncatedCell';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

export interface VersionListItem {
  id: string;
  version: string;
  name?: string;
  location?: string;
  referenceYear?: string;
  dataType?: string;
  modifiedAt?: string;
  stateCode?: number;
}

export interface AllVersionsSheetProps<TItem extends VersionListItem> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  datasetId: string;
  version?: string;
  title?: string;
  defaultDataType?: ReactNode;
  showLocation?: boolean;
  showReferenceYear?: boolean;
  showDataType?: boolean;
  loadVersions: (id: string, page: number, pageSize: number) => Promise<DatasetPage<TItem>>;
  renderActions?: (item: TItem, nextVersion: string) => ReactNode;
}

export function AllVersionsSheet<TItem extends VersionListItem>({
  open,
  onOpenChange,
  datasetId,
  version = '',
  title,
  defaultDataType,
  showLocation = true,
  showReferenceYear = true,
  showDataType = true,
  loadVersions,
  renderActions,
}: AllVersionsSheetProps<TItem>) {
  const intl = useIntl();
  const closeLabel = intl.formatMessage({ id: 'pages.button.close', defaultMessage: 'Close' });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  // The first page is sorted newest first. A source on a later page must
  // still propose a version after the newest record, not after that page.
  const [newestHint, setNewestHint] = useState('');
  useEffect(() => {
    setPage(1);
    setNewestHint('');
  }, [open, datasetId, version]);

  const fetchPage = useCallback(
    () => loadVersions(datasetId, page, pageSize),
    [loadVersions, datasetId, page, pageSize],
  );
  const { rows, loading, failed, total, reload } = useDatasetPage(
    fetchPage,
    open && Boolean(datasetId),
    `${datasetId}:${version}`,
  );
  const { showSkeleton, reveal } = useLoadingSurface(loading);
  const nextVersion = page === 1 ? getNextDataSetVersionFromRows(rows) : newestHint;

  const columns = [
    'index',
    'name',
    ...(showLocation ? ['location'] : []),
    ...(showReferenceYear ? ['referenceYear'] : []),
    ...(showDataType ? ['dataType'] : []),
    'version',
    'modifiedAt',
    ...(renderActions ? ['actions'] : []),
  ];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side='right'
        showCloseButton={false}
        className='flex w-full max-w-full flex-col gap-0 p-0 sm:max-w-5xl'
      >
        <SheetHeader className='border-border flex shrink-0 flex-row items-center justify-between gap-3 border-b px-6 py-4 pr-4 text-left'>
          <div className='min-w-0 flex-1'>
            <SheetTitle className='flex items-center gap-2'>
              <History className='text-primary size-4' />
              <FormattedMessage id='pages.button.allVersion' defaultMessage='All Versions' />
            </SheetTitle>
            <SheetDescription className='flex min-w-0 items-center gap-1.5 text-xs'>
              {title && <span className='min-w-0 truncate'>{title}</span>}
              {title && <span aria-hidden='true'>·</span>}
              <span className='shrink-0 tabular-nums'>{datasetId}</span>
            </SheetDescription>
          </div>
          <SheetClose asChild>
            <Button
              type='button'
              variant='ghost'
              size='icon-sm'
              className='text-muted-foreground hover:text-foreground shrink-0'
              aria-label={closeLabel}
            >
              <X className='size-4' />
            </Button>
          </SheetClose>
        </SheetHeader>
        <div className='flex min-h-0 flex-1 flex-col overflow-hidden p-5 pb-3'>
          <div className='border-border flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border'>
            {failed ? (
              <TableLoadFailure retry={reload} />
            ) : (
              <Table
                className={
                  showLocation || showReferenceYear || showDataType
                    ? 'min-w-[56rem] table-fixed [&_th]:font-medium'
                    : 'min-w-[42rem] table-fixed [&_th]:font-medium'
                }
              >
                <colgroup>
                  <col style={{ width: '4rem' }} />
                  <col />
                  {showLocation && <col style={{ width: '7.5rem' }} />}
                  {showReferenceYear && <col style={{ width: '7.5rem' }} />}
                  {showDataType && <col style={{ width: '9.5rem' }} />}
                  <col style={{ width: '6.25rem' }} />
                  <col style={{ width: '7.25rem' }} />
                  {renderActions && <col style={{ width: '7.5rem' }} />}
                </colgroup>
                <TableHeader className='bg-card sticky top-0 z-20'>
                  <TableRow>
                    <TableHead className='text-center'>
                      <TruncatedCell as='span' className='block'>
                        <FormattedMessage id='pages.table.title.index' defaultMessage='Index' />
                      </TruncatedCell>
                    </TableHead>
                    <TableHead>
                      <TruncatedCell as='span' className='block'>
                        <FormattedMessage id='pages.table.title.name' defaultMessage='Name' />
                      </TruncatedCell>
                    </TableHead>
                    {showLocation && (
                      <TableHead>
                        <TruncatedCell as='span' className='block'>
                          <FormattedMessage id='pages.process.location' defaultMessage='Location' />
                        </TruncatedCell>
                      </TableHead>
                    )}
                    {showReferenceYear && (
                      <TableHead>
                        <TruncatedCell as='span' className='block'>
                          <FormattedMessage
                            id='pages.process.referenceYear'
                            defaultMessage='Reference year'
                          />
                        </TruncatedCell>
                      </TableHead>
                    )}
                    {showDataType && (
                      <TableHead>
                        <TruncatedCell as='span' className='block'>
                          <FormattedMessage
                            id='pages.table.filter.all.datasetType'
                            defaultMessage='Type of data set'
                          />
                        </TruncatedCell>
                      </TableHead>
                    )}
                    <TableHead>
                      <TruncatedCell as='span' className='block'>
                        <FormattedMessage id='pages.table.title.version' defaultMessage='Version' />
                      </TruncatedCell>
                    </TableHead>
                    <TableHead>
                      <TruncatedCell as='span' className='block'>
                        <FormattedMessage
                          id='pages.table.title.modifiedAt'
                          defaultMessage='Updated at'
                        />
                      </TruncatedCell>
                    </TableHead>
                    {renderActions && (
                      <TableHead className='text-right'>
                        <FormattedMessage id='pages.table.title.option' defaultMessage='Actions' />
                      </TableHead>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody aria-busy={loading || undefined}>
                  {loading && (showSkeleton || !rows.length) ? (
                    <TablePlaceholderRows
                      columns={columns.map((id) => ({ id }))}
                      count={Math.min(rows.length || 10, 12)}
                      actionHeight='h-7'
                      showSkeleton={showSkeleton}
                    />
                  ) : rows.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={columns.length}
                        className='text-muted-foreground h-20 text-center text-sm'
                      >
                        <FormattedMessage
                          id='pages.table.empty'
                          defaultMessage='No records found'
                        />
                      </TableCell>
                    </TableRow>
                  ) : (
                    rows.map((item, idx) => (
                      <TableRow
                        key={`${item.id}-${item.version}`}
                        className={cn(
                          loading &&
                            'pointer-events-none opacity-60 transition-opacity duration-150',
                          reveal && 'surface-reveal',
                        )}
                        style={reveal ? rowRevealStyle(idx) : undefined}
                      >
                        <TableCell className='text-foreground/70 text-center text-sm tabular-nums'>
                          {(page - 1) * pageSize + idx + 1}
                        </TableCell>
                        <TableCell className='max-w-0'>
                          <TruncatedCell
                            text={item.name}
                            fallback='-'
                            className='text-sm font-normal'
                          />
                        </TableCell>
                        {showLocation && (
                          <TableCell className='max-w-0'>
                            <TruncatedCell
                              text={formatMetadataValue(item.location)}
                              fallback='—'
                              className='text-foreground/85 text-sm'
                            />
                          </TableCell>
                        )}
                        {showReferenceYear && (
                          <TableCell className='max-w-0'>
                            <TruncatedCell
                              text={formatMetadataValue(item.referenceYear)}
                              fallback='—'
                              className='text-foreground/85 text-sm tabular-nums'
                            />
                          </TableCell>
                        )}
                        {showDataType && (
                          <TableCell className='max-w-0'>
                            {item.dataType ? (
                              <TruncatedCell
                                text={item.dataType}
                                fallback='—'
                                className='text-foreground/85 text-sm'
                              />
                            ) : (
                              <TruncatedCell fallback='—' className='text-foreground/85 text-sm'>
                                {defaultDataType ?? '—'}
                              </TruncatedCell>
                            )}
                          </TableCell>
                        )}
                        <TableCell className='whitespace-nowrap'>
                          <TruncatedCell
                            as='span'
                            text={item.version}
                            className='text-foreground/85 text-sm tabular-nums'
                          />
                        </TableCell>
                        <TableCell className='max-w-0'>
                          <TruncatedCell
                            text={formatMetadataValue(item.modifiedAt)}
                            fallback='—'
                            className='text-foreground/70 text-sm tabular-nums'
                          />
                        </TableCell>
                        {renderActions && (
                          <TableCell className='text-right whitespace-nowrap'>
                            {renderActions(item, nextVersion)}
                          </TableCell>
                        )}
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            )}
          </div>
        </div>
        <div className='border-border bg-background shrink-0 border-t px-6 py-3'>
          <TablePagination
            total={total}
            page={page}
            pageSize={pageSize}
            pageSizeOptions={[20, 50, 100]}
            onPageChange={(current, size) => {
              setNewestHint(nextVersion);
              setPage(current);
              setPageSize(size);
            }}
          />
        </div>
      </SheetContent>
    </Sheet>
  );
}
