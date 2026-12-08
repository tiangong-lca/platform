import { ExternalLink, Link2, RefreshCw, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';

import { useAppLocale } from '@/app/providers/AppIntlProvider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/cn';
import { getLangText } from '@/services/general/util';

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
  const [pickerOpen, setPickerOpen] = useState(false);
  const [updating, setUpdating] = useState(false);

  const lang = locale === 'zh-CN' ? 'zh' : 'en';
  const refId = value?.['@refObjectId'];
  const refVersion = value?.['@version'];
  const shortDesc = getLangText(value?.['common:shortDescription'], lang);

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
      <div className='flex items-center justify-between gap-2'>
        <Label>
          {label}
          {required && <span className='text-destructive ml-0.5'>*</span>}
        </Label>
        {!disabled && (
          <div className='flex items-center gap-1'>
            {renderPicker && (
              <Button variant='outline' size='xs' onClick={() => setPickerOpen(true)}>
                <Link2 className='size-3.5' />
                {refId ? (
                  <FormattedMessage id='pages.button.reselect' defaultMessage='Reselect' />
                ) : (
                  <FormattedMessage id='pages.button.select' defaultMessage='Select' />
                )}
              </Button>
            )}
            {refId && onUpdateLatest && (
              <Button
                variant='ghost'
                size='xs'
                disabled={updating}
                onClick={() => void handleUpdateLatest(onUpdateLatest)}
              >
                <RefreshCw className={cn('size-3.5', updating && 'animate-spin')} />
                <FormattedMessage
                  id='pages.button.updateReference'
                  defaultMessage='Update Reference'
                />
              </Button>
            )}
            {refId && onChange && (
              <Button
                variant='ghost'
                size='icon-sm'
                onClick={() => onChange(null)}
                aria-label={intl.formatMessage({
                  id: 'pages.button.clear',
                  defaultMessage: 'Clear',
                })}
              >
                <X className='text-muted-foreground size-3.5' />
              </Button>
            )}
          </div>
        )}
      </div>

      <div
        className={cn(
          'border-border bg-muted/30 flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm',
          error && 'border-destructive',
        )}
      >
        {refId ? (
          <>
            <div className='min-w-0 flex-1'>
              <p className='truncate font-medium'>
                {shortDesc && shortDesc !== '-' ? shortDesc : refId}
              </p>
              <div className='text-muted-foreground mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-xs'>
                <span className='truncate'>{refId}</span>
                {refVersion && (
                  <Badge variant='outline' className='font-mono text-[10px]'>
                    {refVersion}
                  </Badge>
                )}
              </div>
            </div>
            {onView && value && (
              <Button
                variant='ghost'
                size='icon-sm'
                onClick={() => onView(value)}
                aria-label={intl.formatMessage({ id: 'pages.button.view', defaultMessage: 'View' })}
              >
                <ExternalLink className='size-4' />
              </Button>
            )}
          </>
        ) : (
          <span className='text-muted-foreground text-xs'>-</span>
        )}
      </div>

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
