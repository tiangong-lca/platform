import { FieldFeedback } from './validationReport';
import { ChevronDown, Check, Languages, Plus, Trash2 } from 'lucide-react';
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { FormattedMessage, useIntl } from 'react-intl';

import { useAppLocale } from '@/app/providers/AppIntlProvider';
import {
  addDefaultLanguageEntries,
  getDefaultLanguagesForLocale,
} from '@/components/LangTextItem/defaults';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
  REQUIRED_CONTENT_LANGUAGES,
  getAuthoringLanguageOptions,
  getLanguageDisplayName,
} from '@/services/general/contentLanguageRegistry';
import { getLang } from '@/services/general/util';

export interface MultiLangEntry {
  '@xml:lang': string;
  '#text': string;
}

type LanguageInput = Partial<MultiLangEntry> | null;
type LanguageValue = LanguageInput | LanguageInput[] | undefined;

// Empty translations can arrive with just a language code after ILCD cleanup.
function languageRows(value: LanguageValue) {
  const list = Array.isArray(value) ? value : value ? [value] : [];
  return list
    .filter((entry): entry is Partial<MultiLangEntry> => Boolean(entry))
    .map((entry) => ({
      ...entry,
      '@xml:lang': String(entry['@xml:lang'] ?? ''),
      '#text': String(entry['#text'] ?? ''),
    }));
}

type Selection = { lang: string; index: number; preferredSource?: string };
export const FormLanguageContext = createContext<{
  primary: string;
  compare: string[];
  tab: string;
  selections: Map<string, Selection>;
} | null>(null);

export interface MultiLangFieldProps {
  fieldKey?: string;
  label: string;
  value?: LanguageValue;
  onChange: (next: MultiLangEntry[]) => void;
  multiline?: boolean;
  required?: boolean;
  disabled?: boolean;
  error?: string;
  idPrefix?: string;
  className?: string;
}

