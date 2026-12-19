import { CANONICAL_CONTENT_LANGUAGE } from '@/services/general/contentLanguageRegistry';
import { getDataSource, getLangJson } from '@/services/general/util';
import { DEFAULT_LCA_SCOPE } from '@/services/lca/scope';
import type { LCIAResultTable, LciaMethodListData } from '@/services/lciaMethods/data';
import {
  resolveReviewedLciaMethodIdentity,
  toCanonicalLciaMethodId,
  toLciaArtifactLocatorId,
} from '@/services/lciaMethods/evidence';
import { getVerifiedDecompressedMethodEntry } from '@/services/lciaMethods/util';
import type { ProcessTable } from '@/services/processes/data';

export const LCA_SCOPE = DEFAULT_LCA_SCOPE;
export const VALUE_EPSILON = 1e-12;
export const UNKNOWN_LCIA_UNIT = 'unknown';

type LciaMethodListEntry = {
  id?: string;
  version?: string;
  description?: unknown;
  referenceQuantity?: {
    'common:shortDescription'?: unknown;
  };
};

export type ImpactOption = {
  value: string;
  label: string;
  unit: string;
};

export type LcaProcessOption = {
  selectionKey: string;
  value: string;
  processId: string;
  name: string;
  version: string;
  location?: string;
  referenceYear?: string;
  typeOfDataSet?: string;
  label: string;
};

export type LcaAnalysisDataScope =
  'public_plus_owner_draft' | 'current_user' | 'open_data' | 'all_data';

export function toLcaRequestImpactId(impactId: unknown, dataScope?: LcaAnalysisDataScope): string {
  return dataScope === 'public_plus_owner_draft'
    ? toCanonicalLciaMethodId(impactId)
    : toLciaArtifactLocatorId(impactId);
}

type LcaMethodMeta = {
  description?: unknown;
  version?: string;
  referenceQuantityDesc?: unknown;
};

export type SolverLcaImpactValueRow = {
  impact_id: string;
  impact_version?: string;
  impact_index?: number;
  impact_name: string;
  unit: string;
  value: number;
};

export function resolveLangText(value: unknown, lang: string): string {
  if (typeof value === 'string') {
    return value.trim();
  }

  if (Array.isArray(value)) {
    const normalizedLang = lang.toLowerCase();
    const preferred = value.find((item) => {
      const itemLang =
        typeof item?.['@xml:lang'] === 'string' ? item['@xml:lang'].toLowerCase() : '';
      return itemLang === normalizedLang || itemLang.startsWith(`${normalizedLang}-`);
    });
    const fallback = preferred ?? value.find((item) => typeof item?.['#text'] === 'string');
    return typeof fallback?.['#text'] === 'string' ? fallback['#text'].trim() : '';
  }

  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    if (typeof record['#text'] === 'string') {
      return record['#text'].trim();
    }
  }

  return '';
}

export function normalizeNumber(value: unknown): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function getDefaultLcaDataScopeForPath(
  pathname: string,
): Exclude<LcaAnalysisDataScope, 'all_data'> | undefined {
  const dataSource = getDataSource(pathname);
  if (dataSource === 'my') {
    return 'public_plus_owner_draft';
  }
  if (dataSource === 'tg') {
    return 'open_data';
  }
  return undefined;
}

export function buildLcaProcessSelectionKey(processId: string, version: unknown): string {
  const normalizedProcessId = String(processId ?? '').trim();
  const normalizedVersion = String(version ?? '').trim();
  return normalizedVersion ? `${normalizedProcessId}:${normalizedVersion}` : normalizedProcessId;
}

