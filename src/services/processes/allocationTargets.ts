import { getFlowProperties } from '../flows/api';
import {
  allocationEntries,
  allocationTargetIds,
  collectAllocationProblems,
  isLegacyAllocation,
  type AllocationProblem,
} from './allocation';
import type { ProcessExchangeData } from './data';

const ALLOCATION_FLOW_BATCH_SIZE = 50;

const extractExchangeFlowRef = (exchange: ProcessExchangeData) => {
  const ref = Array.isArray(exchange.referenceToFlowDataSet)
    ? exchange.referenceToFlowDataSet[0]
    : exchange.referenceToFlowDataSet;
  return { id: ref?.['@refObjectId'] ?? '', version: ref?.['@version'] ?? '' };
};

const collectAffectedProblems = (
  exchanges: ProcessExchangeData[],
  ids: Set<string>,
  code: 'target' | 'unverified',
): AllocationProblem[] =>
  exchanges.flatMap((exchange) => {
    const targets = allocationTargetIds(exchange).filter((id) => ids.has(id));
    return targets.length
      ? [{ code, exchangeId: String(exchange['@dataSetInternalID']), targetIds: targets }]
      : [];
  });

// Resolve product identity against the exact revision across one or more exchange groups
// in a single deduplicated batched flow lookup.
export const verifyAllocationProductProblemsBatch = async (
  exchangeGroups: ProcessExchangeData[][],
): Promise<AllocationProblem[][]> => {
  const results: AllocationProblem[][] = exchangeGroups.map(() => []);
  const pendingGroups: Array<{
    groupIndex: number;
    exchanges: ProcessExchangeData[];
    targetIds: Set<string>;
  }> = [];
  const uniqueRefs = new Map<string, { id: string; version: string }>();

  exchangeGroups.forEach((exchanges, groupIndex) => {
    const problems = collectAllocationProblems(exchanges);
    if (problems.length) {
      results[groupIndex] = problems;
      return;
    }

    const targetIds = new Set(
      exchanges.flatMap((exchange) =>
        isLegacyAllocation(exchange.allocations?.allocation)
          ? []
          : allocationEntries(exchange.allocations?.allocation).map((entry) =>
              String(entry['@internalReferenceToCoProduct']),
            ),
      ),
    );
    if (!targetIds.size) {
      return;
    }

    const refs = exchanges
      .filter((exchange) => targetIds.has(String(exchange['@dataSetInternalID'])))
      .map(extractExchangeFlowRef);
    if (refs.some((ref) => !ref.id || !ref.version)) {
      results[groupIndex] = collectAffectedProblems(exchanges, targetIds, 'target');
      return;
    }

    for (const ref of refs) {
      uniqueRefs.set(`${ref.id}@${ref.version}`, ref);
    }
    pendingGroups.push({ groupIndex, exchanges, targetIds });
  });

  if (!pendingGroups.length) {
    return results;
  }

  const refList = Array.from(uniqueRefs.values());
  const verifiedProductFlows = new Set<string>();

  try {
    for (
      let batchStart = 0;
      batchStart < refList.length;
      batchStart += ALLOCATION_FLOW_BATCH_SIZE
    ) {
      const batch = refList.slice(batchStart, batchStart + ALLOCATION_FLOW_BATCH_SIZE);
      const response = await getFlowProperties(batch);
      if (!response?.data || ('error' in response && response.error)) {
        for (const group of pendingGroups) {
          results[group.groupIndex] = collectAffectedProblems(
            group.exchanges,
            group.targetIds,
            'unverified',
          );
        }
        return results;
      }
      for (const flow of response.data as Array<{
        id: string;
        version: string;
        typeOfDataSet: string;
      }>) {
        if (flow.typeOfDataSet === 'Product flow') {
          verifiedProductFlows.add(`${flow.id}@${flow.version}`);
        }
      }
    }
  } catch {
    for (const group of pendingGroups) {
      results[group.groupIndex] = collectAffectedProblems(
        group.exchanges,
        group.targetIds,
        'unverified',
      );
    }
    return results;
  }

  for (const group of pendingGroups) {
    const invalidIds = new Set(
      group.exchanges
        .filter((exchange) => {
          if (!group.targetIds.has(String(exchange['@dataSetInternalID']))) return false;
          const ref = extractExchangeFlowRef(exchange);
          return !verifiedProductFlows.has(`${ref.id}@${ref.version}`);
        })
        .map((exchange) => String(exchange['@dataSetInternalID'])),
    );
    results[group.groupIndex] = collectAffectedProblems(group.exchanges, invalidIds, 'target');
  }

  return results;
};

// Resolve product identity against the exact revision. The existing properties
// lookup can fall back to another revision; such rows do not verify a target.
export const verifyAllocationProductProblems = async (
  exchanges: ProcessExchangeData[],
): Promise<AllocationProblem[]> => (await verifyAllocationProductProblemsBatch([exchanges]))[0];

export const verifyAllocationProducts = async (exchanges: ProcessExchangeData[]) => {
  const problem = (await verifyAllocationProductProblems(exchanges))[0];
  return problem?.code === 'unverified' ? 'target' : problem?.code;
};
