import {
  buildLcaProcessOptions,
  buildLcaProcessSelectionKey,
  type LcaProcessOption,
} from '@/pages/Processes/Components/lcaAnalysisShared';
import type { ProcessTable } from '@/services/processes/data';

export function mergeAnalysisProcessRows(
  known: ProcessTable[],
  incoming: ProcessTable[],
): ProcessTable[] {
  const rows = new Map(known.map((row) => [buildLcaProcessSelectionKey(row.id, row.version), row]));
  for (const row of incoming) rows.set(buildLcaProcessSelectionKey(row.id, row.version), row);
  return [...rows.values()];
}

export function exactAnalysisProcessOptions(rows: ProcessTable[]): LcaProcessOption[] {
  return buildLcaProcessOptions(rows, { dedupeByProcessId: false }).map((option) => ({
    ...option,
    value: option.selectionKey,
  }));
}

export function hasAmbiguousAnalysisProcesses(options: LcaProcessOption[]): boolean {
  return new Set(options.map((option) => option.processId)).size !== options.length;
}