export function buildLcaProcessOptions(
  processes: ProcessTable[],
  config: { dedupeByProcessId?: boolean } = {},
): LcaProcessOption[] {
  const dedupeByProcessId = config.dedupeByProcessId ?? true;
  const seen = new Set<string>();
  const result: LcaProcessOption[] = [];

  processes.forEach((process) => {
    const processId = String(process.id ?? '').trim();
    const version = String(process.version ?? '').trim() || '-';
    const selectionKey = buildLcaProcessSelectionKey(processId, process.version);
    const dedupeKey = dedupeByProcessId ? processId : selectionKey;
    if (!processId || seen.has(dedupeKey)) {
      return;
    }
    seen.add(dedupeKey);
    const processName = String(process.name ?? '').trim() || processId;
    result.push({
      selectionKey,
      value: processId,
      processId,
      name: processName,
      version,
      label: `${processName} (${version})`,
      ...(process.location !== undefined ? { location: process.location } : {}),
      ...(process.referenceYear !== undefined ? { referenceYear: process.referenceYear } : {}),
      ...(process.typeOfDataSet !== undefined ? { typeOfDataSet: process.typeOfDataSet } : {}),
    });
  });

  return result;
}

export function formatPercent(value: number): string {
  if (value > 0 && value < 0.0005) return '<0.1%';
  return `${(value * 100).toFixed(1)}%`;
}

export function formatSourceLabel(source: string): string {
  return source.replace(/_/g, ' ');
}

export function toProgressPercent(normalizedValue: number): number {
  if (!Number.isFinite(normalizedValue) || normalizedValue <= 0) {
    return 0;
  }
  return Math.min(normalizedValue * 100, 100);
}

export function toProgressStatus(
  direction: 'positive' | 'negative' | 'neutral',
): 'normal' | 'exception' {
  return direction === 'negative' ? 'exception' : 'normal';
}

function readTrimmedString(value: unknown): string {
  if (typeof value !== 'string') {
    return '';
  }

  return value.trim();
}

async function getLciaMethodListEntries(): Promise<LciaMethodListEntry[]> {
  const listData = (await getVerifiedDecompressedMethodEntry<LciaMethodListData>('list.json'))
    ?.data;
  if (!listData) throw new Error('load_lcia_method_list_failed');

  return Array.isArray(listData?.files)
    ? (listData.files.filter(
        (item: unknown): item is LciaMethodListEntry => !!item && typeof item === 'object',
      ) as LciaMethodListEntry[])
    : [];
}

export async function loadImpactOptions(lang: string): Promise<ImpactOption[]> {
  const files = await getLciaMethodListEntries();

  return files
    .map((item) => {
      const artifactLocatorId = readTrimmedString(item.id);
      if (!artifactLocatorId) {
        return null;
      }
      const value = toCanonicalLciaMethodId(artifactLocatorId, item.version);

      const label = resolveLangText(item.description, lang) || value;
      const unit =
        resolveLangText(item.referenceQuantity?.['common:shortDescription'], lang) || '-';

      return {
        value,
        label,
        unit,
      } satisfies ImpactOption;
    })
    .filter((item): item is ImpactOption => !!item)
    .sort((left, right) => left.label.localeCompare(right.label));
}

export async function getLcaMethodMetaMap(
  impactIds: string[],
): Promise<Map<string, LcaMethodMeta>> {
  const requestedImpactIds = new Set(
    impactIds.map((id) => readTrimmedString(id)).filter((id) => !!id),
  );
  const canonicalImpactIds = new Set(
    Array.from(requestedImpactIds).map((id) => toCanonicalLciaMethodId(id)),
  );
  if (requestedImpactIds.size === 0) {
    return new Map<string, LcaMethodMeta>();
  }

  let files: LciaMethodListEntry[];
  try {
    files = await getLciaMethodListEntries();
  } catch {
    return new Map<string, LcaMethodMeta>();
  }
  const byId = new Map<string, LcaMethodMeta>();

  files.forEach((item) => {
    const artifactLocatorId = readTrimmedString(item.id);
    const methodId = toCanonicalLciaMethodId(artifactLocatorId, item.version);
    if (!methodId || !canonicalImpactIds.has(methodId)) {
      return;
    }

    const meta = {
      description: item.description,
      version: item.version,
      referenceQuantityDesc: getLangJson(item.referenceQuantity?.['common:shortDescription']),
    };
    byId.set(methodId, meta);
    if (artifactLocatorId !== methodId && requestedImpactIds.has(artifactLocatorId)) {
      byId.set(artifactLocatorId, meta);
    }
  });

  return byId;
}

