import { Plus, Trash2 } from 'lucide-react';
import { FormattedMessage, useIntl } from 'react-intl';

import { useAppLocale } from '@/app/providers/AppIntlProvider';
import {
  addDefaultLanguageEntries,
  getDefaultLanguagesForLocale,
} from '@/components/LangTextItem/defaults';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/cn';
import {
  CANONICAL_CONTENT_LANGUAGE,
  getAuthoringLanguageOptions,
} from '@/services/general/contentLanguageRegistry';

export interface MultiLangEntry {
  '@xml:lang': string;
  '#text': string;
}

export interface MultiLangFieldProps {
  label: string;
  value?: MultiLangEntry[];
  onChange: (next: MultiLangEntry[]) => void;
  multiline?: boolean;
  required?: boolean;
  disabled?: boolean;
  error?: string;
  idPrefix?: string;
  className?: string;
}

export function normalizeMultiLangEntries(
  value: MultiLangEntry[] | undefined,
  locale?: string,
): MultiLangEntry[] {
  const source = Array.isArray(value) ? value : [];
  if (source.length > 0) return source;
  const seeded = addDefaultLanguageEntries([], getDefaultLanguagesForLocale(locale));
  return seeded.map((entry) => ({
    '@xml:lang': String(entry['@xml:lang']),
    '#text': '',
  }));
}

export function MultiLangField({
  label,
  value,
  onChange,
  multiline = false,
  required = false,
  disabled = false,
  error,
  idPrefix = 'lang-field',
  className,
}: MultiLangFieldProps) {
  const intl = useIntl();
  const { locale } = useAppLocale();
  const options = getAuthoringLanguageOptions();
  const entries = normalizeMultiLangEntries(value, locale);
  const usedLanguages = new Set(entries.map((entry) => entry['@xml:lang']));
  const nextAvailable = options.find((opt) => !usedLanguages.has(opt.value));

  const updateEntry = (index: number, patch: Partial<MultiLangEntry>) => {
    const next = entries.map((entry, idx) => (idx === index ? { ...entry, ...patch } : entry));
    onChange(next);
  };

  const addEntry = (langCode: string) => {
    onChange([...entries, { '@xml:lang': langCode, '#text': '' }]);
  };

  const removeEntry = (index: number) => {
    onChange(entries.filter((_, idx) => idx !== index));
  };

  return (
    <div data-slot='multi-lang-field' className={cn('flex flex-col gap-2', className)}>
      <div className='flex items-center justify-between gap-2'>
        <Label>
          {label}
          {required && <span className='text-destructive ml-0.5'>*</span>}
        </Label>
        {!disabled && nextAvailable && (
          <Button variant='ghost' size='xs' onClick={() => addEntry(nextAvailable.value)}>
            <Plus className='size-3.5' />
            <FormattedMessage id='pages.button.add' defaultMessage='Add' />
          </Button>
        )}
      </div>

      <div className='flex flex-col gap-2'>
        {entries.map((entry, index) => {
          const langCode = entry['@xml:lang'];
          const inputId = `${idPrefix}-${index}`;
          const canRemove =
            !disabled && entries.length > 1 && langCode !== CANONICAL_CONTENT_LANGUAGE;
          return (
            <div key={`${langCode}-${index}`} className='flex items-start gap-2'>
              <Select
                disabled={disabled}
                value={langCode}
                onValueChange={(nextLang) => updateEntry(index, { '@xml:lang': nextLang })}
              >
                <SelectTrigger className='w-32 shrink-0' aria-label={`${label} language ${index}`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {options.map((opt) => (
                    <SelectItem
                      key={opt.value}
                      value={opt.value}
                      disabled={opt.value !== langCode && usedLanguages.has(opt.value)}
                    >
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {multiline ? (
                <Textarea
                  id={inputId}
                  disabled={disabled}
                  value={entry['#text']}
                  onChange={(event) => updateEntry(index, { '#text': event.target.value })}
                  aria-invalid={Boolean(error)}
                  className='flex-1'
                />
              ) : (
                <Input
                  id={inputId}
                  disabled={disabled}
                  value={entry['#text']}
                  onChange={(event) => updateEntry(index, { '#text': event.target.value })}
                  aria-invalid={Boolean(error)}
                  className='flex-1'
                />
              )}

              {canRemove && (
                <Button
                  variant='ghost'
                  size='icon-sm'
                  onClick={() => removeEntry(index)}
                  aria-label={intl.formatMessage({
                    id: 'pages.button.delete',
                    defaultMessage: 'Delete',
                  })}
                >
                  <Trash2 className='text-muted-foreground size-4' />
                </Button>
              )}
            </div>
          );
        })}
      </div>

      {error && <p className='text-destructive text-xs'>{error}</p>}
    </div>
  );
}

export function MultiLangDisplay({
  value,
  emptyText = '-',
}: {
  value?: MultiLangEntry[] | MultiLangEntry | null;
  emptyText?: string;
}) {
  const list = Array.isArray(value) ? value : value ? [value] : [];
  const populated = list.filter((entry) => entry?.['#text']?.trim());
  if (populated.length === 0) {
    return <span className='text-muted-foreground text-sm'>{emptyText}</span>;
  }
  return (
    <div className='flex flex-col gap-1'>
      {populated.map((entry, idx) => (
        <div key={`${entry['@xml:lang']}-${idx}`} className='flex items-baseline gap-2 text-sm'>
          <Badge variant='outline' className='font-mono text-[10px] uppercase'>
            {entry['@xml:lang']}
          </Badge>
          <span>{entry['#text']}</span>
        </div>
      ))}
    </div>
  );
}
