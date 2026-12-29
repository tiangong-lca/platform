import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Info,
  RefreshCw,
  Search,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useIntl } from 'react-intl';
import { useLocation } from 'react-router';

import { brandProfile } from '@/../config/brandProfile';
import { rowRevealStyle } from '@/components/shared/DataTable';
import { useLoadingSurface } from '@/components/shared/useDelayedLoading';
import { Alert, AlertDescription, AlertTitle, EmptyState } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/cn';
import {
  createLcaReleaseArtifactDownload,
  getCurrentLcaRelease,
  getCurrentLcaReleaseForProcess,
  getLcaRelease,
  type LcaReleaseArtifact,
  type LcaReleaseDataset,
  type LcaReleaseProjection,
} from '@/services/lcaReleases';
import { exportFinalResultJson } from '@/services/lcaReleases/exportFinalResult';
import {
  currentFinalPublication,
  finalResultDownload,
  finalResultLink,
  parseFinalResultLink,
  queryFinalResult,
  sourceFinalResults,
  type FinalIdentity,
  type FinalPins,
  type FinalResult,
  type SourceFinalResults,
} from '@/services/lcaReleases/finalResults';

type QueryStatus = 'loading' | 'ready' | 'preparing' | 'unavailable' | 'changed' | 'error';

export function releaseProfileLabel(profileId: string): string {
  if (profileId === 'unit-process-full-closure.v1') return 'Unit Process';
  if (profileId === 'standalone-lifecyclemodel-result-full-closure.v1') {
    return 'LifecycleModel + Result';
  }
  return profileId;
}

export function releaseArtifactFilename(
  releaseVersion: string,
  artifact: Pick<LcaReleaseArtifact, 'profileId' | 'format'>,
): string {
  const profile =
    artifact.profileId === 'unit-process-full-closure.v1' ? 'unit-process' : 'model-result';
  return `${brandProfile.desktop.downloadPrefix}-${releaseVersion}-${profile}.${artifact.format}.zip`;
}

export function datasetForRole(
  datasets: LcaReleaseDataset[] | undefined,
  role: string,
): LcaReleaseDataset | undefined {
  return datasets?.find((dataset) => dataset.role === role);
}

function triggerDownload(url: string, filename: string): void {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  link.remove();
}

const LCIA_SKELETON_WIDTHS = ['w-4/5', 'w-16', 'ml-auto w-24', 'w-14'];
const LCI_SKELETON_WIDTHS = ['w-4/5', 'w-16', 'w-14', 'w-16', 'w-20', 'ml-auto w-20', 'w-14'];

function ResultTablePlaceholderRows({
  widths,
  showSkeleton,
}: {
  widths: string[];
  showSkeleton: boolean;
}) {
  return Array.from({ length: 6 }, (_, row) => (
    <TableRow key={row} aria-hidden='true' className={cn(!showSkeleton && 'invisible')}>
      {widths.map((width, col) => (
        <TableCell key={col} className='h-11'>
          {showSkeleton ? (
            <Skeleton className={cn('h-4 max-w-full', width)} />
          ) : (
            <div className='h-4' />
          )}
        </TableCell>
      ))}
    </TableRow>
  ));
}

