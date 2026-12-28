import type {
  ClosureArtifactLifecycleState,
  ClosureArtifactV1,
  ClosureCheckSummaryV1,
  ClosureScopeIdentityV1,
} from '@/services/dataProducts';
import { resolveContentLanguages } from '@/services/general/contentLanguageRegistry';
import { resolveRouteViewState } from '@/services/general/routeViewState';
import type {
  CalculationBundleArtifact,
  CalculationBundleProcessRecord,
} from '@/services/lcaReleases';
import { toCanonicalLciaMethodId } from '@/services/lciaMethods/evidence';
import type { TaskSummaryV2 } from '@/services/taskCenter/types';

export const closureCheckPollIntervalMs = 2_000;
export const closureCheckPollMaxAttempts = 30;
export const MAX_INLINE_ARTIFACT_BYTES = 24 * 1024 * 1024;
export const SUBMITTED_BUILD_PENDING_PHASE = 'waiting_for_worker_processing';

export type CommandAction =
  | 'createResultSet'
  | 'createClosureCheck'
  | 'createBuild'
  | 'previewPackage'
  | 'publishPackage'
  | 'unpublishPublication';

export type CommandSummaryRow = {
  label: string;
  value: string;
};

export type LciaMethodListPayload = {
  files?: Array<{
    id?: string;
    version?: string;
    description?: unknown;
    referenceQuantity?: {
      'common:shortDescription'?: unknown;
    };
  }>;
};

export type ImpactCategoryOption = {
  label: string;
  value: string;
  version: string;
};

export type LciaResultPackageOption = {
  value: string;
  label: string;
  packageId: string;
  packageName?: string;
  packageVersion?: string;
  buildId?: string;
  status?: string;
  includedInputCount?: string;
  eligibleInputCount?: string;
};

export type StatusTone = 'success' | 'error' | 'processing' | 'warning' | 'default';

export function isTerminalTaskStatus(status: TaskSummaryV2['workerStatus'] | undefined): boolean {
  return Boolean(
    status && ['completed', 'blocked', 'stale', 'failed', 'cancelled'].includes(status),
  );
}

