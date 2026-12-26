import { flexRender, getCoreRowModel, useReactTable, type ColumnDef } from '@tanstack/react-table';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { FormattedMessage, useIntl } from 'react-intl';

import { useLoadingSurface } from './useDelayedLoading';
import { TruncatedCell } from '@/components/shared/TruncatedCell';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { ActionTooltip } from '@/components/ui/tooltip';
import { cn } from '@/lib/cn';
import type { SortOrder } from '@/services/general/tableSort';

export type DataTableSortState = Record<string, SortOrder>;

export interface DataTableColumnMeta {
  headerClassName?: string;
  cellClassName?: string;
  widthRem?: number;
  minWidthRem?: number;
  maxWidthRem?: number;
  growWeight?: number;
}

export interface DataTableProps<TData> {
  columns: ColumnDef<TData, unknown>[];
  data: TData[];
  total: number;
  page: number;
  pageSize: number;
  loading?: boolean;
  skeletonDelayMs?: number;
  failed?: boolean;
  sort?: DataTableSortState;
  sortableColumns?: readonly string[];
  onSortChange?: (nextSort: DataTableSortState) => void;
  onPageChange: (page: number, pageSize: number) => void;
  searchPlaceholder?: string;
  searchValue?: string;
  searchAddonStart?: ReactNode;
  onSearch?: (keyword: string) => void;
  onRefresh?: () => void;
  onRowClick?: (row: TData) => void;
  toolbarLeading?: ReactNode;
  toolbarStart?: ReactNode;
  toolbarEnd?: ReactNode;
  toolbarActions?: ReactNode;
  selectable?: 'single' | 'multiple';
  selectedRowKeys?: string[];
  onSelectionChange?: (keys: string[], rows: TData[]) => void;
  describeRow?: (row: TData) => string;
  getRowId?: (row: TData, index: number) => string;
  emptyText?: string;
  pageSizeOptions?: readonly number[];
  className?: string;
  tableClassName?: string;
  tableLayout?: 'auto' | 'fixed';
}

const DEFAULT_PAGE_SIZES = [10, 20, 50, 100] as const;

export function nextSortOrder(current: SortOrder | undefined): SortOrder {
  if (current === 'ascend') return 'descend';
  if (current === 'descend') return null;
  return 'ascend';
}

export function TablePagination({
  total,
  page,
  pageSize,
  pageSizeOptions = DEFAULT_PAGE_SIZES,
  onPageChange,
}: Pick<
  DataTableProps<unknown>,
  'total' | 'page' | 'pageSize' | 'pageSizeOptions' | 'onPageChange'
>) {
  const intl = useIntl();
  const totalPages = Math.max(1, Math.ceil(total / Math.max(1, pageSize)));
  return (
    <div
      data-slot='table-pagination'
      className='flex shrink-0 flex-wrap items-center justify-between gap-2 text-sm'
    >
      <span className='text-muted-foreground tabular-nums'>
        {`${total} · ${page} / ${totalPages}`}
      </span>
      <div className='flex items-center gap-2'>
        <Select value={String(pageSize)} onValueChange={(next) => onPageChange(1, Number(next))}>
          <SelectTrigger
            className='h-8 w-auto min-w-[6.75rem]'
            aria-label={intl.formatMessage({
              id: 'pages.table.pagination.pageSize',
              defaultMessage: 'Results per page',
            })}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {pageSizeOptions.map((size) => (
              <SelectItem key={size} value={String(size)}>
                {intl.formatMessage(
                  {
                    id: 'pages.table.pagination.perPage',
                    defaultMessage: '{size} / page',
                  },
                  { size },
                )}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <ActionTooltip
          label={intl.formatMessage({
            id: 'pages.table.pagination.previous',
            defaultMessage: 'Previous page',
          })}
        >
          <Button
            variant='outline'
            size='icon-sm'
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1, pageSize)}
            aria-label={intl.formatMessage({
              id: 'pages.table.pagination.previous',
              defaultMessage: 'Previous page',
            })}
          >
            <ChevronLeft className='size-4' />
          </Button>
        </ActionTooltip>
        <ActionTooltip
          label={intl.formatMessage({
            id: 'pages.table.pagination.next',
            defaultMessage: 'Next page',
          })}
        >
          <Button
            variant='outline'
            size='icon-sm'
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1, pageSize)}
            aria-label={intl.formatMessage({
              id: 'pages.table.pagination.next',
              defaultMessage: 'Next page',
            })}
          >
            <ChevronRight className='size-4' />
          </Button>
        </ActionTooltip>
      </div>
    </div>
  );
}

