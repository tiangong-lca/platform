import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import { toast } from 'sonner';

import {
  ReferencePickerField,
  type TidasReferenceValue,
} from '@/components/shared/ReferencePickerField';
import { Button } from '@/components/ui/button';
import type { ReferenceItem } from '@/services/general/data';
import type { ProcessExchangeData } from '@/services/processes/data';
import { ReferenceViewValue } from '../shared/AdminAndComplianceSections';
import { refreshReferenceToLatest } from '../shared/datasetOptions';
import { SourcePickerDialog } from '../sources/SourcePickerDialog';

const EMPTY_REFERENCE: TidasReferenceValue = {};

export function ProcessSourceReferencesField({
  value,
  onChange,
  label,
  disabled = false,
}: {
  value: TidasReferenceValue[];
  onChange: (next: TidasReferenceValue[]) => void;
  label: string;
  disabled?: boolean;
}) {
  const intl = useIntl();
  const [adding, setAdding] = useState(false);
  const latest = useRef({ value, onChange, disabled });
  const active = useRef(true);
  const requests = useRef(new WeakMap<TidasReferenceValue, symbol>());
  useLayoutEffect(() => {
    latest.current = { value, onChange, disabled };
  });
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const emit = (next: TidasReferenceValue[]) => {
    latest.current.value = next;
    latest.current.onChange(next);
  };
  const replace = (
    reference: TidasReferenceValue,
    index: number,
    next: TidasReferenceValue | null,
  ) => {
    if (!active.current || latest.current.disabled) return;
    const current = latest.current.value;
    if (current.length === 0) {
      if (reference === EMPTY_REFERENCE && next) emit([next]);
      return;
    }
    const target = current[index] === reference ? index : current.indexOf(reference);
    if (target < 0) return;
    emit(
      next
        ? current.map((entry, position) => (position === target ? next : entry))
        : current.filter((_entry, position) => position !== target),
    );
  };
  const refresh = async (reference: TidasReferenceValue) => {
    const token = Symbol();
    requests.current.set(reference, token);
    const stillCurrent = () =>
      active.current &&
      !latest.current.disabled &&
      requests.current.get(reference) === token &&
      latest.current.value.filter((entry) => entry === reference).length === 1;
    try {
      const updated = await refreshReferenceToLatest('sources', reference);
      if (!stillCurrent()) return;
      if (!updated) throw new Error('Reference unavailable');
      const index = latest.current.value.indexOf(reference);
      replace(reference, index, { ...reference, ...updated });
    } catch {
      if (stillCurrent())
        toast.error(
          intl.formatMessage({ id: 'pages.action.error', defaultMessage: 'Action failed' }),
        );
    }
  };
  const rows = value.length > 0 ? value : [EMPTY_REFERENCE];
  return (
    <div data-slot='process-source-references' className='space-y-3'>
      {rows.map((reference, index) => (
        <div
          key={`${reference['@refObjectId'] ?? 'empty'}:${reference['@version'] ?? ''}:${index}`}
          data-source-row-index={index}
          className='flex items-start gap-2'
        >
          <div className='min-w-0 flex-1'>
            <ReferencePickerField
              label={`${label} ${index + 1}`}
              value={reference}
              disabled={disabled}
              onChange={(next) => replace(reference, index, next)}
              onUpdateLatest={() => refresh(reference)}
              renderPicker={({ open, onClose, onSelect }) => (
                <SourcePickerDialog open={open} onClose={onClose} onSelect={onSelect} />
              )}
            />
          </div>
          {value.length > 0 && !reference['@refObjectId'] && (
            <Button
              type='button'
              variant='ghost'
              size='icon-sm'
              className='mt-6 shrink-0'
              disabled={disabled}
              aria-label={`${intl.formatMessage({ id: 'pages.button.delete', defaultMessage: 'Delete' })} ${label} ${index + 1}`}
              onClick={() => replace(reference, index, null)}
            >
              <Trash2 className='size-4' />
            </Button>
          )}
        </div>
      ))}
      <Button
        type='button'
        variant='outline'
        size='sm'
        disabled={disabled}
        onClick={() => setAdding(true)}
      >
        <Plus className='size-4' />
        <FormattedMessage id='pages.process.sources.add' defaultMessage='Add source' />
      </Button>
      <SourcePickerDialog
        open={adding}
        onClose={() => setAdding(false)}
        onSelect={(reference) => {
          if (active.current && !latest.current.disabled)
            emit([...latest.current.value, reference]);
          setAdding(false);
        }}
      />
    </div>
  );
}

export function ProcessSourceReferencesView({ value }: { value: TidasReferenceValue[] }) {
  return (
    <div data-slot='process-source-references-view' className='space-y-2'>
      {value.length === 0
        ? '—'
        : value.map((reference, index) => (
            <div
              key={`${reference['@refObjectId'] ?? 'empty'}:${reference['@version'] ?? ''}:${index}`}
              data-source-row-index={index}
            >
              <ReferenceViewValue value={reference} />
            </div>
          ))}
    </div>
  );
}

export function updateExchangeSources(
  current: ProcessExchangeData | null,
  references: TidasReferenceValue[],
): ProcessExchangeData | null {
  return current
    ? {
        ...current,
        referencesToDataSource: {
          ...current.referencesToDataSource,
          referenceToDataSource: references as ReferenceItem[],
        },
      }
    : null;
}