export function newIdempotencyToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `closure-check-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function selectedImpactCategoryIdentity(
  value: unknown,
  options: ImpactCategoryOption[],
): ClosureScopeIdentityV1 | null {
  if (typeof value !== 'string') return null;
  const option = options.find((candidate) => candidate.value === value);
  return option ? { id: option.value, version: option.version } : null;
}

export function reviewedLciaMethodSet(options: ImpactCategoryOption[]): ClosureScopeIdentityV1[] {
  const identities = new Map<string, ClosureScopeIdentityV1>();
  options.forEach((option) => {
    const identity = { id: option.value.trim(), version: option.version.trim() };
    if (!identity.id || !identity.version) return;
    identities.set(`${identity.id}\u0000${identity.version}`, identity);
  });
  return [...identities.values()];
}

export function scopeSelectionKey(
  values: Record<string, unknown>,
  options: ImpactCategoryOption[] = [],
): string {
  return JSON.stringify({
    coverageMode: values.coverageMode ?? 'global_eligible',
    lciaMethods: reviewedLciaMethodSet(options),
  });
}

export function parseDataProcessingDeepLink(search: string): {
  activeTabKey: 'builds' | 'preview' | 'exports' | 'publication';
  packageId?: string;
  processId?: string;
  processVersion?: string;
  closureCheckId?: string;
  resultBuildId?: string;
  resultSetId?: string;
} {
  const params = new URLSearchParams(search);
  const activeTabKey = resolveRouteViewState('data-processing-tab', params.get('tab')) as
    'builds' | 'preview' | 'exports' | 'publication';
  const value = (name: string) => params.get(name)?.trim() || undefined;
  return {
    activeTabKey,
    packageId: value('packageId'),
    processId: value('processId'),
    processVersion: value('processVersion'),
    closureCheckId: value('closureCheckId'),
    resultBuildId: value('resultBuildId'),
    resultSetId: value('resultSetId'),
  };
}

export function stringifyCommandData(value: unknown): string {
  if (value === null || value === undefined) return '-';
  if (typeof value === 'string') return value;
  return JSON.stringify(value);
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

export function firstString(...values: unknown[]): string | undefined {
  return values.find((value): value is string => typeof value === 'string' && value.trim() !== '');
}

export function normalizeStatus(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

export function statusToneFromValue(value: unknown): StatusTone {
  switch (normalizeStatus(value)) {
    case 'completed':
    case 'current':
    case 'published':
    case 'ready':
    case 'preview_ready':
      return 'success';
    case 'failed':
    case 'error':
      return 'error';
    case 'running':
    case 'processing':
    case 'in_progress':
      return 'processing';
    case 'queued':
    case 'pending':
    case 'waiting':
    case 'blocked':
      return 'warning';
    default:
      return 'default';
  }
}

export function firstNumberText(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
    if (typeof value === 'string' && value.trim() !== '') return value;
  }
  return undefined;
}

export function firstDisplayString(...values: unknown[]): string | undefined {
  return values.find(
    (value): value is string =>
      typeof value === 'string' &&
      value.trim() !== '' &&
      value.trim() !== '-' &&
      value.trim().toLowerCase() !== 'unknown',
  );
}

export function unknownArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function recordArray(value: unknown): Record<string, unknown>[] {
  return unknownArray(value).filter(isRecord);
}

export function packageCountLabel(option: LciaResultPackageOption): string | undefined {
  if (option.includedInputCount && !option.eligibleInputCount) return option.includedInputCount;
  if (!option.includedInputCount && option.eligibleInputCount) return option.eligibleInputCount;
  if (!option.includedInputCount || !option.eligibleInputCount) return undefined;
  return `${option.includedInputCount}/${option.eligibleInputCount}`;
}

export function stateCodeFromProcess(value: unknown): string {
  const record = isRecord(value) ? value : {};
  return firstNumberText(record.stateCode, record.state_code) ?? '-';
}

export function stateCodeCountsFromProcesses(
  processes: unknown[],
): Array<{ stateCode: string; count: number }> {
  const counts = new Map<string, number>();
  processes.forEach((process) => {
    const stateCode = stateCodeFromProcess(process);
    counts.set(stateCode, (counts.get(stateCode) ?? 0) + 1);
  });
  return Array.from(counts.entries())
    .map(([stateCode, count]) => ({ stateCode, count }))
    .sort((left, right) => left.stateCode.localeCompare(right.stateCode));
}

export function stateCodeCountsFromScope(
  value: unknown,
): Array<{ stateCode: string; count: number }> {
  return recordArray(value)
    .map((item) => {
      const count = typeof item.count === 'number' ? item.count : Number(item.count);
      return {
        stateCode: firstNumberText(item.stateCode, item.state_code) ?? '-',
        count: Number.isFinite(count) ? count : 0,
      };
    })
    .filter((item) => item.count > 0)
    .sort((left, right) => left.stateCode.localeCompare(right.stateCode));
}

export function formatArtifactByteSize(value: unknown): string {
  if (value === null || value === undefined || value === '') return '-';
  const size = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(size) || size < 0) return '-';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / 1024 / 1024).toFixed(2)} MB`;
}

export function formatTimestamp(value: unknown): string {
  const raw = firstString(value);
  if (!raw) return '-';
  const match = raw.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/);
  return match ? `${match[1]} ${match[2]}` : raw;
}

export function numberField(value: unknown): number {
  const numeric = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(numeric) ? numeric : 0;
}

export function processDetailHref(processId: string, processVersion: string): string {
  const params = new URLSearchParams({
    id: processId,
    version: processVersion,
    mode: 'view',
  });
  return `/mydata/processes?${params.toString()}`;
}

function lineFromSnapshotOutput(stdoutTail: unknown, prefix: string): string | undefined {
  if (typeof stdoutTail !== 'string') return undefined;
  return stdoutTail
    .split('\n')
    .find((line) => line.startsWith(`[${prefix}]`))
    ?.replace(new RegExp(`^\\[${prefix}\\]\\s*`), '')
    .trim();
}

export function summarizeSnapshotMatrix(stdoutTail: unknown): string | undefined {
  const line = lineFromSnapshotOutput(stdoutTail, 'matrix');
  return line?.match(/process_count=\S+\s+flow_count=\S+\s+impact_count=\S+/)?.[0] ?? line;
}

export function summarizeSnapshotCoverage(stdoutTail: unknown): string | undefined {
  const line = lineFromSnapshotOutput(stdoutTail, 'coverage');
  return line?.match(/unique_match=\S+\s+any_match=\S+\s+singular_risk=\S+/)?.[0] ?? line;
}

