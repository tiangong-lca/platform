import type { ColumnDef } from '@tanstack/react-table';
import type { ReactNode } from 'react';
import { FormattedMessage } from 'react-intl';

import type { DataTableColumnMeta } from '@/components/shared/DataTable';
import { formatMetadataValue, TruncatedCell } from '@/components/shared/TruncatedCell';
import { cn } from '@/lib/cn';

export const DATA_LIST_COLUMN_WIDTHS = {
  selection: 2.5,
  index: 3.25,
  location: 7.5,
  referenceYear: 5.75,
  dataType: 9.5,
  version: 6.25,
  dateTime: 7.25,
  business: 9.5,
  actions: 7.5,
  nameMinimum: 14.75,
  namePreferred: 22,
} as const;

type DataListBaseField = 'index' | 'name' | 'location' | 'referenceYear' | 'dataType' | 'version';

const OPTIONAL_BASE_FIELDS = new Set<DataListBaseField>(['location', 'referenceYear', 'dataType']);

export const BASE_COLUMN_SPECS: readonly {
  field: DataListBaseField;
  aliases: readonly string[];
  widthRem?: number;
  maxWidthRem?: number;
  growWeight?: number;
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
    growWeight: 3,
    header: () => <FormattedMessage id='pages.table.title.name' defaultMessage='Name' />,
  },
  {
    field: 'location',
    aliases: ['location', 'locationOfSupply'],
    widthRem: DATA_LIST_COLUMN_WIDTHS.location,
    maxWidthRem: 14,
    growWeight: 1.5,
    header: () => <FormattedMessage id='pages.process.location' defaultMessage='Location' />,
  },
  {
    field: 'referenceYear',
    aliases: ['referenceYear'],
    widthRem: DATA_LIST_COLUMN_WIDTHS.referenceYear,
    maxWidthRem: 7.5,
    growWeight: 0.3,
    header: () => (
      <FormattedMessage id='pages.process.referenceYear' defaultMessage='Reference year' />
    ),
  },
  {
    field: 'dataType',
    aliases: ['dataType', 'datasetType', 'typeOfDataSet', 'flowType', 'datasetKind'],
    widthRem: DATA_LIST_COLUMN_WIDTHS.dataType,
    maxWidthRem: 15,
    growWeight: 1.2,
    header: () => (
      <FormattedMessage id='pages.table.filter.all.datasetType' defaultMessage='Type of data set' />
    ),
  },
  {
    field: 'version',
    aliases: ['version'],
    widthRem: DATA_LIST_COLUMN_WIDTHS.version,
    maxWidthRem: 8.5,
    growWeight: 0.4,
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
  page?: number;
  pageSize?: number;
  defaultDataType?: ReactNode;
}

/**
 * Standardize dataset tables to match the unified catalog contract:
 * universal columns (Index, Name [fluid >= 14.75rem], Version) are always ensured,
 * while optional base columns (Location, Reference year, Type of data set) are included
 * in canonical order only when declared in `columns`,
 * excluding Classification, followed by rem-sized fixed business/date columns and sticky right Actions.
 */
