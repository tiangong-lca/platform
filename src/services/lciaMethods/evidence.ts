import staticCacheManifestJson from '../../../public/lciamethods/cache_manifest.json';
import staticMethodListJson from '../../../public/lciamethods/list.json';
import type {
  LcaCalculationEvidence,
  LcaCalculationEvidenceV1,
  LcaCalculationEvidenceV2,
  LciaCalculationStatus,
  LciaStaticCacheBundleManifest,
  LciaStaticCacheMethod,
  LciaStaticCalculationReport,
} from './data';

export const STATIC_LCIA_CACHE_MANIFEST = staticCacheManifestJson as LciaStaticCacheBundleManifest;
export const STATIC_LCIA_METHOD_LIST = staticMethodListJson;
export const STATIC_LCIA_CACHE_MANIFEST_PATH = 'lciamethods/cache_manifest.json' as const;
export const STATIC_LCIA_CACHE_MANIFEST_SHA256 =
  '5973d9693e58c6efc3d1627a091fbbc6fc22af629074391efb1d9f03b7cf3dab';

export function resolveReviewedLciaMethodIdentity(
  methodOrLocatorId: unknown,
  version?: unknown,
): LciaStaticCacheMethod | null {
  if (typeof methodOrLocatorId !== 'string' || !methodOrLocatorId.trim()) {
    return null;
  }
  const normalizedId = methodOrLocatorId.trim();
  const normalizedVersion = typeof version === 'string' ? version.trim() : '';
  const candidates = STATIC_LCIA_CACHE_MANIFEST.methods.filter(
    (method) => method.method_id === normalizedId || method.artifact_locator_id === normalizedId,
  );
  if (normalizedVersion) {
    return candidates.find((method) => method.method_version === normalizedVersion) ?? null;
  }
  return candidates.length === 1 ? candidates[0] : null;
}

export function toCanonicalLciaMethodId(methodOrLocatorId: unknown, version?: unknown): string {
  const normalizedId = typeof methodOrLocatorId === 'string' ? methodOrLocatorId.trim() : '';
  return resolveReviewedLciaMethodIdentity(normalizedId, version)?.method_id ?? normalizedId;
}

export function toLciaArtifactLocatorId(methodOrLocatorId: unknown, version?: unknown): string {
  const normalizedId = typeof methodOrLocatorId === 'string' ? methodOrLocatorId.trim() : '';
  return (
    resolveReviewedLciaMethodIdentity(normalizedId, version)?.artifact_locator_id ?? normalizedId
  );
}

export const LCIA_EVIDENCE_EXTENSION_NAMESPACE =
  'https://lca.tiangong.earth/ILCD/Extensions/LCIACalculationEvidence/2026';
export const LCIA_EVIDENCE_EXTENSION_KEY = 'tg:lciaCalculationEvidence';

const SHA256_RE = /^[0-9a-f]{64}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function normalizeSha256(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const normalized = value.trim().toLowerCase();
  return SHA256_RE.test(normalized) ? normalized : null;
}

export async function computeLciaSha256(value: string | ArrayBuffer): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle?.digest) {
    throw new Error('SHA-256 digest is unavailable in this browser');
  }
  const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : value;
  const digest = await subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function normalizeLcaCalculationEvidenceV1(
  raw: Record<string, unknown>,
): LcaCalculationEvidenceV1 | null {
  if (raw.schema_version !== 'lca.calculation_evidence.v1') {
    return null;
  }
  const scopeManifestSha256 = normalizeSha256(raw.scope_manifest_sha256);
  const source = isRecord(raw.lcia_method_factor_source) ? raw.lcia_method_factor_source : null;
  const sourceSnapshotSha256 = normalizeSha256(source?.source_snapshot_sha256);
  const methodManifestSha256 = normalizeSha256(source?.method_manifest_sha256);
  const factorManifestSha256 = normalizeSha256(source?.factor_manifest_sha256);
  if (
    !scopeManifestSha256 ||
    !source ||
    source.schema_version !== 'lca.method_factor_source.snapshot.v1' ||
    (source.source_kind !== 'database' && source.source_kind !== 'static_cache_bundle') ||
    (source.source_kind === 'database' && source.relation !== 'public.lciamethods') ||
    !sourceSnapshotSha256 ||
    !methodManifestSha256 ||
    !factorManifestSha256
  ) {
    return null;
  }

  return {
    schema_version: 'lca.calculation_evidence.v1' as const,
    scope_manifest_sha256: scopeManifestSha256,
    lcia_method_factor_source: {
      schema_version: 'lca.method_factor_source.snapshot.v1' as const,
      source_kind: source.source_kind,
      ...(source.source_kind === 'database' ? { relation: 'public.lciamethods' as const } : {}),
      source_snapshot_sha256: sourceSnapshotSha256,
      method_manifest_sha256: methodManifestSha256,
      factor_manifest_sha256: factorManifestSha256,
    },
  };
}