export function createSubmittedBuildTask(data: unknown): TaskSummaryV2 | null {
  const record = isRecord(data) ? data : null;
  const jobId = firstString(record?.workerJobId, record?.worker_job_id);
  if (!jobId) return null;
  const buildId = firstString(record?.buildId, record?.build_id);
  const timestamp = new Date().toISOString();
  return {
    schemaVersion: 'task-summary.v2',
    jobId,
    jobKind: 'lcia_result.package_build',
    workerStatus: 'queued',
    domainValidity: 'none',
    projectionUpdatedAt: timestamp,
    capabilities: {
      canCancel: false,
      canDownloadReport: false,
      canOpenWorkbench: true,
      canPreviewResult: false,
    },
    id: jobId,
    category: 'data_product',
    title: firstString(record?.name, record?.packageName) ?? 'Result set generation',
    runState: 'active',
    phase: SUBMITTED_BUILD_PENDING_PHASE,
    createdAt: timestamp,
    updatedAt: timestamp,
    ...(buildId ? { deepLink: { routeKey: 'data_product.package', params: {} } } : {}),
  };
}

export function packageOptionFromTaskSummary(task: TaskSummaryV2): LciaResultPackageOption | null {
  if (!task.resultPackageId) return null;
  return {
    value: task.resultPackageId,
    label: task.title || task.resultPackageId,
    packageId: task.resultPackageId,
    packageName: task.title,
    status: task.domainStatus,
    ...(typeof task.progressCounters?.completed === 'number'
      ? { includedInputCount: String(task.progressCounters.completed) }
      : {}),
    ...(typeof task.progressCounters?.total === 'number'
      ? { eligibleInputCount: String(task.progressCounters.total) }
      : {}),
  };
}

export function packageOptionsFromTaskSummaries(tasks: TaskSummaryV2[]): LciaResultPackageOption[] {
  const options = new Map<string, LciaResultPackageOption>();
  tasks.forEach((task) => {
    const option = packageOptionFromTaskSummary(task);
    if (option) options.set(option.packageId, option);
  });
  return [...options.values()];
}

export function resolveLocalizedText(value: unknown, locale: string): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) {
    const entries = value.filter(
      (item): item is Record<string, unknown> => item !== null && typeof item === 'object',
    );
    const hasText = (item: Record<string, unknown>) =>
      String(item['#text'] ?? '').trim().length > 0;
    const fallback =
      resolveContentLanguages(locale)
        .map((languageCode) =>
          entries.find(
            (item) =>
              String(item['@xml:lang'] ?? '')
                .trim()
                .toLowerCase() === languageCode && hasText(item),
          ),
        )
        .find((item): item is Record<string, unknown> => item !== undefined) ??
      entries.find(hasText);
    return fallback ? String(fallback['#text']) : '';
  }
  if (value && typeof value === 'object') {
    return String((value as Record<string, unknown>)['#text'] ?? '');
  }
  return '';
}

export function buildImpactCategoryOptions(
  payload: LciaMethodListPayload,
  locale: string,
): ImpactCategoryOption[] {
  return (payload.files ?? []).flatMap((file) => {
    const id = typeof file.id === 'string' ? file.id.trim() : '';
    const version = typeof file.version === 'string' ? file.version.trim() : '';
    if (!id || !/^\d{2}\.\d{2}\.\d{3}$/.test(version)) return [];
    const methodId = toCanonicalLciaMethodId(id, version);
    const name = resolveLocalizedText(file.description, locale) || id;
    const unit = resolveLocalizedText(file.referenceQuantity?.['common:shortDescription'], locale);
    const suffix = [version, unit].filter(Boolean).join(' / ');
    return [{ value: methodId, version, label: `${name} (${suffix})` }];
  });
}

export function parseImpactCategoryOptionLabel(label?: string) {
  if (!label) return {};
  const match = label.match(/^(.*?)\s*\((.*?)\)\s*$/);
  if (!match) return { name: label };
  const parts = match[2].split('/').map((part) => part.trim());
  return {
    name: match[1].trim(),
    version: parts[0],
    unit: parts.slice(1).join(' / '),
  };
}

export function effectiveClosureRunStatus(
  closureCheck: Pick<ClosureCheckSummaryV1, 'runStatus' | 'workerJob'>,
  closureTask?: Pick<TaskSummaryV2, 'workerStatus' | 'phase' | 'progressFraction'>,
): ClosureCheckSummaryV1['runStatus'] {
  if (['passed', 'blocked', 'failed', 'cancelled'].includes(closureCheck.runStatus)) {
    return closureCheck.runStatus;
  }
  const statuses = [closureCheck.workerJob?.status, closureTask?.workerStatus];
  if (statuses.includes('failed')) return 'failed';
  if (statuses.includes('cancelled')) return 'cancelled';
  if (
    closureCheck.runStatus === 'running' ||
    statuses.some((status) => status === 'running' || status === 'waiting') ||
    (closureCheck.workerJob?.progressFraction ?? closureTask?.progressFraction ?? 0) > 0
  )
    return 'running';
  return 'queued';
}

