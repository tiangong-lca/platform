import { DatasetText } from '../shared/DatasetReading';
import { useEffect, useState, type ReactNode } from 'react';

import type { TaxonomyNode } from '@/components/shared/TaxonomyCascader';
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
  return <DatasetText value={value} lang={lang} field={field} emptyText='—' />;
}
