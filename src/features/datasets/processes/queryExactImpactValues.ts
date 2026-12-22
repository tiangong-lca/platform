import { queryExactPublishedLciaResults } from '@/services/dataProducts';
import {
  publishedProcessKey,
  validatePublishedValues,
} from '@/services/dataProducts/publishedClimate';
import { queryLcaResults, type LcaQueryResponse } from '@/services/lca';
import {
  LCA_SCOPE,
  UNKNOWN_LCIA_UNIT,
  type LcaAnalysisDataScope,
  type LcaProcessOption,
} from '@/pages/Processes/Components/lcaAnalysisShared';
import {
  publishedLciaQueryMeta,
  shouldUsePublishedLciaResults,
} from '@/pages/Processes/Components/publishedLciaResults';

export class ExactImpactQueryError extends Error {
  constructor(
    readonly code: string,
    readonly missing: string[] = [],
  ) {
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

/** One exact version per process, from one unscaled numerical result or one publication. */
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
    // The legacy ID-keyed reader reports missing versions as zero. Pin each
    // page of the exact reader to the same publication, package and snapshot.
    const values: Record<string, number> = {};
    let identity: string | undefined;
    const missing: string[] = [];
    let meta: ReturnType<typeof publishedLciaQueryMeta>;
    for (let offset = 0; offset < processes.length; offset += 100) {
      const batch = processes
        .slice(offset, offset + 100)
        .map(({ processId: id, version }) => ({ id, version }));
      const { data, error } = await queryExactPublishedLciaResults({
        impactCategoryId: impactId,
        processes: batch,
      });
      current();
      if (error) throw new ExactImpactQueryError('PUBLICATION');
      if (data?.impact_id !== undefined && data.impact_id !== impactId)
        throw new ExactImpactQueryError('IMPACT');
      if (!data) throw new ExactImpactQueryError('VALUE');
      const requested = new Set(batch.map(publishedProcessKey));
      let rows;
      try {
        rows = validatePublishedValues(data, impactId, requested);
      } catch {
        throw new ExactImpactQueryError('VALUE');
      }
      const key = JSON.stringify([
        data.publication.id,
        data.package.id,
        requireText(data.package.snapshotId),
      ]);
      if (identity && identity !== key) throw new ExactImpactQueryError('PUBLICATION');
      identity = key;
      meta = publishedLciaQueryMeta({
        publication: data.publication,
        package: data.package,
        rowCount: data.rowCount,
      });
      for (const row of rows.values()) {
        if (row.status === 'missing') {
          missing.push(publishedProcessKey(row));
          continue;
        }
        // Early v1 packages record "unknown". Keep the selected method's
        // display unit for these, but reject a different declared unit.
        const returned = knownUnit(row.unit);
        if (returned && returned !== unit) throw new ExactImpactQueryError('UNIT');
        values[row.id] = requireValue(row.value);
      }
    }
    if (missing.length) throw new ExactImpactQueryError('UNPUBLISHED', missing);
    return { values, unit, meta: meta! };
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
