import type { LifeCycleModelPortItem } from '@/services/lifeCycleModels/data';
import type { ProcessExchangeData, ProcessExchangeTable } from '@/services/processes/data';

export const exchangeFlow = (exchange?: ProcessExchangeData) =>
  Array.isArray(exchange?.referenceToFlowDataSet)
    ? exchange.referenceToFlowDataSet[0]
    : exchange?.referenceToFlowDataSet;

const exchangeId = (exchange: ProcessExchangeData) =>
  String(exchange?.['@dataSetInternalID'] ?? '');

export type ExchangePort = {
  exchange: ProcessExchangeData;
  id: string;
  selected: boolean;
  repeated?: boolean;
};

// X6 uses the whole port ID to keep edges attached. Connection code reads the
// direction and flow UUID from the first and last segments respectively.
export const resolveExchangePorts = (
  exchanges: ProcessExchangeData[],
  existing: LifeCycleModelPortItem[] = [],
  fallbackDirection = '-',
): ExchangePort[] => {
  const byFlow = new Map<string, ExchangePort[]>();
  const rows = exchanges.map((exchange) => {
    const direction = (exchange?.exchangeDirection ?? fallbackDirection).toUpperCase();
    const flowId = exchangeFlow(exchange)?.['@refObjectId'] ?? '-';
    const id = `${direction}:${flowId}`;
    const row: ExchangePort = { exchange, id, selected: false };
    const group = byFlow.get(id) ?? [];
    group.push(row);
    byFlow.set(id, group);
    return row;
  });

  // Disambiguate before pagination or filtering the selection. This keeps the
  // same ID even when only one of several occurrences is selected.
  for (const group of byFlow.values()) {
    if (group.length === 1) continue;
    const used = new Set<string>();
    group.forEach((row, index) => {
      row.repeated = true;
      const internalId = exchangeId(row.exchange);
      const suffix =
        !internalId || used.has(internalId)
          ? `row-${index}`
          : `exchange-${encodeURIComponent(internalId)}`;
      used.add(internalId);
      row.id = row.id.replace(':', `:${suffix}:`);
    });
  }

  const matched = new Set<string>();
  for (const port of existing) {
    const parts = port.id?.split(':');
    if (!parts || parts.length < 2 || matched.has(port.id)) continue;
    const group = byFlow.get(`${parts[0].toUpperCase()}:${parts[parts.length - 1]}`);
    if (!group) continue;

    const internalId = String(port.data?.exchangeInternalId ?? '');
    let row = group.find(
      (candidate) =>
        !candidate.selected &&
        candidate.id === port.id &&
        (!internalId || exchangeId(candidate.exchange) === internalId),
    );
    if (!row && internalId) {
      row = group.find(
        (candidate) => !candidate.selected && exchangeId(candidate.exchange) === internalId,
      );
    } else if (!row && !(parts.length === 3 && /^(exchange|row)-/.test(parts[1]))) {
      // Legacy IDs can include an opaque middle segment. A reference port
      // represents the quantitative reference even when it is not listed first.
      const candidates = group.filter((candidate) => !candidate.selected);
      row =
        candidates.find(
          ({ exchange }) =>
            exchange?.quantitativeReference === true && port.data?.quantitativeReference === true,
        ) ??
        candidates.find(
          ({ exchange }) =>
            port.data?.flowVersion &&
            exchangeFlow(exchange)?.['@version'] === port.data.flowVersion,
        ) ??
        candidates[0];
    }
    if (row) {
      row.id = port.id;
      row.selected = true;
      matched.add(port.id);
    }
  }
  return rows;
};

export const selectedExchangePortIds = (ports: ExchangePort[], direction: string) =>
  ports
    .filter(
      ({ selected, exchange }) =>
        selected && exchange?.exchangeDirection?.toUpperCase() === direction.toUpperCase(),
    )
    .map(({ id }) => id);

export const withExchangePortKeys = (rows: ProcessExchangeTable[], ports: ExchangePort[] = []) => {
  return rows.map((row, index) => ({
    ...row,
    key: ports[index].id,
    referenceToFlowDataSet:
      ports[index].repeated && exchangeId(ports[index].exchange)
        ? `${row.referenceToFlowDataSet} #${row.dataSetInternalID}`
        : row.referenceToFlowDataSet,
  }));
};