export function effectiveClosureTaskStatus(
  task: Pick<TaskSummaryV2, 'domainStatus' | 'workerStatus'>,
): string {
  if (
    task.domainStatus &&
    ['passed', 'blocked', 'failed', 'cancelled'].includes(task.domainStatus)
  ) {
    return task.domainStatus;
  }
  return task.workerStatus;
}

export function effectiveClosureProgress(
  closureCheck: Pick<ClosureCheckSummaryV1, 'workerJob'>,
  closureTask?: Pick<TaskSummaryV2, 'phase' | 'progressFraction'>,
): { phase?: string; percent?: number } {
  const fraction = closureCheck.workerJob?.progressFraction ?? closureTask?.progressFraction;
  return {
    phase: closureCheck.workerJob?.phase ?? closureTask?.phase,
    percent:
      typeof fraction === 'number'
        ? Math.max(0, Math.min(100, Math.round(fraction * 100)))
        : undefined,
  };
}

export function closureCheckNeedsPolling(
  closureCheck: ClosureCheckSummaryV1 | null,
  closureTask?: Pick<TaskSummaryV2, 'workerStatus' | 'phase' | 'progressFraction'>,
): boolean {
  return Boolean(
    closureCheck &&
    (['queued', 'running'].includes(effectiveClosureRunStatus(closureCheck, closureTask)) ||
      closureCheck.artifacts?.some((artifact) => artifact.artifactState === 'pending')),
  );
}

export function closureCheckPollDelayMs(attemptCount: number): number {
  return attemptCount < 15 ? closureCheckPollIntervalMs : 5_000;
}

export function closureArtifactLifecycleState(
  artifact: ClosureArtifactV1 | undefined,
  now: number,
  forcedExpired = false,
): ClosureArtifactLifecycleState {
  if (forcedExpired) return 'expired';
  if (!artifact) return 'unavailable';
  if (artifact.artifactState === 'pending') return 'preparing';
  if (artifact.artifactState === 'ready') {
    return Date.parse(artifact.artifactExpiresAt) > now ? 'available' : 'expired';
  }
  if (artifact.artifactState === 'expired') return 'expired';
  if (artifact.artifactState === 'failed') return 'failed';
  return 'unavailable';
}

export function formatClosureTimestamp(value: unknown): string {
  if (typeof value !== 'string' || !value) return '-';
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return value;
  return new Date(timestamp).toISOString().slice(0, 16).replace('T', ' ');
}

export function artifactForProcess(
  artifacts: CalculationBundleArtifact[],
  kind: string,
  processIndex: number,
): CalculationBundleArtifact | undefined {
  return artifacts.find(
    (artifact) =>
      artifact.kind === kind &&
      (artifact.firstProcessIndex ?? -1) <= processIndex &&
      (artifact.lastProcessIndex ?? -1) >= processIndex,
  );
}

export function artifactInlineByteSize(artifact: CalculationBundleArtifact): number {
  return Math.max(artifact.byteSize, artifact.uncompressedByteSize ?? artifact.byteSize);
}

export function assertInlineArtifact(artifact: CalculationBundleArtifact): void {
  if (artifactInlineByteSize(artifact) > MAX_INLINE_ARTIFACT_BYTES) {
    throw new Error(
      'This result chunk is too large for inline preview. Open Exports to download the result files.',
    );
  }
}

export function formatBundleNumber(value: number): string {
  if (!Number.isFinite(value)) return '-';
  if (value === 0) return '0';
  const absolute = Math.abs(value);
  return absolute >= 1e6 || absolute < 1e-4 ? value.toExponential(6) : value.toPrecision(8);
}

export function processOptionLabel(process: CalculationBundleProcessRecord): string {
  return `${process.rootProcess.id} · ${process.rootProcess.version} · #${process.processIndex}`;
}

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function recordsToCsv(headers: string[], rows: unknown[][]): string {
  return `${[headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\n')}\n`;
}

export function saveBlobDownload(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  try {
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
  } finally {
    link.remove();
    URL.revokeObjectURL(url);
  }
}