export function TableLoadFailure({ retry }: { retry: () => void }) {
  return (
    <div
      role='alert'
      className='flex flex-wrap justify-center items-center gap-3 py-8 text-sm text-destructive'
    >
      <FormattedMessage
        id='pages.table.loadFailed'
        defaultMessage='Could not load results. Try again.'
      />
      <Button type='button' variant='outline' size='sm' onClick={retry}>
        <RefreshCw className='size-4' />
        <FormattedMessage id='pages.datasetDetail.retry' defaultMessage='Retry' />
      </Button>
    </div>
  );
}

const skeletonWidths: Record<string, string> = {
  index: 'mx-auto w-7',
  version: 'w-16',
  modifiedAt: 'w-20',
  referenceYear: 'w-12',
  selection: 'w-4',
};

function SkeletonCell({ id, row }: { id: string; row: number }) {
  if (id === 'option' || id === 'actions') {
    return (
      <div className='flex items-center justify-end gap-2'>
        <Skeleton className='size-5' />
        <Skeleton className='size-5' />
      </div>
    );
  }
  const width = skeletonWidths[id] ?? ['w-4/5', 'w-3/5', 'w-11/12', 'w-2/3'][row % 4];
  return <Skeleton className={cn('h-4 max-w-full', width)} />;
}

export function TablePlaceholderRows({
  columns,
  count,
  showSkeleton,
  actionHeight = 'h-8',
}: {
  columns: { id: string; className?: string }[];
  count: number;
  showSkeleton: boolean;
  actionHeight?: string;
}) {
  return Array.from({ length: count }, (_, row) => (
    <TableRow
      key={row}
      aria-hidden='true'
      data-placeholder-row='true'
      className={cn(!showSkeleton && 'invisible')}
    >
      {columns.map(({ id, className }) => (
        <TableCell key={id} className={className}>
          <div
            className={cn(
              'flex flex-col justify-center',
              id === 'option' || id === 'actions' ? actionHeight : 'h-5',
            )}
          >
            {showSkeleton ? <SkeletonCell id={id} row={row} /> : <div className='invisible h-4' />}
          </div>
        </TableCell>
      ))}
    </TableRow>
  ));
}

export function rowRevealStyle(index: number) {
  return { '--reveal-delay': `${Math.min(index, 7) * 20}ms` } as CSSProperties;
}

