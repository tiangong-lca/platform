import { Check, ChevronDown, ChevronUp, Languages } from 'lucide-react';
import { createContext, useContext, useId, useMemo, useState, type ReactNode } from 'react';
import { useIntl } from 'react-intl';

import { APP_LOCALE_MESSAGES } from '@/app/providers/AppIntlProvider';
import {
  CANONICAL_SOURCE_APP_LOCALE,
  normalizeSupportedAppLocale,
} from '@/services/general/localeRegistry';
import type { RuntimeIntlShapeLike } from '@/services/general/runtimeLocale';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/cn';
import {
  getLanguageDisplayName,
  resolveContentLanguages,
  getAuthoringLanguageOptions,
} from '@/services/general/contentLanguageRegistry';
import { getLang, getLangList } from '@/services/general/util';

export type ReadingChoice = { primary: string; compare?: string[] };
export const ReadingContext = createContext<ReadingChoice | null>(null);

type Translation = { code: string; text: string };

function translation(row: Record<string, unknown>): Translation | undefined {
  const text = row['#text'];
  const language = row['@xml:lang'];
  if (typeof text !== 'string' || !text.trim() || text.trim() === '-') return;
  return { code: typeof language === 'string' ? language.trim().toLowerCase() : '', text };
}

export function translations(value: unknown): Translation[] {
  const rows = getLangList(typeof value === 'string' ? { '#text': value } : value);
  return rows.flatMap((row: Record<string, unknown> | null) => (row && translation(row)) || []);
}

// Inspect only populated language rows in the loaded record, including inactive tabs.
// Never treat a missing translation, reference code, or UI label as a translation.
function languagesIn(record: unknown) {
  const languages = new Set<string>();
  function visit(node: unknown) {
    if (!node || typeof node !== 'object') return;
    const row = node as Record<string, unknown>;
    if ('@xml:lang' in row) {
      const entry = translation(row);
      if (entry?.code) languages.add(entry.code);
      return;
    }
    Object.values(row).forEach(visit);
  }
  visit(record);
  return Array.from(languages);
}

function preferred(codes: string[], requested: string) {
  return (
    [requested, ...resolveContentLanguages(requested)].find((code) => codes.includes(code)) ??
    codes[0]
  );
}

// Only controlled vocabulary labels use the data language. Form chrome still uses useIntl().
export function datasetOptionIntl(language: string): RuntimeIntlShapeLike {
  const locale = normalizeSupportedAppLocale(language) ?? CANONICAL_SOURCE_APP_LOCALE;
  return {
    locale,
    formatMessage: ({ id, defaultMessage }) =>
      APP_LOCALE_MESSAGES[locale][id] ||
      APP_LOCALE_MESSAGES[CANONICAL_SOURCE_APP_LOCALE][id] ||
      defaultMessage ||
      id,
  };
}

export function useDatasetOptionIntl(language?: string) {
  const intl = useIntl();
  const reading = useContext(ReadingContext);
  return datasetOptionIntl(language ?? reading?.primary ?? intl.locale);
}

export function useDatasetReading(record: unknown, initial?: ReadingChoice, editing = false) {
  const intl = useIntl();
  const locale = getLang(intl.locale);
  const available = useMemo(
    () =>
      editing
        ? getAuthoringLanguageOptions().map((option) => String(option.value))
        : languagesIn(record),
    [record, editing],
  );
  const [override, setOverride] = useState<{ record: unknown; choice: ReadingChoice }>();
  const choice = override && override.record === record ? override.choice : initial;
  // Even an English-only record can have translated classifications and enum values.
  // Keep the requested presentation language and mark fallback text with its actual language.
  const languages = useMemo(
    () => (available.length && !available.includes(locale) ? [locale, ...available] : available),
    [available, locale],
  );
  const primary = preferred(languages, choice?.primary ?? locale) ?? locale;
  const compare = useMemo(
    () => choice?.compare?.filter((code) => code !== primary && available.includes(code)) ?? [],
    [choice, available, primary],
  );
  const lang = getLang(primary);
  return {
    scope: record,
    available,
    lang,
    options: datasetOptionIntl(lang),
    languages,
    primary,
    compare,
    editing,
    change: (next: ReadingChoice) => setOverride({ record, choice: next }),
  };
}

