import { Languages, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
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
import { ActionTooltip } from '@/components/ui/tooltip';
import { cn } from '@/lib/cn';
import {
  CANONICAL_CONTENT_LANGUAGE,
  getAuthoringLanguageOptions,
} from '@/services/general/contentLanguageRegistry';
import { getLang } from '@/services/general/util';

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

  const preferredLang = getLang(locale);
  const defaultLang = entries.some((entry) => entry['@xml:lang'] === preferredLang)
    ? preferredLang
    : entries[0]['@xml:lang'];

  const [selectedLang, setSelectedLang] = useState(defaultLang);
  const [showAll, setShowAll] = useState(false);

  const activeIndex = Math.max(
    0,
    entries.findIndex((entry) => entry['@xml:lang'] === selectedLang),
  );
  const activeEntry = entries[activeIndex];
  const activeLang = activeEntry['@xml:lang'];
  const activeInputId = `${idPrefix}-${activeIndex}`;

  const updateEntry = (index: number, patch: Partial<MultiLangEntry>) => {
    const next = entries.map((entry, idx) => (idx === index ? { ...entry, ...patch } : entry));
    onChange(next);
  };

  const addEntry = (langCode: string) => {
    onChange([...entries, { '@xml:lang': langCode, '#text': '' }]);
    setSelectedLang(langCode);
  };

  const removeEntry = (index: number) => {
    const next = entries.filter((_, idx) => idx !== index);
    onChange(next);
    if (next.length > 0 && !next.some((entry) => entry['@xml:lang'] === selectedLang)) {
      setSelectedLang(next[0]['@xml:lang']);
    }
  };

  const deleteLabel = intl.formatMessage({
    id: 'pages.button.delete',
    defaultMessage: 'Delete',
  });
  const toggleAllLabel = showAll
    ? intl.formatMessage({ id: 'pages.lang.singleMode', defaultMessage: 'Compact view' })
    : intl.formatMessage({ id: 'pages.lang.showAll', defaultMessage: 'All languages' });

  const renderControl = (entry: MultiLangEntry, index: number) => {
    const inputId = `${idPrefix}-${index}`;
    const useTextarea = multiline || entry['#text'].length > 80;
    if (useTextarea) {
      return (
        <Textarea
          id={inputId}
          rows={multiline ? 3 : 2}
          disabled={disabled}
          value={entry['#text']}
          onChange={(event) => updateEntry(index, { '#text': event.target.value })}
          aria-invalid={Boolean(error)}
          className='min-h-[60px] flex-1'
        />
      );
    }
    return (
      <Input
        id={inputId}
        disabled={disabled}
        value={entry['#text']}
        onChange={(event) => updateEntry(index, { '#text': event.target.value })}
        aria-invalid={Boolean(error)}
        className='flex-1'
      />
    );
  };

  const canRemoveActive =
    !disabled && entries.length > 1 && activeLang !== CANONICAL_CONTENT_LANGUAGE;

  return (
    <div data-slot='multi-lang-field' className={cn('flex flex-col gap-1.5', className)}>
      <div className='flex min-h-6 flex-wrap items-center justify-between gap-2'>
        <Label htmlFor={activeInputId}>
          {label}
          {required && <span className='text-destructive ml-0.5'>*</span>}
        </Label>

        <div className='flex flex-wrap items-center gap-1'>
          {!showAll && (
            <div className='bg-muted/70 inline-flex items-center gap-0.5 rounded-md p-0.5'>
              {entries.map((entry) => {
                const code = entry['@xml:lang'];
                const isActive = code === activeLang;
                const populated = entry['#text'].trim().length > 0;
                return (
                  <button
                    key={code}
                    type='button'
                    onClick={() => setSelectedLang(code)}
                    aria-pressed={isActive}
                    className={cn(
                      'inline-flex h-5 items-center gap-1 rounded-sm px-1.5 font-mono text-[0.6875rem] uppercase transition-colors',
                      isActive
                        ? 'bg-background text-foreground font-semibold shadow-2xs'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <span>{code}</span>
                    <span
                      aria-hidden='true'
                      className={cn(
                        'size-1.5 rounded-full',
                        populated ? 'bg-primary' : 'bg-muted-foreground/35',
                      )}
                    />
                  </button>
                );
              })}
            </div>
          )}

          {!showAll && canRemoveActive && (
            <ActionTooltip label={deleteLabel}>
              <Button
                variant='ghost'
                size='xs'
                className='size-6 px-0'
                onClick={() => removeEntry(activeIndex)}
                aria-label={deleteLabel}
              >
                <Trash2 className='text-muted-foreground size-3.5' />
              </Button>
            </ActionTooltip>
          )}

          {!disabled && nextAvailable && (
            <Button
              variant='ghost'
              size='xs'
              className='h-6 px-1.5 text-xs'
              onClick={() => addEntry(nextAvailable.value)}
            >
              <Plus className='size-3.5' />
              <FormattedMessage id='pages.button.add' defaultMessage='Add' />
            </Button>
          )}

          <ActionTooltip label={toggleAllLabel}>
            <Button
              variant={showAll ? 'secondary' : 'ghost'}
              size='xs'
              className='size-6 px-0'
              onClick={() => setShowAll((prev) => !prev)}
              aria-label={toggleAllLabel}
              aria-pressed={showAll}
            >
              <Languages className='size-3.5' />
            </Button>
          </ActionTooltip>
        </div>
      </div>

      {!showAll ? (
        renderControl(activeEntry, activeIndex)
      ) : (
        <div className='flex flex-col gap-2'>
          {entries.map((entry, index) => {
            const langCode = entry['@xml:lang'];
            const canRemove =
              !disabled && entries.length > 1 && langCode !== CANONICAL_CONTENT_LANGUAGE;
            return (
              <div key={`${langCode}-${index}`} className='flex items-start gap-2'>
                <Select
                  disabled={disabled}
                  value={langCode}
                  onValueChange={(nextLang) => {
                    updateEntry(index, { '@xml:lang': nextLang });
                    if (index === activeIndex) setSelectedLang(nextLang);
                  }}
                >
                  <SelectTrigger
                    className='w-32 shrink-0'
                    aria-label={`${label} ${intl.formatMessage({
                      id: 'pages.lang.select',
                      defaultMessage: 'Select a language',
                    })} ${index + 1}`}
                  >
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

                {renderControl(entry, index)}

                {canRemove && (
                  <ActionTooltip label={deleteLabel}>
                    <Button
                      variant='ghost'
                      size='icon-sm'
                      onClick={() => removeEntry(index)}
                      aria-label={deleteLabel}
                    >
                      <Trash2 className='text-muted-foreground size-4' />
                    </Button>
                  </ActionTooltip>
                )}
              </div>
            );
          })}
        </div>
      )}

      {error && <p className='text-destructive text-xs'>{error}</p>}
    </div>
  );
}

export function hasMultiLangContent(value?: MultiLangEntry[] | MultiLangEntry | null): boolean {
  const list = Array.isArray(value) ? value : value ? [value] : [];
  return list.some((entry) => Boolean(entry?.['#text']?.trim()));
}

export function MultiLangDisplay({
  value,
  emptyText = '-',
}: {
  value?: MultiLangEntry[] | MultiLangEntry | null;
  emptyText?: string;
}) {
  const { locale } = useAppLocale();
  const preferredLang = getLang(locale);
  const list = Array.isArray(value) ? value : value ? [value] : [];
  const populated = list.filter((entry) => entry?.['#text']?.trim());
  if (populated.length === 0) {
    return <span className='text-muted-foreground text-sm'>{emptyText}</span>;
  }
  if (populated.length === 1) {
    return <span className='text-sm leading-relaxed'>{populated[0]['#text']}</span>;
  }
  const ordered = [...populated].sort((a, b) =>
    a['@xml:lang'] === preferredLang ? -1 : b['@xml:lang'] === preferredLang ? 1 : 0,
  );
  return (
    <div className='flex flex-col gap-1'>
      {ordered.map((entry, idx) => (
        <div
          key={`${entry['@xml:lang']}-${idx}`}
          className='flex items-baseline gap-1.5 text-sm leading-snug'
        >
          <Badge
            variant='outline'
            className='shrink-0 px-1 py-0 font-mono text-[0.6875rem] uppercase'
          >
            {entry['@xml:lang']}
          </Badge>
          <span className={cn(idx > 0 && 'text-muted-foreground')}>{entry['#text']}</span>
        </div>
      ))}
    </div>
  );
}