export function DataTable<TData>({
  columns,
  data,
  total,
  page,
  pageSize,
  loading = false,
  skeletonDelayMs,
  failed = false,
  sort = {},
  sortableColumns = [],
  onSortChange,
  onPageChange,
  searchPlaceholder,
  searchValue,
  searchAddonStart,
  onSearch,
  onRefresh,
  onRowClick,
  toolbarLeading,
  toolbarStart,
  toolbarEnd,
  toolbarActions,
  selectable,
  selectedRowKeys = [],
  onSelectionChange,
  describeRow,
  getRowId = (_row, index) => String(index),
  emptyText,
  pageSizeOptions = DEFAULT_PAGE_SIZES,
  className,
  tableClassName,
  tableLayout = 'auto',
}: DataTableProps<TData>) {
  const intl = useIntl();
  const frameRef = useRef<HTMLDivElement>(null);
  const [viewportRows, setViewportRows] = useState<number | null>(null);
  const { showSkeleton, reveal } = useLoadingSurface(loading, skeletonDelayMs);
  const [lastRowCount, setLastRowCount] = useState(0);
  useEffect(() => {
    if (!loading && data.length > 0) setLastRowCount(data.length);
  }, [loading, data.length]);
  useLayoutEffect(() => {
    const frame = frameRef.current!;
    const measure = () => {
      const flexGrow = parseFloat(getComputedStyle(frame).flexGrow);
      const headerHeight =
        frame.querySelector<HTMLElement>('thead')?.getBoundingClientRect().height || 41;
      const bodyHeight = frame.clientHeight - headerHeight;
      if (!(flexGrow > 0) || bodyHeight <= 0) {
        setViewportRows(null);
        return;
      }
      const rowHeight =
        frame
          .querySelector<HTMLElement>('tbody tr[data-row-key], tbody tr[data-placeholder-row]')
          ?.getBoundingClientRect().height || 53;
      setViewportRows(Math.min(40, Math.max(1, Math.ceil(bodyHeight / rowHeight))));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    return () => observer.disconnect();
  }, [tableClassName, loading]);
  const safePageSize = Math.max(1, pageSize);
  const skeletonRowCount =
    viewportRows !== null
      ? Math.min(safePageSize, lastRowCount > 0 ? lastRowCount : safePageSize, viewportRows)
      : Math.min(safePageSize, lastRowCount > 0 ? lastRowCount : 10, 12);
  const [draftSearch, setDraftSearch] = useState(searchValue ?? '');
  useEffect(() => {
    setDraftSearch(searchValue ?? '');
  }, [searchValue]);
  const selectedSet = new Set(selectedRowKeys);
  const sortableSet = new Set(sortableColumns);
  const totalPages = Math.max(1, Math.ceil(total / Math.max(1, pageSize)));

  const toggleRow = (rowId: string) => {
    if (!onSelectionChange) return;
    if (selectable === 'single') {
      const nextKeys = selectedSet.has(rowId) ? [] : [rowId];
      const nextRows = data.filter((row, idx) => nextKeys.includes(getRowId(row, idx)));
      onSelectionChange(nextKeys, nextRows);
      return;
    }
    const nextSet = new Set(selectedSet);
    if (nextSet.has(rowId)) nextSet.delete(rowId);
    else nextSet.add(rowId);
    const nextKeys = [...nextSet];
    const nextRows = data.filter((row, idx) => nextSet.has(getRowId(row, idx)));
    onSelectionChange(nextKeys, nextRows);
  };

  const toggleAllVisible = () => {
    if (!onSelectionChange || selectable !== 'multiple') return;
    const visibleIds = data.map((row, idx) => getRowId(row, idx));
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedSet.has(id));
    const nextSet = new Set(selectedSet);
    if (allSelected) {
      visibleIds.forEach((id) => nextSet.delete(id));
    } else {
      visibleIds.forEach((id) => nextSet.add(id));
    }
    const nextKeys = [...nextSet];
    const nextRows = data.filter((row, idx) => nextSet.has(getRowId(row, idx)));
    onSelectionChange(nextKeys, nextRows);
  };

  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId,
    manualPagination: true,
    manualSorting: true,
    pageCount: totalPages,
  });

  const handleSearchSubmit = () => {
    onSearch?.(draftSearch.trim());
  };

  const handleSearchClear = () => {
    setDraftSearch('');
  };

  const handleSortClick = (columnId: string, onSort: (nextSort: DataTableSortState) => void) => {
    const next = nextSortOrder(sort[columnId]);
    onSort(next ? { [columnId]: next } : {});
  };

  const visibleRowIds = data.map((row, idx) => getRowId(row, idx));
  const allVisibleSelected =
    visibleRowIds.length > 0 && visibleRowIds.every((id) => selectedSet.has(id));

  const searchLabel = intl.formatMessage({
    id: 'pages.button.search',
    defaultMessage: 'Search',
  });

  const rows = table.getRowModel().rows;
  const showingPlaceholder = loading && (showSkeleton || !rows.length);
  const visibleColumns = table.getVisibleLeafColumns();
  const isFixedLayout = tableLayout === 'fixed';
  const fixedMinWidthRem = isFixedLayout
    ? (selectable ? 2.5 : 0) +
      visibleColumns.reduce((sum, column) => {
        const meta = column.columnDef.meta as DataTableColumnMeta | undefined;
        return sum + (meta?.widthRem ?? meta?.minWidthRem ?? 20);
      }, 0)
    : undefined;

  return (
    <div
      data-slot='data-table'
      className={cn('responsive-data-list-table flex flex-col gap-3', className)}
    >
      {(toolbarLeading ||
        onSearch ||
        toolbarStart ||
        toolbarEnd ||
        toolbarActions ||
        onRefresh) && (
        <div
          data-slot='data-table-toolbar'
          className='flex w-full shrink-0 flex-wrap items-center gap-2'
        >
          {toolbarLeading}
          {onSearch && (
            <div className='flex w-full min-w-0 max-w-full flex-wrap items-center gap-1.5 sm:w-auto sm:min-w-auto sm:flex-1 sm:flex-nowrap'>
              {searchAddonStart}
              <div className='flex min-w-0 flex-1 items-center sm:min-w-[11rem]'>
                <div className='relative min-w-0 flex-1'>
                  <Search className='text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 max-sm:hidden' />
                  <Input
                    value={draftSearch}
                    onChange={(event) => setDraftSearch(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') handleSearchSubmit();
                    }}
                    placeholder={
                      searchPlaceholder ??
                      intl.formatMessage({
                        id: 'pages.search.keyWord',
                        defaultMessage: 'Full-text search: Enter one or more keywords.',
                      })
                    }
                    className='rounded-r-none border-r-0 pr-8 pl-8 max-sm:pl-2'
                    aria-label={searchLabel}
                  />
                  {draftSearch && (
                    <ActionTooltip
                      label={intl.formatMessage({
                        id: 'pages.button.clear',
                        defaultMessage: 'Clear',
                      })}
                    >
                      <button
                        type='button'
                        onClick={handleSearchClear}
                        aria-label={intl.formatMessage({
                          id: 'pages.button.clear',
                          defaultMessage: 'Clear',
                        })}
                        className='text-muted-foreground hover:text-foreground absolute top-1/2 right-2 -translate-y-1/2'
                      >
                        <X className='size-3.5' />
                      </button>
                    </ActionTooltip>
                  )}
                </div>
                <ActionTooltip label={searchLabel}>
                  <Button
                    size='icon'
                    onClick={handleSearchSubmit}
                    className='rounded-l-none shadow-xs'
                  >
                    <Search className='size-4' />
                    <span className='sr-only'>{searchLabel}</span>
                  </Button>
                </ActionTooltip>
              </div>
            </div>
          )}

          {toolbarStart}

          {(toolbarEnd || onRefresh || toolbarActions) && (
            <div className='ml-auto flex shrink-0 flex-wrap items-center gap-1.5'>
              {toolbarEnd}
              {onRefresh && (
                <ActionTooltip
                  label={intl.formatMessage({
                    id: 'pages.button.refresh',
                    defaultMessage: 'Refresh',
                  })}
                >
                  <Button
                    variant='outline'
                    size='icon'
                    onClick={onRefresh}
                    aria-label={intl.formatMessage({
                      id: 'pages.button.refresh',
                      defaultMessage: 'Refresh',
                    })}
                  >
                    <RefreshCw className={cn('size-4', loading && 'motion-safe:animate-spin')} />
                  </Button>
                </ActionTooltip>
              )}
              {toolbarActions && (toolbarEnd || onRefresh) && (
                <div aria-hidden='true' className='bg-border mx-1 hidden h-5 w-px sm:block' />
              )}
              {toolbarActions}
            </div>
          )}
        </div>
      )}

      <div
        ref={frameRef}
        data-slot='table-frame'
        aria-busy={loading || undefined}
        className={cn(
          'border-border bg-card flex min-h-0 flex-col overflow-hidden rounded-lg border',
          showingPlaceholder && '[&_[data-slot=table-container]]:overflow-y-hidden',
        )}
      >
        {failed && onRefresh ? (
          <TableLoadFailure retry={onRefresh} />
        ) : (
          <Table
            className={cn(isFixedLayout && 'table-fixed', tableClassName)}
            style={fixedMinWidthRem ? { minWidth: `${fixedMinWidthRem}rem` } : undefined}
          >
            {isFixedLayout && (
              <colgroup>
                {selectable && <col style={{ width: '2.5rem' }} />}
                {visibleColumns.map((column) => {
                  const colMeta = column.columnDef.meta as DataTableColumnMeta | undefined;
                  return (
                    <col
                      key={column.id}
                      style={colMeta?.widthRem ? { width: `${colMeta.widthRem}rem` } : undefined}
                    />
                  );
                })}
              </colgroup>
            )}
            <TableHeader className='sticky top-0 z-20 bg-[color-mix(in_oklab,var(--card)_50%,var(--muted))]'>
              {table.getHeaderGroups().map((headerGroup) => (
                <TableRow key={headerGroup.id}>
                  {selectable && (
                    <TableHead className='w-10'>
                      {selectable === 'multiple' && (
                        <Checkbox
                          checked={allVisibleSelected}
                          onCheckedChange={toggleAllVisible}
                          aria-label={intl.formatMessage({
                            id: 'pages.button.select',
                            defaultMessage: 'Select',
                          })}
                        />
                      )}
                    </TableHead>
                  )}
                  {headerGroup.headers.map((header) => {
                    const colId = header.column.id;
                    const colMeta = header.column.columnDef.meta as DataTableColumnMeta | undefined;
                    const canSort = Boolean(onSortChange) && sortableSet.has(colId);
                    const currentOrder = sort[colId];
                    const headerNode = flexRender(
                      header.column.columnDef.header,
                      header.getContext(),
                    );
                    return (
                      <TableHead key={header.id} className={colMeta?.headerClassName}>
                        {canSort && onSortChange ? (
                          <button
                            type='button'
                            onClick={() => handleSortClick(colId, onSortChange)}
                            className='hover:text-foreground inline-flex max-w-full min-w-0 items-center gap-1'
                          >
                            {isFixedLayout ? (
                              <TruncatedCell as='span' className='min-w-0 flex-1'>
                                {headerNode}
                              </TruncatedCell>
                            ) : (
                              headerNode
                            )}
                            {currentOrder === 'ascend' ? (
                              <ArrowUp className='text-primary size-3.5 shrink-0' />
                            ) : currentOrder === 'descend' ? (
                              <ArrowDown className='text-primary size-3.5 shrink-0' />
                            ) : (
                              <ArrowUpDown className='text-muted-foreground/70 size-3.5 shrink-0' />
                            )}
                          </button>
                        ) : isFixedLayout ? (
                          <TruncatedCell as='span' className='block'>
                            {headerNode}
                          </TruncatedCell>
                        ) : (
                          headerNode
                        )}
                      </TableHead>
                    );
                  })}
                </TableRow>
              ))}
            </TableHeader>

            <TableBody>
              {showingPlaceholder ? (
                <TablePlaceholderRows
                  count={skeletonRowCount}
                  showSkeleton={showSkeleton}
                  columns={[
                    ...(selectable ? [{ id: 'selection' }] : []),
                    ...visibleColumns.map((column) => ({
                      id: column.id,
                      className: (column.columnDef.meta as DataTableColumnMeta | undefined)
                        ?.cellClassName,
                    })),
                  ]}
                />
              ) : rows.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={visibleColumns.length + (selectable ? 1 : 0)}
                    className='text-muted-foreground h-28 text-center text-sm'
                  >
                    {emptyText ?? (
                      <FormattedMessage id='pages.table.empty' defaultMessage='No records found' />
                    )}
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((row, rowIdx) => {
                  const isSelected = selectedSet.has(row.id);
                  return (
                    <TableRow
                      key={row.id}
                      data-row-key={row.id}
                      data-state={isSelected ? 'selected' : undefined}
                      className={cn(
                        'group',
                        onRowClick && 'cursor-pointer',
                        loading && 'opacity-60 transition-opacity duration-150 pointer-events-none',
                        reveal && 'surface-reveal',
                      )}
                      style={reveal ? rowRevealStyle(rowIdx) : undefined}
                      onClick={
                        onRowClick
                          ? (event) => {
                              const target = event.target as HTMLElement;
                              if (
                                target.closest(
                                  'button,a,input,select,textarea,[role="menuitem"],[role="checkbox"]',
                                )
                              ) {
                                return;
                              }
                              onRowClick(row.original);
                            }
                          : undefined
                      }
                    >
                      {selectable && (
                        <TableCell>
                          <Checkbox
                            aria-description={describeRow?.(row.original)}
                            checked={isSelected}
                            onCheckedChange={() => toggleRow(row.id)}
                            aria-label={intl.formatMessage(
                              {
                                id: 'pages.table.selectRow',
                                defaultMessage: 'Select row {rowId}',
                              },
                              { rowId: row.id },
                            )}
                          />
                        </TableCell>
                      )}
                      {row.getVisibleCells().map((cell) => {
                        const colMeta = cell.column.columnDef.meta as
                          DataTableColumnMeta | undefined;
                        return (
                          <TableCell key={cell.id} className={colMeta?.cellClassName}>
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        )}
      </div>

      <TablePagination
        total={total}
        page={page}
        pageSize={pageSize}
        pageSizeOptions={pageSizeOptions}
        onPageChange={onPageChange}
      />
    </div>
  );
}
