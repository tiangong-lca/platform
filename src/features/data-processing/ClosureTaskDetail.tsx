import { Download, RefreshCw } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import { toast } from 'sonner';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  closureArtifactLifecycleState,
  closureCheckNeedsPolling,
  closureCheckPollDelayMs,
  effectiveClosureRunStatus,
  effectiveClosureProgress,
  formatArtifactByteSize,
} from '@/features/data-processing/dataProcessingHelpers';
import { cn } from '@/lib/cn';
import {
  closureDisplayStatus,
  closureCertificateStatus,
  formatDataProductPhaseLabel,
} from '@/pages/DataProcessing/resultPresentation';
import type { TaskSummaryV2 } from '@/services/taskCenter/types';
import { formatLocaleDateTime } from '@/utils/localeFormatting';
import {
  createClosureReportDownload,
  getClosureCheck,
  type ClosureArtifactRole,
  type ClosureArtifactV1,
  type ClosureCheckSummaryV1,
} from '@/services/dataProducts';

const CLOSURE_ARTIFACT_ROLES: ClosureArtifactRole[] = [
  'closure_report_xlsx',
  'closure_issue_manifest',
];

function useClosureMessages() {
  const intl = useIntl();
  const t = (id: string, defaultMessage: string) => intl.formatMessage({ id, defaultMessage });
  return {
    artifactAvailableUntil: t(
      'pages.dataProcessing.closure.artifact.availableUntil',
      'Available until',
    ),
    artifactDownloadFailed: t(
      'pages.dataProcessing.closure.artifact.downloadFailed',
      'This download is currently unavailable. Please try again later.',
    ),
    artifactExpired: t(
      'pages.dataProcessing.closure.artifact.expiredGuidance',
      'This artifact has expired. Run the data completeness check again to prepare a new download.',
    ),
    artifactFailed: t(
      'pages.dataProcessing.closure.artifact.failedGuidance',
      'Artifact preparation failed. Run the data completeness check again.',
    ),
    artifactMachineResult: t(
      'pages.dataProcessing.closure.artifact.machineResult',
      'Machine result manifest',
    ),
    artifactPreparing: t(
      'pages.dataProcessing.closure.artifact.preparing',
      'Preparing this artifact.',
    ),
    artifactsTitle: t('pages.dataProcessing.closure.artifacts.title', 'Result artifacts'),
    artifactUnavailable: t(
      'pages.dataProcessing.closure.artifact.unavailable',
      'This artifact is unavailable.',
    ),
    artifactXlsxReport: t(
      'pages.dataProcessing.closure.artifact.humanReport',
      'Human issue report (XLSX)',
    ),
    certificate: t('pages.dataProcessing.closure.certificate', 'Certificate'),
    closureCheckId: t('pages.dataProcessing.command.closureCheckId', 'Closure check ID'),
    completeness: t('pages.dataProcessing.closure.completeness', 'Scan completeness'),
    detailLoading: t('pages.dataProcessing.closure.detailLoading', 'Loading task details...'),
    detailUnavailable: t(
      'pages.dataProcessing.closure.detailUnavailable',
      'Task details are currently unavailable.',
    ),
    downloadMachineResult: t(
      'pages.dataProcessing.action.downloadClosureMachineResult',
      'Download machine result manifest',
    ),
    downloadXlsxReport: t(
      'pages.dataProcessing.action.downloadClosureReport',
      'Download issue report',
    ),
    executionCancelled: t(
      'pages.dataProcessing.closure.executionCancelled',
      'Data completeness check was cancelled. Run a new check to continue.',
    ),
    executionFailed: t(
      'pages.dataProcessing.closure.executionFailed',
      'Data completeness check failed to run',
    ),
    executionFailedFallback: t(
      'pages.dataProcessing.closure.executionFailedFallback',
      'The check did not complete. Retry it; if it fails again, contact an administrator with the identifiers below.',
    ),
    executionPending: t(
      'pages.dataProcessing.closure.executionPending',
      'The check is still running. Closure issues will be available after it completes.',
    ),
    issues: t('pages.dataProcessing.closure.issues', 'Issues'),
    phase: t('pages.process.lca.taskCenter.phasePrefix', 'Phase:'),
    refresh: t('pages.process.lca.taskCenter.refresh', 'Refresh'),
    rerun: t('pages.dataProcessing.action.rerunClosureCheck', 'Run check again'),
    status: t('pages.dataProcessing.closure.status', 'Check status'),
    workerJobId: t('pages.dataProcessing.closure.workerJobId', 'Worker job ID'),
  };
}

