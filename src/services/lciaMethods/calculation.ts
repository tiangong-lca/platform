import { findProcessExchangeAmountConflict } from '@tiangong-lca/tidas-sdk/core';
import { toBigNumberOrNaN, toBigNumberOrZero } from '@/services/general/bignumber';
import { CANONICAL_CONTENT_LANGUAGE } from '@/services/general/contentLanguageRegistry';
import type { ProcessExchangeData } from '@/services/processes/data';
import type BigNumber from 'bignumber.js';
import type {
  LciaFlowFactorMap,
  LciaMethodListData,
  LCIAResultTable,
  LciaStaticCalculationResult,
} from './data';
import { buildStaticLciaSource, STATIC_LCIA_CACHE_MANIFEST } from './evidence';
import { selectNonregionalFactors } from './nonregional';

type StaticCalculationInput = {
  exchanges: ProcessExchangeData[];
  listData: LciaMethodListData;
  factors: LciaFlowFactorMap;
  observedListSha256?: string;
  observedFactorSha256?: string;
};

const normalizeExchangeFlowRef = (exchange: ProcessExchangeData) =>
  Array.isArray(exchange.referenceToFlowDataSet)
    ? exchange.referenceToFlowDataSet[0]
    : exchange.referenceToFlowDataSet;

function calculationAmountSource(exchange: ProcessExchangeData) {
  return (exchange.resultingAmount !== null && exchange.resultingAmount !== undefined) ||
    exchange.referenceToVariable?.trim()
    ? 'resultingAmount'
    : 'meanAmount';
}

function listMatchesManifest(listData: LciaMethodListData): boolean {
  if (
    !Array.isArray(listData.files) ||
    listData.files.length !== STATIC_LCIA_CACHE_MANIFEST.methods.length
  ) {
    return false;
  }
  const listed = new Map(listData.files.map((method) => [method.id, method]));
  return STATIC_LCIA_CACHE_MANIFEST.methods.every((method) => {
    const entry = listed.get(method.artifact_locator_id);
    return entry?.version === method.method_version && entry?.filename === method.artifact_filename;
  });
}

export function buildStaticCalculationFailure(
  status: 'calculation_failure' | 'method_source_drift',
  failureReason: string,
  observed?: { listSha256?: string; factorSha256?: string },
): LciaStaticCalculationResult {
  return {
    results: [],
    report: {
      schema_version: 'lcia.frontend_calculation_report.v1',
      calculation_status: status,
      source: buildStaticLciaSource(observed?.listSha256, observed?.factorSha256),
      failure_reason: failureReason,
    },
  };
}

export async function calculateStaticLcia(
  input: StaticCalculationInput,
): Promise<LciaStaticCalculationResult> {
  const { exchanges, listData, factors, observedListSha256, observedFactorSha256 } = input;
  const observed = { listSha256: observedListSha256, factorSha256: observedFactorSha256 };
  const sourceDriftReasons: string[] = [];

  if (!listMatchesManifest(listData)) {
    sourceDriftReasons.push('method_list_manifest_mismatch');
  }
  if (observedListSha256 !== STATIC_LCIA_CACHE_MANIFEST.files.list.sha256) {
    sourceDriftReasons.push('method_list_sha256_mismatch');
  }
  if (observedFactorSha256 !== STATIC_LCIA_CACHE_MANIFEST.files.factors.sha256) {
    sourceDriftReasons.push('factor_map_sha256_mismatch');
  }
  if (sourceDriftReasons.length > 0) {
    return buildStaticCalculationFailure(
      'method_source_drift',
      sourceDriftReasons.join(','),
      observed,
    );
  }

  const methodIds = new Set(STATIC_LCIA_CACHE_MANIFEST.methods.map((method) => method.method_id));
  const listedByLocator = new Map(listData.files.map((method) => [method.id, method]));
  const totals = new Map<string, BigNumber>();
  for (const [exchangeIndex, exchange] of exchanges.entries()) {
    const flowRef = normalizeExchangeFlowRef(exchange);
    const flowId = String(flowRef?.['@refObjectId'] ?? '').trim();
    const direction = String(exchange.exchangeDirection ?? '')
      .trim()
      .toUpperCase();
    const conflict = findProcessExchangeAmountConflict(exchange);
    if (conflict) {
      return buildStaticCalculationFailure(
        'calculation_failure',
        `exchange[${exchangeIndex}].resultingAmount: ${conflict.message}`,
        observed,
      );
    }
    const amount = toBigNumberOrNaN(exchange[calculationAmountSource(exchange)]);
    if (
      !flowId ||
      (direction !== 'INPUT' && direction !== 'OUTPUT') ||
      !amount.isFinite() ||
      (exchange.meanAmount !== null &&
        exchange.meanAmount !== undefined &&
        !toBigNumberOrNaN(exchange.meanAmount).isFinite())
    ) {
      continue;
    }

    const group = factors[`${flowId}:${direction}`];
    const flowVersion = String(flowRef?.['@version'] ?? '').trim();
    const factorEntries =
      flowVersion && group?.['@version'] === flowVersion && Array.isArray(group.factor)
        ? group.factor
        : [];
    const entriesByMethod = new Map<string, typeof factorEntries>();
    for (const factor of factorEntries) {
      const factorMethodId = String(factor?.key ?? '').trim();
      if (!methodIds.has(factorMethodId)) {
        sourceDriftReasons.push(`unknown_factor_method_id:${factorMethodId || '<empty>'}`);
        continue;
      }
      if (!toBigNumberOrNaN(factor.value).isFinite()) {
        sourceDriftReasons.push(
          `non_finite_factor:${factorMethodId}:${flowId}:${flowVersion}:${direction}`,
        );
        continue;
      }
      entriesByMethod.set(factorMethodId, [...(entriesByMethod.get(factorMethodId) ?? []), factor]);
    }

    for (const [methodId, entries] of entriesByMethod) {
      const selected = selectNonregionalFactors(methodId, flowId, flowVersion, direction, entries);
      if (selected === null) {
        sourceDriftReasons.push(
          `nonregional_default_source_mismatch:${methodId}:${flowId}:${flowVersion}:${direction}`,
        );
        continue;
      }
      for (const factor of selected) {
        const total = totals.get(methodId) ?? toBigNumberOrZero(0);
        totals.set(methodId, total.plus(amount.times(factor.value)));
      }
    }
  }

  if (sourceDriftReasons.length > 0) {
    const reason = Array.from(new Set(sourceDriftReasons)).sort().join(',');
    return buildStaticCalculationFailure('method_source_drift', reason, observed);
  }
  const results = STATIC_LCIA_CACHE_MANIFEST.methods.flatMap((method) => {
    const value = totals.get(method.method_id);
    if (!value?.isFinite()) {
      return [];
    }
    const metadata = listedByLocator.get(method.artifact_locator_id);
    const result: LCIAResultTable = {
      key: method.method_id,
      referenceToLCIAMethodDataSet: {
        '@refObjectId': method.method_id,
        '@type': 'LCIA method data set',
        '@uri': `../lciamethods/${method.artifact_locator_id}.xml`,
        '@version': method.method_version,
        'common:shortDescription': metadata?.description ?? [
          { '@xml:lang': CANONICAL_CONTENT_LANGUAGE, '#text': method.method_id },
        ],
      },
      meanAmount: value.toString(),
    };
    return [result];
  });

  return {
    results,
    report: {
      schema_version: 'lcia.frontend_calculation_report.v1',
      calculation_status: 'complete',
      source: buildStaticLciaSource(observedListSha256, observedFactorSha256),
      failure_reason: null,
    },
  };
}
