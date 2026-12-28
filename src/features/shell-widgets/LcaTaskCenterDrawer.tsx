import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  Info,
  RefreshCw,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useIntl } from 'react-intl';
import { Link } from 'react-router';
import { toast } from 'sonner';

import { Alert, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ActionTooltip } from '@/components/ui/tooltip';
import { effectiveClosureTaskStatus } from '@/features/data-processing/dataProcessingHelpers';
import {
  closureDisplayStatus,
  closureCertificateStatus,
  formatDataProductPhaseLabel,
} from '@/pages/DataProcessing/resultPresentation';
import { ClosureTaskDetail } from '@/features/data-processing/ClosureTaskDetail';
import { TidasImportReportButton } from '@/features/display/DataTransferPage';
import {
  getTaskCenterIdentityGeneration,
  subscribeTaskCenterIdentity,
} from '@/services/auth/taskCenters';
import {
  listDataProductTasks,
  refreshDataProductTasks,
  subscribeDataProductTasks,
} from '@/services/dataProducts/taskCenter';
import {
  clearFinishedLcaTasks,
  listLcaTasks,
  refreshLcaTasksFromWorkerJobs,
  subscribeLcaTaskCenterOpenRequests,
  subscribeLcaTasks,
  type LcaBackgroundTask,
} from '@/services/lca/taskCenter';
import { taskProgressPercent as taskSummaryProgressPercent } from '@/services/taskCenter/types';
import {
  classifyTidasPackageExportError,
  TIDAS_PACKAGE_EXPORT_TOO_LARGE_ERROR,
} from '@/services/tidasPackage/exportErrors';
import {
  clearFinishedTidasPackageTasks,
  downloadTidasPackageExportTask,
  listTidasPackageTasks,
  refreshTidasPackageTasksFromWorkerJobs,
  subscribeTidasPackageTasks,
  type TidasPackageBackgroundTask,
} from '@/services/tidasPackage/taskCenter';
import { formatLocaleDateTime } from '@/utils/localeFormatting';

type TaskKindFilter = 'all' | 'lca' | 'tidas_export' | 'tidas_import' | 'data_product';

type TaskCenterItem =
  { kind: 'lca'; task: LcaBackgroundTask } | { kind: 'package'; task: TidasPackageBackgroundTask };