export function ClosureArtifactList({
  closureCheck,
  canDownloadReport,
  className,
  onDownloadError,
  onRerun,
  rerunDisabled,
  rerunLoading,
}: {
  closureCheck: ClosureCheckSummaryV1;
  canDownloadReport: boolean;
  className?: string;
  onDownloadError?: (messageText: string) => void;
  onRerun?: () => void;
  rerunDisabled?: boolean;
  rerunLoading?: boolean;
}) {
  const intl = useIntl();
  const messages = useClosureMessages();
  const [artifactClockNow, setArtifactClockNow] = useState(() => Date.now());
  const [downloadingRole, setDownloadingRole] = useState<ClosureArtifactRole | null>(null);
  const [expiredRoles, setExpiredRoles] = useState<ClosureArtifactRole[]>([]);

  const artifactExpiryKey = useMemo(
    () =>
      closureCheck.artifacts
        ?.map((artifact) => `${artifact.artifactRole}:${artifact.artifactExpiresAt ?? ''}`)
        .join('|') ?? '',
    [closureCheck.artifacts],
  );

  useEffect(() => {
    setExpiredRoles([]);
    setArtifactClockNow(Date.now());
  }, [closureCheck.closureCheckId]);

  useEffect(() => {
    setArtifactClockNow(Date.now());
  }, [artifactExpiryKey]);

  useEffect(() => {
    const now = Date.now();
    const nextExpiry = closureCheck.artifacts
      ?.flatMap((artifact) => {
        if (artifact.artifactState !== 'ready') return [];
        const expiresAt = Date.parse(artifact.artifactExpiresAt);
        return expiresAt > now ? [expiresAt] : [];
      })
      .sort((left, right) => left - right)[0];
    if (nextExpiry === undefined) return undefined;
    const timer = window.setTimeout(
      () => setArtifactClockNow(Date.now()),
      Math.max(0, nextExpiry - now),
    );
    return () => window.clearTimeout(timer);
  }, [artifactClockNow, artifactExpiryKey, closureCheck.artifacts]);

  const notifyDownloadError = (messageText: string) => {
    if (onDownloadError) {
      onDownloadError(messageText);
    } else {
      toast.error(messageText);
    }
  };

  const handleDownload = async (artifact: ClosureArtifactV1) => {
    setDownloadingRole(artifact.artifactRole);
    try {
      const result = await createClosureReportDownload(
        closureCheck.closureCheckId,
        artifact.artifactRole,
      );
      if (result.error || !result.data?.signedDownloadUrl) {
        if (result.status === 410 || result.error?.code === 'closure_report_expired') {
          setExpiredRoles((current) => Array.from(new Set([...current, artifact.artifactRole])));
          notifyDownloadError(messages.artifactExpired);
        } else {
          notifyDownloadError(messages.artifactDownloadFailed);
        }
        return;
      }
      const anchor = document.createElement('a');
      anchor.href = result.data.signedDownloadUrl;
      anchor.target = '_self';
      anchor.rel = 'noopener noreferrer';
      if (result.data.filename) anchor.download = result.data.filename;
      anchor.click();
    } catch {
      notifyDownloadError(messages.artifactDownloadFailed);
    } finally {
      setDownloadingRole(null);
    }
  };

  return (
    <div
      data-testid='closure-artifacts'
      className={cn('grid w-full gap-3 sm:grid-cols-2', className)}
    >
      <div className='text-sm font-semibold sm:col-span-2'>{messages.artifactsTitle}</div>
      {CLOSURE_ARTIFACT_ROLES.map((artifactRole) => {
        const artifact = closureCheck.artifacts?.find(
          (candidate) => candidate.artifactRole === artifactRole,
        );
        const lifecycleState = closureArtifactLifecycleState(
          artifact,
          artifactClockNow,
          expiredRoles.includes(artifactRole),
        );
        const roleLabel =
          artifactRole === 'closure_report_xlsx'
            ? messages.artifactXlsxReport
            : messages.artifactMachineResult;
        const stateMessage =
          lifecycleState === 'preparing'
            ? messages.artifactPreparing
            : lifecycleState === 'available'
              ? messages.artifactAvailableUntil
              : lifecycleState === 'expired'
                ? messages.artifactExpired
                : lifecycleState === 'failed'
                  ? messages.artifactFailed
                  : messages.artifactUnavailable;
        const metaParts = artifact
          ? [artifact.format, artifact.mediaType, formatArtifactByteSize(artifact.size)].filter(
              (v) => v && v !== '-',
            )
          : [];

        return (
          <section
            key={artifactRole}
            data-testid={`closure-artifact-${artifactRole}`}
            className='bg-card flex min-w-0 flex-col gap-1.5 rounded-lg border p-3 text-xs break-words'
          >
            <strong className='text-sm'>{roleLabel}</strong>
            <span
              data-testid={`closure-artifact-state-${artifactRole}`}
              className='text-muted-foreground'
            >
              {lifecycleState === 'available'
                ? `${stateMessage}: ${formatLocaleDateTime(artifact!.artifactExpiresAt!, intl.locale)}`
                : stateMessage}
            </span>
            {artifact?.filename && <span>{artifact.filename}</span>}
            {metaParts.length > 0 && (
              <span className='text-muted-foreground'>{metaParts.join(' · ')}</span>
            )}
            {artifact?.checksumSha256 && (
              <code className='text-muted-foreground font-mono text-xs break-all'>
                {artifact.checksumSha256}
              </code>
            )}
            <div className='mt-1'>
              {lifecycleState === 'available' && artifact && canDownloadReport ? (
                <Button
                  size='sm'
                  variant='outline'
                  disabled={downloadingRole === artifactRole}
                  onClick={() => void handleDownload(artifact)}
                >
                  <Download className='size-3.5' />
                  {artifactRole === 'closure_report_xlsx'
                    ? messages.downloadXlsxReport
                    : messages.downloadMachineResult}
                </Button>
              ) : (lifecycleState === 'expired' || lifecycleState === 'failed') && onRerun ? (
                <Button
                  size='sm'
                  variant='outline'
                  disabled={rerunDisabled || rerunLoading}
                  onClick={onRerun}
                >
                  {messages.rerun}
                </Button>
              ) : null}
            </div>
          </section>
        );
      })}
    </div>
  );
}

