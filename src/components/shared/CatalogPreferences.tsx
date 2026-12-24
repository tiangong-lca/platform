import type { ColumnDef } from '@tanstack/react-table';
import { Settings2 } from 'lucide-react';
import { useState } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { readBrowserStorage, writeBrowserStorage } from '@/services/general/browserStorage';
import type { DataTableColumnMeta } from './DataTable';
import { BASE_COLUMN_SPECS, getDataListColumnId, DATA_LIST_COLUMN_WIDTHS } from './dataListColumns';

const options = [
  ...BASE_COLUMN_SPECS.filter((spec) => spec.field !== 'name' && spec.field !== 'version'),
  {
    field: 'dateTime',
    aliases: ['modifiedAt'],
    widthRem: DATA_LIST_COLUMN_WIDTHS.dateTime,
    header: () => (
      <FormattedMessage id='pages.table.title.modifiedAt' defaultMessage='Updated at' />
    ),
  },
];

export interface CatalogPreferences {
  compact: boolean;
  widths: Record<string, number>;
  hidden: string[];
}

const defaults: CatalogPreferences = { compact: false, widths: {}, hidden: [] };

function restore(key: string): CatalogPreferences {
  try {
    const stored = JSON.parse(readBrowserStorage(key) ?? 'null');
    if (!stored || !Array.isArray(stored.hidden)) return defaults;
    const widths: Record<string, number> = {};
    for (const { field } of options) {
      const value = stored.widths?.[field];
      if (typeof value === 'number' && value >= 3 && value <= 32) widths[field] = value;
    }
    return {
      compact: stored.compact === true,
      hidden: options
        .filter(({ field }) => stored.hidden.includes(field))
        .map(({ field }) => field),
      widths,
    };
  } catch {
    return defaults;
  }
}

export function useCatalogPreferences(table: string) {
  const key = 'catalog.layout.' + table;
  const [prefs, setPrefs] = useState(() => restore(key));
  const update = (next: CatalogPreferences) => {
    setPrefs(next);
    writeBrowserStorage(key, JSON.stringify(next));
  };
  return { prefs, update };
}

export function adjustCatalogColumns<T>(
  columns: ColumnDef<T, unknown>[],
  prefs: CatalogPreferences,
  availableRem = Infinity,
) {
  const visible = columns.flatMap((column) => {
    const id = getDataListColumnId(column);
    const option = options.find(({ aliases }) => aliases.includes(id));
    if (!option) return [column];
    if (prefs.hidden.includes(option.field)) return [];
    const widthRem = prefs.widths[option.field];
    if (!widthRem) return [column];
    return [{ ...column, meta: { ...column.meta, widthRem } satisfies DataTableColumnMeta }];
  });
  const size = (column: ColumnDef<T, unknown>) => {
    const meta = column.meta as DataTableColumnMeta;
    return meta?.widthRem ?? meta?.minWidthRem ?? DATA_LIST_COLUMN_WIDTHS.business;
  };
  let required = visible.reduce((total, col) => total + size(col), 0);
  // Collapse optional columns before the sticky actions obscure the adjacent cell.
  const preferred = new Set(
    options.filter(({ field }) => prefs.widths[field]).flatMap(({ aliases }) => aliases),
  );
  const collapseOrder = [
    'index',
    'referenceYear',
    'location',
    'locationOfSupply',
    'CASNumber',
    'typeOfDataSet',
    'flowType',
    'dataType',
    'modifiedAt',
  ];
  for (const key of collapseOrder.sort(
    (a, b) => Number(preferred.has(a)) - Number(preferred.has(b)),
  )) {
    if (required <= availableRem) break;
    const idx = visible.findIndex((col) => getDataListColumnId(col) === key);
    if (idx >= 0) {
      required -= size(visible[idx]);
      visible.splice(idx, 1);
    }
  }
  if (!Number.isFinite(availableRem)) {
    return visible;
  }
  const bases = visible.map((column) => {
    const meta = column.meta as DataTableColumnMeta | undefined;
    return (
      meta?.widthRem ??
      Math.max(
        meta?.minWidthRem ?? DATA_LIST_COLUMN_WIDTHS.business,
        DATA_LIST_COLUMN_WIDTHS.namePreferred,
      )
    );
  });
  const allocated = [...bases];
  let remaining = availableRem - bases.reduce((total, width) => total + width, 0);
  if (remaining <= 0) {
    return visible;
  }
  let active = visible.flatMap((column, index) => {
    const id = getDataListColumnId(column);
    const meta = column.meta as DataTableColumnMeta | undefined;
    const weight = meta?.growWeight ?? 0;
    const maxRem = meta?.maxWidthRem ?? Infinity;
    return !preferred.has(id) && weight > 0 && maxRem > bases[index]
      ? [{ index, weight, maxRem }]
      : [];
  });
  while (remaining > 0.01 && active.length > 0) {
    const budget = remaining;
    const totalWeight = active.reduce((sum, item) => sum + item.weight, 0);
    const clamped = active.filter(
      (item) => (budget * item.weight) / totalWeight >= item.maxRem - allocated[item.index],
    );
    if (clamped.length > 0) {
      for (const item of clamped) {
        remaining -= item.maxRem - allocated[item.index];
        allocated[item.index] = item.maxRem;
      }
      const clampedSet = new Set(clamped.map((item) => item.index));
      active = active.filter((item) => !clampedSet.has(item.index));
    } else {
      for (const item of active) {
        allocated[item.index] += (budget * item.weight) / totalWeight;
      }
      remaining = 0;
    }
  }
  return visible.map((column, index) => {
    const meta = column.meta as DataTableColumnMeta | undefined;
    if (meta?.widthRem === undefined || allocated[index] <= bases[index]) {
      return column;
    }
    return {
      ...column,
      meta: {
        ...meta,
        widthRem: Number(allocated[index].toFixed(2)),
      } satisfies DataTableColumnMeta,
    };
  });
}

