import { RefreshCw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { FormattedMessage, useIntl, type IntlShape } from 'react-intl';

import {
  TaxonomyCascader,
  type TaxonomyNode,
  type TaxonomySelection,
} from '@/components/shared/TaxonomyCascader';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { PROCESS_TYPE_OF_DATASET_OPTIONS } from '@/features/datasets/processes/processOptions';
import { FLOW_TYPE_OPTIONS } from '@/features/datasets/shared/datasetOptions';
import { getILCDClassification, getILCDFlowCategorization } from '@/services/classifications/api';
import { DATASET_KINDS, type DatasetKindFilter as Kind } from '@/services/datasetDisplay/api';
import type { Classification } from '@/services/general/data';
import {
  DATASET_CLASSIFICATION_TYPES,
  type DatasetClassificationFilterValue,
} from '@/services/general/datasetClassification';
import type { OpenDataDatasetKind } from '@/services/openDataCatalog/types';

const DATASET_KIND_MESSAGES: Record<OpenDataDatasetKind, { id: string; defaultMessage: string }> = {
  lifecyclemodel: {
    id: 'pages.validationIssues.datasetType.lifecyclemodel',
    defaultMessage: 'Life cycle model',
  },
  process: {
    id: 'pages.validationIssues.datasetType.process',
    defaultMessage: 'Process',
  },
  flow: {
    id: 'pages.validationIssues.datasetType.flow',
    defaultMessage: 'Flow',
  },
  flowproperty: {
    id: 'pages.validationIssues.datasetType.flowproperty',
    defaultMessage: 'Flow property',
  },
  unitgroup: {
    id: 'pages.validationIssues.datasetType.unitgroup',
    defaultMessage: 'Unit group',
  },
  source: {
    id: 'pages.validationIssues.datasetType.source',
    defaultMessage: 'Source',
  },
  contact: {
    id: 'pages.validationIssues.datasetType.contact',
    defaultMessage: 'Contact',
  },
};

export function datasetKindMessage(kind: OpenDataDatasetKind) {
  return DATASET_KIND_MESSAGES[kind];
}

export function formatDatasetKindLabel(
  intl: IntlShape,
  kind: OpenDataDatasetKind,
  typeOfDataSet?: string,
): string {
  const base = intl.formatMessage(datasetKindMessage(kind));
  if (!typeOfDataSet) return base;
  const options =
    kind === 'process' ? PROCESS_TYPE_OF_DATASET_OPTIONS : kind === 'flow' ? FLOW_TYPE_OPTIONS : [];
  const matched = options.find((opt) => opt.value === typeOfDataSet);
  const subtype = matched
    ? intl.formatMessage({ id: matched.id, defaultMessage: matched.defaultMessage })
    : typeOfDataSet;
  return `${base} · ${subtype}`;
}

export function toScopedTaxonomyNodes(
  nodes: Classification[],
  scope: DatasetClassificationFilterValue['scope'],
): TaxonomyNode[] {
  return nodes.map((node) => ({
    id: `${scope}:${node.id}`,
    value: `${scope}:${node.id}`,
    label: node.label,
    ...(node.children.length > 0 ? { children: toScopedTaxonomyNodes(node.children, scope) } : {}),
  }));
}

export function DatasetKindFilter({
  value,
  onChange,
  disabled = false,
}: {
  value: Kind;
  onChange: (kind: Kind) => void;
  disabled?: boolean;
}) {
  const intl = useIntl();
  const allLabel = intl.formatMessage({
    id: 'pages.table.filter.all.processType',
    defaultMessage: 'All dataset types',
  });
  const ariaLabel = intl.formatMessage({
    id: 'pages.validationIssues.table.datasetType',
    defaultMessage: 'Dataset type',
  });

  return (
    <Select value={value} disabled={disabled} onValueChange={(next) => onChange(next as Kind)}>
      <SelectTrigger
        className='w-auto min-w-[10.5rem] max-w-[16rem] shrink-0'
        aria-label={ariaLabel}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value='all'>{allLabel}</SelectItem>
        {DATASET_KINDS.map((kind) => (
          <SelectItem key={kind} value={kind}>
            {intl.formatMessage(datasetKindMessage(kind))}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function DatasetClassificationPicker({
  datasetKind,
  lang,
  value,
  onChange,
  disabled = false,
}: {
  datasetKind: OpenDataDatasetKind;
  lang: string;
  value: DatasetClassificationFilterValue[];
  onChange: (next: DatasetClassificationFilterValue[]) => void;
  disabled?: boolean;
}) {
  const intl = useIntl();
  const [options, setOptions] = useState<TaxonomyNode[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(false);
    setOptions([]);
    const load = async () => {
      const requests = [
        getILCDClassification(DATASET_CLASSIFICATION_TYPES[datasetKind], lang, ['all']),
        ...(datasetKind === 'flow' ? [getILCDFlowCategorization(lang, ['all'])] : []),
      ];
      const results = await Promise.all(requests);
      if (results.some((r) => !r.success)) {
        throw new Error('classification_load_failed');
      }
      if (active) {
        const next: TaxonomyNode[] = [
          ...toScopedTaxonomyNodes(results[0].data, 'classification'),
          ...(datasetKind === 'flow' ? toScopedTaxonomyNodes(results[1].data, 'elementary') : []),
        ];
        setOptions(next);
      }
    };
    void load()
      .catch(() => {
        if (active) setFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [datasetKind, lang, revision]);

  const selection = useMemo<TaxonomySelection>(() => {
    const first = value[0];
    if (!first) return { ids: [], values: [], labels: [] };
    const path = first.path ?? [first.code];
    const scopedValues = path.map((code) => `${first.scope}:${code}`);
    let level = options;
    const labels = scopedValues.map((scopedVal) => {
      const found = level.find((node) => node.value === scopedVal);
      level = found?.children ?? [];
      return found?.label ?? scopedVal;
    });
    return { ids: scopedValues, values: scopedValues, labels };
  }, [options, value]);

  if (failed) {
    return (
      <div className='flex items-center gap-2 text-xs'>
        <span className='text-destructive'>
          <FormattedMessage
            id='pages.classification.loadFailed'
            defaultMessage='Failed to load classification.'
          />
        </span>
        <Button variant='outline' size='xs' onClick={() => setRevision((v) => v + 1)}>
          <RefreshCw className='size-3' />
          <FormattedMessage id='pages.classification.retry' defaultMessage='Retry' />
        </Button>
      </div>
    );
  }

  return (
    <TaxonomyCascader
      options={options}
      value={selection}
      disabled={disabled || loading}
      placeholder={intl.formatMessage({
        id: 'pages.table.title.classification',
        defaultMessage: 'Classification',
      })}
      className='w-56'
      onChange={(next) => {
        if (next.values.length === 0) {
          onChange([]);
          return;
        }
        const firstScoped = next.values[0];
        const scope: DatasetClassificationFilterValue['scope'] = firstScoped.startsWith(
          'elementary:',
        )
          ? 'elementary'
          : 'classification';
        const path = next.values.map((entry) => entry.slice(entry.indexOf(':') + 1));
        onChange([{ scope, code: path[path.length - 1], path }]);
      }}
    />
  );
}