export function normalizeDataListColumns<TData>(
  columns: readonly ColumnDef<TData, unknown>[],
  options: NormalizeDataListColumnsOptions<TData> = {},
): ColumnDef<TData, unknown>[] {
  const { page = 1, pageSize = 20, defaultDataType } = options;
  const remaining = columns.filter((column) => getDataListColumnId(column) !== 'classification');

  const orderedBase = BASE_COLUMN_SPECS.flatMap<ColumnDef<TData, unknown>>((spec) => {
    const matchIndex = remaining.findIndex((column) =>
      spec.aliases.includes(getDataListColumnId(column)),
    );
    if (matchIndex < 0 && OPTIONAL_BASE_FIELDS.has(spec.field)) {
      return [];
    }
    const existing = matchIndex >= 0 ? remaining.splice(matchIndex, 1)[0] : undefined;
    const existingMeta = existing?.meta as DataTableColumnMeta | undefined;

    if (spec.field === 'index') {
      return [
        {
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
          cell:
            existing?.cell ?? (({ row }) => <span>{(page - 1) * pageSize + row.index + 1}</span>),
        },
      ];
    }

    if (spec.field === 'name') {
      return [
        {
          ...existing,
          id: existing ? getDataListColumnId(existing) : 'name',
          header: spec.header,
          meta: {
            ...existingMeta,
            widthRem: undefined,
            minWidthRem: DATA_LIST_COLUMN_WIDTHS.nameMinimum,
            growWeight: existingMeta?.growWeight ?? spec.growWeight,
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
                    className='text-sm font-normal'
                  />
                  {caption && (
                    <span className='text-muted-foreground mt-0.5 block text-xs whitespace-normal wrap-anywhere'>
                      {caption}
                    </span>
                  )}
                </>
              );
            }),
        },
      ];
    }

    if (spec.field === 'version') {
      return [
        {
          ...existing,
          id: existing ? getDataListColumnId(existing) : 'version',
          header: existing?.header ?? spec.header,
          meta: {
            ...existingMeta,
            widthRem: existingMeta?.widthRem ?? DATA_LIST_COLUMN_WIDTHS.version,
            maxWidthRem: existingMeta?.maxWidthRem ?? spec.maxWidthRem,
            growWeight: existingMeta?.growWeight ?? spec.growWeight,
            cellClassName: cn('max-w-0 whitespace-nowrap', existingMeta?.cellClassName),
          } satisfies DataTableColumnMeta,
          cell:
            existing?.cell ??
            (({ row }) => (
              <TruncatedCell
                as='span'
                text={formatMetadataValue(readRowField(row.original, spec.aliases))}
                className='text-foreground/85 text-sm tabular-nums'
              />
            )),
        },
      ];
    }

    if (spec.field === 'dataType') {
      return [
        {
          ...existing!,
          id: getDataListColumnId(existing!),
          header: spec.header,
          meta: {
            ...existingMeta,
            widthRem: existingMeta?.widthRem ?? DATA_LIST_COLUMN_WIDTHS.dataType,
            maxWidthRem: existingMeta?.maxWidthRem ?? spec.maxWidthRem,
            growWeight: existingMeta?.growWeight ?? spec.growWeight,
            cellClassName: cn('max-w-0', existingMeta?.cellClassName),
          } satisfies DataTableColumnMeta,
          cell:
            existing!.cell ??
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
        },
      ];
    }

    return [
      {
        ...existing!,
        id: getDataListColumnId(existing!),
        header: spec.header,
        meta: {
          ...existingMeta,
          widthRem: existingMeta?.widthRem ?? spec.widthRem,
          maxWidthRem: existingMeta?.maxWidthRem ?? spec.maxWidthRem,
          growWeight: existingMeta?.growWeight ?? spec.growWeight,
          cellClassName: cn(
            'max-w-0',
            spec.field === 'referenceYear' && 'tabular-nums',
            existingMeta?.cellClassName,
          ),
        } satisfies DataTableColumnMeta,
        cell:
          existing!.cell ??
          (({ row }) => (
            <TruncatedCell
              text={formatMetadataValue(readRowField(row.original, spec.aliases))}
              fallback='—'
              className='text-muted-foreground text-sm'
            />
          )),
      },
    ];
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
      const isDateColumn = DATE_COLUMN_ALIASES.has(id);
      const resolvedWidthRem =
        existingMeta?.widthRem ??
        (isDateColumn ? DATA_LIST_COLUMN_WIDTHS.dateTime : DATA_LIST_COLUMN_WIDTHS.business);
      return {
        ...column,
        meta: {
          ...existingMeta,
          widthRem: resolvedWidthRem,
          maxWidthRem: existingMeta?.maxWidthRem ?? (isDateColumn ? 9.5 : undefined),
          growWeight: existingMeta?.growWeight ?? (isDateColumn ? 0.5 : undefined),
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
