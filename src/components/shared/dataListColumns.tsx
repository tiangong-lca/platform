import type { ColumnDef } from '@tanstack/react-table';
import type { ReactNode } from 'react';
import { FormattedMessage } from 'react-intl';

import type { DataTableColumnMeta } from '@/components/shared/DataTable';
import { formatMetadataValue, TruncatedCell } from '@/components/shared/TruncatedCell';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/cn';

export const DATA_LIST_COLUMN_WIDTHS = {
  selection: 40,
  index: 72,
  location: 128,
  referenceYear: 100,
  dataType: 160,
  version: 128,
  dateTime: 156,
  business: 144,
  actions: 132,
  nameMinimum: 320,
} as const;

type DataListBaseField = 'index' | 'name' | 'location' | 'referenceYear' | 'dataType' | 'version';

const BASE_COLUMN_SPECS: readonly {
  field: DataListBaseField;
  aliases: readonly string[];
  width?: number;
  header: () => ReactNode;
}[] = [
  {
    field: 'index',
    aliases: ['index'],
    width: DATA_LIST_COLUMN_WIDTHS.index,
    header: () => <FormattedMessage id='pages.table.title.index' defaultMessage='Index' />,
  },
  {
    field: 'name',
    aliases: ['name', 'shortName', 'baseName'],
    header: () => <FormattedMessage id='pages.table.title.name' defaultMessage='Name' />,
  },
  {
    field: 'location',
    aliases: ['location', 'locationOfSupply'],
    width: DATA_LIST_COLUMN_WIDTHS.location,
    header: () => <FormattedMessage id='pages.process.location' defaultMessage='Location' />,
  },
  {
    field: 'referenceYear',
    aliases: ['referenceYear'],
    width: DATA_LIST_COLUMN_WIDTHS.referenceYear,
    header: () => (
      <FormattedMessage id='pages.process.referenceYear' defaultMessage='Reference year' />
    ),
  },
  {
    field: 'dataType',
    aliases: ['dataType', 'datasetType', 'typeOfDataSet', 'flowType', 'datasetKind'],
    width: DATA_LIST_COLUMN_WIDTHS.dataType,
    header: () => (
      <FormattedMessage id='pages.table.filter.all.datasetType' defaultMessage='Type of data set' />
    ),
  },
  {
    field: 'version',
    aliases: ['version'],
    width: DATA_LIST_COLUMN_WIDTHS.version,
    header: () => <FormattedMessage id='pages.table.title.version' defaultMessage='Version' />,
  },
];

const DATE_COLUMN_ALIASES = new Set([
  'modifiedAt',
  'modified_at',
  'updatedAt',
  'updated_at',
  'createdAt',
  'created_at',
]);

export function getDataListColumnId<TData>(column: ColumnDef<TData, unknown>): string {
  if (column.id) return column.id;
  const accessorKey = (column as { accessorKey?: unknown }).accessorKey;
  return typeof accessorKey === 'string' ? accessorKey : '';
}

function readRowField(row: unknown, aliases: readonly string[]): string | number | undefined {
  const record = row as Record<string, unknown> | null | undefined;
  for (const alias of aliases) {
    const candidate = record?.[alias];
    if (typeof candidate === 'string' || typeof candidate === 'number') {
      const text = String(candidate).trim();
      if (text && text !== '-' && text !== '—' && text !== 'undefined') {
        return candidate;
      }
    }
  }
  return undefined;
}

export interface NormalizeDataListColumnsOptions {
  page?: number;
  pageSize?: number;
  defaultDataType?: ReactNode;
}

/**
 * Standardize every dataset table to match the unified catalog contract:
 * 6 base columns (Index, Name [fluid >= 320px], Location, Reference year, Type of data set, Version),
 * excluding Classification, followed by fixed-width business/date columns and sticky right Actions.
 */
