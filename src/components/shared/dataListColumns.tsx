import type { ColumnDef } from '@tanstack/react-table';
import type { ReactNode } from 'react';
import { FormattedMessage } from 'react-intl';

import type { DataTableColumnMeta } from '@/components/shared/DataTable';
import { formatMetadataValue, TruncatedCell } from '@/components/shared/TruncatedCell';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/cn';

export const DATA_LIST_COLUMN_WIDTHS = {
  selection: 2.5,
  index: 3.25,
  location: 6.25,
  referenceYear: 6.25,
  dataType: 11.5,
  version: 7,
  dateTime: 8,
  business: 9.5,
  actions: 8,
  nameMinimum: 14.75,
} as const;

type DataListBaseField = 'index' | 'name' | 'location' | 'referenceYear' | 'dataType' | 'version';

export const BASE_COLUMN_SPECS: readonly {
  field: DataListBaseField;
  aliases: readonly string[];
  widthRem?: number;
  header: () => ReactNode;
}[] = [
  {
    field: 'index',
    aliases: ['index'],
    widthRem: DATA_LIST_COLUMN_WIDTHS.index,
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
    widthRem: DATA_LIST_COLUMN_WIDTHS.location,
    header: () => <FormattedMessage id='pages.process.location' defaultMessage='Location' />,
  },
  {
    field: 'referenceYear',
    aliases: ['referenceYear'],
    widthRem: DATA_LIST_COLUMN_WIDTHS.referenceYear,
    header: () => (
      <FormattedMessage id='pages.process.referenceYear' defaultMessage='Reference year' />
    ),
  },
  {
    field: 'dataType',
    aliases: ['dataType', 'datasetType', 'typeOfDataSet', 'flowType', 'datasetKind'],
    widthRem: DATA_LIST_COLUMN_WIDTHS.dataType,
    header: () => (
      <FormattedMessage id='pages.table.filter.all.datasetType' defaultMessage='Type of data set' />
    ),
  },
  {
    field: 'version',
    aliases: ['version'],
    widthRem: DATA_LIST_COLUMN_WIDTHS.version,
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

export interface NormalizeDataListColumnsOptions<TData = unknown> {
  context?: (item: TData) => string;
  omitEmptyFlowColumns?: boolean;
  page?: number;
  pageSize?: number;
  defaultDataType?: ReactNode;
}

/**
 * Standardize every dataset table to match the unified catalog contract:
 * 6 base columns (Index, Name [fluid >= 14.75rem], Location, Reference year, Type of data set, Version),
 * excluding Classification, followed by rem-sized fixed business/date columns and sticky right Actions.
 */
export function normalizeDataListColumns<TData>(
  columns: readonly ColumnDef<TData, unknown>[],
  options: NormalizeDataListColumnsOptions<TData> = {},
): ColumnDef<TData, unknown>[] {
  const { page = 1, pageSize = 20, defaultDataType } = options;
  const remaining = columns.filter((column) => getDataListColumnId(column) !== 'classification');

  const specs = options.omitEmptyFlowColumns
    ? BASE_COLUMN_SPECS.filter(({ field }) => field !== 'location' && field !== 'referenceYear')
    : BASE_COLUMN_SPECS;
  if (options.omitEmptyFlowColumns) {
    const index = remaining.findIndex((col) => getDataListColumnId(col) === 'locationOfSupply');
    if (index >= 0) remaining.splice(index, 1);
  }
  const orderedBase: ColumnDef<TData, unknown>[] = specs.map((spec) => {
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
          widthRem: DATA_LIST_COLUMN_WIDTHS.index,
          headerClassName: cn('text-center', existingMeta?.headerClassName),
          cellClassName: cn(
            'text-muted-foreground text-center text-sm tabular-nums',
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
          widthRem: undefined,
          minWidthRem: DATA_LIST_COLUMN_WIDTHS.nameMinimum,
          cellClassName: cn('max-w-0', existingMeta?.cellClassName),
        } satisfies DataTableColumnMeta,
        cell:
          existing?.cell ??
          (({ row }) => {
            const caption = options.context?.(row.original);
            return (
              <>
                <TruncatedCell
                  text={String(readRowField(row.original, spec.aliases) ?? '')}
                  description={String(readRowField(row.original, ['synonyms']) ?? '')}
                  fallback='-'
                  lines={caption ? 2 : 1}
                  className='text-sm font-medium'
                />
                {caption && (
                  <span className='text-muted-foreground mt-0.5 block text-xs whitespace-normal wrap-anywhere'>
                    {caption}
                  </span>
                )}
              </>
            );
          }),
      };
    }

    if (spec.field === 'version') {
      return {
        ...existing,
        id: existing ? getDataListColumnId(existing) : 'version',
        header: existing?.header ?? spec.header,
        meta: {
          ...existingMeta,
          widthRem: DATA_LIST_COLUMN_WIDTHS.version,
          cellClassName: cn('max-w-0 whitespace-nowrap', existingMeta?.cellClassName),
        } satisfies DataTableColumnMeta,
        cell:
          existing?.cell ??
          (({ row }) => (
            <Badge variant='outline' className='font-mono text-[0.8125rem]'>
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
          widthRem: DATA_LIST_COLUMN_WIDTHS.dataType,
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
                  className='text-foreground/85 text-sm'
                />
              );
            }
            return (
              <TruncatedCell fallback='—' className='text-foreground/85 text-sm'>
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
        widthRem: spec.widthRem,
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
            className='text-muted-foreground text-sm'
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
      const resolvedWidthRem =
        existingMeta?.widthRem ??
        (DATE_COLUMN_ALIASES.has(id)
          ? DATA_LIST_COLUMN_WIDTHS.dateTime
          : DATA_LIST_COLUMN_WIDTHS.business);
      return {
        ...column,
        meta: {
          ...existingMeta,
          widthRem: resolvedWidthRem,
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
          widthRem: existingMeta?.widthRem ?? DATA_LIST_COLUMN_WIDTHS.actions,
          headerClassName: cn(
            'before:border-border before:to-foreground/[0.06] sticky right-0 z-10 bg-[color-mix(in_oklab,var(--card)_50%,var(--muted))] text-right before:pointer-events-none before:absolute before:inset-y-0 before:-left-3 before:hidden before:w-3 before:border-r before:bg-gradient-to-r before:from-transparent group-data-[scroll-right=true]/table-scroll:before:block dark:before:to-black/35',
            existingMeta?.headerClassName,
          ),
          cellClassName: cn(
            'bg-card before:border-border before:to-foreground/[0.06] sticky right-0 z-10 whitespace-nowrap before:pointer-events-none before:absolute before:inset-y-0 before:-left-3 before:hidden before:w-3 before:border-r before:bg-gradient-to-r before:from-transparent group-hover:bg-[color-mix(in_oklab,var(--card)_60%,var(--muted))] group-data-[scroll-right=true]/table-scroll:before:block dark:before:to-black/35',
            existingMeta?.cellClassName,
          ),
        } satisfies DataTableColumnMeta,
      };
    });

  return [...orderedBase, ...businessColumns, ...actionColumns];
}
