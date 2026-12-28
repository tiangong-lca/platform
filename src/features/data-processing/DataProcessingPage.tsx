import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  CheckCircle2,
  ChevronDown,
  Clock,
  Download,
  Eye,
  RefreshCw,
  X,
  XCircle,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type SyntheticEvent,
} from 'react';
import { useIntl } from 'react-intl';
import { useLocation, useNavigate } from 'react-router';

import { TablePagination } from '@/components/shared/DataTable';
import { Alert, AlertDescription, AlertTitle, EmptyState } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { CalculationBundlePanel } from '@/features/data-processing/CalculationBundlePanel';
import { ClosureArtifactList } from '@/features/data-processing/ClosureTaskDetail';
import {
  buildImpactCategoryOptions,
  CLOSURE_ERROR_DESCRIPTORS,
  closureCheckNeedsPolling,
  closureCheckPollDelayMs,
  effectiveClosureRunStatus,
  effectiveClosureTaskStatus,
  effectiveClosureProgress,
  commandSummaryRows,
  createSubmittedBuildTask,
  firstDisplayString,
  firstString,
  formatArtifactByteSize,
  formatBundleNumber,
  formatTimestamp,
  isRecord,
  newIdempotencyToken,
  normalizeStatus,
  numberField,
  packageCountLabel,
  packageOptionFromTaskSummary,
  packageOptionsFromTaskSummaries,
  parseDataProcessingDeepLink,
  parseImpactCategoryOptionLabel,
  processDetailHref,
  recordArray,
  reviewedLciaMethodSet,
  scopeSelectionKey,
  stateCodeCountsFromProcesses,
  stateCodeCountsFromScope,
  statusToneFromValue,
  stringifyCommandData,
  summarizeSnapshotCoverage,
  summarizeSnapshotMatrix,
  unknownArray,
  type CommandAction,
  type CommandSummaryRow,
  type ImpactCategoryOption,
  type LciaMethodListPayload,
  type LciaResultPackageOption,
} from '@/features/data-processing/dataProcessingHelpers';
import { ResultSetDirectory } from '@/features/data-processing/ResultSetDirectory';
import { LcaReleaseReadPanel } from '@/features/display/PublishedResultsPage';
import { AccessDeniedPage } from '@/features/system/AccessDeniedPage';
import { cn } from '@/lib/cn';
import {
  closureDisplayStatus,
  closureCertificateStatus,
  formatDataProductPhaseLabel,
  closureIssueDisplayTitle,
  splitClosureIssueSummary,
} from '@/pages/DataProcessing/resultPresentation';
import { formatLocaleDateTime } from '@/utils/localeFormatting';
import { deriveResultSetWorkflowSummary } from '@/pages/DataProcessing/resultSetWorkflow';
import {
  createClosureCheck,
  createLciaResultBuildRequest,
  createLciaResultSet,
  getClosureCheck,
  getLciaResultSet,
  listClosureCheckIssues,
  listLciaResultPublications,
  listLciaResultSets,
  previewLciaResultPackage,
  publishLciaResultPackage,
  unpublishLciaResultPublication,
  type ClosureCheckIssueV1,
  type ClosureCheckSummaryV1,
  type LciaResultPublication,
  type LciaResultSetV1,
} from '@/services/dataProducts';
import {
  getDataProductTaskGeneration,
  getDataProductTaskOwnerId,
  listDataProductTasks,
  refreshDataProductTasks,
  subscribeDataProductTasks,
  upsertDataProductTasks,
} from '@/services/dataProducts/taskCenter';
import { resolveRouteViewState } from '@/services/general/routeViewState';
import { getSystemUserRoleApi } from '@/services/roles/api';
import { taskProgressPercent } from '@/services/taskCenter/types';

type CommandStatus = {
  kind: 'success' | 'error';
  title: string;
  rows?: CommandSummaryRow[];
  action?: CommandAction;
  closureCheckId?: string;
};

const PREVIEW_PAGE_SIZE = 50;

function renderStatusBadgeIcon(value: unknown, tooltipTitle?: string): ReactNode {
  const label = firstString(value) ?? '-';
  const tone = statusToneFromValue(value);
  const normalized = normalizeStatus(value);
  const toneClass =
    tone === 'success'
      ? 'text-emerald-600 dark:text-emerald-400'
      : tone === 'error'
        ? 'text-destructive'
        : tone === 'processing'
          ? 'text-primary'
          : tone === 'warning'
            ? 'text-amber-600 dark:text-amber-400'
            : 'text-muted-foreground';

  const icon = ['completed', 'current', 'published', 'ready', 'preview_ready'].includes(
    normalized,
  ) ? (
    <CheckCircle2 className='size-4' />
  ) : ['failed', 'error'].includes(normalized) ? (
    <XCircle className='size-4' />
  ) : ['running', 'processing', 'in_progress'].includes(normalized) ? (
    <RefreshCw className='size-4 animate-spin' />
  ) : normalized === 'blocked' ? (
    <AlertTriangle className='size-4' />
  ) : ['unpublished', 'cancelled', 'canceled'].includes(normalized) ? (
    <Ban className='size-4' />
  ) : (
    <Clock className='size-4' />
  );

  return (
    <span
      role='img'
      aria-label={label}
      title={tooltipTitle ?? label}
      className={cn('inline-flex items-center', toneClass)}
    >
      {icon}
    </span>
  );
}

