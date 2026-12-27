import type { LcaCalculationEvidenceV2 } from '@/services/lciaMethods/data';
import {
  STATIC_LCIA_CACHE_MANIFEST as manifest,
  STATIC_LCIA_CACHE_MANIFEST_PATH,
  STATIC_LCIA_CACHE_MANIFEST_SHA256,
} from '@/services/lciaMethods/evidence';

export const serviceEvidence: LcaCalculationEvidenceV2 = {
  schema_version: 'lca.calculation_evidence.v2',
  scope_manifest_sha256: 'a'.repeat(64),
  lcia_method_factor_source: {
    schema_version: 'lca.method_factor_source.snapshot.v2',
    source_kind: 'static_cache_bundle',
    bundle_manifest_path: STATIC_LCIA_CACHE_MANIFEST_PATH,
    bundle_manifest_sha256: STATIC_LCIA_CACHE_MANIFEST_SHA256,
    bundle_version: manifest.bundle_version,
    source_snapshot_sha256: manifest.source_snapshot_sha256,
    method_manifest_sha256: manifest.method_manifest_sha256,
    method_identity_manifest_sha256: manifest.method_identity_manifest_sha256,
    factor_manifest_sha256: manifest.factor_manifest_sha256,
    method_count: manifest.methods.length,
  },
};