export function ClosureTaskDetail({
  closureCheckId,
  canDownloadReport,
  closureTask,
  errorSummary,
  refreshSignal,
}: {
  closureCheckId: string;
  canDownloadReport: boolean;
  closureTask?: Pick<TaskSummaryV2, 'workerStatus' | 'phase' | 'progressFraction'>;
  errorSummary?: string;
  refreshSignal?: string;
}) {
  const intl = useIntl();
  const t = (id: string, defaultMessage: string) => intl.formatMessage({ id, defaultMessage });
  const messages = useClosureMessages();
  const [closureCheck, setClosureCheck] = useState<ClosureCheckSummaryV1 | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [retryGeneration, setRetryGeneration] = useState(0);
  const pollAttempts = useRef({ closureCheckId, count: 0 });
  const closureTaskRef = useRef(closureTask);
  closureTaskRef.current = closureTask;

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (pollAttempts.current.closureCheckId !== closureCheckId) {
      pollAttempts.current = { closureCheckId, count: 0 };
    }
    const attemptState = pollAttempts.current;
    let inFlight = false;
    let latest = closureCheck?.closureCheckId === closureCheckId ? closureCheck : null;
    const clearTimer = () => clearTimeout(timer);
    const isVisible = () => document.visibilityState !== 'hidden';

    const refresh = async (initial: boolean) => {
      clearTimer();
      if (!active || inFlight || !isVisible()) return;
      inFlight = true;
      if (initial) setLoading(true);
      try {
        const result = await getClosureCheck(closureCheckId);
        if (active) {
          setLoading(false);
          if (result.error || !result.data) {
            setError(result.error?.message ?? messages.detailUnavailable);
          } else {
            latest = result.data;
            setClosureCheck(result.data);
            setError('');
          }
        }
      } catch (requestError) {
        if (active) {
          setLoading(false);
          setError(
            requestError instanceof Error ? requestError.message : messages.detailUnavailable,
          );
        }
      } finally {
        inFlight = false;
        attemptState.count += 1;
        if (active && isVisible() && closureCheckNeedsPolling(latest, closureTaskRef.current)) {
          timer = setTimeout(
            () => void refresh(false),
            closureCheckPollDelayMs(attemptState.count),
          );
        }
      }
    };

    const onVisible = () => {
      clearTimer();
      if (
        document.visibilityState !== 'hidden' &&
        (!latest || closureCheckNeedsPolling(latest, closureTaskRef.current))
      ) {
        void refresh(false);
      }
    };
    void refresh(true);
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      clearTimer();
      window.removeEventListener('focus', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [closureCheckId, messages.detailUnavailable, refreshSignal, retryGeneration]);

  if (loading && !closureCheck) {
    return (
      <div data-testid='closure-task-detail-loading' className='flex flex-col gap-2 py-2'>
        <Skeleton className='h-6 w-48' />
        <span className='text-muted-foreground text-xs'>{messages.detailLoading}</span>
      </div>
    );
  }

  if (!closureCheck) {
    return (
      <Alert variant='destructive'>
        <AlertTitle>{error}</AlertTitle>
        <AlertDescription className='mt-2'>
          <Button
            size='sm'
            variant='outline'
            onClick={() => setRetryGeneration((current) => current + 1)}
          >
            <RefreshCw className='size-3.5' />
            {messages.refresh}
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  const runStatus = effectiveClosureRunStatus(closureCheck, closureTask);
  const { phase: effectivePhase, percent: progressPercent } = effectiveClosureProgress(
    closureCheck,
    closureTask,
  );

  return (
    <div
      data-testid={`closure-task-detail-${closureCheck.closureCheckId}`}
      className='flex w-full flex-col gap-3'
    >
      {error && (
        <Alert>
          <AlertTitle>{error}</AlertTitle>
        </Alert>
      )}

      <dl className='grid gap-4 rounded-lg border p-3 text-sm'>
        <div className='flex flex-wrap gap-2'>
          <dt className='w-36 shrink-0 text-xs font-medium text-muted-foreground'>
            {messages.status}
          </dt>
          <dd className='font-medium'>{closureDisplayStatus(runStatus, t)}</dd>
        </div>
        <div className='flex flex-wrap gap-2'>
          <dt className='w-36 shrink-0 text-xs font-medium text-muted-foreground'>
            {messages.certificate}
          </dt>
          <dd>{closureCertificateStatus(closureCheck.certificateValidity, runStatus, t)}</dd>
        </div>
        <div className='flex flex-wrap gap-2'>
          <dt className='w-36 shrink-0 text-xs font-medium text-muted-foreground'>
            {messages.completeness}
          </dt>
          <dd>{closureDisplayStatus(closureCheck.scanCompleteness, t)}</dd>
        </div>
        <div className='flex flex-wrap items-center gap-2'>
          <dt className='w-36 shrink-0 text-xs font-medium text-muted-foreground'>
            {messages.issues}
          </dt>
          <dd className='flex flex-wrap gap-1'>
            {(closureCheck.blockerCodes ?? []).length === 0
              ? intl.formatMessage(
                  {
                    id: 'pages.dataProcessing.resultView.blockers',
                    defaultMessage: '{count} blocking issues',
                  },
                  { count: 0 },
                )
              : closureCheck.blockerCodes?.map((code) => (
                  <Badge key={code} variant='destructive'>
                    {code}
                  </Badge>
                ))}
          </dd>
        </div>
        {effectivePhase && (
          <div className='flex flex-wrap gap-2'>
            <dt className='w-36 shrink-0 text-xs font-medium text-muted-foreground'>
              {messages.phase}
            </dt>
            <dd>
              {formatDataProductPhaseLabel(effectivePhase, t)}
              {progressPercent === undefined ? '' : ` · ${progressPercent}%`}
            </dd>
          </div>
        )}
        <div className='flex flex-wrap gap-2'>
          <dt className='w-36 shrink-0 text-xs font-medium text-muted-foreground'>
            {messages.closureCheckId}
          </dt>
          <dd className='font-mono break-all'>{closureCheck.closureCheckId}</dd>
        </div>
        {closureCheck.workerJob?.jobId && (
          <div className='flex flex-wrap gap-2'>
            <dt className='w-36 shrink-0 text-xs font-medium text-muted-foreground'>
              {messages.workerJobId}
            </dt>
            <dd className='font-mono break-all'>{closureCheck.workerJob.jobId}</dd>
          </div>
        )}
      </dl>

      {runStatus === 'failed' ? (
        <Alert variant='destructive'>
          <AlertTitle>{messages.executionFailed}</AlertTitle>
          <AlertDescription>
            {errorSummary ?? closureCheck.workerJob?.errorCode ?? messages.executionFailedFallback}
          </AlertDescription>
        </Alert>
      ) : runStatus === 'cancelled' ? (
        <Alert>
          <AlertTitle>{messages.executionCancelled}</AlertTitle>
        </Alert>
      ) : ['queued', 'running'].includes(runStatus) ? (
        <Alert>
          <AlertTitle>{messages.executionPending}</AlertTitle>
        </Alert>
      ) : null}

      <ClosureArtifactList canDownloadReport={canDownloadReport} closureCheck={closureCheck} />
    </div>
  );
}