export function normalizeDataListColumns<TData>(
  columns: readonly ColumnDef<TData, unknown>[],
  options: NormalizeDataListColumnsOptions = {},
): ColumnDef<TData, unknown>[] {
  const { page = 1, pageSize = 20, defaultDataType } = options;
  const remaining = columns.filter((column) => getDataListColumnId(column) !== 'classification');

  const orderedBase: ColumnDef<TData, unknown>[] = BASE_COLUMN_SPECS.map((spec) => {
    const matchIndex = remaining.findIndex((column) =>
      spec.aliases.includes(getDataListColumnId(column)),
    );
    const existing = matchIndex >= 0 ? remaining.splice(matchIndex, 1)[0] : undefined;
    const existingMeta = existing?.meta as DataTableColumnMeta | undefined;

    if (spec.field === 'index') {
      return {
        ...existing,
        id: existing ? getDataListColumnId(existing) : 'index',
        header: existing?.header ?? spec.header,
        meta: {
          ...existingMeta,
          width: DATA_LIST_COLUMN_WIDTHS.index,
          headerClassName: cn('text-center', existingMeta?.headerClassName),
          cellClassName: cn(
            'text-muted-foreground text-center text-xs tabular-nums',
            existingMeta?.cellClassName,
          ),
        } satisfies DataTableColumnMeta,
        cell: existing?.cell ?? (({ row }) => <span>{(page - 1) * pageSize + row.index + 1}</span>),
      };
    }

    if (spec.field === 'name') {
      return {
        ...existing,
        id: existing ? getDataListColumnId(existing) : 'name',
        header: spec.header,
        meta: {
          ...existingMeta,
          width: undefined,
          minWidth: DATA_LIST_COLUMN_WIDTHS.nameMinimum,
          cellClassName: cn('max-w-0', existingMeta?.cellClassName),
        } satisfies DataTableColumnMeta,
        cell:
          existing?.cell ??
          (({ row }) => (
            <TruncatedCell
              text={String(readRowField(row.original, spec.aliases) ?? '')}
              fallback='-'
              className='font-medium'
            />
          )),
      };
    }

    if (spec.field === 'version') {
      return {
        ...existing,
        id: existing ? getDataListColumnId(existing) : 'version',
        header: existing?.header ?? spec.header,
        meta: {
          ...existingMeta,
          width: DATA_LIST_COLUMN_WIDTHS.version,
          cellClassName: cn('max-w-0 whitespace-nowrap', existingMeta?.cellClassName),
        } satisfies DataTableColumnMeta,
        cell:
          existing?.cell ??
          (({ row }) => (
            <Badge variant='outline' className='font-mono text-xs'>
              {formatMetadataValue(readRowField(row.original, spec.aliases))}
            </Badge>
          )),
      };
    }

    if (spec.field === 'dataType') {
      return {
        ...existing,
        id: existing ? getDataListColumnId(existing) : 'dataType',
        header: spec.header,
        meta: {
          ...existingMeta,
          width: DATA_LIST_COLUMN_WIDTHS.dataType,
          cellClassName: cn('max-w-0', existingMeta?.cellClassName),
        } satisfies DataTableColumnMeta,
        cell:
          existing?.cell ??
          (({ row }) => {
            const raw = readRowField(row.original, spec.aliases);
            if (raw !== undefined) {
              return (
                <TruncatedCell
                  text={String(raw)}
                  fallback='—'
                  className='text-muted-foreground text-xs'
                />
              );
            }
            return (
              <TruncatedCell fallback='—' className='text-muted-foreground text-xs'>
                {defaultDataType ?? '—'}
              </TruncatedCell>
            );
          }),
      };
    }

    return {
      ...existing,
      id: existing ? getDataListColumnId(existing) : spec.field,
      header: spec.header,
      meta: {
        ...existingMeta,
        width: spec.width,
        cellClassName: cn(
          'max-w-0',
          spec.field === 'referenceYear' && 'tabular-nums',
          existingMeta?.cellClassName,
        ),
      } satisfies DataTableColumnMeta,
      cell:
        existing?.cell ??
        (({ row }) => (
          <TruncatedCell
            text={formatMetadataValue(readRowField(row.original, spec.aliases))}
            fallback='—'
            className='text-muted-foreground text-xs'
          />
        )),
    };
  });

  const isActionColumn = (column: ColumnDef<TData, unknown>) => {
    const id = getDataListColumnId(column);
    return id === 'actions' || id === 'option';
  };

  const businessColumns: ColumnDef<TData, unknown>[] = remaining
    .filter((column) => !isActionColumn(column))
    .map((column) => {
      const id = getDataListColumnId(column);
      const existingMeta = column.meta as DataTableColumnMeta | undefined;
      const resolvedWidth =
        existingMeta?.width ??
        (DATE_COLUMN_ALIASES.has(id)
          ? DATA_LIST_COLUMN_WIDTHS.dateTime
          : DATA_LIST_COLUMN_WIDTHS.business);
      return {
        ...column,
        meta: {
          ...existingMeta,
          width: resolvedWidth,
          cellClassName: cn('max-w-0', existingMeta?.cellClassName),
        } satisfies DataTableColumnMeta,
      };
    });

  const actionColumns: ColumnDef<TData, unknown>[] = remaining
    .filter(isActionColumn)
    .map((column) => {
      const existingMeta = column.meta as DataTableColumnMeta | undefined;
      return {
        ...column,
        meta: {
          ...existingMeta,
          width: existingMeta?.width ?? DATA_LIST_COLUMN_WIDTHS.actions,
          headerClassName: cn(
            'sticky right-0 z-10 bg-[color-mix(in_oklab,var(--card)_50%,var(--muted))] text-right shadow-[-1px_0_0_0_var(--border)]',
            existingMeta?.headerClassName,
          ),
          cellClassName: cn(
            'bg-card sticky right-0 z-10 whitespace-nowrap shadow-[-1px_0_0_0_var(--border)] group-hover:bg-[color-mix(in_oklab,var(--card)_60%,var(--muted))]',
            existingMeta?.cellClassName,
          ),
        } satisfies DataTableColumnMeta,
      };
    });

  return [...orderedBase, ...businessColumns, ...actionColumns];
}
