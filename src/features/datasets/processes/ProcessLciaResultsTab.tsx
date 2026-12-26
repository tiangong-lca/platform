import { toast } from 'sonner';
import { Copy, Calculator, ChevronDown, ChevronRight, Download, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useIntl } from 'react-intl';

import { useLoadingSurface } from '@/components/shared/useDelayedLoading';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';
import AlignedNumber from '@/components/AlignedNumber';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  buildMergedLcaRows,
  getLcaMethodMetaMap,
  LCA_SCOPE,
  resolveLangText,
  type LcaAnalysisDataScope,
  type SolverLcaImpactValueRow,
} from '@/pages/Processes/Components/lcaAnalysisShared';
import { shouldUsePublishedLciaResults } from '@/pages/Processes/Components/publishedLciaResults';
import { queryPublishedProfile } from './publishedProfile';
import { ExactImpactQueryError } from './queryExactImpactValues';
import { isLcaFunctionInvokeError, queryLcaResults } from '@/services/lca';
import type {
  LCIAResultTable,
  LciaCalculationStatus,
  LciaStaticCalculationReport,
} from '@/services/lciaMethods/data';
import { parseStaticLciaReport, resolveServiceLciaStatus } from '@/services/lciaMethods/evidence';
import { getReferenceQuantityFromMethod } from '@/services/lciaMethods/util';
import { buildLcaProfileModel } from './processOptions';

