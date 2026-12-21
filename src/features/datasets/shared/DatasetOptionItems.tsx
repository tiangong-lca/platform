import { SelectItem } from '@/components/ui/select';

import { useDatasetOptionIntl } from './DatasetReading';
import type { LocalizedOption, LocationOption } from './datasetOptions';

// Keep persisted values as option keys. A retired or custom value remains visible
// without becoming a new choice for other records.
export function DatasetOptionItems({
  options,
  value,
  language,
}: {
  options: readonly (LocalizedOption | LocationOption)[];
  value: unknown;
  language?: string;
}) {
  const labels = useDatasetOptionIntl(language);
  return (
    <>
      {typeof value === 'string' && value && !options.some((item) => item.value === value) && (
        <SelectItem value={value} disabled>
          {value}
        </SelectItem>
      )}
      {options.map((item) => (
        <SelectItem key={item.value} value={item.value}>
          {'label' in item
            ? item.label
            : labels.formatMessage({ id: item.id, defaultMessage: item.defaultMessage })}
        </SelectItem>
      ))}
    </>
  );
}
