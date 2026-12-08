import { Check, ChevronDown, ChevronRight, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/cn';

export interface TaxonomyNode {
  id?: string;
  value: string;
  label: string;
  children?: TaxonomyNode[];
}

export interface TaxonomySelection {
  ids: string[];
  values: string[];
  labels: string[];
}

export interface TaxonomyCascaderProps {
  options: TaxonomyNode[];
  value?: TaxonomySelection;
  onChange: (next: TaxonomySelection) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}

const EMPTY_SELECTION: TaxonomySelection = { ids: [], values: [], labels: [] };

export function flattenTaxonomyPaths(
  nodes: TaxonomyNode[],
  prefix: TaxonomySelection = EMPTY_SELECTION,
): TaxonomySelection[] {
  const results: TaxonomySelection[] = [];
  for (const node of nodes) {
    const current: TaxonomySelection = {
      ids: [...prefix.ids, node.id ?? node.value],
      values: [...prefix.values, node.value],
      labels: [...prefix.labels, node.label],
    };
    results.push(current);
    if (node.children?.length) {
      results.push(...flattenTaxonomyPaths(node.children, current));
    }
  }
  return results;
}

export function buildCascaderColumns(
  rootOptions: TaxonomyNode[],
  activeValues: string[],
): TaxonomyNode[][] {
  const columns: TaxonomyNode[][] = [rootOptions];
  let currentLevel = rootOptions;
  for (const selectedValue of activeValues) {
    const match = currentLevel.find((node) => node.value === selectedValue);
    if (!match?.children?.length) break;
    columns.push(match.children);
    currentLevel = match.children;
  }
  return columns;
}

export function TaxonomyCascader({
  options,
  value = EMPTY_SELECTION,
  onChange,
  placeholder,
  disabled = false,
  className,
}: TaxonomyCascaderProps) {
  const intl = useIntl();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [pending, setPending] = useState<TaxonomySelection>(value);

  const flatPaths = useMemo(() => flattenTaxonomyPaths(options), [options]);

  const filteredPaths = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return [];
    return flatPaths.filter((path) => path.labels.join(' / ').toLowerCase().includes(normalized));
  }, [flatPaths, query]);

  const columns = useMemo(
    () => buildCascaderColumns(options, pending.values),
    [options, pending.values],
  );

  const displayPath = value.labels.join(' / ');

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      setPending(value);
      setQuery('');
    }
  };

  const handlePickAtLevel = (level: number, node: TaxonomyNode) => {
    setPending({
      ids: [...pending.ids.slice(0, level), node.id ?? node.value],
      values: [...pending.values.slice(0, level), node.value],
      labels: [...pending.labels.slice(0, level), node.label],
    });
  };

  const handleApply = () => {
    onChange(pending);
    setOpen(false);
  };

  const handleClear = () => {
    setPending(EMPTY_SELECTION);
    onChange(EMPTY_SELECTION);
    setOpen(false);
  };

  const triggerButton = (
    <button
      type='button'
      disabled={disabled}
      className={cn(
        'border-input bg-background text-foreground focus-visible:border-ring focus-visible:ring-ring/50 flex h-9 w-full items-center justify-between gap-2 rounded-lg border px-3 text-left text-sm transition-colors outline-none focus-visible:ring-3 disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
    >
      <span className={cn('truncate', !displayPath && 'text-muted-foreground')}>
        {displayPath ||
          placeholder ||
          intl.formatMessage({ id: 'pages.button.select', defaultMessage: 'Select' })}
      </span>
      <ChevronDown className='text-muted-foreground size-4 shrink-0' />
    </button>
  );

  return (
    <TooltipProvider>
      <Popover open={open} onOpenChange={handleOpenChange}>
        {displayPath ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <PopoverTrigger asChild>{triggerButton}</PopoverTrigger>
            </TooltipTrigger>
            <TooltipContent>{displayPath}</TooltipContent>
          </Tooltip>
        ) : (
          <PopoverTrigger asChild>{triggerButton}</PopoverTrigger>
        )}

        <PopoverContent className='w-auto max-w-[92vw] min-w-80 p-3'>
          <div className='flex flex-col gap-2.5'>
            <div className='relative'>
              <Search className='text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2' />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={intl.formatMessage({
                  id: 'component.globalHeader.search',
                  defaultMessage: 'Search',
                })}
                className='h-8 pl-8 text-xs'
              />
            </div>

            {query.trim() ? (
              <div className='max-h-56 overflow-y-auto'>
                {filteredPaths.length === 0 ? (
                  <p className='text-muted-foreground py-6 text-center text-xs'>-</p>
                ) : (
                  <div className='flex flex-col gap-0.5'>
                    {filteredPaths.map((path) => {
                      const pathKey = path.values.join('/');
                      const isSelected = pending.values.join('/') === pathKey;
                      return (
                        <button
                          key={pathKey}
                          type='button'
                          onClick={() => setPending(path)}
                          className={cn(
                            'hover:bg-accent flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs',
                            isSelected && 'bg-primary-subtle text-primary font-medium',
                          )}
                        >
                          <span className='truncate'>{path.labels.join(' / ')}</span>
                          {isSelected && <Check className='size-3.5 shrink-0' />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <div className='flex max-w-[85vw] divide-x overflow-x-auto'>
                {columns.map((nodes, level) => (
                  <div
                    key={`col-${level}`}
                    className='max-h-56 min-w-44 overflow-y-auto px-1 first:pl-0 last:pr-0'
                  >
                    {nodes.map((node) => {
                      const isSelected = pending.values[level] === node.value;
                      return (
                        <button
                          key={node.value}
                          type='button'
                          onClick={() => handlePickAtLevel(level, node)}
                          className={cn(
                            'hover:bg-accent flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs',
                            isSelected && 'bg-primary-subtle text-primary font-medium',
                          )}
                        >
                          <span className='truncate'>{node.label}</span>
                          {node.children?.length ? (
                            <ChevronRight className='text-muted-foreground size-3.5 shrink-0' />
                          ) : isSelected ? (
                            <Check className='size-3.5 shrink-0' />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}

            <div className='border-border flex items-center justify-between gap-2 border-t pt-2'>
              <span className='text-muted-foreground max-w-xs truncate text-xs'>
                {pending.labels.join(' / ') || '-'}
              </span>
              <div className='flex items-center gap-1.5'>
                <Button variant='ghost' size='xs' onClick={handleClear}>
                  <X className='size-3' />
                  <FormattedMessage id='pages.button.clear' defaultMessage='Clear' />
                </Button>
                <Button size='xs' onClick={handleApply}>
                  <FormattedMessage id='pages.button.confirm' defaultMessage='Confirm' />
                </Button>
              </div>
            </div>
          </div>
        </PopoverContent>
      </Popover>
    </TooltipProvider>
  );
}
