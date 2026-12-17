import { queryPublishedLciaResults } from '@/services/dataProducts';
import { queryLcaResults, type LcaQueryResponse } from '@/services/lca';
import {
  LCA_SCOPE,
  UNKNOWN_LCIA_UNIT,
  type LcaAnalysisDataScope,
  type LcaProcessOption,
} from '@/pages/Processes/Components/lcaAnalysisShared';
import {
  publishedLciaQueryMeta,
  publishedValuesByProcessId,
  shouldUsePublishedLciaResults,
} from '@/pages/Processes/Components/publishedLciaResults';

export class ExactImpactQueryError extends Error {
  constructor(readonly code: string) {
    // The page supplies its existing localized failure message.
    super('');
    this.name = 'ExactImpactQueryError';
  }
}

export interface ExactImpactQueryInput {
  processes: Pick<LcaProcessOption, 'processId' | 'version'>[];
  impactId: string;
  expectedUnit?: string;
  dataScope: LcaAnalysisDataScope;
  isCurrent: () => boolean;
}

function requireText(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) throw new ExactImpactQueryError('IDENTITY');
  return value.trim();
}

function knownUnit(value: unknown) {
  const unit = typeof value === 'string' ? value.trim() : '';
  return unit === '-' || unit === UNKNOWN_LCIA_UNIT ? '' : unit;
}

function requireValue(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value))
    throw new ExactImpactQueryError('VALUE');
  return value;
}

/** One exact version per process, from one unscaled numerical result or one published query. */
export async function queryExactImpactValues({
  processes,
  impactId,
  expectedUnit,
  dataScope,
  isCurrent,
}: ExactImpactQueryInput) {
  const current = () => {
    if (!isCurrent()) throw new ExactImpactQueryError('STALE');
  };
  current();
  if (
    !processes.length ||
    new Set(processes.map((item) => item.processId)).size !== processes.length
  )
    throw new ExactImpactQueryError('SELECTION');
  for (const process of processes) {
    requireText(process.processId);
    requireText(process.version);
  }
  requireText(impactId);
  let unit = knownUnit(expectedUnit);
  if (shouldUsePublishedLciaResults(dataScope)) {
    if (!unit) throw new ExactImpactQueryError('UNIT');
    const response = await queryPublishedLciaResults({
      mode: 'processes_one_impact',
      impactCategoryId: impactId,
      processes: processes.map((process) => ({ id: process.processId, version: process.version })),
    });
    current();
    if (response.error) throw new ExactImpactQueryError('PUBLICATION');
    if (response.data?.impact_id !== undefined && response.data.impact_id !== impactId)
      throw new ExactImpactQueryError('IMPACT');
    const raw = publishedValuesByProcessId(response.data);
    const values = Object.fromEntries(
      processes.map((process) => [process.processId, requireValue(raw[process.processId])]),
    );
    return { values, unit, meta: publishedLciaQueryMeta(response.data) };
  }

  let snapshotId = '';
  let resultId = '';
  let impactVersion: string | undefined;
  const values: Record<string, number> = {};
  const query = async (process: ExactImpactQueryInput['processes'][number]) => {
    current();
    const response = await queryLcaResults({
      scope: LCA_SCOPE,
      data_scope: dataScope,
      mode: 'process_all_impacts',
      process_id: process.processId,
      process_version: process.version,
      ...(snapshotId ? { snapshot_id: snapshotId } : {}),
      allow_fallback: false,
    });
    current();
    return { process, response };
  };
  const accept = (
    process: ExactImpactQueryInput['processes'][number],
    response: LcaQueryResponse,
  ) => {
    if (
      response.mode !== 'process_all_impacts' ||
      response.source !== 'all_unit' ||
      response.meta?.scaled_amount !== undefined ||
      response.meta?.scaled_from_all_unit_result_id !== undefined
    )
      throw new ExactImpactQueryError('SOURCE');
    const snapshot = requireText(response.snapshot_id);
    const result = requireText(response.result_id);
    if ((snapshotId && snapshot !== snapshotId) || (resultId && result !== resultId))
      throw new ExactImpactQueryError('RESULT');
    const data = response.data as { process_id?: unknown; values?: unknown };
    if (!data || data.process_id !== process.processId || !Array.isArray(data.values))
      throw new ExactImpactQueryError('PROCESS');
    const matches = data.values.filter(
      (row): row is Record<string, unknown> =>
        Boolean(row) && typeof row === 'object' && row.impact_id === impactId,
    );
    if (matches.length !== 1) throw new ExactImpactQueryError('IMPACT');
    const impact = matches[0]!;
    const actualUnit = knownUnit(impact.unit);
    if (!actualUnit || (unit && actualUnit !== unit)) throw new ExactImpactQueryError('UNIT');
    const version = impact.impact_version === undefined ? '' : requireText(impact.impact_version);
    if (impactVersion !== undefined && version !== impactVersion)
      throw new ExactImpactQueryError('IMPACT_VERSION');
    const value = requireValue(impact.value);
    requireText(response.meta?.computed_at);
    snapshotId = snapshot;
    resultId = result;
    unit = actualUnit;
    impactVersion = version;
    values[process.processId] = value;
  };
  const first = await query(processes[0]!);
  accept(first.process, first.response);
  for (let offset = 1; offset < processes.length; offset += 4) {
    current();
    const batch = await Promise.all(processes.slice(offset, offset + 4).map(query));
    current();
    for (const item of batch) accept(item.process, item.response);
  }
  current();
  return {
    values,
    unit,
    meta: {
      snapshotId,
      resultId,
      source: 'all_unit',
      computedAt: first.response.meta.computed_at,
      calculationEvidence: first.response.meta.calculation_evidence,
    },
  };
}
