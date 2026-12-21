import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ query: vi.fn(), published: vi.fn() }));
vi.mock('@/services/lca', () => ({
  queryLcaResults: (...args: unknown[]) => mocks.query(...args),
}));
vi.mock('@/services/dataProducts', () => ({
  queryExactPublishedLciaResults: (...args: unknown[]) => mocks.published(...args),
}));
import {
  queryExactImpactValues,
  ExactImpactQueryError,
} from '@/features/datasets/processes/queryExactImpactValues';
const response = (id = 'p1', value: unknown = 0) => ({
  mode: 'process_all_impacts',
  source: 'all_unit',
  snapshot_id: 'snapshot',
  result_id: 'result',
  data: {
    process_id: id,
    values: [{ impact_id: 'impact', impact_version: '01.00.000', unit: 'kg', value }],
  },
  meta: { computed_at: '2026-12-12', calculation_evidence: { schema_version: 'v2' } },
});
const input = {
  processes: [
    { processId: 'p1', version: '01.00.001' },
    { processId: 'p2', version: '02.00.007' },
  ],
  impactId: 'impact',
  expectedUnit: 'kg',
  dataScope: 'public_plus_owner_draft' as const,
  isCurrent: () => true,
};
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((yes) => {
    resolve = yes;
  });
  return { promise, resolve };
}
const exactPublished = (processes = input.processes) => ({
  mode: 'processes_one_impact_exact',
  impact_id: 'impact',
  rowCount: processes.length,
  package: { id: 'package', snapshotId: 'published-snapshot' },
  publication: { id: 'publication', publishedAt: '2026-12-12' },
  values: processes
    .map(({ processId: id, version }, i) => ({
      id,
      version,
      status: 'available',
      unit: 'kg',
      value: i === 0 ? 0 : -7,
    }))
    .reverse(),
});
describe('exact comparison and grouped values', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.query.mockImplementation(async ({ process_id }: any) =>
      response(process_id, process_id === 'p1' ? 0 : -7),
    );
    mocks.published.mockResolvedValue({ error: null, data: exactPublished() });
  });
  it('requests each exact version, pins the first snapshot and preserves zero and negative values', async () => {
    const result = await queryExactImpactValues(input);
    expect(mocks.query.mock.calls.map(([request]) => request)).toEqual([
      {
        scope: 'full_library',
        data_scope: 'public_plus_owner_draft',
        mode: 'process_all_impacts',
        process_id: 'p1',
        process_version: '01.00.001',
        allow_fallback: false,
      },
      {
        scope: 'full_library',
        data_scope: 'public_plus_owner_draft',
        mode: 'process_all_impacts',
        process_id: 'p2',
        process_version: '02.00.007',
        snapshot_id: 'snapshot',
        allow_fallback: false,
      },
    ]);
    expect(result).toMatchObject({
      values: { p1: 0, p2: -7 },
      unit: 'kg',
      meta: {
        snapshotId: 'snapshot',
        resultId: 'result',
        source: 'all_unit',
        calculationEvidence: { schema_version: 'v2' },
      },
    });
  });
  it('limits later requests to four concurrent calls and binds every page to the same snapshot', async () => {
    let active = 0,
      max = 0;
    mocks.query.mockImplementation(async ({ process_id }: any) => {
      active++;
      max = Math.max(max, active);
      await Promise.resolve();
      active--;
      return response(process_id, 1);
    });
    const processes = Array.from({ length: 11 }, (_, i) => ({
      processId: 'p' + i,
      version: '01.00.000',
    }));
    const result = await queryExactImpactValues({ ...input, processes });
    expect(max).toBe(4);
    expect(Object.keys(result.values)).toHaveLength(11);
    expect(
      mocks.query.mock.calls.slice(1).every(([request]) => request.snapshot_id === 'snapshot'),
    ).toBe(true);
  });
  it.each([['fallback_solve_one'], ['fallback_solve_batch'], ['other']])(
    'rejects non-unit source %s even when fallback was disabled',
    async (source) => {
      mocks.query.mockResolvedValueOnce({
        ...response(),
        source,
        meta: { ...response().meta, scaled_amount: 10 },
      });
      await expect(queryExactImpactValues(input)).rejects.toMatchObject({ code: 'SOURCE' });
      expect(mocks.query).toHaveBeenCalledTimes(1);
    },
  );
  it.each(['scaled_amount', 'scaled_from_all_unit_result_id'])(
    'rejects hidden scaling metadata %s',
    async (key) => {
      mocks.query.mockResolvedValueOnce({ ...response(), meta: { ...response().meta, [key]: 1 } });
      await expect(queryExactImpactValues(input)).rejects.toMatchObject({ code: 'SOURCE' });
    },
  );
  it('rejects an incorrect query mode', async () => {
    mocks.query.mockResolvedValueOnce({ ...response(), mode: 'processes_one_impact' });
    await expect(queryExactImpactValues(input)).rejects.toMatchObject({ code: 'SOURCE' });
  });
  it.each(['snapshot_id', 'result_id'])(
    'rejects changing %s within a result collection',
    async (key) => {
      mocks.query
        .mockResolvedValueOnce(response())
        .mockResolvedValueOnce({ ...response('p2'), [key]: 'changed' });
      await expect(queryExactImpactValues(input)).rejects.toMatchObject({ code: 'RESULT' });
    },
  );
  it.each(['snapshot_id', 'result_id'])('rejects missing %s', async (key) => {
    mocks.query.mockResolvedValueOnce({ ...response(), [key]: '' });
    await expect(queryExactImpactValues(input)).rejects.toBeInstanceOf(ExactImpactQueryError);
  });
  it('rejects missing computation provenance', async () => {
    mocks.query.mockResolvedValueOnce({ ...response(), meta: undefined });
    await expect(queryExactImpactValues(input)).rejects.toBeInstanceOf(ExactImpactQueryError);
  });
  it.each([null, {}, { process_id: 'other', values: [] }, { process_id: 'p1', values: {} }])(
    'rejects mismatched or absent process payload %#',
    async (data) => {
      mocks.query.mockResolvedValueOnce({ ...response(), data });
      await expect(queryExactImpactValues(input)).rejects.toMatchObject({ code: 'PROCESS' });
    },
  );
  it.each(
    [
      [],
      [null, 1, 'invalid'],
      [{ impact_id: 'different', unit: 'kg', value: 1 }],
      [
        { impact_id: 'impact', unit: 'kg', value: 1 },
        { impact_id: 'impact', unit: 'kg', value: 2 },
      ],
    ].map((values) => [values]),
  )('rejects missing and ambiguous impact entries %#', async (values) => {
    mocks.query.mockResolvedValueOnce({ ...response(), data: { process_id: 'p1', values } });
    await expect(queryExactImpactValues(input)).rejects.toMatchObject({ code: 'IMPACT' });
  });
  it.each([null, undefined, '1', NaN, Infinity, -Infinity])(
    'never substitutes zero for invalid value %s',
    async (value) => {
      const entry = response();
      entry.data.values[0]!.value = value;
      mocks.query.mockResolvedValueOnce(entry);
      await expect(queryExactImpactValues(input)).rejects.toMatchObject({ code: 'VALUE' });
    },
  );
  it('rejects impact-unit and impact-version changes across the same result', async () => {
    const unit = response('p2');
    unit.data.values[0]!.unit = 'g';
    mocks.query.mockResolvedValueOnce(response()).mockResolvedValueOnce(unit);
    await expect(queryExactImpactValues(input)).rejects.toMatchObject({ code: 'UNIT' });
    const version = response('p2');
    version.data.values[0]!.impact_version = '02.00.000';
    mocks.query.mockResolvedValueOnce(response()).mockResolvedValueOnce(version);
    await expect(queryExactImpactValues(input)).rejects.toMatchObject({ code: 'IMPACT_VERSION' });
  });
  it('uses an authoritative returned unit when the selector lacks one, without inventing an impact version', async () => {
    mocks.query.mockImplementation(async ({ process_id }: any) => {
      const item: any = response(process_id);
      delete item.data.values[0].impact_version;
      return item;
    });
    expect((await queryExactImpactValues({ ...input, expectedUnit: undefined })).unit).toBe('kg');
  });
  it.each(['-', 'unknown'])('never compares placeholder units (%s)', async (placeholder) => {
    await expect(
      queryExactImpactValues({ ...input, expectedUnit: placeholder, dataScope: 'open_data' }),
    ).rejects.toMatchObject({ code: 'UNIT' });
    expect((await queryExactImpactValues({ ...input, expectedUnit: placeholder })).unit).toBe('kg');
    const unknown = response();
    unknown.data.values[0].unit = placeholder;
    mocks.query.mockResolvedValueOnce(unknown);
    await expect(queryExactImpactValues(input)).rejects.toMatchObject({ code: 'UNIT' });
  });
  it('rejects blank unit and malformed impact version', async () => {
    const item: any = response();
    item.data.values[0].unit = '';
    mocks.query.mockResolvedValueOnce(item);
    await expect(queryExactImpactValues(input)).rejects.toBeInstanceOf(ExactImpactQueryError);
    item.data.values[0].unit = 'kg';
    item.data.values[0].impact_version = null;
    mocks.query.mockResolvedValueOnce(item);
    await expect(queryExactImpactValues(input)).rejects.toBeInstanceOf(ExactImpactQueryError);
  });
  it.each(
    [
      [],
      [
        { processId: 'p1', version: '1' },
        { processId: 'p1', version: '2' },
      ],
      [{ processId: '', version: '1' }],
      [{ processId: 'p1', version: '' }],
    ].map((processes) => [processes]),
  )('rejects invalid process selections %#', async (processes) => {
    await expect(queryExactImpactValues({ ...input, processes })).rejects.toBeInstanceOf(
      ExactImpactQueryError,
    );
    expect(mocks.query).not.toHaveBeenCalled();
  });
  it('rejects absent impact identity and stale inputs before sending a query', async () => {
    await expect(queryExactImpactValues({ ...input, impactId: '' })).rejects.toBeInstanceOf(
      ExactImpactQueryError,
    );
    await expect(
      queryExactImpactValues({ ...input, isCurrent: () => false }),
    ).rejects.toMatchObject({ code: 'STALE' });
    expect(mocks.query).not.toHaveBeenCalled();
  });
  it('discards a pending first response without issuing another process request', async () => {
    const first = deferred<any>();
    let active = true;
    mocks.query.mockReturnValueOnce(first.promise);
    const result = queryExactImpactValues({ ...input, isCurrent: () => active });
    active = false;
    first.resolve(response());
    await expect(result).rejects.toMatchObject({ code: 'STALE' });
    expect(mocks.query).toHaveBeenCalledTimes(1);
  });
  it('does not advance another batch after inputs become obsolete', async () => {
    let active = true;
    mocks.query.mockImplementation(async ({ process_id }: any) => {
      if (process_id === 'p4') active = false;
      return response(process_id);
    });
    const processes = Array.from({ length: 10 }, (_, i) => ({
      processId: 'p' + i,
      version: '01.00.000',
    }));
    await expect(
      queryExactImpactValues({ ...input, processes, isCurrent: () => active }),
    ).rejects.toMatchObject({ code: 'STALE' });
    expect(mocks.query).toHaveBeenCalledTimes(5);
  });
  it('propagates a failed process request instead of returning partial values', async () => {
    mocks.query
      .mockResolvedValueOnce(response())
      .mockRejectedValueOnce(new Error('exact version missing'));
    await expect(queryExactImpactValues(input)).rejects.toThrow('exact version missing');
  });
  it('retains exact published selections and rejects missing and non-numeric published values', async () => {
    const result = await queryExactImpactValues({ ...input, dataScope: 'open_data' });
    expect(result.values).toEqual({ p1: 0, p2: -7 });
    expect(mocks.published).toHaveBeenCalledWith({
      impactCategoryId: 'impact',
      processes: [
        { id: 'p1', version: '01.00.001' },
        { id: 'p2', version: '02.00.007' },
      ],
    });
    for (const data of [
      null,
      {},
      { values: [] },
      { values: { p1: 1 } },
      { values: { p1: 1, p2: null } },
      { values: { p1: 1, p2: '2' } },
      {
        ...exactPublished(),
        values: exactPublished().values.map((row) => ({ ...row, version: '09.99.999' })),
      },
      {
        ...exactPublished(),
        values: exactPublished().values.map((row) => ({ ...row, value: null })),
      },
    ]) {
      mocks.published.mockResolvedValueOnce({ data, error: null });
      await expect(
        queryExactImpactValues({ ...input, dataScope: 'open_data' }),
      ).rejects.toMatchObject({ code: 'VALUE' });
    }
  });
  it('contains published errors and rejects a published query without a known unit', async () => {
    mocks.published.mockResolvedValueOnce({
      error: { message: 'publication changed' },
      data: null,
    });
    await expect(
      queryExactImpactValues({ ...input, dataScope: 'open_data' }),
    ).rejects.toMatchObject({ code: 'PUBLICATION' });
    await expect(
      queryExactImpactValues({ ...input, dataScope: 'open_data', expectedUnit: '' }),
    ).rejects.toMatchObject({ code: 'UNIT' });
  });
  it('rejects obsolete published responses', async () => {
    let active = true;
    mocks.published.mockImplementationOnce(async () => {
      active = false;
      return { data: { values: { p1: 1, p2: 2 } }, error: null };
    });
    await expect(
      queryExactImpactValues({ ...input, dataScope: 'open_data', isCurrent: () => active }),
    ).rejects.toMatchObject({ code: 'STALE' });
  });
  it('rejects a published impact identity mismatch when the response identifies the impact', async () => {
    mocks.published.mockResolvedValueOnce({
      data: { impact_id: 'other', values: { p1: 1, p2: 2 } },
      error: null,
    });
    await expect(
      queryExactImpactValues({ ...input, dataScope: 'open_data' }),
    ).rejects.toMatchObject({ code: 'IMPACT' });
    mocks.published.mockResolvedValueOnce({
      data: exactPublished(),
      error: null,
    });
    expect((await queryExactImpactValues({ ...input, dataScope: 'open_data' })).values).toEqual({
      p1: 0,
      p2: -7,
    });
  });
  it('rejects absent revisions and inconsistent units, but preserves registered zero when v1 has no unit', async () => {
    const data = exactPublished();
    mocks.published.mockResolvedValueOnce({
      data: {
        ...data,
        values: data.values.map((row) => ({ ...row, status: 'missing', value: null })),
      },
    });
    await expect(
      queryExactImpactValues({ ...input, dataScope: 'open_data' }),
    ).rejects.toMatchObject({ code: 'UNPUBLISHED' });
    mocks.published.mockResolvedValueOnce({
      data: { ...data, values: data.values.map((row) => ({ ...row, unit: 'g' })) },
    });
    await expect(
      queryExactImpactValues({ ...input, dataScope: 'open_data' }),
    ).rejects.toMatchObject({ code: 'UNIT' });
    mocks.published.mockResolvedValueOnce({
      data: { ...data, values: data.values.map((row) => ({ ...row, unit: 'unknown' })) },
    });
    expect((await queryExactImpactValues({ ...input, dataScope: 'open_data' })).values).toEqual({
      p1: 0,
      p2: -7,
    });
  });
  it('binds batches to one publication and refuses a change midway', async () => {
    const processes = Array.from({ length: 101 }, (_, i) => ({
      processId: 'x' + i,
      version: '01.00.000',
    }));
    const query = { ...input, dataScope: 'open_data' as const, processes };
    const first = exactPublished(processes.slice(0, 100)),
      last = exactPublished(processes.slice(100));
    mocks.published.mockResolvedValueOnce({ data: first }).mockResolvedValueOnce({ data: last });
    const r = await queryExactImpactValues(query);
    expect(Object.keys(r.values)).toHaveLength(101);
    expect(mocks.published.mock.calls.map(([x]) => x.processes.length)).toEqual([100, 1]);
    mocks.published
      .mockResolvedValueOnce({ data: first })
      .mockResolvedValueOnce({ data: { ...last, publication: { id: 'new' } } });
    await expect(queryExactImpactValues(query)).rejects.toMatchObject({ code: 'PUBLICATION' });
  });
});
