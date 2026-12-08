import { Download, RefreshCw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useIntl } from 'react-intl';
import { toast } from 'sonner';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  closureArtifactLifecycleState,
  closureCheckNeedsPolling,
  closureCheckPollIntervalMs,
  closureCheckPollMaxAttempts,
  formatArtifactByteSize,
  formatClosureTimestamp,
} from '@/features/data-processing/dataProcessingHelpers';
import { cn } from '@/lib/cn';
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
                ? `${stateMessage}: ${formatClosureTimestamp(artifact?.artifactExpiresAt)}`
                : stateMessage}
            </span>
            {artifact?.filename && <span>{artifact.filename}</span>}
            {metaParts.length > 0 && (
              <span className='text-muted-foreground'>{metaParts.join(' · ')}</span>
            )}
            {artifact?.checksumSha256 && (
              <code className='text-muted-foreground font-mono text-[11px] break-all'>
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
  errorSummary,
  refreshSignal,
}: {
  closureCheckId: string;
  canDownloadReport: boolean;
  errorSummary?: string;
  refreshSignal?: string;
}) {
  const messages = useClosureMessages();
  const [closureCheck, setClosureCheck] = useState<ClosureCheckSummaryV1 | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [retryGeneration, setRetryGeneration] = useState(0);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;

    const refresh = async (initial: boolean) => {
      if (initial) setLoading(true);
      try {
        const result = await getClosureCheck(closureCheckId);
        if (active) {
          setLoading(false);
          if (result.error || !result.data) {
            setError(result.error?.message ?? messages.detailUnavailable);
          } else {
            setClosureCheck(result.data);
            setError('');
            attempts += 1;
            if (closureCheckNeedsPolling(result.data) && attempts < closureCheckPollMaxAttempts) {
              timer = setTimeout(() => void refresh(false), closureCheckPollIntervalMs);
            }
          }
        }
      } catch (requestError) {
        if (active) {
          setLoading(false);
          setError(
            requestError instanceof Error ? requestError.message : messages.detailUnavailable,
          );
        }
      }
    };

    void refresh(true);
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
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

  const progressFraction = closureCheck.workerJob?.progressFraction;
  const progressPercent =
    typeof progressFraction === 'number'
      ? Math.max(0, Math.min(100, Math.round(progressFraction * 100)))
      : undefined;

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

      <dl className='grid gap-2 rounded-lg border p-3 text-xs'>
        <div className='flex flex-wrap gap-2'>
          <dt className='text-muted-foreground w-36 shrink-0'>{messages.status}</dt>
          <dd className='font-medium'>{closureCheck.runStatus}</dd>
        </div>
        <div className='flex flex-wrap gap-2'>
          <dt className='text-muted-foreground w-36 shrink-0'>{messages.certificate}</dt>
          <dd>{closureCheck.certificateValidity}</dd>
        </div>
        <div className='flex flex-wrap gap-2'>
          <dt className='text-muted-foreground w-36 shrink-0'>{messages.completeness}</dt>
          <dd>{closureCheck.scanCompleteness}</dd>
        </div>
        <div className='flex flex-wrap items-center gap-2'>
          <dt className='text-muted-foreground w-36 shrink-0'>{messages.issues}</dt>
          <dd className='flex flex-wrap gap-1'>
            {(closureCheck.blockerCodes ?? []).length === 0
              ? '0 blockers'
              : closureCheck.blockerCodes?.map((code) => (
                  <Badge key={code} variant='destructive'>
                    {code}
                  </Badge>
                ))}
          </dd>
        </div>
        {closureCheck.workerJob?.phase && (
          <div className='flex flex-wrap gap-2'>
            <dt className='text-muted-foreground w-36 shrink-0'>{messages.phase}</dt>
            <dd>
              {closureCheck.workerJob.phase}
              {progressPercent === undefined ? '' : ` · ${progressPercent}%`}
            </dd>
          </div>
        )}
        <div className='flex flex-wrap gap-2'>
          <dt className='text-muted-foreground w-36 shrink-0'>{messages.closureCheckId}</dt>
          <dd className='font-mono break-all'>{closureCheck.closureCheckId}</dd>
        </div>
        {closureCheck.workerJob?.jobId && (
          <div className='flex flex-wrap gap-2'>
            <dt className='text-muted-foreground w-36 shrink-0'>{messages.workerJobId}</dt>
            <dd className='font-mono break-all'>{closureCheck.workerJob.jobId}</dd>
          </div>
        )}
      </dl>

      {closureCheck.runStatus === 'failed' ? (
        <Alert variant='destructive'>
          <AlertTitle>{messages.executionFailed}</AlertTitle>
          <AlertDescription>
            {errorSummary ?? closureCheck.workerJob?.errorCode ?? messages.executionFailedFallback}
          </AlertDescription>
        </Alert>
      ) : closureCheck.runStatus === 'cancelled' ? (
        <Alert>
          <AlertTitle>{messages.executionCancelled}</AlertTitle>
        </Alert>
      ) : ['queued', 'running'].includes(closureCheck.runStatus) ? (
        <Alert>
          <AlertTitle>{messages.executionPending}</AlertTitle>
        </Alert>
      ) : null}

      <ClosureArtifactList canDownloadReport={canDownloadReport} closureCheck={closureCheck} />
    </div>
  );
}