function normalizeLcaCalculationEvidenceV2(
  raw: Record<string, unknown>,
): LcaCalculationEvidenceV2 | null {
  if (raw.schema_version !== 'lca.calculation_evidence.v2') return null;
  const scopeManifestSha256 = normalizeSha256(raw.scope_manifest_sha256);
  const source = isRecord(raw.lcia_method_factor_source) ? raw.lcia_method_factor_source : null;
  const bundleManifestSha256 = normalizeSha256(source?.bundle_manifest_sha256);
  const sourceSnapshotSha256 = normalizeSha256(source?.source_snapshot_sha256);
  const methodManifestSha256 = normalizeSha256(source?.method_manifest_sha256);
  const methodIdentityManifestSha256 = normalizeSha256(source?.method_identity_manifest_sha256);
  const factorManifestSha256 = normalizeSha256(source?.factor_manifest_sha256);
  if (
    !scopeManifestSha256 ||
    !source ||
    source.schema_version !== 'lca.method_factor_source.snapshot.v2' ||
    source.source_kind !== 'static_cache_bundle' ||
    source.bundle_manifest_path !== STATIC_LCIA_CACHE_MANIFEST_PATH ||
    bundleManifestSha256 !== STATIC_LCIA_CACHE_MANIFEST_SHA256 ||
    source.bundle_version !== STATIC_LCIA_CACHE_MANIFEST.bundle_version ||
    sourceSnapshotSha256 !== STATIC_LCIA_CACHE_MANIFEST.source_snapshot_sha256 ||
    methodManifestSha256 !== STATIC_LCIA_CACHE_MANIFEST.method_manifest_sha256 ||
    methodIdentityManifestSha256 !== STATIC_LCIA_CACHE_MANIFEST.method_identity_manifest_sha256 ||
    factorManifestSha256 !== STATIC_LCIA_CACHE_MANIFEST.factor_manifest_sha256 ||
    source.method_count !== STATIC_LCIA_CACHE_MANIFEST.methods.length
  ) {
    return null;
  }
  return {
    schema_version: 'lca.calculation_evidence.v2' as const,
    scope_manifest_sha256: scopeManifestSha256,
    lcia_method_factor_source: {
      schema_version: 'lca.method_factor_source.snapshot.v2' as const,
      source_kind: 'static_cache_bundle' as const,
      bundle_manifest_path: STATIC_LCIA_CACHE_MANIFEST_PATH,
      bundle_manifest_sha256: bundleManifestSha256,
      bundle_version: source.bundle_version,
      source_snapshot_sha256: sourceSnapshotSha256,
      method_manifest_sha256: methodManifestSha256,
      method_identity_manifest_sha256: methodIdentityManifestSha256,
      factor_manifest_sha256: factorManifestSha256,
      method_count: source.method_count,
    },
  };
}

export function normalizeLcaCalculationEvidence(raw: unknown): LcaCalculationEvidence | null {
  if (!isRecord(raw)) return null;
  return normalizeLcaCalculationEvidenceV2(raw) ?? normalizeLcaCalculationEvidenceV1(raw);
}

export function resolveServiceLciaStatus(evidenceRaw: unknown): {
  status: LciaCalculationStatus;
  evidence: LcaCalculationEvidence | null;
  reason: string | null;
} {
  const evidence = normalizeLcaCalculationEvidence(evidenceRaw);
  if (evidence?.schema_version === 'lca.calculation_evidence.v2') {
    return { status: 'complete', evidence, reason: null };
  }
  return {
    status: 'method_source_drift',
    evidence,
    reason: evidence ? 'legacy_calculation_evidence_v1' : 'calculation_evidence_missing_or_invalid',
  };
}