function toLangFallback(text: string) {
  return getLangJson({ '@xml:lang': CANONICAL_CONTENT_LANGUAGE, '#text': text });
}

export function buildMergedLcaRows(
  baseRows: LCIAResultTable[],
  solverRows: SolverLcaImpactValueRow[],
  methodMetaById: Map<string, LcaMethodMeta>,
): LCIAResultTable[] {
  const mergedRows = baseRows.map((row) => {
    const reference = { ...row.referenceToLCIAMethodDataSet };
    const identity = resolveReviewedLciaMethodIdentity(
      reference?.['@refObjectId'],
      reference?.['@version'],
    );
    if (!identity || !reference['@version']) {
      return { ...row, referenceToLCIAMethodDataSet: reference };
    }
    return {
      ...row,
      key: row.key === reference['@refObjectId'] ? identity.method_id : row.key,
      referenceToLCIAMethodDataSet: {
        ...reference,
        '@refObjectId': identity.method_id,
        '@uri': `../lciamethods/${identity.artifact_locator_id}.xml`,
        '@version': reference['@version'],
      },
    };
  });
  // A solver value replaces saved values for that method, but never inherits
  // the identity or unit of a different revision (including an unknown one).
  const solverByMethodId = new Map<string, LCIAResultTable[]>();
  for (const solverRow of solverRows) {
    const methodId = toCanonicalLciaMethodId(solverRow.impact_id);
    const version = solverRow.impact_version?.trim() || '';
    const existing = version
      ? mergedRows.find(
          (row) =>
            row.referenceToLCIAMethodDataSet?.['@refObjectId'] === methodId &&
            row.referenceToLCIAMethodDataSet?.['@version'] === version,
        )
      : undefined;
    const candidateMeta = methodMetaById.get(methodId);
    const methodMeta = version && candidateMeta?.version === version ? candidateMeta : undefined;
    const shortDescription =
      methodMeta?.description ??
      existing?.referenceToLCIAMethodDataSet?.['common:shortDescription'] ??
      toLangFallback(solverRow.impact_name?.trim() || methodId || '-');
    const unit = solverRow.unit?.trim();
    const unitDesc =
      unit && unit !== UNKNOWN_LCIA_UNIT
        ? toLangFallback(unit)
        : existing?.referenceQuantityDesc || methodMeta?.referenceQuantityDesc;
    const row: LCIAResultTable = {
      key: methodId,
      referenceToLCIAMethodDataSet: {
        '@refObjectId': methodId,
        '@type': 'lCIA method data set',
        '@uri': version ? `../lciamethods/${toLciaArtifactLocatorId(methodId, version)}.xml` : '',
        '@version': version,
        'common:shortDescription':
          shortDescription as LCIAResultTable['referenceToLCIAMethodDataSet']['common:shortDescription'],
      },
      meanAmount: solverRow.value,
      referenceQuantityDesc: unitDesc as string | undefined,
    };
    const rows = solverByMethodId.get(methodId) ?? [];
    rows.push(row);
    solverByMethodId.set(methodId, rows);
  }

  const replaced = new Set<string>();
  const result = mergedRows.flatMap((row) => {
    const id = String(row.referenceToLCIAMethodDataSet?.['@refObjectId'] ?? '');
    const replacements = id ? solverByMethodId.get(id) : undefined;
    if (!replacements) return [row];
    if (replaced.has(id)) return [];
    replaced.add(id);
    return replacements;
  });
  for (const [id, rows] of solverByMethodId) {
    if (!replaced.has(id)) result.push(...rows);
  }
  return result;
}