function StatusMessage({ status, retry }: { status: QueryStatus; retry: () => void }) {
  const { formatMessage: t } = useIntl();
  const { showSkeleton } = useLoadingSurface(status === 'loading');
  if (status === 'loading') {
    return (
      <div aria-busy='true' className='flex min-h-64 flex-col gap-4'>
        {showSkeleton && (
          <>
            <div className='flex items-center justify-between gap-2'>
              <Skeleton className='h-9 w-48' />
              <Skeleton className='size-8' />
            </div>
            <div className='rounded-lg border'>
              <Table className='min-w-[22rem]'>
                <TableBody>
                  <ResultTablePlaceholderRows widths={LCIA_SKELETON_WIDTHS} showSkeleton />
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </div>
    );
  }
  if (status === 'ready') return null;

  if (status === 'unavailable') {
    return (
      <EmptyState>
        {t({
          id: 'pages.publishedResults.unavailable',
          defaultMessage: 'No published results are available for this exact version.',
        })}
      </EmptyState>
    );
  }

  const title =
    status === 'preparing'
      ? t({
          id: 'pages.publishedResults.preparing',
          defaultMessage: 'Preparing published results. Please retry shortly.',
        })
      : status === 'changed'
        ? t({
            id: 'pages.publishedResults.changed',
            defaultMessage:
              'The publication or result reader changed. Reload the result selection.',
          })
        : t({
            id: 'pages.publishedResults.error',
            defaultMessage: 'Published results could not be loaded. Please retry.',
          });

  return (
    <Alert variant={status === 'error' ? 'destructive' : 'default'}>
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription className='mt-2'>
        <Button size='sm' variant='outline' onClick={retry}>
          {t({ id: 'pages.publishedResults.retry', defaultMessage: 'Retry' })}
        </Button>
      </AlertDescription>
    </Alert>
  );
}

export function FinalResultDetails({
  result,
  publicationId,
  onRestart,
  source,
  reloading = false,
  reloadToken = 0,
}: {
  result: FinalIdentity;
  publicationId: string;
  onRestart: () => void;
  source?: FinalIdentity & { name?: unknown };
  reloading?: boolean;
  reloadToken?: number;
}) {
  const { formatMessage: t } = useIntl();
  const [overviewState, setOverviewState] = useState<{ token: number; value: FinalResult }>();
  const [response, setResponse] = useState<FinalResult>();
  const [kind, setKind] = useState<'lci' | 'lcia'>('lcia');
  const [pageIndex, setPageIndex] = useState(0);
  const [pageCursors, setPageCursors] = useState<(string | null)[]>([null]);
  const [draftFilter, setDraftFilter] = useState('');
  const [filter, setFilter] = useState('');
  const [status, setStatus] = useState<QueryStatus>('loading');
  const [retry, setRetry] = useState(0);
  const [appliedReloadToken, setAppliedReloadToken] = useState(reloadToken);
  const pins = useRef<FinalPins>({ publicationId });
  const downloading = useRef<AbortController | undefined>(undefined);
  const [downloadStatus, setDownloadStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const [exportProgress, setExportProgress] = useState('');

  if (appliedReloadToken !== reloadToken) {
    setAppliedReloadToken(reloadToken);
    setKind('lcia');
    setPageIndex(0);
    setPageCursors([null]);
    setDraftFilter('');
    setFilter('');
    setStatus('loading');
  }

  const cursor = pageCursors[pageIndex];
  const resetPages = () => {
    setPageIndex(0);
    setPageCursors([null]);
  };

  useEffect(() => () => downloading.current?.abort(), []);

  const overview = overviewState?.value;
  const needsOverview = !overviewState || overviewState.token !== reloadToken;

  useEffect(() => {
    if (reloading) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let attempts = 0;
    setStatus('loading');
    if (needsOverview) {
      pins.current = { publicationId };
    }
    const query = needsOverview
      ? { kind: 'overview' as const }
      : kind === 'lcia'
        ? { kind }
        : { kind, limit: 50, cursor, filter };

    const load = async () => {
      try {
        const outcome = await queryFinalResult(
          { uuid: result.uuid, version: result.version },
          query,
          controller.signal,
          pins.current,
        );
        if (!controller.signal.aborted) {
          if (outcome.status === 'preparing') {
            setStatus('preparing');
            setResponse(undefined);
            pins.current = outcome.pins;
            if (++attempts < 4) timer = setTimeout(() => void load(), 2000);
          } else if (outcome.status === 'ready') {
            pins.current = {
              publicationId: outcome.result.publicationId,
              runtimeRevision: outcome.result.runtimeRevision,
            };
            if (needsOverview) {
              setOverviewState({ token: reloadToken, value: outcome.result });
              if ('lciaAvailable' in outcome.result.data && !outcome.result.data.lciaAvailable) {
                setKind('lci');
              }
            } else {
              setResponse(outcome.result);
              setStatus('ready');
            }
          } else {
            setResponse(undefined);
            setStatus(outcome.status);
          }
        }
      } catch {
        if (!controller.signal.aborted) {
          setResponse(undefined);
          setStatus('error');
        }
      }
    };
    void load();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [
    result.uuid,
    result.version,
    publicationId,
    needsOverview,
    reloadToken,
    reloading,
    kind,
    cursor,
    filter,
    retry,
  ]);

  const isLoading = reloading || status === 'loading';
  const { showSkeleton, reveal } = useLoadingSurface(isLoading);
  const ready = !isLoading && status === 'ready' ? response?.data : undefined;
  const lciaImpacts = response && 'impacts' in response.data ? response.data.impacts : undefined;
  const lciData = response && 'items' in response.data ? response.data : undefined;
  const showTable = isLoading || status === 'ready';
  const retryLoad = () => (status === 'changed' ? onRestart() : setRetry((v) => v + 1));

  if (!overview) {
    return <StatusMessage status={isLoading ? 'loading' : status} retry={retryLoad} />;
  }

  const basis = overview.data.result.quantitativeReference;
  const lciaUnavailable = (overview.data as { lciaAvailable?: boolean }).lciaAvailable === false;

  const handleDownloadJson = async (selectedOverview: FinalResult) => {
    downloading.current?.abort();
    const controller = new AbortController();
    downloading.current = controller;
    setDownloadStatus('loading');
    setExportProgress('');
    try {
      await exportFinalResultJson(selectedOverview, controller.signal, source, (loaded, total) =>
        setExportProgress(`${loaded} / ${total}`),
      );
      if (!controller.signal.aborted) setDownloadStatus('idle');
    } catch {
      if (!controller.signal.aborted) setDownloadStatus('error');
    }
  };

  const unitTitle = (unit: NonNullable<typeof basis>['unit']) =>
    `${unit.flowPropertyId}@${unit.flowPropertyVersion} · ${unit.unitGroupId}@${unit.unitGroupVersion} · ${unit.internalId}`;

  const infoLabel = t({ id: 'pages.publishedResults.info', defaultMessage: 'Result information' });
  const refreshLabel = t({
    id: 'pages.publishedResults.refreshSelection',
    defaultMessage: 'Refresh results',
  });
  const linkLabel = t({
    id: 'pages.publishedResults.openResult',
    defaultMessage: 'Open result link',
  });
  const exportLabel = t({
    id: 'component.dataTransfer.exportResult',
    defaultMessage: 'Export current calculation result as JSON',
  });

  return (
    <div className='flex flex-col gap-4'>
      {downloadStatus === 'loading' && (
        <span role='status' className='text-muted-foreground text-xs'>
          {t({
            id: 'component.dataTransfer.exporting',
            defaultMessage: 'Reading complete results…',
          })}{' '}
          {exportProgress}
        </span>
      )}

      <div className='flex flex-wrap items-center justify-between gap-2'>
        <Tabs
          value={kind}
          onValueChange={(next) => {
            setStatus('loading');
            setKind(next as 'lci' | 'lcia');
            resetPages();
          }}
        >
          <TabsList>
            <TabsTrigger value='lcia' disabled={lciaUnavailable}>
              {t({ id: 'pages.publishedResults.lcia', defaultMessage: 'LCIA results' })}
            </TabsTrigger>
            <TabsTrigger value='lci'>
              {t({ id: 'pages.publishedResults.lci', defaultMessage: 'LCI results' })}
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <div className='flex items-center gap-1'>
          <Button variant='ghost' size='icon-sm' aria-label={refreshLabel} onClick={onRestart}>
            <RefreshCw className={cn('size-4', isLoading && 'motion-safe:animate-spin')} />
          </Button>

          {ready && (
            <>
              <Button
                variant='ghost'
                size='icon-sm'
                aria-label={exportLabel}
                disabled={downloadStatus === 'loading'}
                onClick={() => void handleDownloadJson(overview)}
              >
                <Download className='size-4' />
              </Button>
              <Button variant='ghost' size='icon-sm' asChild>
                <a
                  aria-label={linkLabel}
                  href={finalResultLink(result, publicationId)}
                  target='_blank'
                  rel='noopener noreferrer'
                >
                  <ExternalLink className='size-4' />
                </a>
              </Button>
            </>
          )}

          {!['unavailable', 'changed', 'error'].includes(status) && (
            <Popover>
              <PopoverTrigger asChild>
                <Button variant='ghost' size='icon-sm' aria-label={infoLabel}>
                  <Info className='size-4' />
                </Button>
              </PopoverTrigger>
              <PopoverContent align='end' className='w-96 max-w-[calc(100vw-2rem)] text-xs'>
                <div className='mb-2 text-base font-semibold'>{infoLabel}</div>
                <dl className='flex flex-col gap-4 text-sm [&_dd]:mt-1.5'>
                  <div>
                    <dt>
                      {t({
                        id: 'pages.publishedResults.release',
                        defaultMessage: 'Published release',
                      })}
                    </dt>
                    <dd className='font-medium'>{overview.releaseVersion}</dd>
                  </div>
                  <div>
                    <dt>
                      {t({
                        id: 'pages.publishedResults.resultIdentity',
                        defaultMessage: 'Result dataset',
                      })}
                    </dt>
                    <dd className='tabular-nums break-all'>{`${result.uuid} · ${result.version}`}</dd>
                  </div>
                  <div>
                    <dt>
                      {t({
                        id: 'pages.publishedResults.relation',
                        defaultMessage: 'Result relationship',
                      })}
                    </dt>
                    <dd>
                      {overview.data.result.relationKind === 'derived'
                        ? t({
                            id: 'pages.publishedResults.derived',
                            defaultMessage: 'Derived result',
                          })
                        : t({
                            id: 'pages.publishedResults.direct',
                            defaultMessage: 'Direct result',
                          })}
                    </dd>
                  </div>
                  {basis && (
                    <div>
                      <dt>
                        {t({
                          id: 'pages.publishedResults.basis',
                          defaultMessage: 'Reference quantity',
                        })}
                      </dt>
                      <dd title={unitTitle(basis.unit)}>
                        {`${basis.value} ${basis.unit.name} · ${basis.flowName} · ${basis.flowVersion}`}
                      </dd>
                    </div>
                  )}
                </dl>
              </PopoverContent>
            </Popover>
          )}
        </div>
      </div>

      {lciaUnavailable && (
        <Alert>
          <AlertTitle>
            {t({
              id: 'pages.publishedResults.noLcia',
              defaultMessage: 'This result has no LCIA data.',
            })}
          </AlertTitle>
        </Alert>
      )}

      {kind === 'lci' && (
        <div className='flex flex-wrap items-center gap-2'>
          <div className='relative flex min-w-0 max-w-md flex-1 items-center gap-1.5'>
            <Search className='text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2' />
            <Input
              maxLength={64}
              value={draftFilter}
              onChange={(e) => setDraftFilter(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  setFilter(draftFilter);
                  resetPages();
                }
              }}
              aria-label={t({
                id: 'pages.publishedResults.search',
                defaultMessage: 'Search inventory',
              })}
              className='pl-8'
            />
            <Button
              variant='outline'
              size='sm'
              onClick={() => {
                setFilter(draftFilter);
                resetPages();
              }}
            >
              {t({ id: 'pages.publishedResults.search', defaultMessage: 'Search inventory' })}
            </Button>
          </div>
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant='ghost'
                size='icon-sm'
                aria-label={t({
                  id: 'pages.publishedResults.inventoryHelp',
                  defaultMessage: 'Inventory display information',
                })}
              >
                <Info className='size-4' />
              </Button>
            </PopoverTrigger>
            <PopoverContent className='max-w-[calc(100vw-2rem)] text-xs'>
              {t({
                id: 'pages.publishedResults.nonzero',
                defaultMessage:
                  'Zero-valued inventory entries are omitted; search and pagination select from nonzero entries.',
              })}
            </PopoverContent>
          </Popover>
        </div>
      )}

      {!isLoading && <StatusMessage status={status} retry={retryLoad} />}

      {showTable && kind === 'lcia' && (
        <div className='rounded-lg border'>
          <Table className='min-w-[22rem]'>
            <TableHeader>
              <TableRow>
                <TableHead>
                  {t({ id: 'pages.publishedResults.method', defaultMessage: 'Impact category' })}
                </TableHead>
                <TableHead>
                  {t({ id: 'pages.publishedResults.version', defaultMessage: 'Version' })}
                </TableHead>
                <TableHead className='text-right'>
                  {t({ id: 'pages.publishedResults.amount', defaultMessage: 'Amount' })}
                </TableHead>
                <TableHead>
                  {t({ id: 'pages.publishedResults.unit', defaultMessage: 'Unit' })}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody aria-busy={isLoading || undefined}>
              {isLoading && (showSkeleton || !lciaImpacts) ? (
                <ResultTablePlaceholderRows
                  widths={LCIA_SKELETON_WIDTHS}
                  showSkeleton={showSkeleton}
                />
              ) : (
                lciaImpacts!.map((impact, idx) => (
                  <TableRow
                    key={`${impact.method.id}@${impact.method.version}`}
                    className={cn(
                      isLoading && 'pointer-events-none opacity-60 transition-opacity duration-150',
                      reveal && 'surface-reveal',
                    )}
                    style={reveal ? rowRevealStyle(idx) : undefined}
                  >
                    <TableCell>{impact.method.name}</TableCell>
                    <TableCell className='text-muted-foreground text-sm whitespace-nowrap tabular-nums'>
                      {impact.method.version}
                    </TableCell>
                    <TableCell className='text-right text-sm whitespace-nowrap tabular-nums'>
                      {String(impact.amount)}
                    </TableCell>
                    <TableCell className='text-muted-foreground text-sm'>
                      {impact.method.unit}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      )}

      {showTable && kind === 'lci' && (
        <>
          <div className='rounded-lg border'>
            <Table className='min-w-[37rem]'>
              <TableHeader>
                <TableRow>
                  <TableHead>
                    {t({ id: 'pages.publishedResults.flow', defaultMessage: 'Flow' })}
                  </TableHead>
                  <TableHead>
                    {t({ id: 'pages.publishedResults.version', defaultMessage: 'Version' })}
                  </TableHead>
                  <TableHead>
                    {t({ id: 'pages.publishedResults.direction', defaultMessage: 'Direction' })}
                  </TableHead>
                  <TableHead>
                    {t({ id: 'pages.publishedResults.location', defaultMessage: 'Location' })}
                  </TableHead>
                  <TableHead>
                    {t({
                      id: 'pages.publishedResults.functionType',
                      defaultMessage: 'Function type',
                    })}
                  </TableHead>
                  <TableHead className='text-right'>
                    {t({ id: 'pages.publishedResults.amount', defaultMessage: 'Amount' })}
                  </TableHead>
                  <TableHead>
                    {t({ id: 'pages.publishedResults.unit', defaultMessage: 'Unit' })}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody aria-busy={isLoading || undefined}>
                {isLoading && (showSkeleton || !lciData) ? (
                  <ResultTablePlaceholderRows
                    widths={LCI_SKELETON_WIDTHS}
                    showSkeleton={showSkeleton}
                  />
                ) : (
                  lciData!.items.map((item, idx) => (
                    <TableRow
                      key={JSON.stringify(item.key)}
                      className={cn(
                        isLoading &&
                          'pointer-events-none opacity-60 transition-opacity duration-150',
                        reveal && 'surface-reveal',
                      )}
                      style={reveal ? rowRevealStyle(idx) : undefined}
                    >
                      <TableCell>{item.name}</TableCell>
                      <TableCell className='text-muted-foreground text-sm whitespace-nowrap tabular-nums'>
                        {item.key.flowVersion}
                      </TableCell>
                      <TableCell>
                        {item.key.direction === 'Input'
                          ? t({ id: 'pages.publishedResults.input', defaultMessage: 'Input' })
                          : t({ id: 'pages.publishedResults.output', defaultMessage: 'Output' })}
                      </TableCell>
                      <TableCell>{item.key.location ?? '—'}</TableCell>
                      <TableCell>{item.key.functionType ?? '—'}</TableCell>
                      <TableCell className='text-right text-sm whitespace-nowrap tabular-nums'>
                        {String(item.amount)}
                      </TableCell>
                      <TableCell
                        className='text-muted-foreground text-sm'
                        title={unitTitle(item.key.unit)}
                      >
                        {item.key.unit.name}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          {lciData && (pageIndex > 0 || lciData.nextCursor) && (
            <div className='flex items-center justify-end gap-2 text-xs'>
              <span className='text-muted-foreground tabular-nums'>{pageIndex + 1}</span>
              <Button
                variant='outline'
                size='icon-sm'
                disabled={isLoading || pageIndex === 0}
                aria-label={t({
                  id: 'pages.table.pagination.previous',
                  defaultMessage: 'Previous page',
                })}
                onClick={() => setPageIndex((idx) => idx - 1)}
              >
                <ChevronLeft className='size-4' />
              </Button>
              <Button
                variant='outline'
                size='icon-sm'
                disabled={isLoading || !lciData.nextCursor}
                aria-label={t({
                  id: 'pages.publishedResults.next',
                  defaultMessage: 'Next page',
                })}
                onClick={() => {
                  const nextIndex = pageIndex + 1;
                  if (nextIndex < pageCursors.length) {
                    setPageIndex(nextIndex);
                  } else {
                    setPageCursors([...pageCursors, lciData.nextCursor!]);
                    setPageIndex(nextIndex);
                  }
                }}
              >
                <ChevronRight className='size-4' />
              </Button>
            </div>
          )}
        </>
      )}

      {downloadStatus === 'error' && (
        <Alert variant='destructive'>
          <AlertTitle>
            {t({
              id: 'component.dataTransfer.exportError',
              defaultMessage: 'The complete result could not be exported. Please retry.',
            })}
          </AlertTitle>
        </Alert>
      )}
    </div>
  );
}

export function FinalSourceResults({
  id,
  version,
  legacy,
  name,
}: {
  id: string;
  version: string;
  legacy?: (publicationId: string) => ReactNode;
  name?: unknown;
}) {
  const { formatMessage: t } = useIntl();
  const sourceKey = `${id}:${version}`;
  const [appliedKey, setAppliedKey] = useState(sourceKey);
  const [page, setPage] = useState<SourceFinalResults>();
  const [selected, setSelected] = useState<string>();
  const [status, setStatus] = useState<QueryStatus>('loading');
  const [retry, setRetry] = useState(0);
  const [continuation, setContinuation] = useState<{ publicationId: string; afterKey: string }>();

  if (appliedKey !== sourceKey) {
    setAppliedKey(sourceKey);
    setPage(undefined);
    setSelected(undefined);
    setContinuation(undefined);
    setStatus('loading');
  }

  const restart = () => {
    setContinuation(undefined);
    setStatus('loading');
    setRetry((v) => v + 1);
  };

  useEffect(() => {
    const controller = new AbortController();
    setStatus('loading');
    void sourceFinalResults({ id, version }, controller.signal, continuation)
      .then((outcome) => {
        if (!controller.signal.aborted) {
          setStatus(outcome.status);
          if (outcome.status === 'ready') {
            setPage((old) =>
              continuation &&
              old?.publication?.publicationId === outcome.page.publication?.publicationId
                ? { ...outcome.page, results: [...old!.results, ...outcome.page.results] }
                : outcome.page,
            );
            if (!continuation) {
              setSelected(
                outcome.page.results[0]
                  ? `${outcome.page.results[0].uuid}@${outcome.page.results[0].version}`
                  : undefined,
              );
            }
          } else {
            setPage(undefined);
            setSelected(undefined);
          }
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setStatus('error');
          setPage(undefined);
        }
      });
    return () => controller.abort();
  }, [id, version, continuation, retry]);

  if (status !== 'ready' && !(status === 'loading' && page)) {
    return <StatusMessage status={status} retry={restart} />;
  }
  if (page?.publication?.format === 'legacy-four-zip.v1') {
    return legacy ? (
      <>{legacy(page.publication.publicationId)}</>
    ) : (
      <StatusMessage status='unavailable' retry={restart} />
    );
  }
  if (!page?.publication || page.results.length === 0) {
    return <StatusMessage status='unavailable' retry={restart} />;
  }

  const chosen = page.results.find((r) => `${r.uuid}@${r.version}` === selected);

  return (
    <div className='flex flex-col gap-4'>
      {(page.results.length > 1 || page.nextResultKey) && (
        <div className='flex flex-wrap items-center gap-2'>
          <Select value={selected} onValueChange={setSelected}>
            <SelectTrigger
              className='h-auto min-h-9 w-full max-w-[26rem] text-left text-sm tabular-nums [&>span]:whitespace-normal [&>span]:wrap-anywhere'
              aria-label={t({
                id: 'pages.publishedResults.selectResult',
                defaultMessage: 'Select a published result',
              })}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent className='max-w-[calc(100vw-2rem)]'>
              {page.results.map((r) => (
                <SelectItem
                  className='text-sm tabular-nums wrap-anywhere'
                  key={`${r.uuid}@${r.version}`}
                  value={`${r.uuid}@${r.version}`}
                >
                  {`${r.uuid} · ${r.version}`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {page.nextResultKey && (
            <Button
              variant='outline'
              size='sm'
              disabled={status === 'loading'}
              onClick={() =>
                setContinuation({
                  publicationId: page.publication!.publicationId,
                  afterKey: page.nextResultKey!,
                })
              }
            >
              {t({
                id: 'pages.publishedResults.moreResults',
                defaultMessage: 'Load more results',
              })}
            </Button>
          )}
        </div>
      )}

      {chosen && (
        <FinalResultDetails
          key={`${page.publication.publicationId}/${chosen.uuid}@${chosen.version}`}
          result={chosen}
          source={{ uuid: id, version, name }}
          publicationId={page.publication.publicationId}
          onRestart={restart}
          reloading={status === 'loading'}
          reloadToken={retry}
        />
      )}
    </div>
  );
}

async function fetchReleaseProjection(
  releaseRunId?: string,
  processId?: string,
  processVersion?: string,
) {
  if (releaseRunId) return getLcaRelease(releaseRunId);
  if (processId && processVersion) return getCurrentLcaReleaseForProcess(processId, processVersion);
  return getCurrentLcaRelease();
}

type LoadedRelease =
  | { kind: 'legacy'; release: LcaReleaseProjection }
  | {
      kind: 'final';
      publication: {
        publicationId: string;
        releaseVersion: string;
        format: 'final-result-pair.v2';
      };
      results?: SourceFinalResults['results'];
    };

export function LcaReleaseReadPanel({
  processId,
  processVersion,
  releaseRunId,
  compact = false,
}: {
  processId?: string;
  processVersion?: string;
  compact?: boolean;
  releaseRunId?: string;
}) {
  const intl = useIntl();
  const tr = (id: string, defaultMessage: string) => intl.formatMessage({ id, defaultMessage });

  const targetKey = `${releaseRunId ?? ''}:${processId ?? ''}:${processVersion ?? ''}`;
  const [appliedTargetKey, setAppliedTargetKey] = useState(targetKey);
  const [loaded, setLoaded] = useState<LoadedRelease | null>(null);
  const [issue, setIssue] = useState<{ code: string; message: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [downloadId, setDownloadId] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const downloadController = useRef<AbortController | null>(null);

  if (appliedTargetKey !== targetKey) {
    setAppliedTargetKey(targetKey);
    setLoaded(null);
    setIssue(null);
  }

  const { showSkeleton, reveal } = useLoadingSurface(loading);

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      setLoading(true);
      setIssue(null);
      setDownloadId(null);
      setDownloadError(null);
      try {
        if (!releaseRunId) {
          if (processId && processVersion) {
            const outcome = await sourceFinalResults(
              { id: processId, version: processVersion },
              controller.signal,
            );
            controller.signal.throwIfAborted();
            if (outcome.status === 'ready') {
              const { publication, results } = outcome.page;
              if (!publication) {
                setLoaded(null);
                setIssue({ code: 'publication_not_found', message: '' });
                return;
              }
              if (publication.format === 'final-result-pair.v2') {
                if (results.length === 0) {
                  setLoaded(null);
                  setIssue({ code: 'release_process_not_found', message: '' });
                } else {
                  setLoaded({
                    kind: 'final',
                    publication: { ...publication, format: publication.format },
                    results,
                  });
                }
                return;
              }
            } else if (outcome.status !== 'unavailable') {
              throw new Error('release_unavailable');
            }
          } else {
            const outcome = await currentFinalPublication(controller.signal);
            controller.signal.throwIfAborted();
            if (outcome.status === 'ready') {
              if (outcome.publication) {
                setLoaded({ kind: 'final', publication: outcome.publication });
                return;
              }
            } else if (outcome.status !== 'unavailable') {
              throw new Error('release_unavailable');
            }
          }
        }
        const result = await fetchReleaseProjection(releaseRunId, processId, processVersion);
        controller.signal.throwIfAborted();
        if (result.error || !result.data) {
          setLoaded(null);
          setIssue({
            code: result.error?.code ?? 'release_unavailable',
            message:
              result.error?.code === 'final_result_versioned_api_required'
                ? ''
                : (result.error?.message ?? ''),
          });
        } else {
          setLoaded({ kind: 'legacy', release: result.data });
        }
      } catch {
        if (!controller.signal.aborted) {
          setLoaded(null);
          setIssue({ code: 'release_unavailable', message: '' });
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    void load();
    return () => {
      controller.abort();
      downloadController.current?.abort();
    };
  }, [processId, processVersion, releaseRunId, reloadToken]);

  const validation = loaded?.kind === 'legacy' ? loaded.release.validation : undefined;
  const validations = useMemo(
    () =>
      Object.entries(validation ?? {}).map(([key, status]) => ({
        key,
        status: status ?? 'unknown',
      })),
    [validation],
  );

  const downloadArchive = async (
    id: string,
    resolve: (
      signal: AbortSignal,
    ) => Promise<{ url: string; filename: string } | { error: string }>,
  ) => {
    downloadController.current?.abort();
    const controller = new AbortController();
    downloadController.current = controller;
    setDownloadId(id);
    setDownloadError(null);
    try {
      const download = await resolve(controller.signal);
      controller.signal.throwIfAborted();
      if ('error' in download) {
        setDownloadError(download.error);
      } else {
        triggerDownload(download.url, download.filename);
      }
    } catch {
      if (!controller.signal.aborted) {
        setDownloadError(
          tr(
            'pages.dataProcessing.release.downloadExpired',
            'The secure download link could not be refreshed. Please retry.',
          ),
        );
      }
    } finally {
      if (!controller.signal.aborted) setDownloadId(null);
    }
  };

  if (loading && (showSkeleton || !loaded)) {
    return (
      <Card aria-busy='true' className='min-h-48'>
        {showSkeleton && (
          <>
            <CardHeader className='flex flex-row items-center justify-between gap-2'>
              <Skeleton className='h-5 w-44' />
              <Skeleton className='h-8 w-24' />
            </CardHeader>
            <CardContent className='flex flex-col gap-4'>
              <div className='grid gap-3 rounded-lg border p-3 sm:grid-cols-3'>
                {['w-24', 'w-20', 'w-28'].map((width) => (
                  <div key={width} className='space-y-1.5'>
                    <Skeleton className='h-3.5 w-20' />
                    <Skeleton className={cn('h-4', width)} />
                  </div>
                ))}
              </div>
              <div className='grid gap-3 sm:grid-cols-2'>
                <Skeleton className='h-24 w-full' />
                <Skeleton className='h-24 w-full' />
              </div>
            </CardContent>
          </>
        )}
      </Card>
    );
  }

  if (issue) {
    const isEmpty =
      issue.code === 'publication_not_found' || issue.code === 'release_process_not_found';
    if (isEmpty) {
      return (
        <EmptyState>
          {tr(
            'pages.dataProcessing.release.empty',
            'No canonical Model / Result Release is available for this Process. Legacy LCIA results remain separate.',
          )}
        </EmptyState>
      );
    }
    return (
      <Alert variant='destructive'>
        <AlertTitle>
          {issue.code === 'final_result_versioned_api_required'
            ? tr(
                'pages.dataProcessing.release.v2Required',
                'This publication uses the final Result format. Open the current release to view it.',
              )
            : issue.message ||
              tr('pages.dataProcessing.release.unavailable', 'Release metadata is unavailable.')}
        </AlertTitle>
        <AlertDescription className='mt-2'>
          <Button size='sm' variant='outline' onClick={() => setReloadToken((v) => v + 1)}>
            <RefreshCw aria-hidden='true' className='size-3.5' />
            {tr('pages.dataProcessing.release.retry', 'Retry')}
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  if (!loaded) return null;

  const title = processId
    ? tr('pages.dataProcessing.release.processTitle', 'Process release')
    : tr('pages.dataProcessing.release.title', 'Model / Result Release');

  if (loaded.kind === 'final') {
    return (
      <Card
        aria-busy={loading || undefined}
        className={cn(
          loading && 'pointer-events-none opacity-60 transition-opacity duration-150',
          reveal && 'surface-reveal',
        )}
      >
        <CardHeader className='flex flex-row items-center justify-between gap-2'>
          <CardTitle className='text-base'>{title}</CardTitle>
          <Button size='sm' variant='outline' onClick={() => setReloadToken((v) => v + 1)}>
            <RefreshCw
              aria-hidden='true'
              className={cn('size-3.5', loading && 'motion-safe:animate-spin')}
            />
            {tr('pages.dataProcessing.release.refresh', 'Refresh')}
          </Button>
        </CardHeader>
        <CardContent className='flex flex-col gap-4'>
          <div className='grid gap-3 rounded-lg border p-3 sm:grid-cols-3'>
            <div>
              <div className='field-label'>
                {tr('pages.dataProcessing.release.version', 'Release version')}
              </div>
              <div className='mt-1.5 text-sm tabular-nums wrap-anywhere'>
                {loaded.publication.releaseVersion}
              </div>
            </div>
            <div>
              <div className='field-label'>
                {tr('pages.dataProcessing.release.status', 'Status')}
              </div>
              <div className='mt-1.5'>
                <Badge>{tr('component.dataTransfer.currentVersion', 'Current')}</Badge>
              </div>
            </div>
            <div>
              <div className='field-label'>
                {tr('pages.dataProcessing.release.format', 'Release format')}
              </div>
              <div className='mt-1.5 text-sm wrap-anywhere'>{loaded.publication.format}</div>
            </div>
          </div>
          {!compact && (
            <dl className='grid gap-4 rounded-lg border p-3 text-sm'>
              <div className='flex flex-wrap gap-2'>
                <dt className='w-40 shrink-0'>
                  {tr('pages.dataProcessing.release.publicationId', 'Publication ID')}
                </dt>
                <dd className='tabular-nums break-all'>{loaded.publication.publicationId}</dd>
              </div>
            </dl>
          )}
          {loaded.results && loaded.results.length > 0 && (
            <section className='flex flex-col gap-2'>
              <h3 className='text-sm font-medium'>
                {tr('pages.dataProcessing.release.publishedResults', 'Published results')}
              </h3>
              <ul className='grid gap-2'>
                {loaded.results.map((item) => (
                  <li key={`${item.uuid}@${item.version}`}>
                    <a
                      href={finalResultLink(item, loaded.publication.publicationId)}
                      className='text-primary inline-flex items-center gap-1 text-sm tabular-nums wrap-anywhere underline underline-offset-4'
                    >
                      {`${item.uuid} · ${item.version}`}
                      <ExternalLink aria-hidden='true' className='size-3.5 shrink-0' />
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {downloadError && (
            <Alert variant='destructive'>
              <AlertTitle>{downloadError}</AlertTitle>
            </Alert>
          )}
          <div className='flex flex-wrap gap-2'>
            {(['tidas', 'ilcd'] as const).map((format) => (
              <Button
                key={format}
                size='sm'
                variant='outline'
                disabled={downloadId === format}
                onClick={() =>
                  void downloadArchive(format, async (signal) => {
                    const reply = await finalResultDownload(
                      loaded.publication.publicationId,
                      format,
                      signal,
                    );
                    if (reply.status !== 'ready') throw new Error('download_unavailable');
                    return { url: reply.download.url, filename: reply.download.file.name };
                  })
                }
              >
                <Download aria-hidden='true' className='size-3.5' />
                {intl.formatMessage(
                  { id: 'component.dataTransfer.archiveLabel', defaultMessage: '{format} 7z' },
                  { format: format.toUpperCase() },
                )}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  const release = loaded.release;
  const unitProcess = datasetForRole(release.datasets, 'unit_process');
  const lifecycleModel = datasetForRole(release.datasets, 'lifecycle_model');
  const resultProcess = datasetForRole(release.datasets, 'result_process');

  return (
    <Card
      aria-busy={loading || undefined}
      className={cn(
        loading && 'pointer-events-none opacity-60 transition-opacity duration-150',
        reveal && 'surface-reveal',
      )}
    >
      <CardHeader className='flex flex-row items-center justify-between gap-2'>
        <CardTitle className='text-base'>{title}</CardTitle>
        <Button size='sm' variant='outline' onClick={() => setReloadToken((v) => v + 1)}>
          <RefreshCw
            aria-hidden='true'
            className={cn('size-3.5', loading && 'motion-safe:animate-spin')}
          />
          {tr('pages.dataProcessing.release.refresh', 'Refresh')}
        </Button>
      </CardHeader>
      <CardContent className='flex flex-col gap-4'>
        <div className='grid gap-3 rounded-lg border p-3 sm:grid-cols-3'>
          <div>
            <div className='field-label'>
              {tr('pages.dataProcessing.release.version', 'Release version')}
            </div>
            <div className='mt-1.5 text-sm tabular-nums wrap-anywhere'>
              {release.releaseVersion}
            </div>
          </div>
          <div>
            <div className='field-label'>{tr('pages.dataProcessing.release.status', 'Status')}</div>
            <div className='mt-1.5 text-sm wrap-anywhere'>{release.status}</div>
          </div>
          <div>
            <div className='field-label'>
              {tr('pages.dataProcessing.release.readback', 'Readback')}
            </div>
            <div className='mt-1.5 text-sm wrap-anywhere'>
              {release.readbackVerifiedAt
                ? tr('pages.dataProcessing.release.verified', 'Verified')
                : tr('pages.dataProcessing.release.pending', 'Pending')}
            </div>
          </div>
        </div>

        {release.blockers && release.blockers.length > 0 && (
          <Alert variant='destructive'>
            <AlertTitle>{`${tr('pages.dataProcessing.release.blockers', 'Blockers')}: ${release.blockers.join(', ')}`}</AlertTitle>
          </Alert>
        )}

        {!compact && (
          <dl className='grid gap-4 rounded-lg border p-3 text-sm'>
            <div className='flex flex-wrap gap-2'>
              <dt className='w-40 shrink-0'>
                {tr('pages.dataProcessing.release.runId', 'Release run ID')}
              </dt>
              <dd className='tabular-nums break-all'>{release.releaseRunId}</dd>
            </div>
            <div className='flex flex-wrap gap-2'>
              <dt className='w-40 shrink-0'>
                {tr('pages.dataProcessing.release.manifestHash', 'Release manifest hash')}
              </dt>
              <dd className='tabular-nums break-all'>{release.releaseManifestHash ?? '-'}</dd>
            </div>
            <div className='flex flex-wrap gap-2'>
              <dt className='w-40 shrink-0'>
                {tr('pages.dataProcessing.release.artifactSetHash', 'Artifact set hash')}
              </dt>
              <dd className='tabular-nums break-all'>{release.artifactSetHash}</dd>
            </div>
          </dl>
        )}

        {processId ? (
          <div className='grid gap-3 sm:grid-cols-3'>
            {(
              [
                ['Unit Process', unitProcess],
                ['LifecycleModel', lifecycleModel],
                ['Result Process', resultProcess],
              ] as const
            ).map(([label, dataset]) => (
              <div key={label} className='rounded-lg border p-3 text-xs'>
                <div className='field-label'>{label}</div>
                {dataset ? (
                  <>
                    <div className='mt-1 font-medium tabular-nums break-all'>{dataset.uuid}</div>
                    <div className='text-muted-foreground tabular-nums'>{dataset.version}</div>
                  </>
                ) : (
                  <div className='mt-1 font-medium'>-</div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className='flex flex-wrap gap-2'>
            {Object.entries(release.datasetCounts ?? {}).map(([role, count]) => (
              <Badge key={role} variant='secondary'>
                {`${role}: ${count}`}
              </Badge>
            ))}
          </div>
        )}

        <div className='flex flex-wrap gap-2'>
          {validations.map((validation) => (
            <Badge
              key={validation.key}
              variant={validation.status === 'passed' ? 'secondary' : 'destructive'}
              className='gap-1'
            >
              {validation.status === 'passed' ? (
                <CheckCircle2 aria-hidden='true' className='size-3' />
              ) : (
                <AlertTriangle aria-hidden='true' className='size-3' />
              )}
              {`${validation.key}: ${validation.status}`}
            </Badge>
          ))}
        </div>

        {downloadError && (
          <Alert variant='destructive'>
            <AlertTitle>{downloadError}</AlertTitle>
          </Alert>
        )}

        <div className='grid gap-3 sm:grid-cols-2'>
          {release.artifacts.map((artifact) => (
            <div
              key={artifact.artifactId}
              className='flex flex-col justify-between gap-2 rounded-lg border p-3 text-xs'
            >
              <div>
                <div className='font-semibold'>{releaseProfileLabel(artifact.profileId)}</div>
                <div className='text-muted-foreground'>
                  {`${artifact.format.toUpperCase()} · ${(artifact.byteSize / 1024 / 1024).toFixed(2)} MB`}
                </div>
                <div className='text-muted-foreground mt-1 tabular-nums break-all'>
                  {artifact.sha256}
                </div>
              </div>
              <div>
                <Button
                  size='sm'
                  variant='outline'
                  disabled={downloadId === artifact.artifactId}
                  onClick={() =>
                    void downloadArchive(artifact.artifactId, async () => {
                      const result = await createLcaReleaseArtifactDownload(artifact.artifactId);
                      if (result.error || !result.data?.signedDownloadUrl) {
                        return {
                          error:
                            result.error?.message ??
                            tr(
                              'pages.dataProcessing.release.downloadExpired',
                              'The secure download link could not be refreshed. Please retry.',
                            ),
                        };
                      }
                      return {
                        url: result.data.signedDownloadUrl,
                        filename: releaseArtifactFilename(release.releaseVersion, artifact),
                      };
                    })
                  }
                >
                  <Download aria-hidden='true' className='size-3.5' />
                  {tr('pages.dataProcessing.release.download', 'Download ZIP')}
                </Button>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

export function PublishedResultsPage() {
  const { search } = useLocation();
  const intl = useIntl();
  const [revision, setRevision] = useState(0);
  const link = parseFinalResultLink(search);

  if (!link) {
    return (
      <div className='mx-auto max-w-5xl'>
        <Alert variant='destructive'>
          <AlertTitle>
            {intl.formatMessage({
              id: 'pages.publishedResults.invalidLink',
              defaultMessage: 'This result link is incomplete or invalid.',
            })}
          </AlertTitle>
        </Alert>
      </div>
    );
  }

  return (
    <div className='mx-auto max-w-6xl'>
      <Card>
        <CardHeader>
          <CardTitle>
            {intl.formatMessage({
              id: 'pages.publishedResults.title',
              defaultMessage: 'Published results',
            })}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <FinalResultDetails
            key={search}
            result={link.result}
            publicationId={link.publicationId}
            onRestart={() => setRevision((v) => v + 1)}
            reloadToken={revision}
          />
        </CardContent>
      </Card>
    </div>
  );
}