function downloadTextFile(filename: string, text: string, mimeType: string) {
  const blob = new Blob([text], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

const EVIDENCE_TITLE_KEYS: Record<LciaCalculationStatus, { id: string; defaultMessage: string }> = {
  complete: {
    id: 'pages.process.lca.evidence.complete.title',
    defaultMessage: 'LCIA factor coverage is complete',
  },
  incomplete_coverage: {
    id: 'pages.process.lca.evidence.incomplete.title',
    defaultMessage: 'LCIA result has missing characterization factors',
  },
  calculation_failure: {
    id: 'pages.process.lca.evidence.failure.title',
    defaultMessage: 'LCIA calculation evidence is unavailable',
  },
  method_source_drift: {
    id: 'pages.process.lca.evidence.drift.title',
    defaultMessage: 'LCIA method source could not be verified',
  },
};

const EVIDENCE_DETAIL_KEYS: Record<LciaCalculationStatus, { id: string; defaultMessage: string }> =
  {
    complete: {
      id: 'pages.process.lca.evidence.complete.detail',
      defaultMessage:
        'Every requested exchange-method pair has a reviewed characterization factor.',
    },
    incomplete_coverage: {
      id: 'pages.process.lca.evidence.incomplete.detail',
      defaultMessage:
        'Missing or invalid factors are reported as gaps and are never treated as zero.',
    },
    calculation_failure: {
      id: 'pages.process.lca.evidence.failure.detail',
      defaultMessage: 'No calculated values from this failed attempt should be treated as trusted.',
    },
    method_source_drift: {
      id: 'pages.process.lca.evidence.drift.detail',
      defaultMessage:
        'The result is fail-closed because its method bundle or evidence does not match.',
    },
  };

export function LcaCalculationEvidenceBanner({
  calculationEvidence,
  staticEvidence,
}: {
  calculationEvidence?: unknown;
  staticEvidence?: LciaStaticCalculationReport | null;
}) {
  const intl = useIntl();
  const [expanded, setExpanded] = useState(false);

  const resolved = useMemo(() => {
    if (staticEvidence) {
      return {
        status: staticEvidence.calculation_status,
        matrix: staticEvidence.method_factor_coverage,
        payload: staticEvidence,
      };
    }
    if (calculationEvidence !== undefined) {
      const serviceStatus = resolveServiceLciaStatus(calculationEvidence, undefined);
      return {
        status: serviceStatus.status,
        matrix: serviceStatus.matrix,
        payload: calculationEvidence,
      };
    }
    return null;
  }, [calculationEvidence, staticEvidence]);

  if (!resolved) return null;

  const controls = (
    <div className='space-y-2 text-xs'>
      <div className='flex flex-wrap items-center gap-2'>
        <Button
          type='button'
          variant='outline'
          size='xs'
          aria-expanded={expanded}
          onClick={() => setExpanded((prev) => !prev)}
        >
          {expanded ? (
            <ChevronDown className='mr-1 h-3 w-3' />
          ) : (
            <ChevronRight className='mr-1 h-3 w-3' />
          )}
          {intl.formatMessage({
            id: 'pages.process.lca.evidence.review',
            defaultMessage: 'Review evidence',
          })}
        </Button>
        <Button
          type='button'
          variant='outline'
          size='xs'
          onClick={() =>
            downloadTextFile(
              'lcia-calculation-evidence.json',
              `${JSON.stringify(resolved.payload, null, 2)}\n`,
              'application/json',
            )
          }
        >
          <Download className='mr-1 h-3 w-3' />
          {intl.formatMessage({
            id: 'pages.process.lca.evidence.download.json',
            defaultMessage: 'Download evidence JSON',
          })}
        </Button>
        {resolved.matrix?.uncharacterized_exchanges &&
          resolved.matrix.uncharacterized_exchanges.length > 0 && (
            <Button
              type='button'
              variant='outline'
              size='xs'
              onClick={() =>
                downloadTextFile(
                  'lcia-uncharacterized.jsonl',
                  `${resolved.matrix!.uncharacterized_exchanges!.map((g) => JSON.stringify(g)).join('\n')}\n`,
                  'application/x-ndjson',
                )
              }
            >
              {intl.formatMessage(
                {
                  id: 'pages.process.lca.evidence.download.gaps',
                  defaultMessage:
                    'Download {count, plural, one {# gap record} other {# gap records}}',
                },
                { count: resolved.matrix.uncharacterized_exchanges.length },
              )}
            </Button>
          )}
      </div>

      {expanded && resolved.matrix && (
        <div className='mt-2 max-h-56 overflow-auto rounded border bg-background'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>
                  {intl.formatMessage({
                    id: 'pages.process.lca.evidence.method',
                    defaultMessage: 'Method',
                  })}
                </TableHead>
                <TableHead>
                  {intl.formatMessage({
                    id: 'pages.process.lca.evidence.matched',
                    defaultMessage: 'Matched pairs',
                  })}
                </TableHead>
                <TableHead>
                  {intl.formatMessage({
                    id: 'pages.process.lca.evidence.missing',
                    defaultMessage: 'Missing pairs',
                  })}
                </TableHead>
                <TableHead>
                  {intl.formatMessage({
                    id: 'pages.process.lca.evidence.invalid.short',
                    defaultMessage: 'Invalid',
                  })}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {resolved.matrix.by_method.map((row) => (
                <TableRow key={`${row.method_id}:${row.method_version}`}>
                  <TableCell className='text-sm tabular-nums'>
                    {row.method_id} ({row.method_version})
                  </TableCell>
                  <TableCell className='text-sm tabular-nums'>{row.counts.matched}</TableCell>
                  <TableCell className='text-sm tabular-nums'>{row.counts.unmatched}</TableCell>
                  <TableCell className='text-sm tabular-nums'>
                    {row.counts.invalid + row.counts.unsupported_direction}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
  if (resolved.status === 'incomplete_coverage') return controls;
  return (
    <Alert variant={resolved.status === 'complete' ? 'default' : 'destructive'}>
      <AlertTitle>{intl.formatMessage(EVIDENCE_TITLE_KEYS[resolved.status])}</AlertTitle>
      <AlertDescription className='mt-1 space-y-2 text-xs'>
        <p>{intl.formatMessage(EVIDENCE_DETAIL_KEYS[resolved.status])}</p>
        {controls}
      </AlertDescription>
    </Alert>
  );
}

export function LcaProfileSummaryCard({
  rows,
  lang,
  limit = 8,
}: {
  rows: LCIAResultTable[];
  lang: string;
  limit?: number;
}) {
  const intl = useIntl();
  const model = useMemo(() => buildLcaProfileModel(rows, lang, limit), [lang, limit, rows]);
  const incomplete = rows.some(
    (row) =>
      !row.referenceToLCIAMethodDataSet['@version'] ||
      !row.referenceQuantityDesc ||
      row.referenceQuantityDesc === '-',
  );

  return (
    <Card>
      <CardHeader className='pb-3'>
        <CardTitle>
          {intl.formatMessage({
            id: 'pages.process.view.lciaresults.profile.title',
            defaultMessage: 'LCIA Profile',
          })}
        </CardTitle>
        <CardDescription className='text-sm'>
          {incomplete
            ? intl.formatMessage({
                id: 'pages.process.view.lciaresults.profile.incomplete',
                defaultMessage:
                  'Some method versions or units are unavailable. Check individual values before comparing.',
              })
            : intl.formatMessage({
                id: 'pages.process.view.lciaresults.profile.independent',
                defaultMessage:
                  'Each category has its own measurement basis. Compare processes within one impact category.',
              })}
        </CardDescription>
      </CardHeader>
      <CardContent className='space-y-4'>
        <div className='flex flex-wrap gap-x-10 gap-y-2 tabular-nums'>
          <div className='space-y-1'>
            <div className='field-label'>
              {intl.formatMessage({
                id: 'pages.process.view.lciaresults.profile.categoryCount',
                defaultMessage: 'Impact categories',
              })}
            </div>
            <div className='mt-1 text-lg font-semibold'>{model.totalCount}</div>
          </div>
          <div className='space-y-1'>
            <div className='field-label'>
              {intl.formatMessage({
                id: 'pages.process.view.lciaresults.profile.nonZeroCount',
                defaultMessage: 'Non-zero categories',
              })}
            </div>
            <div className='mt-1 text-lg font-semibold'>{model.nonZeroCount}</div>
          </div>
        </div>
        {model.totalCount === 0 && (
          <p className='text-muted-foreground text-xs'>
            {intl.formatMessage({
              id: 'pages.process.view.lciaresults.profile.empty',
              defaultMessage: 'No LCIA results available for profile analysis.',
            })}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function ProfilePlaceholder({ showSkeleton }: { showSkeleton: boolean }) {
  return (
    <Card aria-hidden='true' className='min-h-44'>
      {showSkeleton && (
        <>
          <CardHeader className='pb-3'>
            <Skeleton className='h-5 w-32' />
            <Skeleton className='h-6 w-4/5' />
          </CardHeader>
          <CardContent className='flex-row flex-wrap gap-x-10 gap-y-2'>
            {['w-28', 'w-36'].map((width) => (
              <div key={width} className='space-y-1'>
                <Skeleton className={cn('h-5', width)} />
                <Skeleton className='h-7 w-10' />
              </div>
            ))}
          </CardContent>
        </>
      )}
    </Card>
  );
}

export function LciaResultsTable({
  rows,
  lang,
  placeholder,
}: {
  rows: LCIAResultTable[];
  lang: string;
  placeholder?: 'blank' | 'skeleton';
}) {
  const intl = useIntl();
  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(intl.formatMessage({ id: 'pages.detail.copied', defaultMessage: 'Copied' }));
    } catch {
      toast.error(
        intl.formatMessage({ id: 'pages.action.error', defaultMessage: 'Action failed' }),
      );
    }
  };
  return (
    <div className='rounded-md border' data-slot='lcia-results'>
      {rows.some(
        (row) => !row.referenceToLCIAMethodDataSet['@version'] || !row.referenceQuantityDesc,
      ) && (
        <p className='text-muted-foreground border-b px-3 py-2 text-xs'>
          {intl.formatMessage({
            id: 'pages.process.view.lciaresults.profile.missingMetadata',
            defaultMessage: 'A dash means the result does not specify the method version or unit.',
          })}
        </p>
      )}
      <Table className='max-sm:block max-sm:[&_tbody]:block max-sm:[&_tr]:grid max-sm:[&_tr]:grid-cols-[auto_minmax(0,1fr)]'>
        <TableHeader className='max-sm:sr-only'>
          <TableRow>
            <TableHead>
              {intl.formatMessage({
                id: 'pages.process.view.lciaresults.shortDescription',
                defaultMessage: 'LCIA',
              })}
            </TableHead>
            <TableHead>
              {intl.formatMessage({
                id: 'pages.process.view.lciaresults.referenceToLCIAMethodDataSetVersion',
                defaultMessage: 'Version',
              })}
            </TableHead>
            <TableHead className='text-right'>
              {intl.formatMessage({
                id: 'pages.process.view.lciaresults.meanAmount',
                defaultMessage: 'Mean amount',
              })}
            </TableHead>
            <TableHead>
              {intl.formatMessage({
                id: 'pages.process.view.lciaresults.unit',
                defaultMessage: 'Unit',
              })}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {placeholder ? (
            Array.from({ length: 6 }, (_, index) => (
              <TableRow
                key={index}
                aria-hidden='true'
                className={cn(placeholder === 'blank' && 'invisible')}
              >
                {['w-4/5', 'w-16', 'ml-auto w-24', 'w-14'].map((width, column) => (
                  <TableCell
                    key={width}
                    className={cn(
                      'h-13',
                      column < 2 && 'max-sm:col-span-2',
                      column === 1 && 'max-sm:h-5 max-sm:py-0',
                    )}
                  >
                    {placeholder === 'skeleton' && (
                      <Skeleton className={cn('h-4 max-w-full', width)} />
                    )}
                  </TableCell>
                ))}
              </TableRow>
            ))
          ) : rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={4} className='text-muted-foreground h-16 text-center text-sm'>
                {intl.formatMessage({
                  id: 'pages.table.empty',
                  defaultMessage: 'No records found',
                })}
              </TableCell>
            </TableRow>
          ) : (
            rows.map((row, idx) => (
              <TableRow
                key={`${row.referenceToLCIAMethodDataSet?.['@refObjectId'] ?? row.key}-${idx}`}
                data-row-key={`${row.referenceToLCIAMethodDataSet?.['@refObjectId'] || row.key}@${row.referenceToLCIAMethodDataSet?.['@version'] || ''}`}
              >
                <TableCell className='min-w-0 text-sm font-medium whitespace-normal wrap-anywhere max-sm:col-span-2 max-sm:pb-0'>
                  <div className='flex items-start gap-1'>
                    <span className='min-w-0'>
                      {resolveLangText(
                        row.referenceToLCIAMethodDataSet['common:shortDescription'],
                        lang,
                      ) || row.key}
                    </span>
                    <button
                      type='button'
                      className='inline-flex shrink-0 size-7 max-sm:size-9 items-center justify-center align-middle text-muted-foreground hover:text-link focus-visible:ring-2 focus-visible:ring-ring'
                      aria-label={intl.formatMessage({
                        id: 'pages.detail.copyId',
                        defaultMessage: 'Copy ID',
                      })}
                      onClick={() =>
                        void copy(row.referenceToLCIAMethodDataSet['@refObjectId'] || row.key)
                      }
                    >
                      <Copy className='size-3.5' />
                    </button>
                  </div>
                </TableCell>
                <TableCell className='text-muted-foreground text-sm tabular-nums max-sm:col-span-2 max-sm:py-0'>
                  <span className='field-label font-sans sm:hidden'>
                    {intl.formatMessage({
                      id: 'pages.table.title.version',
                      defaultMessage: 'Version',
                    })}{' '}
                  </span>
                  {row.referenceToLCIAMethodDataSet['@version'] || '-'}
                </TableCell>
                <TableCell className='min-w-0 text-right text-sm tabular-nums max-sm:text-left max-sm:pr-0'>
                  {row.meanAmount === null ||
                  row.meanAmount === undefined ||
                  String(row.meanAmount).trim() === '' ||
                  !Number.isFinite(Number(row.meanAmount)) ? (
                    '—'
                  ) : (
                    <button
                      type='button'
                      className='inline-flex items-center gap-1 hover:text-link focus-visible:ring-2 focus-visible:ring-ring min-h-8'
                      onClick={() => void copy(String(row.meanAmount))}
                      aria-label={intl.formatMessage(
                        {
                          id: 'pages.process.lcia.copyAmount',
                          defaultMessage: 'Copy exact value {value}',
                        },
                        { value: String(row.meanAmount) },
                      )}
                    >
                      <span className='sm:hidden whitespace-nowrap'>
                        <AlignedNumber value={row.meanAmount} />
                      </span>
                      <span className='hidden sm:inline'>{row.meanAmount}</span>
                      <Copy className='size-3.5 shrink-0 text-muted-foreground' />
                    </button>
                  )}
                </TableCell>
                <TableCell className='text-muted-foreground text-sm whitespace-normal wrap-anywhere max-sm:pl-1 max-sm:self-center'>
                  {resolveLangText(row.referenceQuantityDesc, lang) ||
                    intl.formatMessage({
                      id: 'pages.process.lcia.noUnit',
                      defaultMessage: 'Unit unavailable',
                    })}
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );
}

export interface ProcessLciaResultsTabProps {
  lciaResults: LCIAResultTable[];
  lciaOther?: unknown;
  lang: string;
  processId?: string;
  processVersion?: string;
  dataScope?: LcaAnalysisDataScope;
  onRecalculateStatic?: () => Promise<void>;
  recalculating?: boolean;
}

export function ProcessLciaResultsTab({
  lciaResults,
  lciaOther,
  lang,
  processId,
  processVersion,
  dataScope,
  onRecalculateStatic,
  recalculating = false,
}: ProcessLciaResultsTabProps) {
  const intl = useIntl();
  const [savedRows, setSavedRows] = useState(lciaResults);
  const [remoteRows, setRemoteRows] = useState<LCIAResultTable[] | null>(null);
  const rows = remoteRows ?? savedRows;
  const request = useRef(0);
  const [loading, setLoading] = useState(false);
  const { showSkeleton, reveal } = useLoadingSurface(loading);
  const placeholder = loading && (showSkeleton || !rows.length);
  const [queryError, setQueryError] = useState<string | null>(null);
  const [solverEvidence, setSolverEvidence] = useState<unknown>(undefined);

  const staticEvidence = useMemo(() => parseStaticLciaReport(lciaOther), [lciaOther]);
  const usePublished = shouldUsePublishedLciaResults(dataScope);
  const canQueryRemote = Boolean(processId && processVersion && dataScope);

  useEffect(() => {
    setRemoteRows(null);
    setSolverEvidence(undefined);
    setQueryError(null);
    setLoading(false);
    setSavedRows(lciaResults);
    let active = true;
    const cloned = lciaResults.map((row) => ({ ...row }));
    void getReferenceQuantityFromMethod(cloned).then(() => {
      if (active) setSavedRows(cloned);
    });
    return () => {
      active = false;
      request.current += 1;
    };
  }, [lciaResults, processId, processVersion, dataScope]);

  const refreshRemoteResults = useCallback(async () => {
    const current = ++request.current;
    setLoading(true);
    setQueryError(null);
    try {
      if (usePublished) {
        const profile = await queryPublishedProfile(processId!, processVersion!);
        if (current === request.current) setRemoteRows(profile.rows);
      } else {
        const res = await queryLcaResults({
          scope: LCA_SCOPE,
          data_scope: dataScope!,
          mode: 'process_all_impacts',
          process_id: processId!,
          process_version: processVersion!,
          allow_fallback: true,
        });
        const payload = res.data as { values?: SolverLcaImpactValueRow[] } | undefined;
        const values = Array.isArray(payload?.values) ? payload.values : [];
        const metaMap = await getLcaMethodMetaMap(values.map((v) => v.impact_id));
        if (current !== request.current) return;
        setRemoteRows(buildMergedLcaRows(lciaResults, values, metaMap));
        setSolverEvidence(res.meta?.calculation_evidence ?? null);
      }
    } catch (error) {
      if (current !== request.current) return;
      if (usePublished) {
        setQueryError(
          error instanceof ExactImpactQueryError && error.code === 'UNPUBLISHED'
            ? intl.formatMessage({
                id: 'pages.process.published.climate.missing',
                defaultMessage: 'No result for this version in the current publication',
              })
            : intl.formatMessage({
                id: 'pages.publishedResults.error',
                defaultMessage: 'Published results could not be loaded. Please retry.',
              }),
        );
        return;
      }
      const msg = isLcaFunctionInvokeError(error)
        ? error.message
        : error instanceof Error
          ? error.message
          : String(error);
      setQueryError(msg);
    } finally {
      if (current === request.current) setLoading(false);
    }
  }, [dataScope, intl, lciaResults, processId, processVersion, usePublished]);

  return (
    <div className='space-y-4'>
      <div className='flex flex-wrap items-center gap-2'>
        {onRecalculateStatic && (
          <Button
            type='button'
            variant='outline'
            size='sm'
            disabled={recalculating}
            onClick={() => void onRecalculateStatic()}
          >
            <Calculator className='mr-1.5 h-3.5 w-3.5' />
            {intl.formatMessage({
              id: 'pages.process.lca.modal.ok',
              defaultMessage: 'Run Calculation',
            })}
          </Button>
        )}
        {canQueryRemote && (
          <Button
            type='button'
            variant='outline'
            size='sm'
            disabled={loading}
            onClick={() => void refreshRemoteResults()}
          >
            <RefreshCw
              className={cn('mr-1.5 h-3.5 w-3.5', loading && 'motion-safe:animate-spin')}
            />
            {intl.formatMessage({
              id: 'pages.process.view.lciaresults.solver.reload',
              defaultMessage: 'Refresh latest calculated results',
            })}
          </Button>
        )}
      </div>

      {queryError && (
        <Alert variant='destructive'>
          <AlertDescription className='text-xs'>
            {intl.formatMessage(
              {
                id: 'pages.process.view.lciaresults.solver.error',
                defaultMessage: 'Result query failed: {message}',
              },
              { message: queryError },
            )}
          </AlertDescription>
        </Alert>
      )}

      {!queryError && (
        <div
          aria-busy={loading || undefined}
          className={cn(
            'space-y-4',
            loading && !placeholder && 'opacity-60 transition-opacity duration-150',
            reveal && 'surface-reveal',
          )}
        >
          {!placeholder && (
            <LcaCalculationEvidenceBanner
              calculationEvidence={solverEvidence}
              staticEvidence={remoteRows === null ? staticEvidence : null}
            />
          )}
          {placeholder ? (
            <ProfilePlaceholder showSkeleton={showSkeleton} />
          ) : (
            <LcaProfileSummaryCard rows={rows} lang={lang} />
          )}
          <LciaResultsTable
            rows={placeholder ? [] : rows}
            lang={lang}
            placeholder={placeholder ? (showSkeleton ? 'skeleton' : 'blank') : undefined}
          />
        </div>
      )}
    </div>
  );
}