export function hashValue(value: unknown): string {
  return typeof value === 'string' && value.length > 0 ? value : '-';
}

export const CLOSURE_ERROR_DESCRIPTORS: Record<string, { id: string; defaultMessage: string }> = {
  closure_check_required: {
    id: 'pages.dataProcessing.closure.error.required',
    defaultMessage: 'A closure check is required.',
  },
  closure_check_not_found: {
    id: 'pages.dataProcessing.closure.error.notFound',
    defaultMessage: 'The selected closure check was not found.',
  },
  closure_check_not_passed: {
    id: 'pages.dataProcessing.closure.error.notPassed',
    defaultMessage: 'The closure check has not passed.',
  },
  closure_check_incomplete: {
    id: 'pages.dataProcessing.closure.error.incomplete',
    defaultMessage: 'The closure scan is incomplete.',
  },
  closure_check_scope_mismatch: {
    id: 'pages.dataProcessing.closure.error.scopeMismatch',
    defaultMessage: 'The current selection does not match this closure check.',
  },
  closure_check_policy_mismatch: {
    id: 'pages.dataProcessing.closure.error.policyMismatch',
    defaultMessage: 'The current policy does not match this closure check.',
  },
  closure_check_stale: {
    id: 'pages.dataProcessing.closure.error.stale',
    defaultMessage: 'The closure certificate is stale.',
  },
  closure_check_revoked: {
    id: 'pages.dataProcessing.closure.error.revoked',
    defaultMessage: 'The closure certificate was revoked.',
  },
  closure_evidence_unavailable: {
    id: 'pages.dataProcessing.closure.error.evidenceUnavailable',
    defaultMessage:
      'The current public release or snapshot is unavailable; a certificate cannot be issued.',
  },
  current_release_required: {
    id: 'pages.dataProcessing.closure.error.currentReleaseRequired',
    defaultMessage:
      'The current public release or snapshot is unavailable; a certificate cannot be issued.',
  },
  closure_evidence_hash_mismatch: {
    id: 'pages.dataProcessing.closure.error.evidenceHashMismatch',
    defaultMessage: 'Closure evidence integrity verification failed.',
  },
};

export function commandSummaryRows(
  action: CommandAction,
  data: unknown,
  t: (id: string, defaultMessage: string) => string,
): CommandSummaryRow[] {
  const record = isRecord(data) ? data : null;
  const workerJob = isRecord(record?.workerJob) ? record.workerJob : null;
  const rows: CommandSummaryRow[] = [];
  const addRow = (label: string, value?: string) => {
    if (value) rows.push({ label, value });
  };

  if (action === 'createResultSet') {
    addRow(
      t('pages.dataProcessing.command.resultSetId', 'Result set ID'),
      firstString(record?.resultSetId),
    );
    return rows;
  }
  if (action === 'createClosureCheck') {
    addRow(
      t('pages.dataProcessing.command.closureCheckId', 'Closure check ID'),
      firstString(record?.closureCheckId, record?.closure_check_id, record?.id),
    );
    addRow(
      t('pages.dataProcessing.command.workerJobId', 'Worker job ID'),
      firstString(record?.workerJobId, record?.worker_job_id, workerJob?.jobId),
    );
    return rows;
  }
  if (action === 'createBuild') {
    addRow(
      t('pages.dataProcessing.command.buildId', 'Generation ID'),
      firstString(record?.buildId, record?.build_id, record?.id),
    );
    addRow(
      t('pages.dataProcessing.command.workerJobId', 'Worker job ID'),
      firstString(
        record?.workerJobId,
        record?.worker_job_id,
        workerJob?.id,
        workerJob?.workerJobId,
        workerJob?.worker_job_id,
      ),
    );
    return rows;
  }
  if (action === 'publishPackage') {
    addRow(
      t('pages.dataProcessing.command.publicationId', 'Publication ID'),
      firstString(record?.publicationId, record?.publication_id, record?.id),
    );
    addRow(
      t('pages.dataProcessing.command.packageId', 'Result set ID'),
      firstString(record?.packageId, record?.package_id),
    );
    addRow(t('pages.dataProcessing.command.status', 'Status'), firstString(record?.status));
    return rows;
  }
  addRow(
    t('pages.dataProcessing.command.publicationId', 'Publication ID'),
    firstString(record?.publicationId, record?.publication_id, record?.id),
  );
  addRow(
    t('pages.dataProcessing.command.status', 'Status'),
    firstString(record?.status, typeof data === 'string' ? data : undefined),
  );
  return rows;
}
