import { ExternalLink, Link2, RefreshCw, X } from 'lucide-react';
import { useContext, useId, useState, type ReactNode } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';

import { FormLanguageContext } from './MultiLangField';
import { useAppLocale } from '@/app/providers/AppIntlProvider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { ActionTooltip } from '@/components/ui/tooltip';
import { cn } from '@/lib/cn';
import { getLang, getLangText } from '@/services/general/util';

export interface TidasReferenceValue {
  '@refObjectId'?: string;
  '@version'?: string;
  '@type'?: string;
  '@uri'?: string;
  'common:shortDescription'?: unknown;
}

export interface ReferencePickerFieldProps {
  label: string;
  value?: TidasReferenceValue | null;
  onChange?: (next: TidasReferenceValue | null) => void;
  onUpdateLatest?: () => Promise<void> | void;
  onView?: (ref: TidasReferenceValue) => void;
  renderPicker?: (controls: {
    open: boolean;
    onClose: () => void;
    onSelect: (next: TidasReferenceValue) => void;
  }) => ReactNode;
  required?: boolean;
  disabled?: boolean;
  error?: string;
  className?: string;
}

export function ReferencePickerField({
  label,
  value,
  onChange,
  onUpdateLatest,
  onView,
  renderPicker,
  required = false,
  disabled = false,
  error,
  className,
}: ReferencePickerFieldProps) {
  const intl = useIntl();
  const { locale } = useAppLocale();
  const triggerId = useId();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [updating, setUpdating] = useState(false);

  const lang = useContext(FormLanguageContext)?.primary ?? getLang(locale);
  const refId = value?.['@refObjectId'];
  const refVersion = value?.['@version'];
  const shortDesc = getLangText(value?.['common:shortDescription'], lang);
  const updateRefLabel = intl.formatMessage({
    id: 'pages.button.updateReference',
    defaultMessage: 'Update Reference',
  });
  const clearLabel = intl.formatMessage({
    id: 'pages.button.clear',
    defaultMessage: 'Clear',
  });
  const viewLabel = intl.formatMessage({
    id: 'pages.button.view',
    defaultMessage: 'View',
  });
  const reselectLabel = intl.formatMessage({
    id: 'pages.button.reselect',
    defaultMessage: 'Reselect',
  });
  const selectLabel = intl.formatMessage({
    id: 'pages.button.select',
    defaultMessage: 'Select',
  });

  const handleUpdateLatest = async (updater: () => Promise<void> | void) => {
    setUpdating(true);
    try {
      await updater();
    } finally {
      setUpdating(false);
    }
  };

  return (
    <div data-slot='reference-picker-field' className={cn('flex flex-col gap-1.5', className)}>
      <Label htmlFor={triggerId}>
        {label}
        {required && <span className='text-destructive ml-0.5'>*</span>}
      </Label>

      {refId ? (
        <div
          className={cn(
            'border-border bg-muted/25 flex min-h-9 items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-sm',
            error && 'border-destructive',
          )}
        >
          <div className='min-w-0 flex-1'>
            <div className='flex items-center gap-1.5'>
              <span
                className='truncate text-sm font-medium'
                title={shortDesc && shortDesc !== '-' ? shortDesc : refId}
              >
                {shortDesc && shortDesc !== '-' ? shortDesc : refId}
              </span>
              {refVersion && (
                <Badge
                  variant='outline'
                  className='shrink-0 px-1.5 py-0 font-mono text-[0.6875rem]'
                >
                  {refVersion}
                </Badge>
              )}
              {shortDesc && shortDesc !== '-' && (
                <span
                  title={refId}
                  className='text-muted-foreground max-w-24 shrink-0 truncate font-mono text-xs max-sm:hidden'
                >
                  {refId}
                </span>
              )}
            </div>
          </div>

          <div className='flex shrink-0 items-center gap-0.5'>
            {!disabled && renderPicker && (
              <ActionTooltip label={reselectLabel}>
                <Button
                  id={triggerId}
                  variant='ghost'
                  size='icon-sm'
                  onClick={() => setPickerOpen(true)}
                  aria-label={reselectLabel}
                >
                  <Link2 className='size-3.5' />
                </Button>
              </ActionTooltip>
            )}
            {!disabled && onUpdateLatest && (
              <ActionTooltip label={updateRefLabel}>
                <Button
                  variant='ghost'
                  size='icon-sm'
                  disabled={updating}
                  onClick={() => void handleUpdateLatest(onUpdateLatest)}
                  aria-label={updateRefLabel}
                >
                  <RefreshCw className={cn('size-3.5', updating && 'animate-spin')} />
                </Button>
              </ActionTooltip>
            )}
            {onView && value && (
              <ActionTooltip label={viewLabel}>
                <Button
                  variant='ghost'
                  size='icon-sm'
                  onClick={() => onView(value)}
                  aria-label={viewLabel}
                >
                  <ExternalLink className='size-3.5' />
                </Button>
              </ActionTooltip>
            )}
            {!disabled && onChange && (
              <ActionTooltip label={clearLabel}>
                <Button
                  variant='ghost'
                  size='icon-sm'
                  onClick={() => onChange(null)}
                  aria-label={clearLabel}
                >
                  <X className='text-muted-foreground size-3.5' />
                </Button>
              </ActionTooltip>
            )}
          </div>
        </div>
      ) : !disabled && renderPicker ? (
        <button
          id={triggerId}
          type='button'
          aria-label={selectLabel}
          onClick={() => setPickerOpen(true)}
          className={cn(
            'border-input bg-background text-muted-foreground hover:border-primary/50 hover:text-foreground focus-visible:border-ring focus-visible:ring-ring/50 flex h-9 w-full items-center gap-2 rounded-lg border border-dashed px-3 text-left text-sm transition-colors outline-none focus-visible:ring-3',
            error && 'border-destructive',
          )}
        >
          <Link2 className='size-3.5 shrink-0' />
          <span className='truncate'>
            <FormattedMessage id='pages.button.select' defaultMessage='Select' />
          </span>
        </button>
      ) : (
        <div
          id={triggerId}
          className={cn(
            'border-border bg-muted/20 text-muted-foreground flex h-9 items-center rounded-lg border px-3 text-sm',
            error && 'border-destructive',
          )}
        >
          -
        </div>
      )}

      {error && <p className='text-destructive text-xs'>{error}</p>}

      {renderPicker?.({
        open: pickerOpen,
        onClose: () => setPickerOpen(false),
        onSelect: (next) => {
          onChange?.(next);
          setPickerOpen(false);
        },
      })}
    </div>
  );
}
