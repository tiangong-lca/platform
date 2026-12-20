import { useEffect, useState, type ReactNode } from 'react';
import { Languages, ChevronUp } from 'lucide-react';
import { useIntl } from 'react-intl';

import { Button } from '@/components/ui/button';
import type { TaxonomyNode } from '@/components/shared/TaxonomyCascader';
import { getContentLanguageDefinition } from '@/services/general/contentLanguageRegistry';
import { getLangList } from '@/services/general/util';
import {
  loadClassificationTaxonomy,
  loadLocationOptions,
  type LocationOption,
} from '../shared/datasetOptions';

export function useProcessReferences(lang: string) {
  const [classification, setClassification] = useState<{
    lang: string;
    data: TaxonomyNode[];
    pending: boolean;
  }>({ lang, data: [], pending: true });
  const [location, setLocation] = useState<{
    lang: string;
    data: LocationOption[];
    pending: boolean;
  }>({ lang, data: [], pending: true });
  useEffect(() => {
    let active = true;
    setClassification({ lang, data: [], pending: true });
    setLocation({ lang, data: [], pending: true });
    void loadClassificationTaxonomy('Process', lang)
      .then((data) => {
        if (active) setClassification({ lang, data, pending: false });
      })
      .catch(() => {
        if (active) setClassification({ lang, data: [], pending: false });
      });
    void loadLocationOptions(lang)
      .then((data) => {
        if (active) setLocation({ lang, data, pending: false });
      })
      .catch(() => {
        if (active) setLocation({ lang, data: [], pending: false });
      });
    return () => {
      active = false;
    };
  }, [lang]);
  return {
    taxonomyOptions: classification.lang === lang ? classification.data : [],
    classificationPending: classification.lang !== lang || classification.pending,
    locations: location.lang === lang ? location.data : [],
    locationPending: location.lang !== lang || location.pending,
  };
}

export function ProcessReferenceValue({
  kind,
  lang,
  pending,
  children,
}: {
  kind: 'classification' | 'location';
  lang: string;
  pending: boolean;
  children: ReactNode;
}) {
  return (
    <span
      data-testid={`reference-resource-${kind}`}
      data-reference-language={lang}
      data-reference-pending={String(pending)}
      aria-busy={pending}
    >
      {pending ? '…' : children}
    </span>
  );
}

export function ProcessMultilingualValue({
  value,
  field,
  lang,
}: {
  value: unknown;
  field: string;
  lang: string;
}) {
  const intl = useIntl();
  const [expanded, setExpanded] = useState(false);
  const entries = getLangList(value).filter(
    (entry: { '#text': string } | null) =>
      typeof entry?.['#text'] === 'string' && entry['#text'].trim(),
  );
  const preferred =
    entries.find((entry: { '@xml:lang': string }) => entry['@xml:lang'] === lang) ?? entries[0];
  const toggleLabel = expanded
    ? intl.formatMessage({ id: 'pages.lang.singleMode', defaultMessage: 'Compact view' })
    : intl.formatMessage({ id: 'pages.lang.showAll', defaultMessage: 'All languages' });
  const visible = expanded ? entries : preferred ? [preferred] : [];
  return (
    <div data-testid={`process-view-field-${field}`} className='flex items-start gap-2'>
      <div className='flex min-w-0 flex-col gap-1'>
        {visible.length === 0 ? (
          <span>—</span>
        ) : (
          visible.map((entry: { '@xml:lang': string; '#text': string }, index: number) => (
            <div
              key={`${entry['@xml:lang']}-${index}`}
              data-content-language={entry['@xml:lang']}
              className='flex min-w-0 items-baseline gap-2'
            >
              <span className='text-muted-foreground shrink-0 text-xs'>
                {getContentLanguageDefinition(entry['@xml:lang'])?.nativeLabel ??
                  entry['@xml:lang']}
              </span>
              <span className='min-w-0 whitespace-pre-wrap wrap-anywhere'>{entry['#text']}</span>
            </div>
          ))
        )}
      </div>
      {entries.length > 1 && (
        <Button
          type='button'
          variant='ghost'
          size='xs'
          className='text-muted-foreground h-6 shrink-0 gap-1 px-1 font-normal'
          aria-label={toggleLabel}
          title={toggleLabel}
          aria-expanded={expanded}
          onClick={() => setExpanded((current) => !current)}
        >
          {expanded ? (
            <ChevronUp className='size-3.5' />
          ) : (
            <>
              <Languages className='size-3.5' />+{entries.length - 1}
            </>
          )}
        </Button>
      )}
    </div>
  );
}