export type DatasetReading = ReturnType<typeof useDatasetReading>;

export function useDatasetEditing(state: { initialReading?: ReadingChoice } | null) {
  return useDatasetReading(state, state?.initialReading, true);
}

export function ReadingMenu({
  available,
  languages,
  primary,
  compare,
  editing,
  change,
}: DatasetReading) {
  const intl = useIntl();
  const [open, setOpen] = useState(false);
  if (!languages.length) return null;
  const label = editing
    ? intl.formatMessage({ id: 'pages.detail.editLanguage', defaultMessage: 'Editing language' })
    : intl.formatMessage({
        id: 'pages.detail.dataLanguage',
        defaultMessage: 'Data language',
      });
  const comparisonLabel = intl.formatMessage({
    id: 'pages.detail.compareLanguage',
    defaultMessage: 'Comparison language',
  });
  const name = (code: string) => getLanguageDisplayName(code, intl.locale);
  const others = available.filter((code) => code !== primary);
  if (languages.length === 1)
    return (
      <span
        title={label}
        className='text-muted-foreground inline-flex h-8 items-center gap-1.5 px-2 text-sm'
      >
        <Languages className='size-4' />
        {name(primary)}
      </span>
    );
  const summary = compare.length ? [primary, ...compare].join(' / ').toUpperCase() : name(primary);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type='button'
          variant='outline'
          size='sm'
          title={label}
          aria-label={label + ' · ' + summary}
        >
          <Languages className='size-4' />
          <span className='max-w-32 truncate max-sm:hidden'>{summary}</span>
          <span className='max-w-24 truncate uppercase sm:hidden'>
            {compare.length ? summary : primary}
          </span>
          <ChevronDown className='size-3.5' />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align='end'
        aria-label={label}
        className='max-h-[min(28rem,75dvh)] w-56 overflow-y-auto p-1.5'
      >
        <div className='text-muted-foreground px-2.5 py-1.5 text-xs font-medium'>{label}</div>
        {languages.map((code) => (
          <Button
            key={code}
            variant='ghost'
            type='button'
            size='sm'
            aria-pressed={code === primary}
            className='w-full justify-between aria-pressed:text-link aria-pressed:bg-primary-subtle'
            onClick={() => {
              change({
                primary: code,
                compare: compare.map((item) => (item === code ? primary : item)),
              });
              setOpen(false);
            }}
          >
            {name(code)}
            {code === primary && <Check className='size-4' />}
          </Button>
        ))}
        {others.length > 0 && (
          <div
            role='group'
            aria-label={comparisonLabel}
            className='mt-1.5 flex flex-wrap gap-1.5 border-t px-2 pt-2 pb-1.5'
          >
            <span className='text-muted-foreground w-full pb-1 text-xs'>{comparisonLabel}</span>
            {others.map((code) => {
              const checked = compare.includes(code);
              return (
                <Button
                  key={code}
                  variant={checked ? 'secondary' : 'outline'}
                  size='sm'
                  type='button'
                  role='checkbox'
                  aria-checked={checked}
                  className={cn(
                    'h-8 px-2',
                    checked && 'bg-primary/10 text-link hover:bg-primary/15',
                  )}
                  onClick={() =>
                    change({
                      primary,
                      compare: checked
                        ? compare.filter((item) => item !== code)
                        : [...compare, code],
                    })
                  }
                >
                  {checked && <Check className='size-3.5' />}
                  {name(code)}
                </Button>
              );
            })}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

function selectTranslations(entries: Translation[], { primary, compare = [] }: ReadingChoice) {
  const selected = [primary, ...compare].flatMap((code) =>
    entries.filter((entry) => entry.code === code),
  );
  if (selected.length) return selected;
  const fallback = preferred(
    entries.map((entry) => entry.code),
    primary,
  );
  return entries.filter((entry) => entry.code === fallback);
}

export function readingName(parts: unknown[], choice: ReadingChoice) {
  return parts
    .map((part) => selectTranslations(translations(part), choice)[0]?.text)
    .filter(Boolean)
    .join('; ');
}

export function DatasetText({
  value,
  label,
  lang,
  emptyText = '-',
  field,
}: {
  value: unknown;
  label?: ReactNode;
  lang?: string;
  emptyText?: string;
  field?: string;
}) {
  const intl = useIntl();
  const reading = useContext(ReadingContext) ?? { primary: lang ?? getLang(intl.locale) };
  const entries = translations(value);
  const [expanded, setExpanded] = useState(false);
  const labelId = useId();
  const actionId = useId();
  const selected = selectTranslations(entries, reading);
  const visible = expanded
    ? [...selected, ...entries.filter((entry) => !selected.includes(entry))]
    : selected;
  const toggleLabel = expanded
    ? intl.formatMessage({ id: 'pages.lang.singleMode', defaultMessage: 'Compact view' })
    : intl.formatMessage({ id: 'pages.lang.showAll', defaultMessage: 'All languages' });
  const toggle = (expanded || selected.length < entries.length) && (
    <Button
      variant='ghost'
      size='icon-sm'
      type='button'
      id={actionId}
      aria-label={toggleLabel}
      aria-labelledby={label === undefined ? undefined : actionId + ' ' + labelId}
      title={toggleLabel}
      aria-expanded={expanded}
      className={cn(
        'text-muted-foreground hover:text-link size-7 shrink-0 transition-opacity max-sm:size-9',
        label === undefined && '-my-1',
        !expanded &&
          'sm:[@media(hover:hover)]:opacity-0 group-hover/translation:opacity-100 group-focus-within/translation:opacity-100 focus-visible:opacity-100',
      )}
      onClick={() => setExpanded(!expanded)}
    >
      {expanded ? <ChevronUp className='size-3.5' /> : <Languages className='size-3.5' />}
    </Button>
  );
  const body = visible.length ? (
    visible.map(({ code, text }, index) => {
      const showCode = code && code !== reading.primary;
      const languageName = getLanguageDisplayName(code, intl.locale);
      return (
        <div
          key={code + index}
          lang={code || undefined}
          data-content-language={code}
          className={cn(
            'min-w-0 whitespace-pre-wrap wrap-anywhere',
            index > 0 && !expanded && 'text-muted-foreground font-normal',
            expanded && 'flex items-baseline gap-2',
          )}
        >
          {expanded && (
            <span className='text-muted-foreground shrink-0 text-xs font-normal'>
              {languageName}
            </span>
          )}
          <span>{text}</span>
          {!expanded && showCode && (
            <span
              title={languageName}
              className='bg-muted text-muted-foreground ml-1.5 inline-block rounded px-1.5 align-middle text-xs font-normal uppercase'
            >
              {code}
            </span>
          )}
        </div>
      );
    })
  ) : (
    <span className='text-muted-foreground'>{emptyText}</span>
  );
  const testId = field ? 'process-view-field-' + field : undefined;
  if (label !== undefined)
    return (
      <>
        <dt className='flex min-h-7 items-center justify-between gap-2'>
          <span id={labelId} className='min-w-0'>
            {label}
          </span>
          {toggle}
        </dt>
        <dd className='text-foreground flex min-w-0 flex-col gap-1 text-sm leading-relaxed wrap-anywhere'>
          {body}
        </dd>
      </>
    );
  return (
    <div data-testid={testId} className='group/translation flex min-w-0 items-start gap-1'>
      <div className='flex min-w-0 flex-col gap-1'>{body}</div>
      {toggle}
    </div>
  );
}
