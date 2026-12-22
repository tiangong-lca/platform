import { DatasetText } from '../shared/DatasetReading';
import type { ReactNode } from 'react';
import { useDatasetLocations, useDatasetTaxonomy } from '../shared/DatasetReferences';

export function useProcessReferences(lang: string) {
  const classification = useDatasetTaxonomy('Process', lang);
  const locations = useDatasetLocations(lang);
  return {
    taxonomyOptions: classification ?? [],
    classificationPending: !classification,
    locations: locations ?? [],
    locationPending: !locations,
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
