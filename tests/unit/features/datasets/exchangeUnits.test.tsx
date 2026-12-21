import { act, renderHook, waitFor } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useExchangeUnits } from '@/features/datasets/processes/useExchangeUnits';
import type { ProcessExchangeData } from '@/services/processes/data';
import { loadExchangeUnits, unitKey } from '@/services/processes/exchangeUnits';

const read = vi.hoisted(() => ({ flows: vi.fn(), properties: vi.fn(), groups: vi.fn() }));
vi.mock('@/services/flows/api', () => ({ getFlowProperties: read.flows }));
vi.mock('@/services/flowproperties/api', () => ({ getReferenceUnitGroups: read.properties }));
vi.mock('@/services/unitgroups/api', () => ({ getReferenceUnits: read.groups }));

const flow = '11111111-1111-4111-8111-111111111111';
const property = '22222222-2222-4222-8222-222222222222';
const unitGroup = '33333333-3333-4333-8333-333333333333';
const version = '01.00.001';
const other = '01.00.002';
const link = { '@refObjectId': flow, '@version': version };
const key = unitKey(link);
const exactFlow = {
  id: flow,
  version,
  refFlowPropertytId: property,
  refFlowPropertyVersion: other,
};
const exactProperty = {
  id: property,
  version: other,
  refUnitGroupId: unitGroup,
  refUnitGroupVersion: version,
};
const exactGroup = { id: unitGroup, version, refUnitId: '0', refUnitName: ' kg ' };

describe('exchange reference units', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    read.flows.mockResolvedValue({ data: [exactFlow] });
    read.properties.mockResolvedValue({ data: [exactProperty] });
    read.groups.mockResolvedValue({ data: [exactGroup] });
  });
  it('deduplicates and follows the version of each link independently', async () => {
    expect(await loadExchangeUnits([key, key])).toEqual(new Map([[key, 'kg']]));
    expect(read.flows).toHaveBeenCalledWith([{ id: flow, version }]);
    expect(read.properties).toHaveBeenCalledWith([{ id: property, version: other }]);
    expect(read.groups).toHaveBeenCalledWith([{ id: unitGroup, version }]);
  });
  it('rejects invalid links and refuses substituted versions even for a matching UUID', async () => {
    expect(unitKey()).toBe('');
    expect(unitKey({ '@refObjectId': 'bad' })).toBe('');
    expect(unitKey({ '@refObjectId': flow })).toBe('');
    expect(unitKey({ ...link, '@version': '-' })).toBe('');
    read.flows.mockResolvedValueOnce({ data: [{ ...exactFlow, version: other }] });
    expect((await loadExchangeUnits([key])).size).toBe(0);
    expect(read.properties).not.toHaveBeenCalled();
    read.properties.mockResolvedValueOnce({ data: [{ ...exactProperty, version }] });
    expect((await loadExchangeUnits([key])).size).toBe(0);
    expect(read.groups).not.toHaveBeenCalled();
    read.groups.mockResolvedValueOnce({ data: [{ ...exactGroup, version: other }] });
    expect((await loadExchangeUnits([key])).size).toBe(0);
    for (const refUnitId of [undefined, '-']) {
      read.groups.mockResolvedValueOnce({ data: [{ ...exactGroup, refUnitId }] });
      expect((await loadExchangeUnits([key])).size).toBe(0);
    }
    for (const refUnitName of ['-', ' ', null]) {
      read.groups.mockResolvedValueOnce({ data: [{ ...exactGroup, refUnitName }] });
      expect((await loadExchangeUnits([key])).size).toBe(0);
    }
  });
  it('keeps successful batches after a failed lookup', async () => {
    read.flows.mockRejectedValueOnce(new Error('offline'));
    const keys = Array.from({ length: 40 }, (_, i) =>
      key.replace('11111111', String(i).padStart(8, '0')),
    );
    expect(await loadExchangeUnits([...keys, key])).toEqual(new Map([[key, 'kg']]));
    expect(read.flows).toHaveBeenCalledTimes(2);
  });
  it('ignores stale responses when a selected draft flow changes', async () => {
    let release!: (value: unknown) => void;
    read.flows.mockReturnValueOnce(
      new Promise((resolve) => {
        release = resolve;
      }),
    );
    const row = { referenceToFlowDataSet: link } as ProcessExchangeData;
    const draft = {
      referenceToFlowDataSet: [{ ...link, '@version': other }],
    } as unknown as ProcessExchangeData;
    const { result, rerender } = renderHook(
      (active: ProcessExchangeData | null) => useExchangeUnits([], active),
      {
        initialProps: null as ProcessExchangeData | null,
        wrapper: ({ children }) => <IntlProvider locale='en'>{children}</IntlProvider>,
      },
    );
    expect(result.current({} as ProcessExchangeData)).toBe('Unit unavailable');
    rerender(draft);
    expect(result.current(draft)).toBe('…');
    rerender(row);
    await waitFor(() => expect(result.current(row)).toBe('kg'));
    await act(async () => release({ data: [] }));
    expect(result.current(row)).toBe('kg');
    expect(result.current(draft)).toBe('Unit unavailable');
  });
});