export function formatTaskDuration(durationMs: number): string {
  if (durationMs < 1000) return `${durationMs} ms`;
  if (durationMs < 60_000) return `${(durationMs / 1000).toFixed(durationMs < 10_000 ? 2 : 1)} s`;
  const totalSec = Math.round(durationMs / 1000);
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m ${seconds}s`;
}

function getTaskElapsedMs(item: TaskCenterItem): number {
  const created = Date.parse(
    (item.kind === 'package' && item.task.startedAt) || item.task.createdAt,
  );
  if (!Number.isFinite(created)) return 0;
  const end =
    item.task.state === 'running'
      ? Date.now()
      : Date.parse((item.kind === 'package' && item.task.finishedAt) || item.task.updatedAt);
  if (!Number.isFinite(end)) return 0;
  return Math.max(0, end - created);
}

function itemProgressPercent(item: TaskCenterItem): number {
  if (item.task.state === 'completed') return 100;
  if (item.task.state === 'failed') return 0;
  if (item.kind === 'lca') {
    if (item.task.phase === 'solving') return 65;
    if (item.task.phase === 'building_snapshot') return 38;
    return 12;
  }
  if (item.task.phase === 'finalize_zip' || item.task.phase === 'import_package') return 82;
  if (item.task.phase === 'collect_refs') return 48;
  if (item.task.phase === 'queued') return 20;
  return 12;
}

export function LcaTaskCenterDrawer() {
  const intl = useIntl();
  const t = (id: string, defaultMessage: string) => intl.formatMessage({ id, defaultMessage });
  const [open, setOpen] = useState(false);
  const [activeFilter, setActiveFilter] = useState<TaskKindFilter>('all');
  const [refreshing, setRefreshing] = useState(false);
  const [downloadingTaskId, setDownloadingTaskId] = useState<string | null>(null);
  const [expandedKeys, setExpandedKeys] = useState<string[]>([]);
  const [diagnosticsKey, setDiagnosticsKey] = useState<string | null>(null);

  const lcaTasks = useSyncExternalStore(subscribeLcaTasks, listLcaTasks, listLcaTasks);
  const packageTasks = useSyncExternalStore(
    subscribeTidasPackageTasks,
    listTidasPackageTasks,
    listTidasPackageTasks,
  );
  const allDataProductTasks = useSyncExternalStore(
    subscribeDataProductTasks,
    listDataProductTasks,
    listDataProductTasks,
  );
  const dataProductTasks = useMemo(
    () => allDataProductTasks.filter((task) => task.category === 'data_product'),
    [allDataProductTasks],
  );
  const identityGeneration = useSyncExternalStore(
    subscribeTaskCenterIdentity,
    getTaskCenterIdentityGeneration,
    getTaskCenterIdentityGeneration,
  );

  const pendingRefresh = useRef<{ generation: number; promise: Promise<void> } | null>(null);
  const refreshAllTasks = useCallback(() => {
    const generation = getTaskCenterIdentityGeneration();
    if (pendingRefresh.current?.generation === generation) return pendingRefresh.current.promise;
    const promise = Promise.allSettled([
      refreshLcaTasksFromWorkerJobs(),
      refreshTidasPackageTasksFromWorkerJobs(),
      refreshDataProductTasks(),
    ]).then((results) => {
      const failed = results.find((result) => result.status === 'rejected');
      if (failed?.status === 'rejected') throw failed.reason;
    });
    pendingRefresh.current = { generation, promise };
    void promise
      .finally(() => {
        if (pendingRefresh.current?.promise === promise) pendingRefresh.current = null;
      })
      .catch(() => undefined);
    return promise;
  }, []);

  const refreshAllTasksQuietly = useCallback(
    () => refreshAllTasks().catch(() => undefined),
    [refreshAllTasks],
  );

  useEffect(
    () =>
      subscribeLcaTaskCenterOpenRequests(() => {
        setOpen(true);
        void refreshAllTasksQuietly();
      }),
    [refreshAllTasksQuietly],
  );

  const items = useMemo<TaskCenterItem[]>(
    () =>
      [
        ...lcaTasks.map((task) => ({ kind: 'lca' as const, task })),
        ...packageTasks.map((task) => ({ kind: 'package' as const, task })),
      ].sort(
        (left, right) =>
          Date.parse(right.task.createdAt) - Date.parse(left.task.createdAt) ||
          left.task.id.localeCompare(right.task.id),
      ),
    [lcaTasks, packageTasks],
  );

  const runningCount = useMemo(
    () =>
      items.filter((item) => item.task.state === 'running').length +
      dataProductTasks.filter((task) => task.runState === 'active').length,
    [dataProductTasks, items],
  );
  const hasActiveTasks = runningCount > 0;

  useEffect(() => {
    let stopped = false;
    let timer: number | undefined;
    let inFlight = false;
    const clearTimer = () => {
      window.clearTimeout(timer);
      timer = undefined;
    };
    const nextDelay = () => {
      const hidden = document.visibilityState === 'hidden';
      if (hidden && !hasActiveTasks) return null;
      return !hidden && (hasActiveTasks || open) ? 5000 : 30000;
    };
    const poll = () => {
      clearTimer();
      if (!stopped && !inFlight && !(document.visibilityState === 'hidden' && !hasActiveTasks)) {
        inFlight = true;
        void refreshAllTasksQuietly().finally(() => {
          inFlight = false;
          if (!stopped) {
            const delay = nextDelay();
            if (delay !== null) timer = window.setTimeout(poll, delay);
          }
        });
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') poll();
      else {
        clearTimer();
        const delay = nextDelay();
        if (delay !== null) timer = window.setTimeout(poll, delay);
      }
    };
    poll();
    window.addEventListener('focus', poll);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stopped = true;
      clearTimer();
      window.removeEventListener('focus', poll);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [hasActiveTasks, identityGeneration, open, refreshAllTasks]);

  const filteredItems = useMemo(
    () =>
      activeFilter === 'all'
        ? items
        : items.filter((item) => {
            if (item.kind === 'lca') return activeFilter === 'lca';
            return (
              (item.task.kind === 'tidas_package_import' ? 'tidas_import' : 'tidas_export') ===
              activeFilter
            );
          }),
    [activeFilter, items],
  );
  const visibleDataProductTasks = useMemo(
    () => (activeFilter === 'all' || activeFilter === 'data_product' ? dataProductTasks : []),
    [activeFilter, dataProductTasks],
  );

  const toggleExpanded = (key: string) => {
    setExpandedKeys((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshAllTasks();
    } catch (error: any) {
      toast.error(
        error?.message ||
          intl.formatMessage({
            id: 'pages.process.lca.taskCenter.refresh.error',
            defaultMessage: 'Failed to refresh tasks',
          }),
      );
    } finally {
      setRefreshing(false);
    }
  };

  const handleDownloadExport = async (task: TidasPackageBackgroundTask) => {
    setDownloadingTaskId(task.id);
    try {
      const result = await downloadTidasPackageExportTask(task.id);
      toast.success(
        intl.formatMessage(
          {
            id: 'component.tidasPackage.taskCenter.download.success',
            defaultMessage: 'Downloaded {filename}',
          },
          { filename: result.filename },
        ),
      );
    } catch (error: any) {
      toast.error(
        error?.message ||
          intl.formatMessage({
            id: 'component.tidasPackage.taskCenter.download.error',
            defaultMessage: 'Failed to download TIDAS package',
          }),
      );
    } finally {
      setDownloadingTaskId(null);
    }
  };

  const renderStatusBadge = (
    state: 'running' | 'completed' | 'failed',
    importOutcome?: TidasPackageBackgroundTask['importOutcome'],
  ) => {
    const effective =
      state === 'completed' && (importOutcome === 'none' || importOutcome === 'interrupted')
        ? 'failed'
        : state;
    if (effective === 'completed' && importOutcome === 'partial') {
      return (
        <Badge variant='secondary'>
          {intl.formatMessage({
            id: 'component.tidasPackage.import.result.partial',
            defaultMessage: 'Partially imported',
          })}
        </Badge>
      );
    }
    if (effective === 'completed') {
      return (
        <Badge variant='default' className='gap-1'>
          <CheckCircle2 className='size-3' />
          {intl.formatMessage({
            id: 'pages.process.lca.taskCenter.status.completed',
            defaultMessage: 'Completed',
          })}
        </Badge>
      );
    }
    if (effective === 'failed') {
      return (
        <Badge variant='destructive' className='gap-1'>
          <XCircle className='size-3' />
          {intl.formatMessage({
            id: 'pages.process.lca.taskCenter.status.failed',
            defaultMessage: 'Failed',
          })}
        </Badge>
      );
    }
    return (
      <Badge variant='secondary' className='gap-1'>
        <Clock className='size-3' />
        {intl.formatMessage({
          id: 'pages.process.lca.taskCenter.status.running',
          defaultMessage: 'Running',
        })}
      </Badge>
    );
  };

  const itemTitle = (item: TaskCenterItem) => {
    if (item.kind === 'lca') {
      return intl.formatMessage({
        id: 'pages.process.lca.taskCenter.title.lca',
        defaultMessage: 'LCA calculation',
      });
    }
    if (item.task.kind === 'tidas_package_export') {
      return item.task.filename
        ? intl.formatMessage(
            {
              id: 'component.tidasPackage.taskCenter.title.exportWithFile',
              defaultMessage: 'Export package: {filename}',
            },
            { filename: item.task.filename },
          )
        : intl.formatMessage({
            id: 'component.tidasPackage.taskCenter.title.export',
            defaultMessage: 'Export TIDAS package',
          });
    }
    return item.task.filename
      ? intl.formatMessage(
          {
            id: 'component.tidasPackage.taskCenter.title.importWithFile',
            defaultMessage: 'Import package: {filename}',
          },
          { filename: item.task.filename },
        )
      : intl.formatMessage({
          id: 'component.tidasPackage.taskCenter.title.import',
          defaultMessage: 'Import TIDAS package',
        });
  };

  const packageErrorText = (task: TidasPackageBackgroundTask) => {
    if (
      task.kind === 'tidas_package_export' &&
      classifyTidasPackageExportError(task.error) === TIDAS_PACKAGE_EXPORT_TOO_LARGE_ERROR
    ) {
      return intl.formatMessage({
        id: 'component.tidasPackage.export.error.tooLarge',
        defaultMessage:
          'Export package is too large for the current storage upload limit. Try exporting a smaller scope, or ask an administrator to enable large-file upload support.',
      });
    }
    return task.error;
  };

  const formatPhaseLabel = (phase?: string) => {
    switch (phase || 'queued') {
      case 'submitting':
        return intl.formatMessage({
          id: 'pages.process.lca.taskCenter.phase.submitting',
          defaultMessage: 'Submitting',
        });
      case 'building_snapshot':
        return intl.formatMessage({
          id: 'pages.process.lca.taskCenter.phase.buildingSnapshot',
          defaultMessage: 'Building snapshot',
        });
      case 'solving':
        return intl.formatMessage({
          id: 'pages.process.lca.taskCenter.phase.solving',
          defaultMessage: 'Solving',
        });
      case 'queued':
        return intl.formatMessage({
          id: 'component.tidasPackage.taskCenter.phase.queued',
          defaultMessage: 'Queued',
        });
      case 'collect_refs':
        return intl.formatMessage({
          id: 'component.tidasPackage.taskCenter.phase.collectRefs',
          defaultMessage: 'Collecting related data',
        });
      case 'import_package':
        return intl.formatMessage({
          id: 'component.tidasPackage.taskCenter.phase.importPackage',
          defaultMessage: 'Importing data',
        });
      case 'finalize_zip':
        return intl.formatMessage({
          id: 'component.tidasPackage.taskCenter.phase.finalizeZip',
          defaultMessage: 'Building ZIP',
        });
      case 'completed':
        return intl.formatMessage({
          id: 'pages.process.lca.taskCenter.phase.completed',
          defaultMessage: 'Completed',
        });
      case 'failed':
        return intl.formatMessage({
          id: 'pages.process.lca.taskCenter.phase.failed',
          defaultMessage: 'Failed',
        });
      default:
        return formatDataProductPhaseLabel(phase, t);
    }
  };

  const formatModeLabel = (mode: LcaBackgroundTask['mode']) =>
    mode === 'all_unit'
      ? intl.formatMessage({
          id: 'pages.process.lca.mode.allUnit',
          defaultMessage: 'All Processes (Reference Flow = 1)',
        })
      : intl.formatMessage({
          id: 'pages.process.lca.mode.single',
          defaultMessage: 'Single-Process Calculation',
        });

  const formatScopeLabel = (scope: string) => {
    switch (scope) {
      case 'full_library':
      case 'all_data':
        return intl.formatMessage({
          id: 'pages.process.lca.page.dataScope.option.allData',
          defaultMessage: 'All data',
        });
      case 'data_product':
        return intl.formatMessage({
          id: 'pages.dataProcessing.taskCenter.kind',
          defaultMessage: 'Data Product',
        });
      case 'current_user':
        return intl.formatMessage({
          id: 'component.tidasPackage.scope.currentUser',
          defaultMessage: 'Current user data',
        });
      case 'open_data':
        return intl.formatMessage({
          id: 'component.tidasPackage.scope.openData',
          defaultMessage: 'Open data',
        });
      case 'current_user_and_open_data':
        return intl.formatMessage({
          id: 'component.tidasPackage.scope.currentUserAndOpenData',
          defaultMessage: 'Current user data + open data',
        });
      case 'selected_roots':
        return intl.formatMessage({
          id: 'component.tidasPackage.taskCenter.detail.rootRef',
          defaultMessage: 'Root data',
        });
      default:
        return scope;
    }
  };

  const taskCenterTitle = intl.formatMessage({
    id: 'pages.process.lca.taskCenter.title',
    defaultMessage: 'Task Center',
  });

  return (
    <>
      <ActionTooltip label={taskCenterTitle}>
        <Button
          variant='ghost'
          size='icon-sm'
          className='relative'
          aria-label={taskCenterTitle}
          onClick={() => {
            setOpen(true);
            void refreshAllTasksQuietly();
          }}
        >
          <Clock className='size-4' />
          {runningCount > 0 && (
            <span
              data-testid='task-center-running-badge'
              className='bg-destructive text-destructive-foreground absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[0.625rem] font-semibold'
            >
              {runningCount}
            </span>
          )}
        </Button>
      </ActionTooltip>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side='right'
          showCloseButton={false}
          className='flex w-full max-w-full flex-col gap-0 p-0 sm:max-w-2xl'
        >
          <SheetHeader className='border-border flex shrink-0 flex-row items-center justify-between gap-3 border-b px-6 py-4 pr-4 text-left'>
            <div className='min-w-0 flex-1'>
              <SheetTitle>{taskCenterTitle}</SheetTitle>
              <SheetDescription className='sr-only'>{taskCenterTitle}</SheetDescription>
            </div>
            <div className='flex shrink-0 items-center gap-2'>
              <Button
                size='sm'
                variant='outline'
                disabled={refreshing}
                onClick={() => void handleRefresh()}
              >
                <RefreshCw className='size-3.5' />
                <span className='max-sm:sr-only'>
                  {intl.formatMessage({
                    id: 'pages.process.lca.taskCenter.refresh',
                    defaultMessage: 'Refresh',
                  })}
                </span>
              </Button>
              <Button
                size='sm'
                variant='outline'
                onClick={() => {
                  clearFinishedLcaTasks();
                  clearFinishedTidasPackageTasks();
                }}
              >
                <Trash2 className='size-3.5' />
                <span className='max-sm:sr-only'>
                  {intl.formatMessage({
                    id: 'pages.process.lca.taskCenter.clearFinished',
                    defaultMessage: 'Clear finished',
                  })}
                </span>
              </Button>
              <div className='h-5 w-px bg-border' />
              <SheetClose asChild>
                <Button
                  type='button'
                  variant='ghost'
                  size='icon-sm'
                  className='text-muted-foreground hover:text-foreground shrink-0'
                  aria-label={intl.formatMessage({
                    id: 'pages.button.close',
                    defaultMessage: 'Close',
                  })}
                >
                  <X className='size-4' />
                </Button>
              </SheetClose>
            </div>
          </SheetHeader>

          <div className='flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-6 py-4'>
            <Tabs
              value={activeFilter}
              onValueChange={(value) => setActiveFilter(value as TaskKindFilter)}
            >
              <TabsList className='h-auto flex-wrap gap-1'>
                <TabsTrigger value='all'>
                  {intl.formatMessage({
                    id: 'pages.process.lca.taskCenter.filter.all',
                    defaultMessage: 'All',
                  })}
                </TabsTrigger>
                <TabsTrigger value='lca'>
                  {intl.formatMessage({
                    id: 'pages.process.lca.taskCenter.type.lca',
                    defaultMessage: 'LCA Calculation',
                  })}
                </TabsTrigger>
                <TabsTrigger value='tidas_export'>
                  {intl.formatMessage({
                    id: 'component.tidasPackage.taskCenter.kind.packageExport',
                    defaultMessage: 'TIDAS Export',
                  })}
                </TabsTrigger>
                <TabsTrigger value='tidas_import'>
                  {intl.formatMessage({
                    id: 'component.tidasPackage.taskCenter.kind.packageImport',
                    defaultMessage: 'TIDAS Import',
                  })}
                </TabsTrigger>
                <TabsTrigger value='data_product'>
                  {intl.formatMessage({
                    id: 'pages.dataProcessing.taskCenter.kind',
                    defaultMessage: 'Data Product',
                  })}
                </TabsTrigger>
              </TabsList>
            </Tabs>

            <div className='divide-y rounded-lg border'>
              {filteredItems.length === 0 && visibleDataProductTasks.length === 0 ? (
                <div className='text-muted-foreground py-12 text-center text-sm'>
                  {intl.formatMessage({
                    id: 'pages.process.lca.taskCenter.empty',
                    defaultMessage: 'No tasks',
                  })}
                </div>
              ) : (
                <>
                  {visibleDataProductTasks.map((task) => {
                    const itemKey = `data-product:${task.id}`;
                    const isClosureCheck = task.jobKind === 'lcia.scope_closure_check';
                    const closureCheckId =
                      task.deepLink?.routeKey === 'data_product.closure_check'
                        ? task.deepLink.params.closureCheckId
                        : task.closureCheckId;
                    const resultSetId = task.deepLink?.params.resultSetId ?? task.resultSetId;
                    const expanded = expandedKeys.includes(itemKey);
                    const taskHref = `/data-processing?${new URLSearchParams({
                      tab: 'builds',
                      ...(resultSetId ? { resultSetId } : {}),
                      ...(task.deepLink?.routeKey === 'data_product.closure_check' &&
                      task.deepLink.params.closureCheckId
                        ? { closureCheckId: task.deepLink.params.closureCheckId }
                        : {}),
                      ...(task.deepLink?.routeKey === 'data_product.package' &&
                      task.deepLink.params.packageId
                        ? { packageId: task.deepLink.params.packageId, tab: 'preview' }
                        : {}),
                    }).toString()}`;
                    const pct = taskSummaryProgressPercent(task);
                    const effectiveStatus = isClosureCheck
                      ? effectiveClosureTaskStatus(task)
                      : task.workerStatus;
                    const success = effectiveStatus === 'passed' || effectiveStatus === 'completed';
                    const failure = effectiveStatus === 'failed' || effectiveStatus === 'cancelled';
                    const blocked = effectiveStatus === 'blocked';
                    const shortId = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(task.id)
                      ? `${task.id.slice(0, 8)}…`
                      : task.id;
                    return (
                      <div key={itemKey} className='flex flex-col gap-3 p-4 text-sm'>
                        <div className='flex items-start justify-between gap-3'>
                          <div className='min-w-0 flex-1 flex flex-wrap items-center gap-1.5'>
                            <strong className='min-w-0 font-medium break-words'>
                              {task.title}
                            </strong>
                            <Badge
                              variant={
                                success
                                  ? 'default'
                                  : failure
                                    ? 'destructive'
                                    : blocked
                                      ? 'outline'
                                      : 'secondary'
                              }
                              className={
                                blocked
                                  ? 'border-warning/50 bg-warning-subtle text-warning'
                                  : undefined
                              }
                            >
                              {success ? (
                                <CheckCircle2 className='size-3' />
                              ) : failure ? (
                                <XCircle className='size-3' />
                              ) : blocked ? (
                                <AlertTriangle className='size-3' />
                              ) : (
                                <Clock className='size-3' />
                              )}
                              {closureDisplayStatus(effectiveStatus, t)}
                            </Badge>
                            {task.domainValidity !== 'none' && (
                              <Badge variant='outline' className='max-w-full whitespace-normal'>
                                {t('pages.dataProcessing.closure.certificate', 'Certificate')}:{' '}
                                {closureCertificateStatus(task.domainValidity, effectiveStatus, t)}
                              </Badge>
                            )}
                          </div>
                          <div className='flex shrink-0 items-center gap-1.5'>
                            {isClosureCheck && (
                              <Button
                                size='icon-sm'
                                variant='ghost'
                                aria-label={intl.formatMessage({
                                  id: 'pages.process.lca.taskCenter.view',
                                  defaultMessage: 'View',
                                })}
                                aria-expanded={expanded}
                                onClick={() => toggleExpanded(itemKey)}
                              >
                                <Eye className='size-4' />
                              </Button>
                            )}
                            <Button
                              size='sm'
                              variant='outline'
                              asChild
                              onClick={() => setOpen(false)}
                            >
                              <Link to={taskHref}>
                                {isClosureCheck
                                  ? intl.formatMessage({
                                      id: 'pages.process.lca.taskCenter.continueProcessing',
                                      defaultMessage: 'Continue',
                                    })
                                  : intl.formatMessage({
                                      id: 'pages.process.lca.taskCenter.openWorkbench',
                                      defaultMessage: 'Open',
                                    })}
                              </Link>
                            </Button>
                          </div>
                        </div>
                        <div className='flex min-w-0 flex-col gap-2'>
                          <span className='text-xs break-words'>
                            {formatPhaseLabel(task.phase)}
                          </span>
                          <div className='flex items-center gap-2'>
                            <Progress value={pct} className='min-w-0 flex-1' />
                            <span className='whitespace-nowrap text-xs tabular-nums'>{pct}%</span>
                          </div>
                          <div className='text-muted-foreground flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs'>
                            <span className='min-w-0 break-words' title={task.id}>
                              {task.progressLabel ??
                                `${t('pages.dataProcessing.closure.workerJobId', 'Worker job ID')}: ${shortId}`}
                            </span>
                            <time className='whitespace-nowrap tabular-nums'>
                              {formatLocaleDateTime(task.updatedAt, intl.locale)}
                            </time>
                          </div>
                          {failure && task.errorSummary && (
                            <p className='text-destructive text-xs break-words'>
                              {task.errorSummary}
                            </p>
                          )}
                        </div>
                        {expanded && isClosureCheck && (
                          <div className='bg-muted/30 rounded-lg border p-3'>
                            {closureCheckId ? (
                              <ClosureTaskDetail
                                canDownloadReport={task.capabilities.canDownloadReport}
                                closureCheckId={closureCheckId}
                                closureTask={task}
                                errorSummary={task.errorSummary}
                                refreshSignal={`${task.workerStatus}:${task.updatedAt}`}
                              />
                            ) : (
                              <Alert variant='destructive'>
                                <AlertTitle>
                                  {intl.formatMessage({
                                    id: 'pages.dataProcessing.closure.detailUnavailable',
                                    defaultMessage: 'Task details are currently unavailable.',
                                  })}
                                </AlertTitle>
                              </Alert>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {filteredItems.map((item) => {
                    const key = `${item.kind}:${item.task.id}`;
                    const pct = itemProgressPercent(item);
                    const expanded = expandedKeys.includes(key);
                    const showDiagnostics = diagnosticsKey === key;
                    return (
                      <div key={key} className='flex flex-col gap-3 p-4 text-sm'>
                        <div className='flex items-start justify-between gap-3'>
                          <div className='min-w-0 flex-1 flex flex-wrap items-center gap-1.5'>
                            <strong className='min-w-0 font-medium break-words'>
                              {itemTitle(item)}
                            </strong>
                            {renderStatusBadge(
                              item.task.state,
                              item.kind === 'package' ? item.task.importOutcome : undefined,
                            )}
                            <Button
                              size='icon-sm'
                              variant='ghost'
                              aria-label={intl.formatMessage({
                                id: 'pages.process.lca.taskCenter.diagnostics',
                                defaultMessage: 'Diagnostics',
                              })}
                              aria-expanded={showDiagnostics}
                              onClick={() => setDiagnosticsKey(showDiagnostics ? null : key)}
                            >
                              <Info className='text-muted-foreground size-3.5' />
                            </Button>
                          </div>
                          <div className='flex shrink-0 items-center gap-1.5'>
                            <Button
                              size='icon-sm'
                              variant='ghost'
                              aria-label={intl.formatMessage({
                                id: 'pages.process.lca.taskCenter.view',
                                defaultMessage: 'View',
                              })}
                              aria-expanded={expanded}
                              onClick={() => toggleExpanded(key)}
                            >
                              <Eye className='size-4' />
                            </Button>
                            {item.kind === 'package' &&
                              item.task.kind === 'tidas_package_import' &&
                              item.task.jobId && (
                                <TidasImportReportButton
                                  jobId={item.task.jobId}
                                  reportAvailable={item.task.importReportAvailable}
                                />
                              )}
                            {item.kind === 'package' &&
                              item.task.kind === 'tidas_package_export' &&
                              item.task.state === 'completed' && (
                                <Button
                                  size='icon-sm'
                                  variant='ghost'
                                  disabled={downloadingTaskId === item.task.id}
                                  aria-label={intl.formatMessage({
                                    id: 'component.tidasPackage.taskCenter.download',
                                    defaultMessage: 'Download',
                                  })}
                                  onClick={() => void handleDownloadExport(item.task)}
                                >
                                  <Download className='size-4' />
                                </Button>
                              )}
                          </div>
                        </div>

                        <div className='flex min-w-0 flex-col gap-2'>
                          <span className='text-xs break-words'>
                            {formatPhaseLabel(item.task.phase)}
                          </span>
                          <div className='flex items-center gap-2'>
                            <Progress value={pct} className='min-w-0 flex-1' />
                            <span className='whitespace-nowrap text-xs tabular-nums'>{pct}%</span>
                          </div>
                          <div className='text-muted-foreground flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs'>
                            <span>{`${t('pages.process.lca.taskCenter.elapsedPrefix', 'Elapsed')} ${formatTaskDuration(getTaskElapsedMs(item))}`}</span>
                            <time className='whitespace-nowrap tabular-nums'>
                              {formatLocaleDateTime(item.task.updatedAt, intl.locale)}
                            </time>
                          </div>
                          {item.task.state === 'failed' && item.task.error && (
                            <p className='text-destructive text-xs break-words'>
                              {item.kind === 'package'
                                ? packageErrorText(item.task)
                                : item.task.error}
                            </p>
                          )}
                        </div>

                        {showDiagnostics && (
                          <pre className='bg-muted max-h-48 overflow-auto rounded-lg p-3 font-mono text-xs'>
                            {JSON.stringify(
                              {
                                id: item.task.id,
                                workerJobId: item.task.workerJobId,
                                jobKind: item.task.jobKind,
                                phase: item.task.phase,
                              },
                              null,
                              2,
                            )}
                          </pre>
                        )}

                        {expanded && (
                          <div className='bg-muted/30 flex flex-col gap-2 rounded-lg border p-3 text-xs'>
                            {item.kind === 'lca' ? (
                              <>
                                <div className='flex flex-wrap gap-4'>
                                  <span>{`${intl.formatMessage({ id: 'pages.process.lca.taskCenter.detail.mode', defaultMessage: 'Demand type' })}: ${formatModeLabel(item.task.mode)}`}</span>
                                  <span>{`${intl.formatMessage({ id: 'pages.process.lca.taskCenter.detail.scope', defaultMessage: 'Data scope' })}: ${formatScopeLabel(item.task.scope)}`}</span>
                                </div>
                                {item.task.state === 'completed' && !item.task.resultId && (
                                  <p>
                                    {intl.formatMessage({
                                      id: 'pages.process.lca.taskCenter.detail.noResult',
                                      defaultMessage:
                                        'The task completed without a returned result.',
                                    })}
                                  </p>
                                )}
                              </>
                            ) : (
                              <>
                                <div className='flex flex-wrap gap-4'>
                                  <span>{`${intl.formatMessage({ id: 'component.tidasPackage.taskCenter.detail.filename', defaultMessage: 'File name' })}: ${item.task.filename ?? 'tidas-package.zip'}`}</span>
                                  {item.task.scope && (
                                    <span>{`${intl.formatMessage({ id: 'component.tidasPackage.taskCenter.detail.scope', defaultMessage: 'Data scope' })}: ${formatScopeLabel(item.task.scope)}`}</span>
                                  )}
                                  {item.task.rootCount !== undefined && (
                                    <span>{`${intl.formatMessage({ id: 'component.tidasPackage.taskCenter.detail.rootCount', defaultMessage: 'Root records' })}: ${item.task.rootCount}`}</span>
                                  )}
                                </div>
                                {item.task.kind === 'tidas_package_import' &&
                                  item.task.importSummary && (
                                    <div className='grid grid-cols-2 gap-2 sm:grid-cols-3'>
                                      <span>{`${intl.formatMessage({ id: 'component.tidasPackage.taskCenter.detail.totalEntries', defaultMessage: 'Total records' })}: ${item.task.importSummary.total_entries}`}</span>
                                      <span>{`${intl.formatMessage({ id: 'component.tidasPackage.taskCenter.detail.importedCount', defaultMessage: 'Newly imported' })}: ${item.task.importSummary.imported_count}`}</span>
                                      <span>{`${intl.formatMessage({ id: 'component.tidasPackage.taskCenter.detail.existingCount', defaultMessage: 'Already present and skipped' })}: ${item.task.importSummary.existing_count}`}</span>
                                      <span>{`${intl.formatMessage({ id: 'component.tidasPackage.taskCenter.detail.notImportedCount', defaultMessage: 'Not imported' })}: ${item.task.importSummary.not_imported_count}`}</span>
                                      <span>{`${intl.formatMessage({ id: 'component.tidasPackage.taskCenter.detail.successfulRootCount', defaultMessage: 'Successful root groups' })}: ${item.task.importSummary.successful_root_count}`}</span>
                                      <span>{`${intl.formatMessage({ id: 'component.tidasPackage.taskCenter.detail.blockedRootCount', defaultMessage: 'Blocked root groups' })}: ${item.task.importSummary.blocked_root_count}`}</span>
                                    </div>
                                  )}
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </>
              )}
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