export function buildStaticLciaSource(
  observedListSha256?: string | null,
  observedFactorSha256?: string | null,
): LciaStaticCalculationReport['source'] {
  return {
    schema_version: 'lcia.method_factor_source.static_cache_bundle.v1',
    source_kind: 'static_cache_bundle',
    bundle_version: STATIC_LCIA_CACHE_MANIFEST.bundle_version,
    source_snapshot_sha256: STATIC_LCIA_CACHE_MANIFEST.source_snapshot_sha256,
    method_manifest_sha256: STATIC_LCIA_CACHE_MANIFEST.method_manifest_sha256,
    method_identity_manifest_sha256: STATIC_LCIA_CACHE_MANIFEST.method_identity_manifest_sha256,
    factor_manifest_sha256: STATIC_LCIA_CACHE_MANIFEST.factor_manifest_sha256,
    observed_list_sha256: observedListSha256 ?? null,
    observed_factor_sha256: observedFactorSha256 ?? null,
  };
}

export function serializeStaticLciaReport(
  report: LciaStaticCalculationReport,
): Record<string, unknown> {
  return {
    '@xmlns:tg': LCIA_EVIDENCE_EXTENSION_NAMESPACE,
    [LCIA_EVIDENCE_EXTENSION_KEY]: {
      '@schemaVersion': report.schema_version,
      '#text': JSON.stringify(report),
    },
  };
}

export function parseStaticLciaReport(raw: unknown): LciaStaticCalculationReport | null {
  if (!isRecord(raw)) {
    return null;
  }
  const extension = raw[LCIA_EVIDENCE_EXTENSION_KEY];
  const text = isRecord(extension) ? extension['#text'] : extension;
  if (typeof text !== 'string') {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(text);
    if (!isRecord(parsed) || parsed.schema_version !== 'lcia.frontend_calculation_report.v1') {
      return null;
    }
    const source = parsed.source;
    if (
      !isRecord(source) ||
      source.schema_version !== 'lcia.method_factor_source.static_cache_bundle.v1' ||
      source.source_kind !== 'static_cache_bundle' ||
      source.bundle_version !== STATIC_LCIA_CACHE_MANIFEST.bundle_version ||
      source.source_snapshot_sha256 !== STATIC_LCIA_CACHE_MANIFEST.source_snapshot_sha256 ||
      source.method_manifest_sha256 !== STATIC_LCIA_CACHE_MANIFEST.method_manifest_sha256 ||
      source.method_identity_manifest_sha256 !==
        STATIC_LCIA_CACHE_MANIFEST.method_identity_manifest_sha256 ||
      source.factor_manifest_sha256 !== STATIC_LCIA_CACHE_MANIFEST.factor_manifest_sha256
    ) {
      return null;
    }

    // Historical reports used a separate success status for sparse characterization.
    const status =
      parsed.calculation_status === 'incomplete_coverage' ? 'complete' : parsed.calculation_status;
    const reason = parsed.failure_reason;
    const listHash = source.observed_list_sha256;
    const factorHash = source.observed_factor_sha256;
    if (
      (listHash !== null && typeof listHash !== 'string') ||
      (factorHash !== null && typeof factorHash !== 'string')
    ) {
      return null;
    }
    if (status === 'complete') {
      if (
        listHash !== STATIC_LCIA_CACHE_MANIFEST.files.list.sha256 ||
        factorHash !== STATIC_LCIA_CACHE_MANIFEST.files.factors.sha256 ||
        reason !== null
      ) {
        return null;
      }
    } else if (
      (status !== 'calculation_failure' && status !== 'method_source_drift') ||
      typeof reason !== 'string' ||
      !reason.trim()
    ) {
      return null;
    }

    return {
      schema_version: parsed.schema_version,
      calculation_status: status,
      source: buildStaticLciaSource(listHash, factorHash),
      failure_reason: reason,
    };
  } catch {
    return null;
  }
}
