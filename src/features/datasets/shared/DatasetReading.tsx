import { Check, ChevronDown, ChevronUp, Languages } from 'lucide-react';
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { useIntl } from 'react-intl';

import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/cn';
import {
  getLanguageDisplayName,
  resolveContentLanguages,
  CANONICAL_CONTENT_LANGUAGE,
} from '@/services/general/contentLanguageRegistry';
import { getLang, getLangList } from '@/services/general/util';

export type ReadingChoice = { primary: string; secondary?: string };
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

export function useDatasetReading(record: unknown, initial?: ReadingChoice) {
  const intl = useIntl();
  const languages = useMemo(() => languagesIn(record), [record]);
  const [override, setOverride] = useState<{ record: unknown; choice: ReadingChoice }>();
  const choice = override && override.record === record ? override.choice : initial;
  const locale = getLang(intl.locale);
  const primary = preferred(languages, choice?.primary ?? locale) ?? locale;
  const secondary =
    choice?.secondary && choice.secondary !== primary && languages.includes(choice.secondary)
      ? choice.secondary
      : undefined;
  return {
    languages,
    primary,
    secondary,
    change: (next: ReadingChoice) => setOverride({ record, choice: next }),
  };
}

export function ReadingMenu({
  languages,
  primary,
  secondary,
  change,
}: ReturnType<typeof useDatasetReading>) {
  const intl = useIntl();
  const [open, setOpen] = useState(false);
  if (!languages.length) return null;
  const label = intl.formatMessage({
    id: 'pages.detail.dataLanguage',
    defaultMessage: 'Data language',
  });
  const compareLabel = intl.formatMessage({
    id: 'pages.detail.bilingual',
    defaultMessage: 'Bilingual view',
  });
  const comparisonLabel = intl.formatMessage({
    id: 'pages.detail.compareLanguage',
    defaultMessage: 'Comparison language',
  });
  const name = (code: string) => getLanguageDisplayName(code, intl.locale);
  const others = languages.filter((code) => code !== primary);
  if (!others.length)
    return (
      <span
        title={label}
        className='text-muted-foreground inline-flex items-center gap-1.5 px-2 text-sm'
      >
        <Languages className='size-4' />
        {name(primary)}
      </span>
    );
  const summary = secondary ? [primary, secondary].join(' / ').toUpperCase() : name(primary);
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
            {secondary ? summary : primary}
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
              change({ primary: code, secondary: code === secondary ? primary : secondary });
              setOpen(false);
            }}
          >
            {name(code)}
            {code === primary && <Check className='size-4' />}
          </Button>
        ))}
        <label className='mt-1.5 flex cursor-pointer items-center justify-between gap-2 border-t px-2.5 pt-3 pb-2 text-sm'>
          {compareLabel}
          <Switch
            checked={Boolean(secondary)}
            aria-label={compareLabel}
            onCheckedChange={(enabled) => {
              const alternate = others.includes(getLang(intl.locale))
                ? getLang(intl.locale)
                : preferred(others, CANONICAL_CONTENT_LANGUAGE);
              change({ primary, secondary: enabled ? alternate : undefined });
              if (!enabled || others.length === 1) setOpen(false);
            }}
          />
        </label>
        {secondary && others.length > 1 && (
          <div role='group' aria-label={comparisonLabel} className='flex flex-wrap gap-1 px-2 pb-1'>
            <span className='text-muted-foreground w-full py-1 text-xs'>{comparisonLabel}</span>
            {others.map((code) => (
              <Button
                key={code}
                variant={secondary === code ? 'secondary' : 'ghost'}
                size='xs'
                type='button'
                aria-pressed={code === secondary}
                onClick={() => {
                  change({ primary, secondary: code });
                  setOpen(false);
                }}
              >
                {name(code)}
              </Button>
            ))}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

function selectTranslations(entries: Translation[], { primary, secondary }: ReadingChoice) {
  const codes = entries.map((entry) => entry.code);
  const selected = codes.includes(primary)
    ? primary
    : secondary && codes.includes(secondary)
      ? secondary
      : preferred(codes, primary);
  const first = entries.filter((entry) => entry.code === selected);
  if (!secondary || secondary === selected) return first;
  return first.concat(entries.filter((entry) => entry.code === secondary));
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
  const selected = selectTranslations(entries, reading);
  const visible = expanded
    ? [...selected, ...entries.filter((entry) => !selected.includes(entry))]
    : selected;
  const toggleLabel = expanded
    ? intl.formatMessage({ id: 'pages.lang.singleMode', defaultMessage: 'Compact view' })
    : intl.formatMessage({ id: 'pages.lang.showAll', defaultMessage: 'All languages' });
  const toggle = new Set(entries.map((entry) => entry.code)).size > 1 && (
    <Button
      variant='ghost'
      size='icon-sm'
      type='button'
      aria-label={toggleLabel}
      title={toggleLabel}
      aria-expanded={expanded}
      className={cn(
        'text-muted-foreground hover:text-link -my-1 size-7 shrink-0 transition-opacity sm:size-6',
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
      const fallback = code && index === 0 && code !== reading.primary;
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
          {!expanded && fallback && (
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
        <dt className='flex items-center gap-1'>
          {label}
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
