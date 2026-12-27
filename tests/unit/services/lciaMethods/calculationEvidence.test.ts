import {
  buildStaticCalculationFailure,
  calculateStaticLcia,
} from '@/services/lciaMethods/calculation';
import type { LciaMethodListData } from '@/services/lciaMethods/data';
import {
  computeLciaSha256,
  normalizeLcaCalculationEvidence,
  parseStaticLciaReport,
  resolveReviewedLciaMethodIdentity,
  resolveServiceLciaStatus,
  serializeStaticLciaReport,
  STATIC_LCIA_CACHE_MANIFEST,
  toCanonicalLciaMethodId,
  toLciaArtifactLocatorId,
} from '@/services/lciaMethods/evidence';
import { genProcessJsonOrdered } from '@/services/processes/util';
import { webcrypto } from 'node:crypto';
import { serviceEvidence } from './evidenceFixture';

const manifest = STATIC_LCIA_CACHE_MANIFEST;
const methods = manifest.methods;
const primary = methods[0];
const listData: LciaMethodListData = {
  files: methods.map((method) => ({
    id: method.artifact_locator_id,
    filename: method.artifact_filename,
    version: method.method_version,
    description: [{ '@xml:lang': 'en', '#text': method.method_id }],
  })),
};

const exchange = (overrides: Record<string, unknown> = {}) =>
  ({
    '@dataSetInternalID': 'exchange-1',
    referenceToFlowDataSet: { '@refObjectId': 'flow-1', '@version': '01.00.000' },
    exchangeDirection: 'OUTPUT',
    meanAmount: '3',
    resultingAmount: '3',
    ...overrides,
  }) as any;

const sourceProof = {
  observedListSha256: manifest.files.list.sha256,
  observedFactorSha256: manifest.files.factors.sha256,
};

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

