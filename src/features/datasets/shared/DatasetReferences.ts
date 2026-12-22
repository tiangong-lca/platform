import { useCallback, useEffect, useState } from 'react';

import type { TaxonomyNode } from '@/components/shared/TaxonomyCascader';
import { CANONICAL_CONTENT_LANGUAGE } from '@/services/general/contentLanguageRegistry';
import {
  loadClassificationTaxonomy,
  loadLocationOptions,
  type LocationOption,
} from './datasetOptions';

type Category = Parameters<typeof loadClassificationTaxonomy>[0];

// Never expose a previous language or flow category while its replacement loads.
function useReferenceOptions<T>(
  key: string,
  lang: string,
  load: (language: string) => Promise<T[]>,
) {
  const [result, setResult] = useState<{ key: string; data: T[] }>();
  useEffect(() => {
    let active = true;
    async function read() {
      let data = await load(lang).catch(() => []);
      if (active && !data.length && lang !== CANONICAL_CONTENT_LANGUAGE) {
        data = await load(CANONICAL_CONTENT_LANGUAGE).catch(() => []);
      }
      if (active) setResult({ key, data });
    }
    void read();
    return () => {
      active = false;
    };
  }, [key, lang, load]);
  return result?.key === key ? result.data : undefined;
}

export function useDatasetTaxonomy(category: Category, lang: string, elementary = false) {
  const load = useCallback(
    (language: string) => loadClassificationTaxonomy(category, language, elementary),
    [category, elementary],
  );
  return useReferenceOptions<TaxonomyNode>([category, lang, elementary].join('/'), lang, load);
}

export function useDatasetLocations(lang: string) {
  return useReferenceOptions<LocationOption>(lang, lang, loadLocationOptions);
}