export function CatalogDisplayOptions<T = unknown>({
  prefs,
  update,
  columns,
}: ReturnType<typeof useCatalogPreferences> & {
  columns?: readonly ColumnDef<T, unknown>[];
}) {
  const intl = useIntl();
  const title = intl.formatMessage({
    id: 'pages.table.displayOptions',
    defaultMessage: 'Table settings',
  });
  const availableOptions = columns
    ? options.filter(({ aliases }) =>
        columns.some((column) => aliases.includes(getDataListColumnId(column))),
      )
    : options;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type='button' variant='outline' size='icon' title={title} aria-label={title}>
          <Settings2 className='size-4' />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align='end'
        className='w-[min(22rem,calc(100vw-2rem))] max-h-[var(--radix-popover-content-available-height)] overflow-y-auto p-4'
      >
        <div className='mb-3 flex items-center justify-between gap-3'>
          <h2 className='text-base font-semibold'>{title}</h2>
          <Button type='button' size='xs' variant='ghost' onClick={() => update(defaults)}>
            <FormattedMessage id='pages.button.reset' defaultMessage='Reset' />
          </Button>
        </div>
        <label className='flex items-center gap-2 pb-3 text-sm'>
          <Checkbox
            checked={prefs.compact}
            onCheckedChange={(checked) => update({ ...prefs, compact: checked === true })}
          />
          <FormattedMessage id='pages.table.compact' defaultMessage='Compact rows' />
        </label>
        <div className='space-y-2 border-t pt-3'>
          <p className='text-muted-foreground text-xs'>
            <FormattedMessage
              id='pages.table.widthHint'
              defaultMessage='Choose columns and widths. On smaller screens, names, versions and resized columns take priority.'
            />
          </p>
          {availableOptions.map(({ field, widthRem, header }) => {
            const visible = !prefs.hidden.includes(field);
            return (
              <div key={field} className='grid grid-cols-[minmax(0,1fr)_6rem] items-center gap-3'>
                <label className='flex items-center gap-2 text-sm'>
                  <Checkbox
                    checked={visible}
                    onCheckedChange={(checked) =>
                      update({
                        ...prefs,
                        hidden: checked
                          ? prefs.hidden.filter((id) => id !== field)
                          : [...prefs.hidden, field],
                      })
                    }
                  />
                  {header()}
                </label>
                <label className='flex'>
                  <span className='sr-only'>
                    {header()}{' '}
                    <FormattedMessage id='pages.table.columnWidth' defaultMessage='Column width' />
                  </span>
                  <input
                    type='range'
                    min={3}
                    max={field === 'index' ? 8 : 32}
                    step={0.5}
                    className='accent-primary w-full disabled:opacity-40'
                    disabled={!visible}
                    value={prefs.widths[field] ?? widthRem}
                    onChange={(e) =>
                      update({
                        ...prefs,
                        widths: { ...prefs.widths, [field]: e.target.valueAsNumber },
                      })
                    }
                  />
                </label>
              </div>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
