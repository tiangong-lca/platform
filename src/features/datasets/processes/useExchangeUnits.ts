import { useEffect, useState } from 'react';
import { useIntl } from 'react-intl';
import type { ProcessExchangeData } from '@/services/processes/data';
import { loadExchangeUnits, unitKey } from '@/services/processes/exchangeUnits';

function keyFor(row: ProcessExchangeData) {
  const ref = row.referenceToFlowDataSet;
  return unitKey(Array.isArray(ref) ? ref[0] : ref);
}

export function useExchangeUnits(rows: ProcessExchangeData[], draft?: ProcessExchangeData | null) {
  const intl = useIntl();
  const keys = new Set(rows.map(keyFor));
  if (draft) keys.add(keyFor(draft));
  const query = Array.from(keys).filter(Boolean).sort().join(',');
  const [loaded, setLoaded] = useState<{ query: string; units: Map<string, string> }>();
  useEffect(() => {
    if (!query) return;
    let current = true;
    void loadExchangeUnits(query.split(',')).then((units) => {
      if (current) setLoaded({ query, units });
    });
    return () => {
      current = false;
    };
  }, [query]);
  const missing = intl.formatMessage({
    id: 'pages.process.lcia.noUnit',
    defaultMessage: 'Unit unavailable',
  });
  return (row: ProcessExchangeData) => {
    const key = keyFor(row);
    if (!key) return missing;
    if (loaded?.query !== query) return '…';
    return loaded.units.get(key) ?? missing;
  };
}