export function DataProcessingPage() {
  const intl = useIntl();
  const location = useLocation();
  const navigate = useNavigate();
  const deepLink = useMemo(() => parseDataProcessingDeepLink(location.search), [location.search]);
  const locale = intl.locale;
  const t = useCallback(
    (id: string, defaultMessage: string) => intl.formatMessage({ id, defaultMessage }),
    [intl],
  );

  const [authResolved, setAuthResolved] = useState(false);
  const [role, setRole] = useState<string | undefined>();
  const [activeTabKey, setActiveTabKey] = useState<string>(deepLink.activeTabKey);
  const [commandStatus, setCommandStatus] = useState<CommandStatus | null>(null);
  const [submittingAction, setSubmittingAction] = useState<CommandAction | null>(null);
  const commandSequenceRef = useRef(0);
  const createResultSetInFlightRef = useRef(false);

  const [resultProcess, setResultProcess] = useState<{
    id: string;
    version: string;
    name?: string;
  } | null>(null);
  useEffect(() => {
    setResultProcess(
      deepLink.processId && deepLink.processVersion
        ? { id: deepLink.processId, version: deepLink.processVersion }
        : null,
    );
  }, [deepLink.resultSetId, deepLink.packageId, deepLink.processId, deepLink.processVersion]);

  const [previewData, setPreviewData] = useState<Record<string, any> | null>(null);
  const [impactCategoryOptions, setImpactCategoryOptions] = useState<ImpactCategoryOption[]>([]);
  const dataProductTasks = useSyncExternalStore(
    subscribeDataProductTasks,
    listDataProductTasks,
    listDataProductTasks,
  );
  const allBuildJobs = useMemo(
    () => dataProductTasks.filter((job) => job.jobKind === 'lcia_result.package_build'),
    [dataProductTasks],
  );
  const buildJobs = useMemo(
    () =>
      deepLink.resultSetId
        ? allBuildJobs.filter((job) => job.resultSetId === deepLink.resultSetId)
        : allBuildJobs.filter((job) => !job.resultSetId),
    [allBuildJobs, deepLink.resultSetId],
  );
  const closureTasks = useMemo(
    () =>
      dataProductTasks.filter(
        (job) =>
          job.jobKind === 'lcia.scope_closure_check' &&
          (deepLink.resultSetId ? job.resultSetId === deepLink.resultSetId : !job.resultSetId),
      ),
    [dataProductTasks, deepLink.resultSetId],
  );

  const [resultSets, setResultSets] = useState<LciaResultSetV1[]>([]);
  const [resultSetsLoading, setResultSetsLoading] = useState(false);
  const [resultSetsError, setResultSetsError] = useState<string | null>(null);
  const [resultSetContextError, setResultSetContextError] = useState<string | null>(null);

  const [closureCheck, setClosureCheck] = useState<ClosureCheckSummaryV1 | null>(null);
  const closureCheckRef = useRef<ClosureCheckSummaryV1 | null>(null);
  const activeClosureCheckIdRef = useRef<string | undefined>(undefined);
  const closureRequestGenerationRef = useRef(0);
  const closureRefreshFlightRef = useRef<{
    closureCheckId: string;
    promise: ReturnType<typeof getClosureCheck>;
  } | null>(null);
  const mountedRef = useRef(true);
  const previousClosureTaskStatusRef = useRef<string | undefined>(undefined);
  const closurePollAttemptRef = useRef<{ closureCheckId?: string; count: number }>({ count: 0 });
  const recoveryInFlightRef = useRef(false);
  const [recoveryLoading, setRecoveryLoading] = useState(false);
  const [closurePrerequisiteUnavailable, setClosurePrerequisiteUnavailable] = useState(false);
  const [closureIssues, setClosureIssues] = useState<ClosureCheckIssueV1[]>([]);
  const [closureIssuesAfterIssueId, setClosureIssuesAfterIssueId] = useState<string | undefined>();
  const [closureIssuesLoading, setClosureIssuesLoading] = useState(false);
  const [closureIssuesError, setClosureIssuesError] = useState<string | null>(null);
  const [expandedIssues, setExpandedIssues] = useState<Record<string, boolean>>({});
  const [closureSelectionKey, setClosureSelectionKey] = useState<string | null>(null);

  // Build form state
  const [buildName, setBuildName] = useState('');
  const [buildNameError, setBuildNameError] = useState('');
  const [coverageMode, setCoverageMode] = useState<'global_eligible' | 'subset'>('global_eligible');
  const [defaultImpactCategory, setDefaultImpactCategory] = useState('');
  const currentSelectionKey = useMemo(
    () => scopeSelectionKey({ coverageMode }, impactCategoryOptions),
    [coverageMode, impactCategoryOptions],
  );

  // Preview & Publish form state
  const [selectedPackageId, setSelectedPackageId] = useState<string | undefined>(
    deepLink.packageId,
  );
  const [previewSelectPackageId, setPreviewSelectPackageId] = useState(deepLink.packageId ?? '');
  const [previewSelectError, setPreviewSelectError] = useState('');
  const [previewImpactCategoryId, setPreviewImpactCategoryId] = useState<string | undefined>();
  const [previewEvidenceOpen, setPreviewEvidenceOpen] = useState(false);

  const [publishPackageId, setPublishPackageId] = useState(deepLink.packageId ?? '');
  const [publishImpactCategory, setPublishImpactCategory] = useState('');
  const [publishReason, setPublishReason] = useState('');
  const [publishError, setPublishError] = useState('');

  // Create result set modal state
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [newResultSetName, setNewResultSetName] = useState('');
  const [newResultSetNameError, setNewResultSetNameError] = useState('');

  const resultSetLoadGeneration = useRef(0);
  const previewReadGeneration = useRef(0);
  const previewPageSizeRef = useRef(PREVIEW_PAGE_SIZE);
  const previewRouteKey = `${deepLink.resultSetId ?? ''}:${deepLink.packageId ?? ''}`;
  const previewRouteRef = useRef(previewRouteKey);
  previewRouteRef.current = previewRouteKey;

  const [buildJobsLoading, setBuildJobsLoading] = useState(false);
  const [buildJobsError, setBuildJobsError] = useState<string | null>(null);
  const [publications, setPublications] = useState<LciaResultPublication[]>([]);
  const [publicationsLoading, setPublicationsLoading] = useState(false);
  const [publicationsError, setPublicationsError] = useState<string | null>(null);
  const publicationsLoadInFlightRef = useRef(false);

  useEffect(() => {
    setActiveTabKey(deepLink.activeTabKey);
  }, [deepLink.activeTabKey]);

  useEffect(
    () => () => {
      mountedRef.current = false;
      closureRequestGenerationRef.current += 1;
      closureRefreshFlightRef.current = null;
    },
    [],
  );

  useEffect(() => {
    let active = true;
    const loadRole = async () => {
      try {
        const userRole = await getSystemUserRoleApi();
        if (active) setRole(userRole?.role);
      } catch {
        if (active) setRole(undefined);
      } finally {
        if (active) setAuthResolved(true);
      }
    };
    void loadRole();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const loadImpactCategories = async () => {
      try {
        const response = await fetch('/lciamethods/list.json');
        if (!response.ok) throw new Error('LCIA method list request failed');
        const payload = (await response.json()) as LciaMethodListPayload;
        if (active) setImpactCategoryOptions(buildImpactCategoryOptions(payload, locale));
      } catch {
        if (active) setImpactCategoryOptions([]);
      }
    };
    void loadImpactCategories();
    return () => {
      active = false;
    };
  }, [locale]);

  const isAuthorized = role === 'data_product_manager';
  const selectedResultSet = useMemo(
    () => resultSets.find((resultSet) => resultSet.resultSetId === deepLink.resultSetId),
    [deepLink.resultSetId, resultSets],
  );
  const selectedClosureCheckId =
    deepLink.closureCheckId ??
    (deepLink.resultSetId
      ? closureTasks.find((task) => task.closureCheckId)?.closureCheckId
      : undefined);

  const closureTask = useMemo(
    () =>
      closureCheck?.workerJob?.jobId
        ? dataProductTasks.find((task) => task.jobId === closureCheck.workerJob?.jobId)
        : undefined,
    [closureCheck?.workerJob?.jobId, dataProductTasks],
  );

  const activateClosureCheckId = useCallback((closureCheckId: string | undefined) => {
    if (activeClosureCheckIdRef.current === closureCheckId) return;
    activeClosureCheckIdRef.current = closureCheckId;
    closureRequestGenerationRef.current += 1;
    closureRefreshFlightRef.current = null;
    previousClosureTaskStatusRef.current = undefined;
    closurePollAttemptRef.current = { closureCheckId, count: 0 };
  }, []);

  const refreshClosureCheck = useCallback((closureCheckId: string) => {
    const currentFlight = closureRefreshFlightRef.current;
    if (currentFlight?.closureCheckId === closureCheckId) return currentFlight.promise;
    const generation = closureRequestGenerationRef.current;
    const promise = getClosureCheck(closureCheckId)
      .then((result) => {
        if (
          mountedRef.current &&
          generation === closureRequestGenerationRef.current &&
          activeClosureCheckIdRef.current === closureCheckId &&
          !result.error &&
          result.data?.closureCheckId === closureCheckId
        ) {
          closureCheckRef.current = result.data;
          setClosureCheck(result.data);
        }
        return result;
      })
      .finally(() => {
        if (closureRefreshFlightRef.current?.promise === promise) {
          closureRefreshFlightRef.current = null;
        }
      });
    closureRefreshFlightRef.current = { closureCheckId, promise };
    return promise;
  }, []);

  const loadBuildJobs = useCallback(async () => {
    setBuildJobsLoading(true);
    setBuildJobsError(null);
    try {
      await refreshDataProductTasks();
    } catch (error) {
      setBuildJobsError(error instanceof Error ? error.message : String(error));
    } finally {
      setBuildJobsLoading(false);
    }
  }, []);

  const loadResultSets = useCallback(async () => {
    const generation = ++resultSetLoadGeneration.current;
    setResultSetsLoading(true);
    setResultSetsError(null);
    setResultSetContextError(null);
    try {
      const result = await listLciaResultSets(200);
      if (mountedRef.current && generation === resultSetLoadGeneration.current) {
        if (result.error || !result.data) {
          setResultSets([]);
          setResultSetsError(result.error?.message ?? 'Unable to load result sets.');
          return;
        }
        let rows = result.data.items;
        if (
          deepLink.resultSetId &&
          !rows.some((resultSet) => resultSet.resultSetId === deepLink.resultSetId)
        ) {
          const linkedResult = await getLciaResultSet(deepLink.resultSetId);
          if (mountedRef.current && generation === resultSetLoadGeneration.current) {
            if (linkedResult.data) {
              rows = [linkedResult.data, ...rows];
            } else {
              setResultSetContextError(
                linkedResult.error?.message ?? 'The selected result set was not found.',
              );
            }
          }
        }
        if (mountedRef.current && generation === resultSetLoadGeneration.current) {
          setResultSets(rows);
        }
      }
    } catch (error) {
      if (mountedRef.current && generation === resultSetLoadGeneration.current) {
        setResultSets([]);
        setResultSetsError(error instanceof Error ? error.message : String(error));
      }
    } finally {
      if (mountedRef.current && generation === resultSetLoadGeneration.current) {
        setResultSetsLoading(false);
      }
    }
  }, [deepLink.resultSetId]);

  const loadPublications = useCallback(async () => {
    if (!publicationsLoadInFlightRef.current) {
      publicationsLoadInFlightRef.current = true;
      setPublicationsLoading(true);
      setPublicationsError(null);
      try {
        const result = await listLciaResultPublications({ limit: 50 });
        const rows = [...(result.data ?? [])].sort((left, right) => {
          const currentRank = Number(Boolean(right.isCurrent)) - Number(Boolean(left.isCurrent));
          if (currentRank !== 0) return currentRank;
          return String(right.publishedAt ?? right.unpublishedAt ?? '').localeCompare(
            String(left.publishedAt ?? left.unpublishedAt ?? ''),
          );
        });
        setPublications(rows);
        setPublicationsError(result.error?.message ?? null);
      } finally {
        publicationsLoadInFlightRef.current = false;
        setPublicationsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (isAuthorized) {
      void loadResultSets();
      void loadBuildJobs();
      void loadPublications();
    }
  }, [isAuthorized, loadBuildJobs, loadPublications, loadResultSets]);

  useEffect(() => {
    const closureCheckId = selectedClosureCheckId;
    if (!isAuthorized || !closureCheckId) {
      activateClosureCheckId(undefined);
      closureCheckRef.current = null;
      setClosureCheck(null);
      setClosureSelectionKey(null);
      return;
    }
    activateClosureCheckId(closureCheckId);
    void refreshClosureCheck(closureCheckId);
  }, [activateClosureCheckId, isAuthorized, refreshClosureCheck, selectedClosureCheckId]);

  useEffect(() => {
    if (selectedResultSet) {
      setBuildName(selectedResultSet.name);
      setBuildNameError('');
    }
  }, [selectedResultSet]);

  const currentSelectionKeyRef = useRef(currentSelectionKey);
  currentSelectionKeyRef.current = currentSelectionKey;

  useEffect(() => {
    if (
      isAuthorized &&
      selectedClosureCheckId &&
      closureCheck?.closureCheckId === selectedClosureCheckId
    ) {
      setClosureSelectionKey(currentSelectionKeyRef.current);
    }
  }, [closureCheck?.closureCheckId, impactCategoryOptions, isAuthorized, selectedClosureCheckId]);

  const closureRunStatus = closureCheck
    ? effectiveClosureRunStatus(closureCheck, closureTask)
    : undefined;
  const closureProgress = closureCheck ? effectiveClosureProgress(closureCheck, closureTask) : {};
  const closureTaskRef = useRef(closureTask);
  closureTaskRef.current = closureTask;
  const closurePollingKey = closureCheck
    ? [
        closureCheck.closureCheckId,
        closureRunStatus,
        ...(closureCheck.artifacts?.map(
          (artifact) => `${artifact.artifactRole}:${artifact.artifactState}`,
        ) ?? []),
      ].join('|')
    : '';

  useEffect(() => {
    const closureCheckId = closureCheck?.closureCheckId;
    if (!closureCheckId) return;
    let active = true;
    let inFlight = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const clearTimer = () => clearTimeout(timer);
    const schedule = (refresh: () => void) => {
      if (
        active &&
        document.visibilityState !== 'hidden' &&
        closureCheckNeedsPolling(closureCheckRef.current, closureTaskRef.current)
      ) {
        timer = setTimeout(refresh, closureCheckPollDelayMs(closurePollAttemptRef.current.count));
      }
    };
    async function poll() {
      clearTimer();
      if (!active || inFlight || document.visibilityState === 'hidden') return;
      inFlight = true;
      closurePollAttemptRef.current.count += 1;
      try {
        await refreshClosureCheck(closureCheckId!);
      } catch {
        // Keep polling after transient request errors.
      } finally {
        inFlight = false;
        schedule(() => void poll());
      }
    }
    const onVisible = () => {
      clearTimer();
      if (
        document.visibilityState !== 'hidden' &&
        closureCheckNeedsPolling(closureCheckRef.current, closureTaskRef.current)
      ) {
        void poll();
      }
    };
    schedule(() => void poll());
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      clearTimer();
      window.removeEventListener('focus', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [closurePollingKey, refreshClosureCheck]);

  useEffect(() => {
    const taskKey = closureTask
      ? `${closureTask.domainStatus}:${closureTask.workerStatus}:${closureTask.phase}:${closureTask.progressFraction}`
      : undefined;
    const previousKey = previousClosureTaskStatusRef.current;
    previousClosureTaskStatusRef.current = taskKey;
    if (
      closureCheck?.closureCheckId &&
      taskKey &&
      taskKey !== previousKey &&
      document.visibilityState !== 'hidden'
    ) {
      void refreshClosureCheck(closureCheck.closureCheckId);
    }
  }, [
    closureCheck?.closureCheckId,
    closureTask?.workerStatus,
    closureTask?.domainStatus,
    closureTask?.phase,
    closureTask?.progressFraction,
    refreshClosureCheck,
  ]);

  useEffect(() => {
    if (
      commandStatus?.kind === 'success' &&
      commandStatus.action === 'createClosureCheck' &&
      commandStatus.closureCheckId === closureCheck?.closureCheckId &&
      closureRunStatus &&
      ['passed', 'blocked', 'failed', 'cancelled'].includes(closureRunStatus)
    ) {
      setCommandStatus(null);
    }
  }, [commandStatus, closureCheck?.closureCheckId, closureRunStatus]);

  const loadClosureIssues = useCallback(async (closureCheckId: string, afterIssueId?: string) => {
    setClosureIssuesLoading(true);
    setClosureIssuesError(null);
    const result = await listClosureCheckIssues(closureCheckId, {
      ...(afterIssueId ? { afterIssueId } : {}),
      limit: 50,
    });
    const page = result.data;
    if (result.error || !page) {
      setClosureIssuesError(result.error?.message ?? 'Unable to load issues.');
    } else {
      setClosureIssues((previous) => {
        const rows = new Map<string, ClosureCheckIssueV1>();
        (afterIssueId ? previous : []).forEach((issue) => rows.set(issue.issueId, issue));
        page.issues.forEach((issue) => rows.set(issue.issueId, issue));
        return [...rows.values()];
      });
      setClosureIssuesAfterIssueId(page.nextCursor);
    }
    setClosureIssuesLoading(false);
  }, []);

  useEffect(() => {
    if (!closureCheck?.closureCheckId || !['passed', 'blocked'].includes(closureCheck.runStatus)) {
      setClosureIssues([]);
      setClosureIssuesAfterIssueId(undefined);
      setClosureIssuesError(null);
      return;
    }
    void loadClosureIssues(closureCheck.closureCheckId);
  }, [closureCheck?.closureCheckId, closureCheck?.runStatus, loadClosureIssues]);

  const packageOptions = useMemo(() => packageOptionsFromTaskSummaries(buildJobs), [buildJobs]);
  const selectedResultSetPackageIds = useMemo(
    () => new Set(packageOptions.map((option) => option.packageId)),
    [packageOptions],
  );
  const visiblePublications = useMemo(
    () =>
      deepLink.resultSetId
        ? publications.filter(
            (publication) =>
              Boolean(publication.packageId) &&
              selectedResultSetPackageIds.has(publication.packageId as string),
          )
        : publications,
    [deepLink.resultSetId, publications, selectedResultSetPackageIds],
  );
  const closureTaskOptions = useMemo(
    () =>
      closureTasks
        .filter((task) => Boolean(task.closureCheckId))
        .map((task) => ({
          label: `${formatLocaleDateTime(task.updatedAt, locale)} · ${closureDisplayStatus(effectiveClosureTaskStatus(task), t)}`,
          value: task.closureCheckId as string,
        })),
    [closureTasks, t, locale],
  );

  useEffect(() => {
    if (selectedPackageId) {
      setPreviewSelectPackageId(selectedPackageId);
      setPublishPackageId(selectedPackageId);
    }
  }, [selectedPackageId]);

  const showResult = (
    action: CommandAction,
    result: { data: unknown; error: { message?: string; code?: string } | null },
  ) => {
    if (result.error) {
      const descriptor = result.error.code
        ? CLOSURE_ERROR_DESCRIPTORS[result.error.code]
        : undefined;
      setCommandStatus({
        kind: 'error',
        title: descriptor
          ? t(descriptor.id, descriptor.defaultMessage)
          : (result.error.message ?? t('pages.dataProcessing.command.failed', 'Command failed')),
      });
      return;
    }
    if (action === 'previewPackage') {
      setCommandStatus(null);
      return;
    }
    const titleMap: Record<CommandAction, [string, string]> = {
      createResultSet: [
        'pages.dataProcessing.command.createResultSetSuccess',
        'Result set created',
      ],
      createClosureCheck: [
        'pages.dataProcessing.command.createClosureCheckSuccess',
        'Data completeness check submitted',
      ],
      createBuild: [
        'pages.dataProcessing.command.createBuildSuccess',
        'Result generation request submitted',
      ],
      previewPackage: [
        'pages.dataProcessing.command.previewPackageSuccess',
        'Result preview loaded',
      ],
      publishPackage: [
        'pages.dataProcessing.command.publishPackageSuccess',
        'Result set published',
      ],
      unpublishPublication: [
        'pages.dataProcessing.command.unpublishPublicationSuccess',
        'Publication unpublished',
      ],
    };
    const [id, fallback] = titleMap[action];
    const rows = commandSummaryRows(action, result.data, t);
    setCommandStatus({
      kind: 'success',
      title: t(id, fallback),
      rows,
      action,
      closureCheckId:
        action === 'createClosureCheck' && isRecord(result.data)
          ? firstString(result.data.closureCheckId, result.data.closure_check_id, result.data.id)
          : undefined,
    });
  };

  const runCommand = async <T,>(
    action: CommandAction,
    command: () => Promise<{ data: T | null; error: { message?: string; code?: string } | null }>,
    isCurrent: () => boolean = () => true,
  ) => {
    const commandSequence = ++commandSequenceRef.current;
    setSubmittingAction(action);
    try {
      const result = await command();
      if (mountedRef.current && commandSequence === commandSequenceRef.current && isCurrent()) {
        showResult(action, result);
        return result;
      }
      return null;
    } catch (error) {
      if (mountedRef.current && commandSequence === commandSequenceRef.current && isCurrent()) {
        setCommandStatus({
          kind: 'error',
          title: error instanceof Error ? error.message : String(error),
        });
      }
      return null;
    } finally {
      if (commandSequence === commandSequenceRef.current) setSubmittingAction(null);
    }
  };

  const navigateToResultSet = (
    resultSetId: string,
    options: {
      tab?: 'builds' | 'preview' | 'exports' | 'publication';
      closureCheckId?: string;
      packageId?: string;
    } = {},
  ) => {
    const tab = options.tab ?? 'builds';
    const searchParams = new URLSearchParams(location.search);
    searchParams.set('resultSetId', resultSetId);
    searchParams.set('tab', tab);
    ['closureCheckId', 'packageId', 'resultBuildId', 'processId', 'processVersion'].forEach((key) =>
      searchParams.delete(key),
    );
    if (options.closureCheckId) searchParams.set('closureCheckId', options.closureCheckId);
    if (options.packageId) searchParams.set('packageId', options.packageId);
    previewReadGeneration.current += 1;
    commandSequenceRef.current += 1;
    setSubmittingAction(null);
    setActiveTabKey(tab);
    setSelectedPackageId(options.packageId);
    setPreviewData(null);
    setResultProcess(null);
    setCommandStatus(null);
    activateClosureCheckId(options.closureCheckId);
    closureCheckRef.current = null;
    setClosureCheck(null);
    setClosureSelectionKey(null);
    navigate({ pathname: location.pathname, search: `?${searchParams.toString()}` });
  };

  const handleCreateResultSet = async (event?: SyntheticEvent) => {
    event?.preventDefault();
    if (!createResultSetInFlightRef.current) {
      const trimmed = newResultSetName.trim();
      if (!trimmed) {
        setNewResultSetNameError(
          t('pages.dataProcessing.validation.packageNameRequired', 'Result set name is required'),
        );
        return;
      }
      setNewResultSetNameError('');
      createResultSetInFlightRef.current = true;
      try {
        const result = await runCommand('createResultSet', () => createLciaResultSet(trimmed));
        if (result?.data && !result.error) {
          const created = result.data as LciaResultSetV1;
          setResultSets((prev) => [
            created,
            ...prev.filter((item) => item.resultSetId !== created.resultSetId),
          ]);
          setNewResultSetName('');
          setCreateDialogOpen(false);
          navigateToResultSet(created.resultSetId);
        }
      } finally {
        createResultSetInFlightRef.current = false;
      }
    }
  };

  const clearResultSetContext = () => {
    previewReadGeneration.current += 1;
    commandSequenceRef.current += 1;
    setSubmittingAction(null);
    setActiveTabKey('builds');
    setSelectedPackageId(undefined);
    setPreviewData(null);
    setResultProcess(null);
    setCommandStatus(null);
    activateClosureCheckId(undefined);
    closureCheckRef.current = null;
    setClosureCheck(null);
    setClosureSelectionKey(null);
    const params = new URLSearchParams(location.search);
    [
      'resultSetId',
      'closureCheckId',
      'packageId',
      'resultBuildId',
      'processId',
      'processVersion',
      'tab',
    ].forEach((key) => params.delete(key));
    navigate({ pathname: location.pathname, search: params.size ? `?${params.toString()}` : '' });
  };

  const handleResultSetAction = (
    resultSet: LciaResultSetV1,
    summary = deriveResultSetWorkflowSummary(resultSet.resultSetId, dataProductTasks, publications),
  ) => {
    if (summary.nextAction === 'preview') {
      navigateToResultSet(resultSet.resultSetId, { tab: 'preview', packageId: summary.packageId });
      return;
    }
    if (summary.nextAction === 'view_publication') {
      navigateToResultSet(resultSet.resultSetId, {
        tab: 'publication',
        packageId: summary.packageId,
      });
      return;
    }
    navigateToResultSet(resultSet.resultSetId, {
      tab: 'builds',
      closureCheckId: summary.closureCheckId,
    });
  };

  const handleCreateBuild = async () => {
    const taskGeneration = getDataProductTaskGeneration();
    const taskOwnerId = getDataProductTaskOwnerId();
    const resolvedName = (selectedResultSet?.name ?? buildName).trim();
    if (!resolvedName) {
      setBuildNameError(
        t('pages.dataProcessing.validation.packageNameRequired', 'Result set name is required'),
      );
      return;
    }
    setBuildNameError('');
    if (taskOwnerId && taskGeneration !== null) {
      const lciaMethodSet = reviewedLciaMethodSet(impactCategoryOptions);
      if (lciaMethodSet.length === 0) {
        setCommandStatus({
          kind: 'error',
          title: t(
            'pages.dataProcessing.validation.methodCatalogUnavailable',
            'The reviewed LCIA method catalog is unavailable.',
          ),
        });
        return;
      }
      const closureIsUsable =
        closureCheck?.runStatus === 'passed' &&
        closureCheck.certificateValidity === 'valid' &&
        closureCheck.scanCompleteness === 'complete' &&
        closureSelectionKey === currentSelectionKey;
      if (
        !closureIsUsable ||
        !closureCheck?.requestedScopeHash ||
        !closureCheck.policyFingerprint
      ) {
        setCommandStatus({
          kind: 'error',
          title: t(
            'pages.dataProcessing.closure.buildRequiresValidCertificate',
            'Run a complete data check for the current selection before generating a result set.',
          ),
        });
        return;
      }
      const isCurrent = () => taskGeneration === getDataProductTaskGeneration();
      const result = await runCommand(
        'createBuild',
        () =>
          createLciaResultBuildRequest(
            {
              name: resolvedName,
              coverageMode,
              ...(defaultImpactCategory ? { defaultImpactCategory } : {}),
              lciaMethodSet,
              closureCheckId: closureCheck.closureCheckId,
              requestedScopeHash: closureCheck.requestedScopeHash,
              policyFingerprint: closureCheck.policyFingerprint,
            },
            { taskSession: { ownerId: taskOwnerId, isCurrent } },
          ),
        isCurrent,
      );
      if (taskGeneration === getDataProductTaskGeneration() && result && !result.error) {
        const submittedTask = createSubmittedBuildTask(result.data);
        if (submittedTask) upsertDataProductTasks([submittedTask], taskGeneration);
        void loadBuildJobs();
      }
    }
  };

  const handleRecoverClosureCheck = async () => {
    if (!recoveryInFlightRef.current) {
      recoveryInFlightRef.current = true;
      setRecoveryLoading(true);
      try {
        const lciaMethods = reviewedLciaMethodSet(impactCategoryOptions);
        if (lciaMethods.length === 0) {
          setCommandStatus({
            kind: 'error',
            title: t(
              'pages.dataProcessing.validation.methodCatalogUnavailable',
              'The reviewed LCIA method catalog is unavailable.',
            ),
          });
          return;
        }
        const selectionKey = currentSelectionKey;
        const result = await runCommand('createClosureCheck', () =>
          createClosureCheck({
            ...(deepLink.resultSetId ? { resultSetId: deepLink.resultSetId } : {}),
            requestedScope: { coverageMode, lciaMethods },
            requestIdempotencyToken: newIdempotencyToken(),
          }),
        );
        if (result && !result.error && result.data) {
          const closureCheckId = result.data.closureCheckId;
          activateClosureCheckId(closureCheckId);
          const searchParams = new URLSearchParams(location.search);
          searchParams.set('tab', 'builds');
          if (deepLink.resultSetId) searchParams.set('resultSetId', deepLink.resultSetId);
          searchParams.set('closureCheckId', closureCheckId);
          navigate(
            { pathname: location.pathname, search: `?${searchParams.toString()}` },
            { replace: true },
          );
          const summary = await refreshClosureCheck(closureCheckId);
          if (activeClosureCheckIdRef.current === closureCheckId) {
            if (summary.error || !summary.data) {
              setCommandStatus({
                kind: 'error',
                title:
                  summary.error?.message ??
                  t('pages.dataProcessing.command.failed', 'Command failed'),
              });
              return;
            }
            setClosurePrerequisiteUnavailable(false);
            setClosureSelectionKey(selectionKey);
            void loadBuildJobs();
          }
        } else if (
          result?.error?.code === 'current_release_required' ||
          result?.error?.code === 'closure_evidence_unavailable'
        ) {
          activateClosureCheckId(undefined);
          closureCheckRef.current = null;
          setClosureCheck(null);
          setClosureSelectionKey(null);
          setClosurePrerequisiteUnavailable(true);
        }
      } finally {
        recoveryInFlightRef.current = false;
        if (mountedRef.current) setRecoveryLoading(false);
      }
    }
  };

  const previewPackageById = async (
    packageId: string,
    options: { impactCategoryId?: string; rowOffset: number; rowLimit?: number },
  ) => {
    const generation = ++previewReadGeneration.current;
    const route = previewRouteRef.current;
    setSelectedPackageId(packageId);
    if (deepLink.resultSetId) {
      const searchParams = new URLSearchParams(location.search);
      searchParams.set('resultSetId', deepLink.resultSetId);
      searchParams.set('tab', 'preview');
      searchParams.set('packageId', packageId);
      navigate(
        { pathname: location.pathname, search: `?${searchParams.toString()}` },
        { replace: true },
      );
    }
    const rowLimit = options.rowLimit ?? previewPageSizeRef.current;
    previewPageSizeRef.current = rowLimit;
    const impactCategoryId = options.impactCategoryId ?? previewImpactCategoryId;
    const result = await runCommand(
      'previewPackage',
      () =>
        previewLciaResultPackage({
          packageId,
          rowOffset: options.rowOffset,
          rowLimit,
          ...(impactCategoryId ? { impactCategoryId } : {}),
        }),
      () => generation === previewReadGeneration.current && route === previewRouteRef.current,
    );
    if (
      mountedRef.current &&
      generation === previewReadGeneration.current &&
      route === previewRouteRef.current
    ) {
      const nextPreviewData = result?.error
        ? null
        : ((result?.data ?? null) as Record<string, any> | null);
      setPreviewData(nextPreviewData);
      if (nextPreviewData) {
        const detailPage = isRecord(nextPreviewData.detailPage) ? nextPreviewData.detailPage : {};
        setPreviewImpactCategoryId(
          firstString(
            detailPage.impactCategoryId,
            nextPreviewData.summary?.defaultImpactCategory,
            impactCategoryId,
          ),
        );
      }
      return result;
    }
    return null;
  };

  useEffect(() => {
    setPreviewData(null);
    previewPageSizeRef.current = PREVIEW_PAGE_SIZE;
    setPreviewImpactCategoryId(undefined);
    setCommandStatus(null);
    setSelectedPackageId(deepLink.packageId);
    if (!isAuthorized || !deepLink.packageId || (deepLink.resultSetId && !selectedResultSet)) {
      return;
    }
    const generation = ++previewReadGeneration.current;
    let active = true;
    setSubmittingAction('previewPackage');
    void previewLciaResultPackage({
      packageId: deepLink.packageId,
      rowOffset: 0,
      rowLimit: PREVIEW_PAGE_SIZE,
    })
      .then((result) => {
        if (active && generation === previewReadGeneration.current) {
          setPreviewData(result.error ? null : result.data);
          setPreviewImpactCategoryId(
            result.error
              ? undefined
              : firstString(
                  isRecord(result.data?.detailPage) && result.data.detailPage.impactCategoryId,
                  isRecord(result.data?.summary) && result.data.summary.defaultImpactCategory,
                ),
          );
          if (result.error) setCommandStatus({ kind: 'error', title: result.error.message });
        }
      })
      .catch((error) => {
        if (active && generation === previewReadGeneration.current) {
          setCommandStatus({ kind: 'error', title: String(error) });
        }
      })
      .finally(() => {
        if (active && generation === previewReadGeneration.current) setSubmittingAction(null);
      });
    return () => {
      active = false;
      previewReadGeneration.current += 1;
    };
  }, [isAuthorized, deepLink.resultSetId, deepLink.packageId, selectedResultSet?.resultSetId]);

  const handlePreviewPackage = async () => {
    if (!previewSelectPackageId) {
      setPreviewSelectError(
        t('pages.dataProcessing.validation.packageIdRequired', 'Result set is required'),
      );
      return;
    }
    setPreviewSelectError('');
    setPreviewImpactCategoryId(undefined);
    await previewPackageById(previewSelectPackageId, { rowOffset: 0 });
  };

  const handlePreviewPackageFromJob = async (option: LciaResultPackageOption) => {
    setActiveTabKey('preview');
    setCommandStatus(null);
    setPreviewImpactCategoryId(undefined);
    await previewPackageById(option.packageId, { rowOffset: 0 });
  };

  const handlePublishPackage = async () => {
    if (!publishPackageId) {
      setPublishError(
        t('pages.dataProcessing.validation.packageIdRequired', 'Result set is required'),
      );
      return;
    }
    if (!publishImpactCategory) {
      setPublishError(
        t(
          'pages.dataProcessing.validation.defaultImpactCategoryRequired',
          'Default impact category is required',
        ),
      );
      return;
    }
    setPublishError('');
    const result = await runCommand('publishPackage', () =>
      publishLciaResultPackage({
        packageId: publishPackageId,
        displayDefaultImpactCategory: publishImpactCategory,
        ...(publishReason.trim() ? { reason: publishReason.trim() } : {}),
      }),
    );
    if (result && !result.error) void loadPublications();
  };

  const handleUnpublishPublication = async (publicationId: string) => {
    const result = await runCommand('unpublishPublication', () =>
      unpublishLciaResultPublication({ publicationId }),
    );
    if (result && !result.error) void loadPublications();
  };

  const handleTabChange = (key: string) => {
    setActiveTabKey(key);
    setCommandStatus(null);
    if (key === 'publication' && !publicationsLoading && publications.length === 0) {
      void loadPublications();
    }
    const queryValue = resolveRouteViewState('data-processing-tab', key);
    const searchParams = new URLSearchParams(location.search);
    searchParams.set('tab', queryValue);
    navigate(
      { pathname: location.pathname, search: `?${searchParams.toString()}` },
      { replace: true },
    );
  };

  if (!authResolved) {
    return (
      <div className='mx-auto flex max-w-6xl flex-col gap-4'>
        <Skeleton className='h-8 w-56' />
        <Skeleton className='h-64 w-full' />
      </div>
    );
  }

  if (!isAuthorized) {
    return <AccessDeniedPage />;
  }

  const isWorkspace = Boolean(
    deepLink.resultSetId || deepLink.closureCheckId || deepLink.packageId,
  );
  const hasWorkflowContext = deepLink.resultSetId
    ? Boolean(selectedResultSet || resultSetsLoading)
    : Boolean(deepLink.closureCheckId || deepLink.packageId);

  const renderCommandStatus = () =>
    commandStatus ? (
      <Alert variant={commandStatus.kind === 'error' ? 'destructive' : 'success'} className='pr-12'>
        <AlertTitle>{commandStatus.title}</AlertTitle>
        {commandStatus.rows && commandStatus.rows.length > 0 && (
          <AlertDescription className='mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs'>
            {commandStatus.rows.map((row) => (
              <span key={`${row.label}:${row.value}`} className='min-w-0 break-words'>
                {row.label}: <code className='font-mono break-all'>{row.value}</code>
              </span>
            ))}
          </AlertDescription>
        )}
        <Button
          variant='ghost'
          size='icon-sm'
          className='absolute top-1.5 right-1.5'
          aria-label={t('pages.button.close', 'Close')}
          onClick={() => setCommandStatus(null)}
        >
          <X className='size-4' />
        </Button>
      </Alert>
    ) : null;

  const wrapContext = (content: ReactNode) =>
    hasWorkflowContext ? (
      content
    ) : (
      <Card>
        <CardContent className='flex flex-col gap-1'>
          <strong className='text-sm'>
            {t(
              'pages.dataProcessing.resultSets.selectToContinue',
              'Select a result set to continue',
            )}
          </strong>
          <p className='text-muted-foreground text-xs'>
            {t(
              'pages.dataProcessing.resultSets.selectToContinueDescription',
              'The selected result set keeps completeness checks, calculations, previews, and publication in one recoverable context.',
            )}
          </p>
        </CardContent>
      </Card>
    );

  // Preview projections
  const previewSummary = isRecord(previewData?.summary) ? previewData.summary : {};
  const previewInputManifest = isRecord(previewData?.inputManifest)
    ? previewData.inputManifest
    : {};
  const previewInputScope = isRecord(previewData?.inputScope) ? previewData.inputScope : {};
  const previewProcesses = unknownArray(previewInputManifest.processes);
  const previewProcessCount =
    numberField(previewInputScope.processCount) || previewProcesses.length;
  const previewScopeStateCodeCounts = stateCodeCountsFromScope(previewInputScope.stateCodeCounts);
  const previewStateCodeCounts =
    previewScopeStateCodeCounts.length > 0
      ? previewScopeStateCodeCounts
      : stateCodeCountsFromProcesses(previewProcesses);
  const previewQueryArtifact = isRecord(previewData?.queryArtifact)
    ? previewData.queryArtifact
    : {};
  const previewResultArtifact = isRecord(previewData?.resultArtifact)
    ? previewData.resultArtifact
    : {};
  const previewArtifactManifest = isRecord(previewData?.artifactManifest)
    ? previewData.artifactManifest
    : {};
  const previewResultDiagnostics = isRecord(previewArtifactManifest.resultDiagnostics)
    ? previewArtifactManifest.resultDiagnostics
    : {};
  const previewSnapshotBuilder = isRecord(previewArtifactManifest.snapshotBuilder)
    ? previewArtifactManifest.snapshotBuilder
    : {};
  const previewArtifactStorage = [
    previewResultDiagnostics.storage,
    previewResultDiagnostics.persist_mode,
  ]
    .filter((value): value is string => typeof value === 'string' && value.length > 0)
    .join(' / ');
  const previewDetailPage = isRecord(previewData?.detailPage) ? previewData.detailPage : {};
  const previewDetailRows = recordArray(previewDetailPage.rows);
  const impactCategoryLabelById = new Map(
    impactCategoryOptions.map((option) => [option.value, option.label]),
  );
  const previewImpactOptionRecords = recordArray(previewData?.impactOptions);
  const fallbackPreviewImpactCategoryId = firstString(
    previewDetailPage.impactCategoryId,
    previewDetailPage.impactKey,
  );
  const previewImpactOptions = (
    previewImpactOptionRecords.length > 0
      ? previewImpactOptionRecords
      : fallbackPreviewImpactCategoryId
        ? [
            {
              impactCategoryId: fallbackPreviewImpactCategoryId,
              impactKey: firstString(previewDetailPage.impactKey),
              impactName: firstString(previewDetailPage.impactName),
              impactVersion: firstString(previewDetailPage.impactVersion),
              unit: firstDisplayString(previewDetailPage.unit),
            },
          ]
        : []
  )
    .map((impact) => {
      const value = firstString(impact.impactCategoryId, impact.impactKey) ?? '';
      const localLabel = impactCategoryLabelById.get(value);
      const suffix = [firstString(impact.impactVersion), firstString(impact.unit)]
        .filter(Boolean)
        .join(' / ');
      const label =
        localLabel ??
        [
          firstString(impact.impactName, impact.impactKey, impact.impactCategoryId),
          suffix ? `(${suffix})` : '',
        ]
          .filter(Boolean)
          .join(' ');
      return { value, label };
    })
    .filter((option) => option.value);

  const previewWarnings = recordArray(previewData?.previewWarnings).filter(
    (warning) => firstString(warning.code) !== 'preview_impact_metadata_lookup_failed',
  );
  const previewResultReady = previewDetailPage.status === 'ready';
  const previewResultUnavailableReason = firstString(previewDetailPage.reason);
  const previewDetailTotal = numberField(previewDetailPage.totalCount);
  const previewDetailLimit = numberField(previewDetailPage.limit) || previewPageSizeRef.current;
  const previewDetailOffset = numberField(previewDetailPage.offset);
  const previewCurrentPage = Math.floor(previewDetailOffset / previewDetailLimit) + 1;
  const selectedPreviewPackageId = firstString(previewSummary.packageId, selectedPackageId);
  const selectedPreviewImpactCategoryId = firstString(
    previewDetailPage.impactCategoryId,
    previewDetailPage.impactKey,
    previewImpactCategoryId,
  );
  const selectedPreviewImpactLocal = parseImpactCategoryOptionLabel(
    selectedPreviewImpactCategoryId
      ? impactCategoryLabelById.get(selectedPreviewImpactCategoryId)
      : undefined,
  );
  const previewValueUnit =
    firstDisplayString(previewDetailPage.unit) ?? selectedPreviewImpactLocal.unit;
  const resultTitle = t('pages.dataProcessing.resultView.title', 'Process results');
  const previewValueTitle = previewValueUnit
    ? `${t('pages.dataProcessing.preview.value', 'Value')} (${previewValueUnit})`
    : t('pages.dataProcessing.preview.value', 'Value');

  const reloadPreviewDetailPage = (rowOffset: number, rowLimit = previewDetailLimit) => {
    if (selectedPreviewPackageId) {
      void previewPackageById(selectedPreviewPackageId, {
        impactCategoryId: previewImpactCategoryId,
        rowOffset,
        rowLimit,
      });
    }
  };

  return (
    <div className='mx-auto flex max-w-7xl flex-col gap-6'>
      <div>
        <h1 className='font-heading text-lg font-semibold'>
          {t('pages.dataProcessing.title', 'Data Processing')}
        </h1>
      </div>

      {isWorkspace ? (
        <div className='flex flex-col gap-3'>
          <div className='flex flex-wrap items-center justify-between gap-3'>
            <div className='flex flex-wrap items-center gap-3'>
              <Button variant='outline' size='sm' onClick={clearResultSetContext}>
                <ArrowLeft className='size-3.5' />
                {t('pages.dataProcessing.resultSets.backToList', 'Back to result sets')}
              </Button>
              <h2
                className='font-heading text-lg font-semibold'
                data-testid={
                  selectedResultSet
                    ? `data-processing-result-set-${deepLink.resultSetId}`
                    : undefined
                }
              >
                {selectedResultSet?.name ??
                  t('pages.dataProcessing.resultSets.title', 'Result sets')}
              </h2>
            </div>

            <Select
              value={deepLink.resultSetId ?? ''}
              onValueChange={(id) => {
                const found = resultSets.find((item) => item.resultSetId === id);
                if (found) handleResultSetAction(found);
              }}
            >
              <SelectTrigger
                className='w-64'
                aria-label={t('pages.dataProcessing.resultSets.select', 'Current result set')}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {resultSets.map((rs) => (
                  <SelectItem key={rs.resultSetId} value={rs.resultSetId}>
                    {rs.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {(resultSetContextError || resultSetsError) && (
            <Alert variant='destructive'>
              <AlertTitle>{resultSetContextError ?? resultSetsError}</AlertTitle>
              <AlertDescription className='mt-2'>
                <Button size='sm' variant='outline' onClick={() => void loadResultSets()}>
                  {t('pages.dataProcessing.resultSets.refresh', 'Refresh')}
                </Button>
              </AlertDescription>
            </Alert>
          )}
        </div>
      ) : (
        <ResultSetDirectory
          resultSets={resultSets}
          tasks={dataProductTasks}
          publications={publications}
          loading={resultSetsLoading}
          error={resultSetsError}
          search={location.search}
          onQueryChange={(search) =>
            navigate({ pathname: location.pathname, search }, { replace: true })
          }
          onOpen={handleResultSetAction}
          onCreate={() => setCreateDialogOpen(true)}
          onRefresh={() => void loadResultSets()}
        />
      )}

      {!createDialogOpen && renderCommandStatus()}

      {isWorkspace && (
        <Tabs value={activeTabKey} onValueChange={handleTabChange}>
          <TabsList className='h-auto flex-wrap gap-1'>
            <TabsTrigger value='builds'>
              {t('pages.dataProcessing.tabs.builds', 'Completeness & Calculation')}
            </TabsTrigger>
            <TabsTrigger value='preview'>
              {t('pages.dataProcessing.tabs.preview', 'Result Preview')}
            </TabsTrigger>
            <TabsTrigger value='exports'>
              {t('pages.dataProcessing.workspace.exports', 'Exports')}
            </TabsTrigger>
            <TabsTrigger value='publication'>
              {t('pages.dataProcessing.tabs.publication', 'Publication')}
            </TabsTrigger>
          </TabsList>

          <TabsContent value='builds'>
            {wrapContext(
              <div className='flex flex-col gap-5'>
                {packageOptions.length > 0 && (
                  <Alert>
                    <AlertTitle>
                      {t(
                        'pages.dataProcessing.resultView.existing',
                        'Calculated results are available. The form below starts a new calculation; existing results remain available in Result preview.',
                      )}
                    </AlertTitle>
                    <AlertDescription className='mt-2'>
                      <Button
                        size='sm'
                        variant='outline'
                        onClick={() => handleTabChange('preview')}
                      >
                        {t('pages.dataProcessing.resultView.open', 'View results')}
                      </Button>
                    </AlertDescription>
                  </Alert>
                )}

                <Card>
                  <CardContent className='flex flex-col gap-4'>
                    <div className='grid gap-4 md:grid-cols-3'>
                      <div className='flex flex-col gap-1.5'>
                        <Label htmlFor='dp-build-name'>
                          {t('pages.dataProcessing.form.packageName', 'Result set name')}
                        </Label>
                        <Input
                          id='dp-build-name'
                          aria-label={t('pages.dataProcessing.form.packageName', 'Result set name')}
                          value={buildName}
                          disabled={Boolean(selectedResultSet)}
                          onChange={(e) => setBuildName(e.target.value)}
                        />
                        {buildNameError && (
                          <p className='text-destructive text-xs'>{buildNameError}</p>
                        )}
                      </div>

                      <div className='flex flex-col gap-1.5'>
                        <Label>
                          {t('pages.dataProcessing.form.coverageMode', 'Coverage mode')}
                        </Label>
                        <Select
                          value={coverageMode}
                          onValueChange={(v) => setCoverageMode(v as 'global_eligible' | 'subset')}
                        >
                          <SelectTrigger
                            aria-label={t(
                              'pages.dataProcessing.form.coverageMode',
                              'Coverage mode',
                            )}
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value='global_eligible'>
                              {t('pages.dataProcessing.coverage.globalEligible', 'Global eligible')}
                            </SelectItem>
                            <SelectItem value='subset'>
                              {t('pages.dataProcessing.coverage.subset', 'Subset')}
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className='flex flex-col gap-1.5'>
                        <Label>
                          {t(
                            'pages.dataProcessing.form.defaultImpactCategory',
                            'Default impact category',
                          )}
                        </Label>
                        <Select
                          value={defaultImpactCategory}
                          onValueChange={setDefaultImpactCategory}
                        >
                          <SelectTrigger
                            aria-label={t(
                              'pages.dataProcessing.form.defaultImpactCategory',
                              'Default impact category',
                            )}
                          >
                            <SelectValue
                              placeholder={t(
                                'pages.dataProcessing.form.defaultImpactCategory.placeholder',
                                'Select an impact category',
                              )}
                            />
                          </SelectTrigger>
                          <SelectContent>
                            {impactCategoryOptions.map((opt) => (
                              <SelectItem key={opt.value} value={opt.value}>
                                {opt.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <section className='border-border flex flex-col gap-4 border-t pt-5'>
                      <div className='flex flex-wrap items-center justify-between gap-3'>
                        <h3 className='text-base font-semibold'>
                          {t('pages.dataProcessing.closure.title', 'Data completeness preflight')}
                        </h3>
                        {deepLink.resultSetId && closureTaskOptions.length > 0 && (
                          <div className='flex flex-wrap items-center gap-2'>
                            <Label htmlFor='closure-history'>
                              {t('pages.dataProcessing.closure.history', 'Check history')}
                            </Label>
                            <Select
                              value={closureCheck?.closureCheckId ?? selectedClosureCheckId}
                              onValueChange={(id) =>
                                navigateToResultSet(deepLink.resultSetId!, {
                                  tab: 'builds',
                                  closureCheckId: id,
                                })
                              }
                            >
                              <SelectTrigger
                                id='closure-history'
                                className='w-full min-w-0 sm:w-80'
                                aria-label={t(
                                  'pages.dataProcessing.closure.history',
                                  'Check history',
                                )}
                              >
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {closureTaskOptions.map((opt) => (
                                  <SelectItem key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        )}
                      </div>
                      {!closureCheck ? (
                        <Alert>
                          <AlertTitle>
                            {t(
                              'pages.dataProcessing.closure.notChecked',
                              'Check data completeness before generation.',
                            )}
                          </AlertTitle>
                        </Alert>
                      ) : (
                        <dl className='grid gap-4 rounded-lg border bg-muted/25 p-4 text-sm sm:grid-cols-2 lg:grid-cols-4'>
                          <div>
                            <dt className='text-muted-foreground text-xs font-medium'>
                              {t('pages.dataProcessing.closure.status', 'Check status')}
                            </dt>
                            <dd className='mt-1.5 font-semibold'>
                              <Badge
                                variant={
                                  closureRunStatus === 'passed'
                                    ? 'default'
                                    : closureRunStatus === 'failed' ||
                                        closureRunStatus === 'cancelled'
                                      ? 'destructive'
                                      : closureRunStatus === 'blocked'
                                        ? 'warning'
                                        : 'secondary'
                                }
                              >
                                {closureDisplayStatus(closureRunStatus, t)}
                              </Badge>
                            </dd>
                          </div>
                          <div>
                            <dt className='text-muted-foreground text-xs font-medium'>
                              {t('pages.dataProcessing.closure.certificate', 'Certificate')}
                            </dt>
                            <dd className='mt-1.5 font-semibold'>
                              <Badge
                                variant={
                                  closureCheck.certificateValidity === 'valid'
                                    ? 'success'
                                    : 'outline'
                                }
                              >
                                {closureCertificateStatus(
                                  closureCheck.certificateValidity,
                                  closureRunStatus,
                                  t,
                                )}
                              </Badge>
                            </dd>
                          </div>
                          <div>
                            <dt className='text-muted-foreground text-xs font-medium'>
                              {t('pages.dataProcessing.closure.completeness', 'Scan completeness')}
                            </dt>
                            <dd className='mt-1.5 font-semibold'>
                              {closureDisplayStatus(closureCheck.scanCompleteness, t)}
                            </dd>
                          </div>
                          <div>
                            <dt className='text-muted-foreground text-xs font-medium'>
                              {t('pages.dataProcessing.closure.issues', 'Issues')}
                            </dt>
                            <dd className='mt-1.5 font-semibold'>
                              {intl.formatMessage(
                                {
                                  id: 'pages.dataProcessing.resultView.blockers',
                                  defaultMessage: '{count} blocking issues',
                                },
                                { count: closureCheck.blockerCodes?.length ?? 0 },
                              )}
                            </dd>
                          </div>
                        </dl>
                      )}

                      <div className='flex flex-wrap items-center gap-3'>
                        <Button
                          variant='outline'
                          size='sm'
                          disabled={
                            recoveryLoading ||
                            submittingAction === 'createClosureCheck' ||
                            Boolean(deepLink.resultSetId && !selectedResultSet)
                          }
                          onClick={() => void handleRecoverClosureCheck()}
                        >
                          {t(
                            'pages.dataProcessing.action.checkCompleteness',
                            'Check data completeness',
                          )}
                        </Button>
                        <Button
                          size='sm'
                          disabled={
                            submittingAction === 'createBuild' ||
                            Boolean(deepLink.resultSetId && !selectedResultSet) ||
                            closurePrerequisiteUnavailable ||
                            closureCheck?.runStatus !== 'passed' ||
                            closureCheck?.certificateValidity !== 'valid' ||
                            closureCheck?.scanCompleteness !== 'complete' ||
                            closureSelectionKey !== currentSelectionKey
                          }
                          onClick={() => void handleCreateBuild()}
                        >
                          {packageOptions.length > 0
                            ? t(
                                'pages.dataProcessing.resultView.recalculate',
                                'Start a new calculation with this check',
                              )
                            : deepLink.resultSetId
                              ? t(
                                  'pages.dataProcessing.action.calculateFromCheck',
                                  'Use this check to start calculation',
                                )
                              : t('pages.dataProcessing.action.createBuild', 'Generate result set')}
                        </Button>
                      </div>
                      {closureCheck && closureSelectionKey !== currentSelectionKey && (
                        <Alert variant='destructive'>
                          <AlertTitle>
                            {t(
                              'pages.dataProcessing.closure.scopeMismatch',
                              'The current selection differs from this check. Run a new check before generating.',
                            )}
                          </AlertTitle>
                        </Alert>
                      )}

                      {closureCheck && closureRunStatus === 'failed' ? (
                        <Alert variant='destructive'>
                          <AlertTitle>
                            {t(
                              'pages.dataProcessing.closure.executionFailed',
                              'Data completeness check failed to run',
                            )}
                          </AlertTitle>
                          <AlertDescription className='mt-1 flex flex-col gap-1 text-xs'>
                            <span>
                              {closureTask?.errorSummary ??
                                t(
                                  'pages.dataProcessing.closure.executionFailedFallback',
                                  'The check did not complete. Retry it; if it fails again, contact an administrator with the identifiers below.',
                                )}
                            </span>
                            {closureCheck.workerJob?.errorCode && (
                              <span>{`${t('pages.dataProcessing.closure.errorCode', 'Error code')}: ${closureCheck.workerJob.errorCode}`}</span>
                            )}
                            {closureCheck.workerJob?.jobId && (
                              <span>{`${t('pages.dataProcessing.closure.workerJobId', 'Worker job ID')}: ${closureCheck.workerJob.jobId}`}</span>
                            )}
                          </AlertDescription>
                        </Alert>
                      ) : closureRunStatus === 'cancelled' ? (
                        <Alert>
                          <AlertTitle>
                            {t(
                              'pages.dataProcessing.closure.executionCancelled',
                              'Data completeness check was cancelled. Run a new check to continue.',
                            )}
                          </AlertTitle>
                        </Alert>
                      ) : closureCheck && ['queued', 'running'].includes(closureRunStatus!) ? (
                        <Alert>
                          <AlertTitle>
                            {t(
                              'pages.dataProcessing.closure.executionPending',
                              'The check is still running. Closure issues will be available after it completes.',
                            )}
                          </AlertTitle>
                          <AlertDescription className='mt-2 flex flex-col gap-2'>
                            {closureProgress.phase && (
                              <span className='text-xs'>
                                {formatDataProductPhaseLabel(closureProgress.phase, t)}
                              </span>
                            )}
                            {closureProgress.percent !== undefined && (
                              <div className='flex min-w-0 items-center gap-3'>
                                <Progress
                                  value={closureProgress.percent}
                                  className='min-w-0 flex-1'
                                />
                                <span className='whitespace-nowrap text-xs tabular-nums'>
                                  {closureProgress.percent}%
                                </span>
                              </div>
                            )}
                          </AlertDescription>
                        </Alert>
                      ) : null}

                      {closureCheck && ['passed', 'blocked'].includes(closureCheck.runStatus) && (
                        <div className='flex flex-col gap-2' data-testid='closure-issues'>
                          <strong className='text-sm'>
                            {t('pages.dataProcessing.closure.issueList', 'Closure issues')}
                          </strong>
                          {closureIssuesError && (
                            <Alert variant='destructive'>
                              <AlertTitle>{closureIssuesError}</AlertTitle>
                            </Alert>
                          )}
                          {!closureIssuesLoading &&
                            !closureIssuesError &&
                            closureIssues.length === 0 && (
                              <p className='text-muted-foreground text-xs'>
                                {t(
                                  'pages.dataProcessing.closure.issuesEmpty',
                                  'No closure issues found.',
                                )}
                              </p>
                            )}
                          {closureIssues.map((issue) => {
                            const isMatrix = issue.code === 'matrix_readiness_singular_risk_medium';
                            const expanded = Boolean(expandedIssues[issue.issueId]);
                            const summary = splitClosureIssueSummary(issue.summary);
                            return (
                              <div
                                key={issue.issueId}
                                data-testid={`closure-issue-${issue.issueId}`}
                                className='flex flex-col gap-1.5 rounded-lg border p-3 text-xs'
                              >
                                <div className='flex min-w-0 flex-wrap items-center gap-2'>
                                  <strong className='min-w-0 text-sm break-words'>
                                    {closureIssueDisplayTitle(issue, t)}
                                  </strong>
                                  <Badge
                                    variant={
                                      issue.severity === 'blocker'
                                        ? 'destructive'
                                        : issue.severity === 'warning'
                                          ? 'warning'
                                          : 'secondary'
                                    }
                                  >
                                    {closureDisplayStatus(issue.severity, t)}
                                  </Badge>
                                  {issue.occurrenceCount > 0 && (
                                    <span className='text-muted-foreground'>
                                      {intl.formatMessage(
                                        {
                                          id: 'pages.dataProcessing.closure.issue.occurrences',
                                          defaultMessage:
                                            '{count, plural, one {# occurrence} other {# occurrences}}',
                                        },
                                        { count: issue.occurrenceCount },
                                      )}
                                    </span>
                                  )}
                                  {issue.affectedRootCount > 0 && (
                                    <span className='text-muted-foreground'>
                                      {intl.formatMessage(
                                        {
                                          id: 'pages.dataProcessing.closure.issue.affectedRoots',
                                          defaultMessage:
                                            '{count, plural, one {# affected root} other {# affected roots}}',
                                        },
                                        { count: issue.affectedRootCount },
                                      )}
                                    </span>
                                  )}
                                </div>
                                {isMatrix ? (
                                  <p>
                                    {t(
                                      'pages.dataProcessing.resultView.matrixReviewDetail',
                                      'The preflight detected a medium matrix singularity risk. Review process connections and the issue report; follow the check status before starting calculation.',
                                    )}
                                  </p>
                                ) : (
                                  <>
                                    {summary.text && <p className='break-words'>{summary.text}</p>}
                                    {issue.suggestedAction && (
                                      <p className='text-muted-foreground'>
                                        {issue.suggestedAction}
                                      </p>
                                    )}
                                  </>
                                )}
                                <div>
                                  <Button
                                    size='xs'
                                    variant='ghost'
                                    className='-ml-2'
                                    onClick={() =>
                                      setExpandedIssues((prev) => ({
                                        ...prev,
                                        [issue.issueId]: !expanded,
                                      }))
                                    }
                                  >
                                    {t(
                                      'pages.dataProcessing.workspace.evidence',
                                      'Technical evidence',
                                    )}
                                    <ChevronDown
                                      className={cn(
                                        'size-3 transition-transform',
                                        expanded && 'rotate-180',
                                      )}
                                    />
                                  </Button>
                                </div>
                                {expanded && (
                                  <div className='bg-muted/40 flex flex-col gap-1 rounded p-2'>
                                    <code className='font-mono'>{issue.code}</code>
                                    {summary.evidence && (
                                      <pre className='max-h-64 overflow-auto whitespace-pre-wrap break-all'>
                                        {summary.evidence}
                                      </pre>
                                    )}
                                    {isMatrix && (
                                      <>
                                        <span>{summary.text}</span>
                                        <span>{issue.suggestedAction}</span>
                                      </>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                          {closureIssuesAfterIssueId && (
                            <div>
                              <Button
                                size='sm'
                                variant='outline'
                                disabled={closureIssuesLoading}
                                onClick={() =>
                                  void loadClosureIssues(
                                    closureCheck.closureCheckId,
                                    closureIssuesAfterIssueId,
                                  )
                                }
                              >
                                {t(
                                  'pages.dataProcessing.closure.loadMoreIssues',
                                  'Load more issues',
                                )}
                              </Button>
                            </div>
                          )}
                        </div>
                      )}

                      {closureCheck && (
                        <ClosureArtifactList
                          canDownloadReport
                          closureCheck={closureCheck}
                          onDownloadError={(messageText) =>
                            setCommandStatus({ kind: 'error', title: messageText })
                          }
                          onRerun={() => void handleRecoverClosureCheck()}
                          rerunDisabled={recoveryLoading}
                          rerunLoading={recoveryLoading}
                        />
                      )}
                    </section>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className='flex flex-row items-center justify-between gap-2'>
                    <CardTitle className='text-base'>
                      {t('pages.dataProcessing.jobs.title', 'Result generation tasks')}
                    </CardTitle>
                    <Button
                      variant='outline'
                      size='sm'
                      disabled={buildJobsLoading}
                      onClick={() => void loadBuildJobs()}
                    >
                      <RefreshCw className='size-3.5' />
                      {t('pages.dataProcessing.jobs.refresh', 'Refresh jobs')}
                    </Button>
                  </CardHeader>
                  <CardContent className='flex flex-col gap-3'>
                    <p className='text-muted-foreground text-xs'>
                      {t(
                        'pages.dataProcessing.jobs.hint',
                        'Result set generation runs asynchronously. Refresh tasks to update progress, then preview or publish the result set after completion.',
                      )}
                    </p>
                    {buildJobsError && (
                      <Alert variant='destructive'>
                        <AlertTitle>{buildJobsError}</AlertTitle>
                      </Alert>
                    )}
                    {buildJobs.length === 0 ? (
                      <div
                        className='text-muted-foreground py-6 text-center text-sm'
                        data-testid='data-product-jobs-empty'
                      >
                        {t('pages.dataProcessing.jobs.empty', 'No result generation tasks')}
                      </div>
                    ) : (
                      <div className='rounded-lg border'>
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>
                                {t('pages.dataProcessing.jobs.resultSet', 'Result set')}
                              </TableHead>
                              <TableHead>
                                {t('pages.dataProcessing.command.status', 'Status')}
                              </TableHead>
                              <TableHead>
                                {t('pages.dataProcessing.jobs.packageInputs', 'Inputs')}
                              </TableHead>
                              <TableHead>
                                {t('pages.dataProcessing.jobs.updatedAt', 'Updated at')}
                              </TableHead>
                              <TableHead>
                                {t('pages.dataProcessing.jobs.action', 'Action')}
                              </TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {buildJobs.map((job) => {
                              const packageOption = packageOptionFromTaskSummary(job);
                              const packageInputs = packageOption
                                ? packageCountLabel(packageOption)
                                : undefined;
                              const resultSetLabel =
                                job.title ||
                                t(
                                  'pages.dataProcessing.jobs.pendingResultSet',
                                  'Result set generation',
                                );
                              const phaseLabel = formatDataProductPhaseLabel(job.phase, t);
                              const previewPackageLabel = t(
                                'pages.dataProcessing.action.previewPackage',
                                'Preview result set',
                              );
                              return (
                                <TableRow
                                  key={job.jobId}
                                  data-testid={`data-product-job-${job.jobId}`}
                                >
                                  <TableCell className='min-w-48'>
                                    <div className='flex flex-col gap-1'>
                                      <strong className='text-sm'>{resultSetLabel}</strong>
                                      {phaseLabel && (
                                        <span className='text-muted-foreground text-xs'>
                                          {phaseLabel}
                                        </span>
                                      )}
                                      <Progress value={taskProgressPercent(job)} />
                                    </div>
                                  </TableCell>
                                  <TableCell>
                                    {renderStatusBadgeIcon(
                                      job.workerStatus,
                                      job.errorSummary ?? undefined,
                                    )}
                                  </TableCell>
                                  <TableCell className='tabular-nums'>
                                    {packageInputs ?? '-'}
                                  </TableCell>
                                  <TableCell className='whitespace-nowrap text-xs tabular-nums'>
                                    {formatLocaleDateTime(job.updatedAt, locale)}
                                  </TableCell>
                                  <TableCell>
                                    {packageOption && (
                                      <Button
                                        variant='ghost'
                                        size='icon-sm'
                                        aria-label={previewPackageLabel}
                                        title={previewPackageLabel}
                                        onClick={() =>
                                          void handlePreviewPackageFromJob(packageOption)
                                        }
                                      >
                                        <Eye className='size-4' />
                                      </Button>
                                    )}
                                  </TableCell>
                                </TableRow>
                              );
                            })}
                          </TableBody>
                        </Table>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>,
            )}
          </TabsContent>

          <TabsContent value='preview'>
            {wrapContext(
              <div className='flex flex-col gap-5'>
                {(!previewData?.summary || packageOptions.length > 1) && (
                  <Card>
                    <CardContent className='flex flex-row flex-wrap items-end gap-3'>
                      <div className='flex flex-1 flex-col gap-1.5'>
                        <Label>
                          {t('pages.dataProcessing.workspace.version', 'Calculation version')}
                        </Label>
                        <Select
                          value={previewSelectPackageId}
                          disabled={packageOptions.length === 0}
                          onValueChange={setPreviewSelectPackageId}
                        >
                          <SelectTrigger
                            aria-label={t(
                              'pages.dataProcessing.workspace.version',
                              'Calculation version',
                            )}
                          >
                            <SelectValue
                              placeholder={t(
                                'pages.dataProcessing.form.packageSelect.placeholder',
                                'Select a preview-ready result set',
                              )}
                            />
                          </SelectTrigger>
                          <SelectContent>
                            {packageOptions.map((opt) => (
                              <SelectItem key={opt.value} value={opt.value}>
                                {opt.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {packageOptions.length === 0 && (
                          <p className='text-muted-foreground text-xs'>
                            {t(
                              'pages.dataProcessing.form.packageSelect.empty',
                              'No preview-ready result set yet. Refresh tasks or wait for the worker to complete.',
                            )}
                          </p>
                        )}
                        {previewSelectError && (
                          <p className='text-destructive text-xs'>{previewSelectError}</p>
                        )}
                      </div>
                      <Button
                        disabled={
                          packageOptions.length === 0 ||
                          submittingAction === 'previewPackage' ||
                          Boolean(deepLink.resultSetId && !selectedResultSet)
                        }
                        onClick={() => void handlePreviewPackage()}
                      >
                        {t(
                          'pages.dataProcessing.workspace.loadVersion',
                          'Load calculation version',
                        )}
                      </Button>
                    </CardContent>
                  </Card>
                )}

                {previewData && (
                  <div className='flex flex-col gap-4'>
                    <Card>
                      <CardHeader className='flex flex-row items-center justify-between gap-2'>
                        <CardTitle className='text-base'>
                          {t('pages.dataProcessing.preview.resultDetailsTitle', 'Result details')}
                        </CardTitle>
                        <Button
                          size='sm'
                          variant='outline'
                          disabled={!previewResultReady || !selectedPreviewPackageId}
                          onClick={() => handleTabChange('exports')}
                        >
                          <Download className='size-3.5' />
                          {t('pages.dataProcessing.workspace.exportAll', 'Export all results')}
                        </Button>
                      </CardHeader>
                      <CardContent className='flex flex-col gap-4'>
                        <div className='flex flex-wrap items-center gap-2'>
                          <Label htmlFor='preview-method'>
                            {t('pages.dataProcessing.preview.lciaMethod', 'LCIA method')}
                          </Label>
                          <Select
                            value={previewImpactCategoryId ?? ''}
                            disabled={previewImpactOptions.length === 0}
                            onValueChange={(impactId) => {
                              setPreviewImpactCategoryId(impactId);
                              if (selectedPreviewPackageId) {
                                void previewPackageById(selectedPreviewPackageId, {
                                  impactCategoryId: impactId,
                                  rowOffset: 0,
                                });
                              }
                            }}
                          >
                            <SelectTrigger
                              id='preview-method'
                              className='w-80'
                              aria-label={t(
                                'pages.dataProcessing.preview.lciaMethod',
                                'LCIA method',
                              )}
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {previewImpactOptions.map((opt) => (
                                <SelectItem key={opt.value} value={opt.value}>
                                  {opt.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        {(!previewResultReady || previewWarnings.length > 0) && (
                          <Alert variant={previewResultReady ? 'default' : 'destructive'}>
                            <AlertTitle>
                              {previewResultReady
                                ? t(
                                    'pages.dataProcessing.preview.warningTitle',
                                    'Some preview data could not be loaded',
                                  )
                                : t(
                                    'pages.dataProcessing.preview.resultUnavailable',
                                    'Calculation results are not available for this preview.',
                                  )}
                            </AlertTitle>
                            <AlertDescription className='mt-2'>
                              <Button
                                size='sm'
                                variant='outline'
                                disabled={submittingAction === 'previewPackage'}
                                onClick={() => reloadPreviewDetailPage(previewDetailOffset)}
                              >
                                {t('pages.dataProcessing.bundle.retry', 'Retry')}
                              </Button>
                            </AlertDescription>
                          </Alert>
                        )}

                        <div className='rounded-lg border'>
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead className='w-16'>#</TableHead>
                                <TableHead>
                                  {t('pages.dataProcessing.preview.processName', 'Process')}
                                </TableHead>
                                <TableHead>
                                  {t('pages.dataProcessing.preview.processVersion', 'Version')}
                                </TableHead>
                                <TableHead>{previewValueTitle}</TableHead>
                                <TableHead>
                                  {t('pages.dataProcessing.resultView.details', 'Result details')}
                                </TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {previewDetailRows.length === 0 ? (
                                <TableRow>
                                  <TableCell
                                    colSpan={5}
                                    className='text-muted-foreground h-20 text-center text-sm'
                                  >
                                    {intl.formatMessage({
                                      id: 'pages.table.empty',
                                      defaultMessage: 'No records found',
                                    })}
                                  </TableCell>
                                </TableRow>
                              ) : (
                                previewDetailRows.map((row) => {
                                  const procId = firstString(row.processId);
                                  const procVersion = firstString(row.processVersion);
                                  const procName = firstString(row.processName) ?? procId ?? '-';
                                  const href =
                                    procId && procVersion
                                      ? processDetailHref(procId, procVersion)
                                      : null;
                                  return (
                                    <TableRow
                                      key={`${stringifyCommandData(row.processId)}:${stringifyCommandData(row.processVersion)}:${stringifyCommandData(row.impactCategoryId)}:${stringifyCommandData(row.rowNumber)}`}
                                    >
                                      <TableCell className='tabular-nums'>
                                        {stringifyCommandData(row.rowNumber)}
                                      </TableCell>
                                      <TableCell>
                                        {href ? (
                                          <a
                                            href={href}
                                            className='text-primary hover:underline'
                                            onClick={(e) => {
                                              e.preventDefault();
                                              navigate(href);
                                            }}
                                          >
                                            {procName}
                                          </a>
                                        ) : (
                                          procName
                                        )}
                                      </TableCell>
                                      <TableCell className='text-muted-foreground text-sm whitespace-nowrap tabular-nums'>
                                        {stringifyCommandData(row.processVersion)}
                                      </TableCell>
                                      <TableCell className='text-sm whitespace-nowrap tabular-nums'>
                                        {row.value === null ||
                                        row.value === undefined ||
                                        row.value === ''
                                          ? t(
                                              'pages.dataProcessing.preview.valueUnavailable',
                                              'Unavailable',
                                            )
                                          : formatBundleNumber(Number(row.value))}
                                      </TableCell>
                                      <TableCell>
                                        <Button
                                          variant='ghost'
                                          size='sm'
                                          disabled={!procId || !procVersion}
                                          onClick={() =>
                                            setResultProcess({
                                              id: procId!,
                                              version: procVersion!,
                                              name: firstString(row.processName),
                                            })
                                          }
                                        >
                                          {t(
                                            'pages.dataProcessing.resultView.open',
                                            'View results',
                                          )}
                                        </Button>
                                      </TableCell>
                                    </TableRow>
                                  );
                                })
                              )}
                            </TableBody>
                          </Table>
                        </div>

                        <fieldset
                          className='min-w-0 border-0 p-0'
                          disabled={submittingAction === 'previewPackage'}
                        >
                          <TablePagination
                            total={previewDetailTotal}
                            page={previewCurrentPage}
                            pageSize={previewDetailLimit}
                            pageSizeOptions={[20, 50, 100]}
                            onPageChange={(nextPage, nextSize) =>
                              reloadPreviewDetailPage((nextPage - 1) * nextSize, nextSize)
                            }
                          />
                        </fieldset>
                      </CardContent>
                    </Card>

                    <div className='rounded-lg border'>
                      <button
                        type='button'
                        aria-expanded={previewEvidenceOpen}
                        onClick={() => setPreviewEvidenceOpen((prev) => !prev)}
                        className='flex w-full items-center justify-between px-4 py-2.5 text-sm font-semibold'
                      >
                        <span>
                          {t('pages.dataProcessing.workspace.evidence', 'Technical evidence')}
                        </span>
                        <ChevronDown
                          className={cn(
                            'size-4 transition-transform',
                            previewEvidenceOpen && 'rotate-180',
                          )}
                        />
                      </button>
                      {previewEvidenceOpen && (
                        <div className='flex flex-col gap-4 border-t p-4 text-xs'>
                          {(previewResultUnavailableReason || previewWarnings.length > 0) && (
                            <pre className='bg-muted overflow-x-auto rounded p-3 font-mono'>
                              {JSON.stringify(
                                {
                                  reason: previewResultUnavailableReason,
                                  warnings: previewWarnings,
                                },
                                null,
                                2,
                              )}
                            </pre>
                          )}

                          <div className='grid gap-4 md:grid-cols-3'>
                            <div className='rounded-lg border p-3'>
                              <div className='mb-2 text-base font-semibold'>
                                {t('pages.dataProcessing.preview.inputScopeTitle', 'Input scope')}
                              </div>
                              <dl className='flex flex-col gap-4 text-sm [&_dd]:mt-1.5'>
                                <div>
                                  <dt>
                                    {t(
                                      'pages.dataProcessing.preview.processCount',
                                      'Process count',
                                    )}
                                  </dt>
                                  <dd>{previewProcessCount}</dd>
                                </div>
                                <div>
                                  <dt>
                                    {t(
                                      'pages.dataProcessing.preview.selectionMode',
                                      'Selection mode',
                                    )}
                                  </dt>
                                  <dd>
                                    {stringifyCommandData(
                                      firstString(
                                        previewInputScope.selectionMode,
                                        previewInputManifest.selectionMode,
                                      ),
                                    )}
                                  </dd>
                                </div>
                                <div>
                                  <dt>
                                    {t(
                                      'pages.dataProcessing.preview.predicateVersion',
                                      'Predicate version',
                                    )}
                                  </dt>
                                  <dd>
                                    {stringifyCommandData(
                                      firstString(
                                        previewInputScope.predicateVersion,
                                        previewInputManifest.predicateVersion,
                                      ),
                                    )}
                                  </dd>
                                </div>
                                <div>
                                  <dt>
                                    {t('pages.dataProcessing.preview.stateCodes', 'State codes')}
                                  </dt>
                                  <dd className='flex flex-wrap gap-1'>
                                    {previewStateCodeCounts.map((item) => (
                                      <Badge key={item.stateCode} variant='secondary'>
                                        {`${item.stateCode}: ${item.count}`}
                                      </Badge>
                                    ))}
                                  </dd>
                                </div>
                              </dl>
                            </div>

                            <div className='rounded-lg border p-3'>
                              <div className='mb-2 text-base font-semibold'>
                                {t(
                                  'pages.dataProcessing.preview.summaryTitle',
                                  'Result set overview',
                                )}
                              </div>
                              <dl className='flex flex-col gap-4 text-sm [&_dd]:mt-1.5'>
                                <div>
                                  <dt>
                                    {t('pages.dataProcessing.preview.packageId', 'Result set ID')}
                                  </dt>
                                  <dd className='font-mono break-all'>
                                    {stringifyCommandData(previewSummary.packageId)}
                                  </dd>
                                </div>
                                <div>
                                  <dt>
                                    {t(
                                      'pages.dataProcessing.preview.packageVersion',
                                      'Result set version',
                                    )}
                                  </dt>
                                  <dd>{stringifyCommandData(previewSummary.packageVersion)}</dd>
                                </div>
                                <div>
                                  <dt>{t('pages.dataProcessing.preview.status', 'Status')}</dt>
                                  <dd>{stringifyCommandData(previewSummary.status)}</dd>
                                </div>
                                <div>
                                  <dt>
                                    {t(
                                      'pages.dataProcessing.preview.impactCategories',
                                      'Impact category count',
                                    )}
                                  </dt>
                                  <dd>
                                    {Array.isArray(previewSummary.availableImpactCategories)
                                      ? previewSummary.availableImpactCategories.length
                                      : '-'}
                                  </dd>
                                </div>
                              </dl>
                            </div>

                            <div className='rounded-lg border p-3'>
                              <div className='mb-2 text-base font-semibold'>
                                {t(
                                  'pages.dataProcessing.preview.artifactVerificationTitle',
                                  'Artifact verification',
                                )}
                              </div>
                              <dl className='flex flex-col gap-4 text-sm [&_dd]:mt-1.5'>
                                <div>
                                  <dt>{t('pages.dataProcessing.preview.storage', 'Storage')}</dt>
                                  <dd>{previewArtifactStorage || '-'}</dd>
                                </div>
                                <div>
                                  <dt>
                                    {t('pages.dataProcessing.preview.snapshotId', 'Snapshot ID')}
                                  </dt>
                                  <dd className='font-mono break-all'>
                                    {stringifyCommandData(
                                      firstString(
                                        previewSummary.snapshotId,
                                        isRecord(previewArtifactManifest.snapshotSource)
                                          ? previewArtifactManifest.snapshotSource.snapshotId
                                          : undefined,
                                        previewSnapshotBuilder.resolved_snapshot_id,
                                      ),
                                    )}
                                  </dd>
                                </div>
                                <div>
                                  <dt>
                                    {t(
                                      'pages.dataProcessing.preview.snapshotMatrix',
                                      'Snapshot matrix',
                                    )}
                                  </dt>
                                  <dd>
                                    {stringifyCommandData(
                                      summarizeSnapshotMatrix(previewSnapshotBuilder.stdout_tail),
                                    )}
                                  </dd>
                                </div>
                                <div>
                                  <dt>
                                    {t(
                                      'pages.dataProcessing.preview.snapshotCoverage',
                                      'Snapshot coverage',
                                    )}
                                  </dt>
                                  <dd>
                                    {stringifyCommandData(
                                      summarizeSnapshotCoverage(previewSnapshotBuilder.stdout_tail),
                                    )}
                                  </dd>
                                </div>
                                <div>
                                  <dt>
                                    {t(
                                      'pages.dataProcessing.preview.queryArtifact',
                                      'Query artifact',
                                    )}
                                  </dt>
                                  <dd className='font-mono break-all'>
                                    {`${stringifyCommandData(previewQueryArtifact.artifactFormat)} · ${formatArtifactByteSize(previewQueryArtifact.artifactByteSize)}`}
                                  </dd>
                                </div>
                                <div>
                                  <dt>
                                    {t(
                                      'pages.dataProcessing.preview.resultArtifact',
                                      'Result artifact',
                                    )}
                                  </dt>
                                  <dd className='font-mono break-all'>
                                    {`${stringifyCommandData(previewResultArtifact.artifactFormat)} · ${formatArtifactByteSize(previewResultArtifact.artifactByteSize)}`}
                                  </dd>
                                </div>
                              </dl>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    <Sheet
                      open={Boolean(resultProcess)}
                      onOpenChange={(open) => {
                        if (!open) setResultProcess(null);
                      }}
                    >
                      <SheetContent
                        side='right'
                        showCloseButton={false}
                        className='flex w-full max-w-full flex-col gap-0 p-0 sm:max-w-4xl'
                      >
                        <SheetHeader className='border-border flex shrink-0 flex-row items-center justify-between gap-3 border-b px-6 py-4 pr-4 text-left'>
                          <div className='min-w-0 flex-1'>
                            <SheetTitle>{resultTitle}</SheetTitle>
                            <SheetDescription className='sr-only'>{resultTitle}</SheetDescription>
                          </div>
                          <div className='flex shrink-0 items-center gap-2'>
                            <SheetClose asChild>
                              <Button
                                type='button'
                                variant='ghost'
                                size='icon-sm'
                                className='text-muted-foreground hover:text-foreground shrink-0'
                                aria-label={t('pages.button.close', 'Close')}
                              >
                                <X className='size-4' />
                              </Button>
                            </SheetClose>
                          </div>
                        </SheetHeader>
                        <div className='min-h-0 flex-1 overflow-y-auto px-6 py-4'>
                          {resultProcess && selectedPreviewPackageId && (
                            <CalculationBundlePanel
                              key={`${getDataProductTaskOwnerId()}:${selectedPreviewPackageId}:${resultProcess.id}:${resultProcess.version}`}
                              packageId={selectedPreviewPackageId}
                              view='results'
                              onOpenExports={() => {
                                setResultProcess(null);
                                handleTabChange('exports');
                              }}
                              initialProcessId={resultProcess.id}
                              initialProcessVersion={resultProcess.version}
                              processName={resultProcess.name}
                            />
                          )}
                        </div>
                      </SheetContent>
                    </Sheet>
                  </div>
                )}
              </div>,
            )}
          </TabsContent>

          <TabsContent value='exports'>
            {wrapContext(
              selectedPackageId ? (
                <CalculationBundlePanel
                  key={selectedPackageId}
                  packageId={selectedPackageId}
                  view='exports'
                  onReviewCalculation={() => handleTabChange('builds')}
                />
              ) : (
                <EmptyState>
                  {t(
                    'pages.dataProcessing.workspace.selectVersion',
                    'Open a completed calculation in Results before exporting.',
                  )}
                </EmptyState>
              ),
            )}
          </TabsContent>

          <TabsContent value='publication'>
            {wrapContext(
              <div className='flex flex-col gap-5'>
                <LcaReleaseReadPanel
                  processId={deepLink.processId}
                  processVersion={deepLink.processVersion}
                />

                <Card>
                  <CardHeader>
                    <CardTitle className='text-base'>
                      {t(
                        'pages.dataProcessing.publications.legacyTitle',
                        'Legacy LCIA publication',
                      )}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className='flex flex-col gap-4'>
                    <div className='grid gap-4 md:grid-cols-3'>
                      <div className='flex flex-col gap-1.5'>
                        <Label>
                          {t('pages.dataProcessing.form.publishPackageId', 'Publish result set')}
                        </Label>
                        <Select
                          value={publishPackageId}
                          disabled={packageOptions.length === 0}
                          onValueChange={setPublishPackageId}
                        >
                          <SelectTrigger
                            aria-label={t(
                              'pages.dataProcessing.form.publishPackageId',
                              'Publish result set',
                            )}
                          >
                            <SelectValue
                              placeholder={t(
                                'pages.dataProcessing.form.packageSelect.placeholder',
                                'Select a preview-ready result set',
                              )}
                            />
                          </SelectTrigger>
                          <SelectContent>
                            {packageOptions.map((opt) => (
                              <SelectItem key={opt.value} value={opt.value}>
                                {opt.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className='flex flex-col gap-1.5'>
                        <Label>
                          {t(
                            'pages.dataProcessing.form.publishDefaultImpactCategory',
                            'Publish default impact category',
                          )}
                        </Label>
                        <Select
                          value={publishImpactCategory}
                          onValueChange={setPublishImpactCategory}
                        >
                          <SelectTrigger
                            aria-label={t(
                              'pages.dataProcessing.form.publishDefaultImpactCategory',
                              'Publish default impact category',
                            )}
                          >
                            <SelectValue
                              placeholder={t(
                                'pages.dataProcessing.form.defaultImpactCategory.placeholder',
                                'Select an impact category',
                              )}
                            />
                          </SelectTrigger>
                          <SelectContent>
                            {impactCategoryOptions.map((opt) => (
                              <SelectItem key={opt.value} value={opt.value}>
                                {opt.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className='flex flex-col gap-1.5'>
                        <Label htmlFor='dp-publish-reason'>
                          {t('pages.dataProcessing.form.publishReason', 'Publish reason')}
                        </Label>
                        <Input
                          id='dp-publish-reason'
                          aria-label={t(
                            'pages.dataProcessing.form.publishReason',
                            'Publish reason',
                          )}
                          value={publishReason}
                          onChange={(e) => setPublishReason(e.target.value)}
                        />
                      </div>
                    </div>

                    {publishError && <p className='text-destructive text-xs'>{publishError}</p>}

                    <div>
                      <Button
                        disabled={
                          submittingAction === 'publishPackage' ||
                          Boolean(deepLink.resultSetId && !selectedResultSet)
                        }
                        onClick={() => void handlePublishPackage()}
                      >
                        {t('pages.dataProcessing.action.publishPackage', 'Publish result set')}
                      </Button>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className='flex flex-row items-center justify-between gap-2'>
                    <CardTitle className='text-base'>
                      {t('pages.dataProcessing.publications.title', 'Publication management')}
                    </CardTitle>
                    <Button
                      size='sm'
                      variant='outline'
                      disabled={publicationsLoading}
                      onClick={() => void loadPublications()}
                    >
                      <RefreshCw className='size-3.5' />
                      {t('pages.dataProcessing.publications.refresh', 'Refresh publications')}
                    </Button>
                  </CardHeader>
                  <CardContent className='flex flex-col gap-3'>
                    {publicationsError && (
                      <Alert variant='destructive'>
                        <AlertTitle>{publicationsError}</AlertTitle>
                      </Alert>
                    )}
                    {visiblePublications.length === 0 ? (
                      <div
                        className='text-muted-foreground py-6 text-center text-sm'
                        data-testid='data-product-publications-empty'
                      >
                        {t('pages.dataProcessing.publications.empty', 'No publications yet')}
                      </div>
                    ) : (
                      <div className='rounded-lg border'>
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>
                                {t('pages.dataProcessing.jobs.resultSet', 'Result set')}
                              </TableHead>
                              <TableHead>
                                {t('pages.dataProcessing.command.status', 'Status')}
                              </TableHead>
                              <TableHead>
                                {t(
                                  'pages.dataProcessing.form.publishDefaultImpactCategory',
                                  'Publish default impact category',
                                )}
                              </TableHead>
                              <TableHead>
                                {t('pages.dataProcessing.publications.publishedAt', 'Published at')}
                              </TableHead>
                              <TableHead>
                                {t('pages.dataProcessing.jobs.packageInputs', 'Inputs')}
                              </TableHead>
                              <TableHead>
                                {t('pages.dataProcessing.jobs.action', 'Action')}
                              </TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {visiblePublications.map((publication, index) => {
                              const publicationId = firstString(
                                publication.publicationId,
                                (publication as { id?: unknown }).id,
                              );
                              const resultSetLabel =
                                firstString(
                                  publication.packageName,
                                  publication.packageVersion,
                                  publication.packageId,
                                ) ?? '-';
                              const inputCount =
                                publication.includedInputCount !== undefined ||
                                publication.eligibleInputCount !== undefined
                                  ? `${stringifyCommandData(publication.includedInputCount)}/${stringifyCommandData(publication.eligibleInputCount)}`
                                  : '-';
                              const impactLabel =
                                impactCategoryLabelById.get(
                                  publication.displayDefaultImpactCategory ?? '',
                                ) ??
                                publication.displayDefaultImpactCategory ??
                                '-';
                              const canUnpublish =
                                publication.status !== 'unpublished' && Boolean(publicationId);
                              const unpublishLabel = t(
                                'pages.dataProcessing.action.unpublishPublication',
                                'Unpublish publication',
                              );
                              return (
                                <TableRow
                                  key={
                                    publicationId ??
                                    `${publication.packageId ?? 'publication'}-${index}`
                                  }
                                  data-testid={
                                    publicationId
                                      ? `data-product-publication-${publicationId}`
                                      : `data-product-publication-${index}`
                                  }
                                >
                                  <TableCell>
                                    <div className='flex flex-col'>
                                      <strong className='text-sm'>{resultSetLabel}</strong>
                                      {publication.packageVersion &&
                                        publication.packageVersion !== resultSetLabel && (
                                          <span className='text-muted-foreground text-xs'>
                                            {publication.packageVersion}
                                          </span>
                                        )}
                                    </div>
                                  </TableCell>
                                  <TableCell>
                                    <div className='flex items-center gap-1.5'>
                                      {renderStatusBadgeIcon(publication.status)}
                                      {publication.isCurrent && (
                                        <Badge variant='secondary'>
                                          {t(
                                            'pages.dataProcessing.publications.current',
                                            'Current',
                                          )}
                                        </Badge>
                                      )}
                                    </div>
                                  </TableCell>
                                  <TableCell>{impactLabel}</TableCell>
                                  <TableCell className='text-xs tabular-nums'>
                                    {formatTimestamp(publication.publishedAt)}
                                  </TableCell>
                                  <TableCell className='tabular-nums'>{inputCount}</TableCell>
                                  <TableCell>
                                    {canUnpublish && publicationId && (
                                      <Button
                                        variant='ghost'
                                        size='icon-sm'
                                        aria-label={unpublishLabel}
                                        title={unpublishLabel}
                                        disabled={submittingAction === 'unpublishPublication'}
                                        onClick={() =>
                                          void handleUnpublishPublication(publicationId)
                                        }
                                      >
                                        <Ban className='text-destructive size-4' />
                                      </Button>
                                    )}
                                  </TableCell>
                                </TableRow>
                              );
                            })}
                          </TableBody>
                        </Table>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>,
            )}
          </TabsContent>
        </Tabs>
      )}

      <Dialog
        open={createDialogOpen}
        onOpenChange={(open) => {
          if (submittingAction !== 'createResultSet') setCreateDialogOpen(open);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t('pages.dataProcessing.resultSets.create', 'Create result set')}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={(e) => void handleCreateResultSet(e)} className='flex flex-col gap-4'>
            <div className='flex flex-col gap-1.5'>
              <Label htmlFor='dp-new-rs-name'>
                {t('pages.dataProcessing.resultSets.newName', 'New result set name')}
              </Label>
              <Input
                id='dp-new-rs-name'
                aria-label={t('pages.dataProcessing.resultSets.newName', 'New result set name')}
                maxLength={200}
                value={newResultSetName}
                onChange={(e) => setNewResultSetName(e.target.value)}
              />
              {newResultSetNameError && (
                <p className='text-destructive text-xs'>{newResultSetNameError}</p>
              )}
            </div>
            {createDialogOpen && renderCommandStatus()}
            <DialogFooter>
              <Button
                type='button'
                variant='outline'
                disabled={submittingAction === 'createResultSet'}
                onClick={() => setCreateDialogOpen(false)}
              >
                {t('pages.button.cancel', 'Cancel')}
              </Button>
              <Button type='submit' disabled={submittingAction === 'createResultSet'}>
                {t('pages.dataProcessing.resultSets.create', 'Create result set')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