export function normalizeMultiLangEntries(value: LanguageValue, locale?: string): MultiLangEntry[] {
  const source = languageRows(value);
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
  idPrefix,
  fieldKey,
  className,
}: MultiLangFieldProps) {
  const intl = useIntl();
  const { locale } = useAppLocale();
  const options = getAuthoringLanguageOptions();
  const entries = normalizeMultiLangEntries(value, locale);
  const usedLanguages = new Set(entries.map((entry) => entry['@xml:lang']));
  const available = options.filter((opt) => !usedLanguages.has(opt.value));
  const nextAvailable = available[0];

  // Track the language across async reorderings. An index also distinguishes duplicate legacy entries.
  const context = useContext(FormLanguageContext);
  const key = context?.tab + ':' + (fieldKey ?? idPrefix ?? label);
  const [local, setLocal] = useState<Selection>({ lang: getLang(locale), index: 0 });
  const selection: Selection = context
    ? (context.selections.get(key) ?? { lang: context.primary, index: 0 })
    : local;
  function setSelection(next: Selection) {
    context?.selections.set(key, next);
    setLocal(next);
  }
  const [showAll, setShowAll] = useState(false);
  const compactInput = useRef<HTMLTextAreaElement>(null);
  const feedback = useContext(FieldFeedback);
  const target = feedback?.target;
  useLayoutEffect(() => {
    if (!target?.language) return;
    setShowAll(false);
    setSelection({
      lang: target.language,
      index: Number(target.detail.fieldPath.split('.').at(-2)) || 0,
    });
  }, [target]);
  const found =
    entries[selection.index]?.['@xml:lang'] === selection.lang
      ? selection.index
      : entries.findIndex((entry) => entry['@xml:lang'] === selection.lang);
  // A missing target stays virtual until the first keystroke. Never put the
  // fallback text into a writable field labelled with a different language.
  const missing = Boolean(context) && found < 0;
  const activeIndex = missing ? entries.length : Math.max(0, found);
  const activeEntry = entries[activeIndex] ?? { '@xml:lang': selection.lang, '#text': '' };
  const activeLang = activeEntry['@xml:lang'];
  const isRequired = (language: string) =>
    required && (!context || REQUIRED_CONTENT_LANGUAGES.some((code) => code === language));
  const missingLanguage =
    required &&
    context &&
    REQUIRED_CONTENT_LANGUAGES.find(
      (code) => !entries.some((entry) => entry['@xml:lang'] === code && entry['#text'].trim()),
    );
  const promptLanguage = missingLanguage && (showAll || missingLanguage !== activeLang);
  const optionalTranslation =
    required &&
    !showAll &&
    !isRequired(activeLang) &&
    !missingLanguage &&
    !activeEntry['#text'].trim();
  const others = entries.filter(
    (entry) =>
      entry['#text'].trim() && entry['#text'].trim() !== '-' && entry['@xml:lang'] !== activeLang,
  );
  // Manual comparisons are a form preference. Automatic help only lasts for
  // the current edit of an empty translation, never for the whole record.
  const comparisons =
    context?.compare.flatMap((code) => others.filter((entry) => entry['@xml:lang'] === code)) ?? [];
  const [translating, setTranslating] = useState<'typing' | 'releasing'>();
  // Blur precedes a click. Keep the pressed control at the same position until
  // release, even if removing the reference will move the following fields.
  useEffect(() => {
    if (translating !== 'releasing') return;
    const controller = new AbortController();
    const finish = () => setTranslating(undefined);
    const options = { capture: true, signal: controller.signal };
    window.addEventListener('mouseup', finish, options);
    window.addEventListener('pointercancel', finish, options);
    window.addEventListener('dragstart', finish, options);
    window.addEventListener('blur', finish, { signal: controller.signal });
    return () => controller.abort();
  }, [translating]);
  const automatic =
    context && !comparisons.length && (!activeEntry['#text'].trim() || translating)
      ? (others.find((entry) => entry['@xml:lang'] === selection.preferredSource) ?? others[0])
      : undefined;
  const references = automatic ? [automatic] : comparisons;
  const hasReference = !showAll && references.length > 0;
  const languageName = (code: string) =>
    /^[a-z]{2,3}$/i.test(code)
      ? new Intl.DisplayNames(intl.locale, { type: 'language' }).of(code)
      : getLanguageDisplayName(code, intl.locale);
  const uniqueId = useId();
  const fieldId = idPrefix ?? `lang-field-${uniqueId}`;
  const activeInputId = `${fieldId}-${activeIndex}`;

  const updateEntry = (index: number, patch: Partial<MultiLangEntry>) => {
    const next = entries.map((entry, idx) => (idx === index ? { ...entry, ...patch } : entry));
    if (!showAll && automatic) setTranslating('typing');
    if (index === entries.length) next.push({ ...activeEntry, ...patch });
    onChange(next);
  };

  const addEntry = (langCode: string) => {
    // Opening a translation is a display choice. Create its row with the first input.
    if (context && !showAll) {
      setSelection({
        lang: langCode,
        index: entries.length,
        preferredSource: activeEntry['#text'].trim() ? activeLang : selection.preferredSource,
      });
      return;
    }
    onChange([...entries, { '@xml:lang': langCode, '#text': '' }]);
    setSelection({ lang: langCode, index: entries.length });
  };

  const removeEntry = (index: number) => {
    const next = entries.filter((_, idx) => idx !== index);
    onChange(next);
    if (missing) return;
    const position =
      index === activeIndex ? 0 : index < activeIndex ? activeIndex - 1 : activeIndex;
    setSelection({ lang: next[position]['@xml:lang'], index: position });
  };

  const deleteLabel = intl.formatMessage({
    id: 'pages.button.delete',
    defaultMessage: 'Delete',
  });
  const toggleAllLabel = showAll
    ? intl.formatMessage({ id: 'pages.lang.singleMode', defaultMessage: 'Compact view' })
    : intl.formatMessage({ id: 'pages.lang.showAll', defaultMessage: 'All languages' });

  // Keep the same DOM node as text grows, including during IME composition.
  const renderControl = (entry: MultiLangEntry, index: number) => (
    <Textarea
      id={`${fieldId}-${index}`}
      ref={showAll ? undefined : compactInput}
      lang={entry['@xml:lang']}
      aria-required={isRequired(entry['@xml:lang'])}
      aria-describedby={
        [
          (promptLanguage || optionalTranslation) && fieldId + '-requirement',
          hasReference && fieldId + '-reference',
          feedback?.id,
        ]
          .filter(Boolean)
          .join(' ') || undefined
      }
      placeholder={
        hasReference
          ? intl.formatMessage(
              {
                id: 'pages.detail.missingTranslation',
                defaultMessage: 'Enter a translation in {language}',
              },
              { language: languageName(activeLang) },
            )
          : undefined
      }
      rows={multiline ? 3 : 1}
      disabled={disabled}
      value={entry['#text']}
      onChange={(event) => updateEntry(index, { '#text': event.target.value })}
      onBlur={() => {
        if (translating)
          setTranslating(document.documentElement.matches(':active') ? 'releasing' : undefined);
      }}
      aria-label={showAll ? `${label} (${entry['@xml:lang']})` : undefined}
      aria-invalid={Boolean(
        error ||
        feedback?.errors.some((item) => !item.language || item.language === entry['@xml:lang']),
      )}
      className={cn(
        'min-w-0 max-h-56 flex-1 [field-sizing:content]',
        multiline ? 'min-h-20' : 'min-h-9 resize-none py-1.5 shadow-xs',
        hasReference && 'relative rounded-b-none shadow-none',
      )}
    />
  );

  const canRemoveActive =
    !missing && !disabled && entries.length > 1 && activeLang !== CANONICAL_CONTENT_LANGUAGE;

  return (
    <div
      data-slot='multi-lang-field'
      className={cn('group/language flex flex-col gap-1.5', className)}
    >
      <div className='flex min-h-7 items-center justify-between gap-2'>
        <div className='flex min-w-0 flex-wrap items-center gap-x-2 wrap-anywhere'>
          <Label htmlFor={activeInputId}>
            {label}
            {!showAll && isRequired(activeLang) && (
              <span className='text-destructive ml-0.5'>*</span>
            )}
          </Label>
          {promptLanguage && (
            <button
              type='button'
              id={fieldId + '-requirement'}
              className='text-destructive rounded-sm text-xs underline decoration-dotted underline-offset-4 hover:decoration-solid'
              disabled={disabled}
              onClick={() => {
                setShowAll(false);
                setSelection({ lang: missingLanguage, index: 0 });
                requestAnimationFrame(() => compactInput.current?.focus());
              }}
            >
              <FormattedMessage
                id='pages.detail.requiredLanguage'
                defaultMessage='{language} required'
                values={{ language: missingLanguage.toUpperCase() }}
              />
            </button>
          )}
          {optionalTranslation && (
            <span id={fieldId + '-requirement'} className='text-muted-foreground text-xs'>
              <FormattedMessage
                id='pages.detail.optionalTranslation'
                defaultMessage='Optional translation'
              />
            </span>
          )}
        </div>

        <div
          className={cn(
            'flex max-w-[55%] shrink-0 flex-wrap items-center justify-end gap-1',
            context &&
              !showAll &&
              activeLang === context.primary &&
              !promptLanguage &&
              !hasReference &&
              'transition-opacity sm:[@media(hover:hover)]:opacity-0 group-hover/language:opacity-100 group-focus-within/language:opacity-100',
          )}
        >
          {!showAll && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant='ghost'
                  size='xs'
                  className='h-7 gap-1 px-2 max-sm:h-9'
                  data-language-options=''
                  aria-label={intl.formatMessage(
                    {
                      id: 'pages.lang.options',
                      defaultMessage: 'Language options for {label}, {language}',
                    },
                    { label, language: activeLang },
                  )}
                >
                  <span className='font-mono text-xs uppercase'>{activeLang || '—'}</span>
                  <ChevronDown className='size-3.5' />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align='end'
                className='max-h-[var(--radix-dropdown-menu-content-available-height)] overflow-y-auto'
              >
                {entries.map((entry, index) => {
                  const code = entry['@xml:lang'];
                  return (
                    <DropdownMenuItem
                      key={index}
                      onSelect={() => setSelection({ lang: code, index })}
                      className='min-h-9'
                    >
                      <span className='w-6 font-mono uppercase'>{code || '—'}</span>
                      <span className='flex-1'>
                        {options.find((option) => option.value === code)?.label}
                      </span>
                      {!entry['#text'].trim() && (
                        <span className='text-muted-foreground text-xs'>
                          <FormattedMessage id='pages.lang.empty' defaultMessage='Empty' />
                        </span>
                      )}
                      {index === activeIndex && <Check className='size-4 text-link' />}
                    </DropdownMenuItem>
                  );
                })}
                {!disabled && nextAvailable && <DropdownMenuSeparator />}
                {!disabled &&
                  available.map((option) => (
                    <DropdownMenuItem
                      key={option.value}
                      className='min-h-9'
                      onSelect={() => addEntry(option.value)}
                    >
                      <Plus className='size-4' />
                      <FormattedMessage id='pages.button.add' defaultMessage='Add' /> {option.label}
                    </DropdownMenuItem>
                  ))}
                {canRemoveActive && (
                  <DropdownMenuItem
                    className='min-h-9 text-destructive'
                    onSelect={() => removeEntry(activeIndex)}
                  >
                    <Trash2 className='size-4' />
                    {deleteLabel} {activeLang}
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {showAll && !disabled && nextAvailable && (
            <Button
              variant='ghost'
              size='xs'
              className='h-7 max-sm:h-9'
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
              className='size-7 px-0 max-sm:size-9'
              onClick={() => setShowAll((prev) => !prev)}
              aria-label={context ? toggleAllLabel + ' ' + label : toggleAllLabel}
              aria-pressed={showAll}
            >
              <Languages className='size-3.5' />
            </Button>
          </ActionTooltip>
        </div>
      </div>

      {!showAll ? (
        <div className='flex min-w-0 flex-col'>
          {renderControl(activeEntry, activeIndex)}
          {hasReference && (
            <div
              id={fieldId + '-reference'}
              className='border-input bg-muted/50 max-h-36 space-y-1 overflow-y-auto rounded-b-lg border border-t-0 px-3 py-1.5'
            >
              {references.map((entry, index) => (
                <div key={index} className='flex items-baseline gap-2'>
                  <abbr
                    title={languageName(entry['@xml:lang'])}
                    className='bg-background text-muted-foreground border-border shrink-0 rounded border px-1.5 py-0.5 text-xs font-medium leading-none no-underline'
                  >
                    {entry['@xml:lang'].toUpperCase()}
                  </abbr>{' '}
                  <span
                    lang={entry['@xml:lang']}
                    className='min-w-0 text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere'
                  >
                    {entry['#text']}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className='flex flex-col gap-2'>
          {entries.map((entry, index) => {
            const langCode = entry['@xml:lang'];
            const canRemove =
              !disabled && entries.length > 1 && langCode !== CANONICAL_CONTENT_LANGUAGE;
            return (
              <div
                key={`${langCode}-${index}`}
                data-content-language={langCode}
                className='flex items-start gap-2 max-sm:grid max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:[&_textarea]:col-span-full'
              >
                <Select
                  disabled={disabled}
                  value={langCode}
                  onValueChange={(nextLang) => {
                    updateEntry(index, { '@xml:lang': nextLang });
                    if (index === activeIndex) setSelection({ lang: nextLang, index });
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
                    {isRequired(langCode) && <span className='text-destructive'>*</span>}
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
                      className='max-sm:col-start-2 max-sm:row-start-1 max-sm:size-9'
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

export function hasMultiLangContent(value?: LanguageValue): boolean {
  return languageRows(value).some((entry) => Boolean(entry['#text'].trim()));
}

export function MultiLangDisplay({
  value,
  emptyText = '-',
}: {
  value?: LanguageValue;
  emptyText?: string;
}) {
  const { locale } = useAppLocale();
  const preferredLang = getLang(locale);
  const populated = languageRows(value).filter((entry) => entry['#text'].trim());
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
          className='flex items-baseline gap-2 text-sm leading-relaxed wrap-anywhere'
        >
          <Badge
            variant='outline'
            className='shrink-0 px-1 py-0 font-mono text-xs font-normal uppercase'
          >
            {entry['@xml:lang']}
          </Badge>
          <span className='min-w-0'>{entry['#text']}</span>
        </div>
      ))}
    </div>
  );
}
