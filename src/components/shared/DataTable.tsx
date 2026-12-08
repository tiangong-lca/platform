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
import { useState, type ReactNode } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';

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
import { cn } from '@/lib/cn';
import type { SortOrder } from '@/services/general/tableSort';

export type DataTableSortState = Record<string, SortOrder>;

export interface DataTableProps<TData> {
  columns: ColumnDef<TData, unknown>[];
  data: TData[];
  total: number;
  page: number;
  pageSize: number;
  loading?: boolean;
  sort?: DataTableSortState;
  sortableColumns?: readonly string[];
  onSortChange?: (nextSort: DataTableSortState) => void;
  onPageChange: (page: number, pageSize: number) => void;
  searchPlaceholder?: string;
  searchValue?: string;
  onSearch?: (keyword: string) => void;
  onRefresh?: () => void;
  toolbarStart?: ReactNode;
  toolbarEnd?: ReactNode;
  selectable?: 'single' | 'multiple';
  selectedRowKeys?: string[];
  onSelectionChange?: (keys: string[], rows: TData[]) => void;
  getRowId?: (row: TData, index: number) => string;
  emptyText?: string;
  pageSizeOptions?: readonly number[];
  className?: string;
}

const DEFAULT_PAGE_SIZES = [10, 20, 50, 100] as const;

export function nextSortOrder(current: SortOrder | undefined): SortOrder {
  if (current === 'ascend') return 'descend';
  if (current === 'descend') return null;
  return 'ascend';
}

export function DataTable<TData>({
  columns,
  data,
  total,
  page,
  pageSize,
  loading = false,
  sort = {},
  sortableColumns = [],
  onSortChange,
  onPageChange,
  searchPlaceholder,
  searchValue,
  onSearch,
  onRefresh,
  toolbarStart,
  toolbarEnd,
  selectable,
  selectedRowKeys = [],
  onSelectionChange,
  getRowId = (_row, index) => String(index),
  emptyText,
  pageSizeOptions = DEFAULT_PAGE_SIZES,
  className,
}: DataTableProps<TData>) {
  const intl = useIntl();
  const [draftSearch, setDraftSearch] = useState(searchValue ?? '');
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
    onSearch?.('');
  };

  const handleSortClick = (columnId: string, onSort: (nextSort: DataTableSortState) => void) => {
    const next = nextSortOrder(sort[columnId]);
    onSort(next ? { [columnId]: next } : {});
  };

  const visibleRowIds = data.map((row, idx) => getRowId(row, idx));
  const allVisibleSelected =
    visibleRowIds.length > 0 && visibleRowIds.every((id) => selectedSet.has(id));

  return (
    <div
      data-slot='data-table'
      className={cn('responsive-data-list-table flex flex-col gap-3', className)}
    >
      {(onSearch || toolbarStart || toolbarEnd || onRefresh) && (
        <div className='flex flex-wrap items-center justify-between gap-2'>
          <div className='flex min-w-0 flex-1 flex-wrap items-center gap-2'>
            {onSearch && (
              <div className='relative flex w-full max-w-md items-center gap-1.5'>
                <div className='relative flex-1'>
                  <Search className='text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2' />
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
                    className='pr-8 pl-8'
                    aria-label={intl.formatMessage({
                      id: 'component.globalHeader.search',
                      defaultMessage: 'Search',
                    })}
                  />
                  {draftSearch && (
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
                  )}
                </div>
                <Button variant='outline' size='sm' onClick={handleSearchSubmit}>
                  <FormattedMessage id='component.globalHeader.search' defaultMessage='Search' />
                </Button>
              </div>
            )}
            {toolbarStart}
          </div>

          <div className='flex flex-wrap items-center gap-2'>
            {toolbarEnd}
            {onRefresh && (
              <Button
                variant='outline'
                size='icon-sm'
                onClick={onRefresh}
                aria-label={intl.formatMessage({
                  id: 'pages.button.refresh',
                  defaultMessage: 'Refresh',
                })}
              >
                <RefreshCw className={cn('size-4', loading && 'animate-spin')} />
              </Button>
            )}
          </div>
        </div>
      )}

      <div className='border-border bg-card overflow-hidden rounded-lg border'>
        <Table>
          <TableHeader>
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
                  const canSort = Boolean(onSortChange) && sortableSet.has(colId);
                  const currentOrder = sort[colId];
                  return (
                    <TableHead key={header.id}>
                      {canSort && onSortChange ? (
                        <button
                          type='button'
                          onClick={() => handleSortClick(colId, onSortChange)}
                          className='hover:text-foreground inline-flex items-center gap-1 font-medium'
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          {currentOrder === 'ascend' ? (
                            <ArrowUp className='text-primary size-3.5' />
                          ) : currentOrder === 'descend' ? (
                            <ArrowDown className='text-primary size-3.5' />
                          ) : (
                            <ArrowUpDown className='text-muted-foreground/70 size-3.5' />
                          )}
                        </button>
                      ) : (
                        flexRender(header.column.columnDef.header, header.getContext())
                      )}
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>

          <TableBody>
            {loading ? (
              Array.from({ length: Math.min(pageSize, 5) }).map((_, rowIdx) => (
                <TableRow key={`skeleton-${rowIdx}`}>
                  {selectable && (
                    <TableCell>
                      <Skeleton className='size-4' />
                    </TableCell>
                  )}
                  {columns.map((_col, colIdx) => (
                    <TableCell key={`skeleton-${rowIdx}-${colIdx}`}>
                      <Skeleton className='h-4 w-full max-w-[14rem]' />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : table.getRowModel().rows.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={columns.length + (selectable ? 1 : 0)}
                  className='text-muted-foreground h-28 text-center text-sm'
                >
                  {emptyText ?? '-'}
                </TableCell>
              </TableRow>
            ) : (
              table.getRowModel().rows.map((row) => {
                const isSelected = selectedSet.has(row.id);
                return (
                  <TableRow key={row.id} data-state={isSelected ? 'selected' : undefined}>
                    {selectable && (
                      <TableCell>
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={() => toggleRow(row.id)}
                          aria-label={`Select row ${row.id}`}
                        />
                      </TableCell>
                    )}
                    {row.getVisibleCells().map((cell) => (
                      <TableCell key={cell.id}>
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </TableCell>
                    ))}
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      <div className='flex flex-wrap items-center justify-between gap-2 text-xs'>
        <span className='text-muted-foreground tabular-nums'>
          {`${total} · ${page} / ${totalPages}`}
        </span>
        <div className='flex items-center gap-2'>
          <Select value={String(pageSize)} onValueChange={(next) => onPageChange(1, Number(next))}>
            <SelectTrigger
              className='h-8 w-20 text-xs'
              aria-label={intl.formatMessage({
                id: 'pages.process.lca.hotspots.field.topN',
                defaultMessage: 'Results per page',
              })}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {pageSizeOptions.map((size) => (
                <SelectItem key={size} value={String(size)}>
                  {`${size} / page`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            variant='outline'
            size='icon-sm'
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1, pageSize)}
            aria-label={intl.formatMessage({
              id: 'pages.process.lca.hotspots.action.previous',
              defaultMessage: 'Previous page',
            })}
          >
            <ChevronLeft className='size-4' />
          </Button>
          <Button
            variant='outline'
            size='icon-sm'
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1, pageSize)}
            aria-label={intl.formatMessage({
              id: 'pages.process.lca.hotspots.action.next',
              defaultMessage: 'Next page',
            })}
          >
            <ChevronRight className='size-4' />
          </Button>
        </div>
      </div>
    </div>
  );
}
