import { History } from 'lucide-react';
import { useCallback, useState, type ReactNode } from 'react';
import { FormattedMessage } from 'react-intl';

import { TableLoadFailure, TablePagination } from './DataTable';
import { useDatasetPage, type DatasetPage } from './useDatasetPage';
import { getNextDataSetVersionFromRows } from '@/services/general/version';
import { formatMetadataValue, TruncatedCell } from '@/components/shared/TruncatedCell';
import { Badge } from '@/components/ui/badge';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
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
  title?: string;
  defaultDataType?: ReactNode;
  loadVersions: (id: string, page: number, pageSize: number) => Promise<DatasetPage<TItem>>;
  renderActions?: (item: TItem, nextVersion: string) => ReactNode;
}

export function AllVersionsSheet<TItem extends VersionListItem>({
  open,
  onOpenChange,
  datasetId,
  title,
  defaultDataType,
  loadVersions,
  renderActions,
}: AllVersionsSheetProps<TItem>) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  // The first page is sorted newest first. A source on a later page must
  // still propose a version after the newest record, not after that page.
  const [newestHint, setNewestHint] = useState('');
  const fetchPage = useCallback(
    () => loadVersions(datasetId, page, pageSize),
    [loadVersions, datasetId, page, pageSize],
  );
  const { rows, loading, failed, total, reload } = useDatasetPage(
    fetchPage,
    open && Boolean(datasetId),
  );
  const nextVersion = page === 1 ? getNextDataSetVersionFromRows(rows) : newestHint;

  const colCount = renderActions ? 8 : 7;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side='right' className='w-full sm:max-w-5xl'>
        <SheetHeader>
          <SheetTitle className='flex items-center gap-2'>
            <History className='text-primary size-4' />
            <FormattedMessage id='pages.button.allVersion' defaultMessage='All Versions' />
          </SheetTitle>
          <SheetDescription className='truncate font-mono text-xs'>
            {title ? `${title} · ${datasetId}` : datasetId}
          </SheetDescription>
        </SheetHeader>

        <div className='border-border flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border'>
          {failed ? (
            <TableLoadFailure retry={reload} />
          ) : (
            <Table className='min-w-[66rem] table-fixed'>
              <colgroup>
                <col style={{ width: '4.5rem' }} />
                <col />
                <col style={{ width: '8.5rem' }} />
                <col style={{ width: '7rem' }} />
                <col style={{ width: '10.5rem' }} />
                <col style={{ width: '8rem' }} />
                <col style={{ width: '10rem' }} />
                {renderActions && <col style={{ width: '9.5rem' }} />}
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
                  <TableHead>
                    <TruncatedCell as='span' className='block'>
                      <FormattedMessage id='pages.process.location' defaultMessage='Location' />
                    </TruncatedCell>
                  </TableHead>
                  <TableHead>
                    <TruncatedCell as='span' className='block'>
                      <FormattedMessage
                        id='pages.process.referenceYear'
                        defaultMessage='Reference year'
                      />
                    </TruncatedCell>
                  </TableHead>
                  <TableHead>
                    <TruncatedCell as='span' className='block'>
                      <FormattedMessage
                        id='pages.table.filter.all.datasetType'
                        defaultMessage='Type of data set'
                      />
                    </TruncatedCell>
                  </TableHead>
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
              <TableBody>
                {loading ? (
                  Array.from({ length: 3 }).map((_, idx) => (
                    <TableRow key={`ver-sk-${idx}`}>
                      <TableCell colSpan={colCount}>
                        <Skeleton className='h-5 w-full' />
                      </TableCell>
                    </TableRow>
                  ))
                ) : rows.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={colCount}
                      className='text-muted-foreground h-20 text-center text-sm'
                    >
                      <FormattedMessage id='pages.table.empty' defaultMessage='No records found' />
                    </TableCell>
                  </TableRow>
                ) : (
                  rows.map((item, idx) => (
                    <TableRow key={`${item.id}-${item.version}`}>
                      <TableCell className='text-muted-foreground text-center text-sm tabular-nums'>
                        {(page - 1) * pageSize + idx + 1}
                      </TableCell>
                      <TableCell className='max-w-0'>
                        <TruncatedCell
                          text={item.name}
                          fallback='-'
                          className='text-sm font-medium'
                        />
                      </TableCell>
                      <TableCell className='max-w-0'>
                        <TruncatedCell
                          text={formatMetadataValue(item.location)}
                          fallback='—'
                          className='text-foreground/85 text-sm'
                        />
                      </TableCell>
                      <TableCell className='max-w-0'>
                        <TruncatedCell
                          text={formatMetadataValue(item.referenceYear)}
                          fallback='—'
                          className='text-foreground/85 text-sm tabular-nums'
                        />
                      </TableCell>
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
                      <TableCell className='whitespace-nowrap'>
                        <Badge variant='outline' className='font-mono text-[0.8125rem]'>
                          {item.version}
                        </Badge>
                      </TableCell>
                      <TableCell className='max-w-0'>
                        <TruncatedCell
                          text={formatMetadataValue(item.modifiedAt)}
                          fallback='—'
                          className='text-muted-foreground text-[0.8125rem] tabular-nums'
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
        <div className='px-4 pb-4'>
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