describe('reviewed LCIA calculation and evidence', () => {
  beforeAll(() => {
    Object.defineProperty(globalThis, 'crypto', { configurable: true, value: webcrypto });
  });

  it('maps the reviewed alias in both canonical and published-artifact directions', () => {
    expect(toCanonicalLciaMethodId('9ec743ea-6b00-400d-a53b-61547a3fc03c', '01.01.000')).toBe(
      '503699e0-eca9-4089-8bf8-e0f49c93e578',
    );
    expect(toLciaArtifactLocatorId('503699e0-eca9-4089-8bf8-e0f49c93e578', '01.01.000')).toBe(
      '9ec743ea-6b00-400d-a53b-61547a3fc03c',
    );
    expect(toCanonicalLciaMethodId('unreviewed-method')).toBe('unreviewed-method');
  });

  it('rejects ambiguous identity inputs and verifies the SHA-256 digest of text and bytes', async () => {
    expect(resolveReviewedLciaMethodIdentity(undefined)).toBeNull();
    expect(resolveReviewedLciaMethodIdentity('   ')).toBeNull();
    expect(resolveReviewedLciaMethodIdentity(primary.method_id, '99.99.999')).toBeNull();
    expect(resolveReviewedLciaMethodIdentity(primary.method_id)).toEqual(primary);
    expect(toCanonicalLciaMethodId(42)).toBe('');
    expect(toLciaArtifactLocatorId(null)).toBe('');
    await expect(computeLciaSha256('abc')).resolves.toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    await expect(computeLciaSha256(new TextEncoder().encode('abc').buffer)).resolves.toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );

    const crypto = globalThis.crypto;
    Object.defineProperty(globalThis, 'crypto', { configurable: true, value: undefined });
    await expect(computeLciaSha256('abc')).rejects.toThrow('SHA-256 digest is unavailable');
    Object.defineProperty(globalThis, 'crypto', { configurable: true, value: crypto });
  });

  it('accepts v2 evidence with or without historical pair counts and returns only provenance', () => {
    const historical = {
      ...serviceEvidence,
      lcia_factor_coverage: { coverage_status: 'incomplete_coverage', by_method: [] },
    };
    expect(normalizeLcaCalculationEvidence(historical)).toEqual(serviceEvidence);
    for (const raw of [historical, serviceEvidence]) {
      expect(resolveServiceLciaStatus(raw)).toEqual({
        status: 'complete',
        evidence: serviceEvidence,
        reason: null,
      });
    }
  });

  it('normalizes legacy sources without trusting them as evidence of the reviewed bundle', () => {
    const legacy = {
      schema_version: 'lca.calculation_evidence.v1',
      scope_manifest_sha256: 'a'.repeat(64),
      lcia_method_factor_source: {
        schema_version: 'lca.method_factor_source.snapshot.v1',
        source_kind: 'static_cache_bundle',
        source_snapshot_sha256: 'b'.repeat(64),
        method_manifest_sha256: 'c'.repeat(64),
        factor_manifest_sha256: 'd'.repeat(64),
      },
    };
    expect(
      resolveServiceLciaStatus({
        ...legacy,
        scope_manifest_sha256: 'A'.repeat(64),
        lcia_factor_coverage: { obsolete: true },
      }),
    ).toEqual({
      status: 'method_source_drift',
      evidence: legacy,
      reason: 'legacy_calculation_evidence_v1',
    });
    const base = {
      ...legacy,
      lcia_method_factor_source: {
        ...legacy.lcia_method_factor_source,
        source_kind: 'database',
        relation: 'public.lciamethods',
      },
    };
    expect(normalizeLcaCalculationEvidence(base)).toEqual(base);
    const mutations: Array<(value: any) => void> = [
      (v) => (v.scope_manifest_sha256 = 1),
      (v) => (v.lcia_method_factor_source = null),
      (v) => (v.lcia_method_factor_source.schema_version = 'wrong'),
      (v) => (v.lcia_method_factor_source.source_kind = 'wrong'),
      (v) => (v.lcia_method_factor_source.relation = 'wrong'),
      (v) => (v.lcia_method_factor_source.source_snapshot_sha256 = 'bad'),
      (v) => (v.lcia_method_factor_source.method_manifest_sha256 = 'bad'),
      (v) => (v.lcia_method_factor_source.factor_manifest_sha256 = 'bad'),
    ];
    for (const mutate of mutations) {
      const candidate = clone(base);
      mutate(candidate);
      expect(normalizeLcaCalculationEvidence(candidate)).toBeNull();
    }
    expect(normalizeLcaCalculationEvidence(null)).toBeNull();
    expect(normalizeLcaCalculationEvidence({ schema_version: 'unknown' })).toBeNull();
  });

  it('calculates from serialized zeros and still rejects a conflicting unparameterized zero', async () => {
    const run = (referenceToVariable?: string) => {
      const saved = genProcessJsonOrdered('test-process', {
        exchanges: {
          exchange: [exchange({ meanAmount: '4', resultingAmount: '0', referenceToVariable })],
        },
      });
      return calculateStaticLcia({
        exchanges: saved.processDataSet.exchanges.exchange,
        listData,
        factors: {
          'flow-1:OUTPUT': {
            '@version': '01.00.000',
            factor: [{ key: primary.method_id, value: '2' }],
          },
        },
        ...sourceProof,
      });
    };

    const scaled = await run('scale');
    expect(scaled.results[0].meanAmount).toBe('0');
    const conflict = await run();
    expect(conflict.results).toEqual([]);
    expect(conflict.report.failure_reason).toContain('exchange[0].resultingAmount');
  });

  it('rejects unparameterized conflicts and uses the supplied effective amount for a variable', async () => {
    const run = (referenceToVariable?: string) =>
      calculateStaticLcia({
        exchanges: [
          exchange({ meanAmount: '0.306', resultingAmount: '306.0', referenceToVariable }),
        ],
        listData,
        factors: {
          'flow-1:OUTPUT': {
            '@version': '01.00.000',
            factor: [{ key: primary.method_id, value: '2' }],
          },
        },
        ...sourceProof,
      });
    const conflict = await run();
    expect(conflict.results).toEqual([]);
    expect(conflict.report.failure_reason).toContain('exchange[0].resultingAmount');
    const valid = await run('scale');
    expect(valid.results[0].meanAmount).toBe('612');
    expect(valid.report.calculation_status).toBe('complete');
  });

  it('emits explicit zero and maps locator aliases', async () => {
    const result = await calculateStaticLcia({
      exchanges: [
        exchange(),
        exchange({ '@dataSetInternalID': 'exchange-2', meanAmount: '4', resultingAmount: '4' }),
      ],
      listData,
      factors: {
        'flow-1:OUTPUT': {
          '@version': '01.00.000',
          factor: [{ key: primary.method_id, value: '0' }],
        },
      },
      ...sourceProof,
    });

    expect(result.results).toEqual([
      expect.objectContaining({
        key: primary.method_id,
        meanAmount: '0',
        referenceToLCIAMethodDataSet: expect.objectContaining({
          '@refObjectId': primary.method_id,
          '@uri': `../lciamethods/${primary.artifact_locator_id}.xml`,
        }),
      }),
    ]);
    expect(result.report).toEqual({
      schema_version: 'lcia.frontend_calculation_report.v1',
      calculation_status: 'complete',
      source: expect.objectContaining({
        observed_list_sha256: sourceProof.observedListSha256,
        observed_factor_sha256: sourceProof.observedFactorSha256,
      }),
      failure_reason: null,
    });
  });

  it.each(['NaN', 'Infinity', '-Infinity'])(
    'rejects a non-finite factor (%s) even alongside valid totals',
    async (value) => {
      const result = await calculateStaticLcia({
        exchanges: [exchange()],
        listData,
        factors: {
          'flow-1:OUTPUT': {
            '@version': '01.00.000',
            factor: [
              { key: primary.method_id, value },
              { key: methods[1].method_id, value: '4' },
            ],
          },
        },
        ...sourceProof,
      });
      expect(result.results).toEqual([]);
      expect(result.report.calculation_status).toBe('method_source_drift');
      expect(result.report.failure_reason).toContain('non_finite_factor');
    },
  );

  it('rejects unbound duplicate factors instead of summing or deduplicating them', async () => {
    const result = await calculateStaticLcia({
      exchanges: [exchange()],
      listData,
      factors: {
        'flow-1:OUTPUT': {
          '@version': '01.00.000',
          factor: [
            { key: primary.method_id, value: '2' },
            { key: primary.method_id, value: '2' },
          ],
        },
      },
      ...sourceProof,
    });
    expect(result.results).toEqual([]);
    expect(result.report.calculation_status).toBe('method_source_drift');
    expect(result.report.failure_reason).toContain('nonregional_default_source_mismatch');
  });

  it('skips unusable exchanges and absent exact factors while preserving valid contributions', async () => {
    const result = await calculateStaticLcia({
      exchanges: [
        exchange({ referenceToFlowDataSet: undefined }),
        exchange({ exchangeDirection: 'SIDEWAYS' }),
        exchange({ meanAmount: 'Infinity' }),
        exchange({ resultingAmount: 'NaN', referenceToVariable: 'factor' }),
        exchange({ resultingAmount: undefined, referenceToVariable: 'factor' }),
        exchange({ referenceToFlowDataSet: { '@refObjectId': 'flow-1' } }),
        exchange({ referenceToFlowDataSet: { '@refObjectId': 'flow-1', '@version': '02.00.000' } }),
        exchange({ referenceToFlowDataSet: { '@refObjectId': 'other', '@version': '01.00.000' } }),
        exchange({ resultingAmount: null }),
        exchange({ meanAmount: null }),
      ],
      listData,
      factors: {
        'flow-1:OUTPUT': {
          '@version': '01.00.000',
          factor: [{ key: primary.method_id, value: '2' }],
        },
      },
      ...sourceProof,
    });
    expect(result.results).toEqual([
      expect.objectContaining({ key: primary.method_id, meanAmount: '12' }),
    ]);
    expect(result.report.calculation_status).toBe('complete');
    expect(result.report.failure_reason).toBeNull();
  });

  it('fails closed with no numeric result when reviewed file hashes drift', async () => {
    const result = await calculateStaticLcia({
      exchanges: [exchange()],
      listData,
      factors: {
        'flow-1:OUTPUT': {
          '@version': '01.00.000',
          factor: [{ key: primary.method_id, value: '2' }],
        },
      },
      observedListSha256: '0'.repeat(64),
      observedFactorSha256: manifest.files.factors.sha256,
    });
    expect(result.results).toEqual([]);
    expect(result.report.calculation_status).toBe('method_source_drift');
    expect(result.report.failure_reason).toContain('method_list_sha256_mismatch');
  });

  it('rejects missing service evidence and each v2 source-contract mismatch', () => {
    const invalid = {
      status: 'method_source_drift',
      evidence: null,
      reason: 'calculation_evidence_missing_or_invalid',
    };
    expect(resolveServiceLciaStatus(undefined)).toEqual(invalid);
    const mutations: Array<(value: any) => void> = [
      (v) => (v.scope_manifest_sha256 = 'bad'),
      (v) => (v.lcia_method_factor_source = null),
      (v) => (v.lcia_method_factor_source.schema_version = 'wrong'),
      (v) => (v.lcia_method_factor_source.source_kind = 'database'),
      (v) => (v.lcia_method_factor_source.bundle_manifest_path = 'wrong'),
      (v) => (v.lcia_method_factor_source.bundle_manifest_sha256 = 'f'.repeat(64)),
      (v) => (v.lcia_method_factor_source.bundle_version = 'wrong'),
      (v) => (v.lcia_method_factor_source.source_snapshot_sha256 = 'f'.repeat(64)),
      (v) => (v.lcia_method_factor_source.method_manifest_sha256 = 'f'.repeat(64)),
      (v) => (v.lcia_method_factor_source.method_identity_manifest_sha256 = 'f'.repeat(64)),
      (v) => (v.lcia_method_factor_source.factor_manifest_sha256 = 'f'.repeat(64)),
      (v) => (v.lcia_method_factor_source.method_count = methods.length - 1),
    ];
    for (const mutate of mutations) {
      const candidate = clone(serviceEvidence);
      mutate(candidate);
      expect(resolveServiceLciaStatus(candidate)).toEqual(invalid);
    }
  });

  it('reads historical LCIAResults common:other without carrying the old matrix forward', async () => {
    const { report } = await calculateStaticLcia({
      exchanges: [exchange()],
      listData,
      factors: {},
      ...sourceProof,
    });
    const historical = {
      ...report,
      calculation_status: 'incomplete_coverage',
      method_factor_coverage: { coverage_status: 'incomplete_coverage', by_method: [] },
    };
    const LCIAResults = {
      'common:other': {
        'tg:lciaCalculationEvidence': {
          '@schemaVersion': report.schema_version,
          '#text': JSON.stringify(historical),
        },
      },
    };
    expect(parseStaticLciaReport(LCIAResults['common:other'])).toEqual(report);
    expect(report.calculation_status).toBe('complete');
    expect(parseStaticLciaReport(serializeStaticLciaReport(report))).toEqual(report);
    expect(parseStaticLciaReport({ 'tg:lciaCalculationEvidence': JSON.stringify(report) })).toEqual(
      report,
    );

    const mutations: Array<(value: any) => void> = [
      (v) => (v.schema_version = 'wrong'),
      (v) => (v.source = null),
      (v) => (v.source.schema_version = 'wrong'),
      (v) => (v.source.source_kind = 'database'),
      (v) => (v.source.bundle_version = 'wrong'),
      (v) => (v.source.source_snapshot_sha256 = 'f'.repeat(64)),
      (v) => (v.source.method_manifest_sha256 = 'f'.repeat(64)),
      (v) => (v.source.method_identity_manifest_sha256 = 'f'.repeat(64)),
      (v) => (v.source.factor_manifest_sha256 = 'f'.repeat(64)),
      (v) => (v.source.observed_list_sha256 = 'f'.repeat(64)),
      (v) => (v.source.observed_factor_sha256 = 'f'.repeat(64)),
      (v) => (v.source.observed_list_sha256 = undefined),
      (v) => (v.source.observed_factor_sha256 = 42),
      (v) => (v.failure_reason = 'failed'),
      (v) => (v.failure_reason = undefined),
      (v) => (v.calculation_status = 'queued'),
    ];
    for (const base of [historical, report]) {
      for (const mutate of mutations) {
        const candidate = clone(base);
        mutate(candidate);
        expect(
          parseStaticLciaReport({ 'tg:lciaCalculationEvidence': JSON.stringify(candidate) }),
        ).toBeNull();
      }
    }
  });

  it.each(['calculation_failure', 'method_source_drift'] as const)(
    'requires a reason for %s reports',
    (status) => {
      const { report, results } = buildStaticCalculationFailure(status, 'unavailable');
      expect(results).toEqual([]);
      expect(parseStaticLciaReport(serializeStaticLciaReport(report))).toEqual(report);
      for (const failure_reason of [undefined, null, '', '   ', 1]) {
        expect(
          parseStaticLciaReport({
            'tg:lciaCalculationEvidence': JSON.stringify({ ...report, failure_reason }),
          }),
        ).toBeNull();
      }
    },
  );

  it('rejects malformed and missing static extensions', () => {
    expect(parseStaticLciaReport(null)).toBeNull();
    expect(parseStaticLciaReport({})).toBeNull();
    expect(parseStaticLciaReport({ 'tg:lciaCalculationEvidence': '{' })).toBeNull();
    expect(parseStaticLciaReport({ 'tg:lciaCalculationEvidence': 'null' })).toBeNull();
  });

  it('covers calculation boundary inputs without publishing untrusted numeric output', async () => {
    const inputDirection = await calculateStaticLcia({
      exchanges: [
        exchange({
          exchangeDirection: 'INPUT',
          resultingAmount: undefined,
          '@dataSetInternalID': undefined,
          referenceToFlowDataSet: [{ '@refObjectId': 'flow-1', '@version': '01.00.000' }],
        }),
      ],
      listData: {
        files: listData.files.map((file, index) =>
          index === 0 ? { ...file, description: undefined } : file,
        ),
      } as any,
      factors: {
        'flow-1:INPUT': {
          '@version': '01.00.000',
          factor: [{ key: primary.method_id, value: '2' }],
        },
      },
      ...sourceProof,
    });
    expect(inputDirection.results[0]).toMatchObject({
      referenceToLCIAMethodDataSet: {
        'common:shortDescription': [{ '@xml:lang': 'en', '#text': primary.method_id }],
      },
    });
    expect(inputDirection.results[0].meanAmount).toBe('6');

    const invalidList = await calculateStaticLcia({
      exchanges: [],
      listData: { files: null as any },
      factors: {},
      ...sourceProof,
    });
    expect(invalidList.report.failure_reason).toContain('method_list_manifest_mismatch');

    for (const key of ['unknown-method', '']) {
      const drift = await calculateStaticLcia({
        exchanges: [exchange()],
        listData,
        factors: { 'flow-1:OUTPUT': { '@version': '01.00.000', factor: [{ key, value: '1' }] } },
        ...sourceProof,
      });
      expect(drift.results).toEqual([]);
      expect(drift.report.failure_reason).toContain(
        key ? `unknown_factor_method_id:${key}` : 'unknown_factor_method_id:<empty>',
      );
    }

    const missingOptionalFields = await calculateStaticLcia({
      exchanges: [
        exchange({
          exchangeDirection: null,
          meanAmount: null,
        }),
      ],
      listData,
      factors: {},
      ...sourceProof,
    });
    expect(missingOptionalFields.results).toEqual([]);
    expect(missingOptionalFields.report.calculation_status).toBe('complete');

    const noFactorArray = await calculateStaticLcia({
      exchanges: [exchange()],
      listData,
      factors: { 'flow-1:OUTPUT': { '@version': '01.00.000', factor: null as any } },
      ...sourceProof,
    });
    expect(noFactorArray.results).toEqual([]);
    expect(noFactorArray.report.calculation_status).toBe('complete');

    const nullFactorKey = await calculateStaticLcia({
      exchanges: [exchange()],
      listData,
      factors: {
        'flow-1:OUTPUT': { '@version': '01.00.000', factor: [{ key: null as any, value: '1' }] },
      },
      ...sourceProof,
    });
    expect(nullFactorKey.report.failure_reason).toContain('unknown_factor_method_id:<empty>');

    const factorHashDrift = await calculateStaticLcia({
      exchanges: [],
      listData,
      factors: {},
      observedListSha256: manifest.files.list.sha256,
      observedFactorSha256: 'f'.repeat(64),
    });
    expect(factorHashDrift.report.failure_reason).toBe('factor_map_sha256_mismatch');

    expect(parseStaticLciaReport(serializeStaticLciaReport(factorHashDrift.report))).toEqual(
      factorHashDrift.report,
    );
  });
});
