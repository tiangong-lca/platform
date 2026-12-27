import { ArrowLeft, Copy, Play, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import { toast } from 'sonner';
import { formatLocaleDateTime } from '@/utils/localeFormatting';
import { useNavigate } from 'react-router';
import { ResponsiveContainer, Sankey, Tooltip } from 'recharts';

import AlignedNumber from '@/components/AlignedNumber';
import { formatMetadataValue, TruncatedCell } from '@/components/shared/TruncatedCell';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  TaxonomyCascader,
  type TaxonomyNode,
  type TaxonomySelection,
} from '@/components/shared/TaxonomyCascader';
import {
  exactAnalysisProcessOptions,
  mergeAnalysisProcessRows,
  hasAmbiguousAnalysisProcesses,
} from './processAnalysisState';
import {
  formatLocalizedOption,
  loadClassificationTaxonomy,
} from '@/features/datasets/shared/datasetOptions';
import { PROCESS_TYPE_OF_DATASET_OPTIONS } from './processOptions';
import {
  buildLcaProcessOptions,
  buildLcaProcessSelectionKey,
  buildMergedLcaRows,
  formatPercent,
  getLcaMethodMetaMap,
  LCA_SCOPE,
  loadImpactOptions,
  toProgressPercent,
  toLcaRequestImpactId,
  type ImpactOption,
  type LcaAnalysisDataScope,
  type LcaProcessOption,
  type SolverLcaImpactValueRow,
} from '@/pages/Processes/Components/lcaAnalysisShared';
import {
  applyLcaContributionPathProcessMeta,
  buildLcaContributionPathModel,
  buildLcaContributionPathSankeyData,
  type LcaContributionPathModel,
  type LcaContributionPathProcessMeta,
} from '@/pages/Processes/Components/lcaContributionPath';
import {
  buildGroupedResultModel,
  type LcaGroupedResultBy,
  type LcaGroupedResultModel,
} from '@/pages/Processes/Components/lcaGroupedResults';
import { shouldUsePublishedLciaResults } from '@/pages/Processes/Components/publishedLciaResults';
import { queryPublishedProfile } from './publishedProfile';
import { getLang, getLangText } from '@/services/general/util';
import {
  getLcaContributionPathResult,
  isLcaFunctionInvokeError,
  requestOpenLcaTaskCenter,
  pollLcaJobUntilTerminal,
  queryLcaResults,
  submitLcaContributionPath,
} from '@/services/lca';
import type { LCIAResultTable } from '@/services/lciaMethods/data';
import { listProcessesForLcaAnalysis } from '@/services/processes/api';
import type { ProcessTable } from '@/services/processes/data';
import { getTeams } from '@/services/teams/api';
import {
  LcaCalculationEvidenceBanner,
  LcaProfileSummaryCard,
  LciaResultsTable,
} from './ProcessLciaResultsTab';
import {
  buildLcaImpactCompareModel,
  buildProcessVersionLabel,
  toRechartsSankeyData,
  type LcaImpactCompareModel,
} from './processOptions';

import { ExactImpactQueryError, queryExactImpactValues } from './queryExactImpactValues';

const RESULT_TABLE_CLASS =
  'max-sm:block max-sm:[&_tbody]:block max-sm:[&_tr]:grid max-sm:[&_tr]:grid-cols-[auto_minmax(0,1fr)] max-sm:[&_tr]:py-2 max-sm:[&_td:nth-child(2)]:whitespace-normal max-sm:[&_td:nth-child(2)]:wrap-anywhere';
const RESULT_VALUE_CLASS =
  'text-right text-sm tabular-nums max-sm:col-span-2 max-sm:flex max-sm:justify-between max-sm:gap-2 max-sm:py-1 max-sm:before:content-[attr(data-label)] max-sm:before:text-foreground max-sm:before:font-semibold';
const POSITIVE_BAR_COLOR = 'var(--primary)';
const NEGATIVE_BAR_COLOR = 'var(--destructive)';

function HorizontalImpactBarChart({
  data,
  unit,
  kind,
  groupedLabels,
}: {
  data: Array<{ key: string; name: string; value: number; magnitude: number }>;
  unit?: string;
  kind: 'compare' | 'grouped' | 'path';
  groupedLabels?: { netValue: string; absoluteValue: string };
}) {
  const max = data.reduce((largest, item) => Math.max(largest, item.magnitude), 0);
  return (
    <ol data-slot='mobile-impact-bars' data-testid={`${kind}-impact-bars`} className='space-y-4'>
      {data.map((item, index) => (
        <li key={item.key} className='space-y-2 text-sm'>
          <div className='flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1'>
            <span className='min-w-0 wrap-anywhere font-semibold'>
              #{index + 1}　{item.name}
            </span>
            <div className='flex flex-wrap gap-x-4 gap-y-1 tabular-nums wrap-anywhere'>
              {groupedLabels && (
                <span title={String(item.magnitude)}>
                  <span className='field-label'>{groupedLabels.absoluteValue}</span>{' '}
                  <span className='tabular-nums'>
                    <AlignedNumber value={item.magnitude} /> {unit}
                  </span>
                </span>
              )}
              <span title={String(item.value)}>
                {groupedLabels && <span className='field-label'>{groupedLabels.netValue} </span>}
                <span className='tabular-nums'>
                  <AlignedNumber value={item.value} /> {unit}
                </span>
              </span>
            </div>
          </div>
          <span aria-hidden='true' className='bg-muted block h-2 overflow-hidden rounded-sm'>
            <span
              className='block h-full'
              style={{
                width: `${toProgressPercent(max ? item.magnitude / max : 0)}%`,
                backgroundColor:
                  item.value < 0
                    ? NEGATIVE_BAR_COLOR
                    : item.value > 0
                      ? POSITIVE_BAR_COLOR
                      : 'var(--muted-foreground)',
              }}
            />
          </span>
        </li>
      ))}
    </ol>
  );
}

export function ProcessAnalysisPage() {
  const intl = useIntl();
  const resultLabels = {
    value: intl.formatMessage({
      id: 'pages.process.lca.analysis.table.value',
      defaultMessage: 'Impact value',
    }),
    share: intl.formatMessage({
      id: 'pages.process.lca.analysis.table.share',
      defaultMessage: 'Absolute share',
    }),
    cumulativeShare: intl.formatMessage({
      id: 'pages.process.lca.analysis.table.cumulativeShare',
      defaultMessage: 'Cumulative share',
    }),
    processCount: intl.formatMessage({
      id: 'pages.process.lca.page.grouped.table.processCount',
      defaultMessage: 'Processes',
    }),
    netValue: intl.formatMessage({
      id: 'pages.process.lca.page.grouped.table.netValue',
      defaultMessage: 'Net impact value',
    }),
    absoluteValue: intl.formatMessage({
      id: 'pages.process.lca.page.grouped.table.absoluteValue',
      defaultMessage: 'Absolute magnitude',
    }),
  };
  function formatError(error: unknown, fallback: string) {
    if (error instanceof ExactImpactQueryError && error.code === 'UNPUBLISHED') {
      return {
        missing: error.missing,
        message: intl.formatMessage({
          id: 'pages.process.lca.analysis.error.unpublishedSelection',
          defaultMessage:
            'The current publication lacks results for one or more selected versions. Change the selection and try again.',
        }),
      };
    }
    if (error instanceof ExactImpactQueryError && error.code === 'PUBLICATION') {
      return intl.formatMessage({
        id: 'pages.publishedResults.error',
        defaultMessage: 'Published results could not be loaded. Please retry.',
      });
    }
    if (error instanceof ExactImpactQueryError && error.code === 'UNIT')
      return intl.formatMessage({
        id: 'pages.process.lca.analysis.error.unitMismatch',
        defaultMessage:
          'The impact units are missing or inconsistent. Check the impact category and process versions.',
      });
    if (isLcaFunctionInvokeError(error)) {
      switch (error.code) {
        case 'SNAPSHOT_BUILD_FAILED':
          return {
            pending: false,
            message: intl.formatMessage({
              id: 'pages.process.lca.analysis.error.snapshotFailed',
              defaultMessage:
                'The calculation snapshot failed to build. Check the task center for details before retrying.',
            }),
          };
        case 'all_unit_result_queued':
          return {
            pending: true,
            message: intl.formatMessage({
              id: 'pages.process.lca.analysis.error.solveQueued',
              defaultMessage:
                'The calculation is queued. Check the task center and rerun the analysis when it finishes.',
            }),
          };
        case 'process_version_not_in_snapshot':
          return intl.formatMessage({
            id: 'pages.process.lca.analysis.error.versionMissing',
            defaultMessage:
              'The snapshot lacks the selected process version. Choose another version or data scope.',
          });
        case 'snapshot_build_queued':
          return {
            pending: true,
            message: intl.formatMessage({
              id: 'pages.process.lca.analysis.error.snapshotBuilding',
              defaultMessage:
                'Snapshot build is still running. Wait for it to finish, then rerun the analysis.',
            }),
          };
        case 'no_ready_snapshot':
        case 'snapshot_not_ready':
          return intl.formatMessage({
            id: 'pages.process.lca.analysis.error.noReadySnapshot',
            defaultMessage: 'No snapshot is ready for the selected data scope.',
          });
        case 'snapshot_stale_rebuild_required':
          return intl.formatMessage({
            id: 'pages.process.lca.analysis.error.snapshotStale',
            defaultMessage:
              'The snapshot for the selected data scope is stale. Rebuild it before rerunning the analysis.',
          });
      }
    }
    return fallback;
  }

  const lang = getLang(intl.locale);
  const navigate = useNavigate();

  const [dataScope, setDataScope] = useState<LcaAnalysisDataScope>('public_plus_owner_draft');
  const [activeTab, setActiveTab] = useState<'profile' | 'compare' | 'grouped' | 'path'>('profile');
  const [searchKeyword, setSearchKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [classification, setClassification] = useState<TaxonomySelection>({
    ids: [],
    values: [],
    labels: [],
  });
  const [taxonomyOptions, setTaxonomyOptions] = useState<TaxonomyNode[]>([]);
  const [knownProcessRows, setKnownProcessRows] = useState<ProcessTable[]>([]);
  const processRequestRef = useRef(0);
  const initializedScopeRef = useRef(false);
  const [processRows, setProcessRows] = useState<ProcessTable[]>([]);
  const [processTotal, setProcessTotal] = useState(0);
  const [loadingProcesses, setLoadingProcesses] = useState(true);
  const [processLoadError, setProcessLoadError] = useState<string | null>(null);

  const [impactOptions, setImpactOptions] = useState<ImpactOption[]>([]);
  const [teamNameMap, setTeamNameMap] = useState<Map<string, string>>(() => new Map());

  // Selections
  const [singleProcessId, setSingleProcessId] = useState('');
  const [selectedProcessIds, setSelectedProcessIds] = useState<string[]>([]);
  const [impactId, setImpactId] = useState('');
  const [groupBy, setGroupBy] = useState<LcaGroupedResultBy>('location');

  // Contribution path parameters
  const [pathAmount, setPathAmount] = useState('1');
  const [maxDepth, setMaxDepth] = useState('4');
  const [topKChildren, setTopKChildren] = useState('5');
  const [cutoffShare, setCutoffShare] = useState('0.01');
  const [maxNodes, setMaxNodes] = useState('80');

  // Results
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState<
    string | { message: string; pending: boolean } | { message: string; missing: string[] } | null
  >(null);
  const detail = typeof runError === 'object' ? runError : null;
  const taskNotice = detail && 'pending' in detail ? detail : null;
  const missing = detail && 'missing' in detail ? detail.missing : [];
  const [profileRows, setProfileRows] = useState<LCIAResultTable[] | null>(null);
  const [profileEvidence, setProfileEvidence] = useState<unknown>(undefined);
  const resultSummary = useRef<HTMLDivElement>(null);
  const runFeedback = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (runError) runFeedback.current?.scrollIntoView?.({ block: 'nearest' });
  }, [runError]);
  const [compareModel, setCompareModel] = useState<LcaImpactCompareModel | null>(null);
  const [groupedModel, setGroupedModel] = useState<LcaGroupedResultModel | null>(null);
  const [pathModel, setPathModel] = useState<LcaContributionPathModel | null>(null);

  const revealResults = () => {
    resultSummary.current!.focus({ preventScroll: true });
    resultSummary.current!.scrollIntoView?.({ block: 'start' });
  };
  useEffect(() => {
    if (compareModel && resultSummary.current) revealResults();
  }, [compareModel]);

  const copyProcessId = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id);
      toast.success(intl.formatMessage({ id: 'pages.detail.copied', defaultMessage: 'Copied' }));
    } catch {
      toast.error(
        intl.formatMessage({ id: 'pages.action.error', defaultMessage: 'Action failed' }),
      );
    }
  };

  const processOptions = useMemo(() => exactAnalysisProcessOptions(processRows), [processRows]);
  const knownOptions = useMemo(
    () => exactAnalysisProcessOptions(knownProcessRows),
    [knownProcessRows],
  );
  const offPage = selectedProcessIds.filter(
    (key) => !processOptions.some((item) => item.selectionKey === key),
  );
  // Searching narrows the single-process picker without replacing a chosen reference.
  const pickerOptions = searchKeyword || classification.ids.length ? processOptions : knownOptions;
  const versionLabel = useMemo(() => buildProcessVersionLabel(knownOptions), [knownOptions]);
  const candidateKey = JSON.stringify([lang, dataScope, searchKeyword, classification.ids]);
  const candidateKeyRef = useRef(candidateKey);
  candidateKeyRef.current = candidateKey;
  const analysisKey = JSON.stringify([
    candidateKey,
    activeTab,
    singleProcessId,
    selectedProcessIds,
    impactId,
    groupBy,
    pathAmount,
    maxDepth,
    topKChildren,
    cutoffShare,
    maxNodes,
  ]);
  const analysisKeyRef = useRef(analysisKey);
  analysisKeyRef.current = analysisKey;
  const analysisRequestRef = useRef(0);
  const [queryMeta, setQueryMeta] = useState<{
    snapshotId?: string;
    resultId?: string;
    source?: string;
    computedAt?: string;
    impactUnit?: string;
    impactLabel?: string;
    calculationEvidence?: unknown;
  } | null>(null);
  const beginRun = () => {
    const request = ++analysisRequestRef.current;
    return () => analysisKeyRef.current === analysisKey && request === analysisRequestRef.current;
  };
  useEffect(() => {
    setKnownProcessRows([]);
    setProcessRows([]);
    setSingleProcessId('');
    setSelectedProcessIds([]);
    initializedScopeRef.current = false;
  }, [dataScope]);
  useEffect(() => {
    setProfileRows(null);
    setProfileEvidence(undefined);
    setCompareModel(null);
    setGroupedModel(null);
    setPathModel(null);
    setQueryMeta(null);
    setRunError(null);
    setRunning(false);
    return () => {
      analysisRequestRef.current += 1;
    };
  }, [analysisKey]);
  useEffect(() => {
    let active = true;
    void loadClassificationTaxonomy('Process', lang).then((nodes) => {
      if (active) setTaxonomyOptions(nodes);
    });
    return () => {
      active = false;
    };
  }, [lang]);
  const processOptionMap = useMemo(
    () => new Map(knownOptions.map((opt) => [opt.selectionKey, opt])),
    [knownOptions],
  );
  const selectedSingle = processOptionMap.get(singleProcessId);
  const singleLabel = selectedSingle && `${selectedSingle.name} (${versionLabel(selectedSingle)})`;
  const processRowMap = useMemo(
    () =>
      new Map(
        knownProcessRows.map((row) => [buildLcaProcessSelectionKey(row.id, row.version), row]),
      ),
    [knownProcessRows],
  );
  const selectedImpact = useMemo(
    () => impactOptions.find((opt) => opt.value === impactId),
    [impactId, impactOptions],
  );

  const loadImpactsAndTeams = useCallback(
    async (isCurrent: () => boolean) => {
      const [impacts, teamsRes] = await Promise.all([
        loadImpactOptions(lang).catch(() => [] as ImpactOption[]),
        getTeams().catch(() => ({ data: [] })),
      ]);
      if (!isCurrent()) return;
      setImpactOptions(impacts);
      if (impacts.length > 0) {
        setImpactId((current) => current || impacts[0].value);
      }
      const nextTeams = new Map<string, string>();
      for (const team of (teamsRes.data ?? []) as Array<{
        id?: string;
        json?: { title?: unknown };
      }>) {
        if (team.id) {
          const label = getLangText(team.json?.title, lang);
          nextTeams.set(team.id, label && label !== '-' ? label : team.id);
        }
      }
      setTeamNameMap(nextTeams);
    },
    [lang],
  );

  const loadProcesses = useCallback(async () => {
    const request = ++processRequestRef.current;
    const isCurrent = () =>
      request === processRequestRef.current && candidateKeyRef.current === candidateKey;
    setLoadingProcesses(true);
    setProcessLoadError(null);
    try {
      const res = await listProcessesForLcaAnalysis(
        {
          current: page,
          pageSize,
          ...(classification.ids.length
            ? {
                classification: [
                  {
                    scope: 'classification' as const,
                    path: classification.ids,
                    code: classification.ids[classification.ids.length - 1],
                  },
                ],
              }
            : {}),
        },
        lang,
        dataScope,
        searchKeyword,
      );
      if (!isCurrent()) return;
      if (!res.success) {
        setProcessRows([]);
        setProcessTotal(0);
        setProcessLoadError(
          intl.formatMessage({
            id: 'pages.process.lca.page.processes.loadFailed',
            defaultMessage: 'Failed to load processes for analysis.',
          }),
        );
        return;
      }
      setProcessRows(res.data);
      setProcessTotal(res.total ?? res.data.length);
      setKnownProcessRows((known) => mergeAnalysisProcessRows(known, res.data));
      if (!initializedScopeRef.current && res.data.length > 0) {
        initializedScopeRef.current = true;
        // Keep all versions in the picker, but start with at most one per process.
        const initial = buildLcaProcessOptions(res.data);
        setSingleProcessId(initial[0].selectionKey);
        setSelectedProcessIds(initial.slice(0, 5).map((option) => option.selectionKey));
      }
    } catch {
      if (!isCurrent()) return;
      setProcessRows([]);
      setProcessTotal(0);
      setProcessLoadError(
        intl.formatMessage({
          id: 'pages.process.lca.page.processes.loadFailed',
          defaultMessage: 'Failed to load processes for analysis.',
        }),
      );
    } finally {
      if (isCurrent()) setLoadingProcesses(false);
    }
  }, [candidateKey, classification.ids, dataScope, intl, lang, page, pageSize, searchKeyword]);

  useEffect(() => {
    let active = true;
    void loadImpactsAndTeams(() => active);
    return () => {
      active = false;
    };
  }, [loadImpactsAndTeams]);

  useEffect(() => {
    void loadProcesses();
    return () => {
      processRequestRef.current += 1;
    };
  }, [loadProcesses]);

  const toggleProcessSelection = (id: string, checked: boolean) => {
    setSelectedProcessIds((prev) =>
      checked ? [...new Set([...prev, id])] : prev.filter((item) => item !== id),
    );
  };

  const runProfile = async () => {
    setProfileRows(null);
    setProfileEvidence(undefined);
    setQueryMeta(null);
    const selected = processOptionMap.get(singleProcessId);
    if (!selected) {
      setRunError(
        intl.formatMessage({
          id: 'pages.process.lca.error.processRequired',
          defaultMessage: 'Please select a process',
        }),
      );
      return;
    }
    const isCurrent = beginRun();
    setRunning(true);
    setRunError(null);
    try {
      if (shouldUsePublishedLciaResults(dataScope)) {
        const profile = await queryPublishedProfile(selected.processId, selected.version);
        if (!isCurrent()) return;
        setProfileRows(profile.rows);
        setQueryMeta(profile.meta);
      } else {
        const res = await queryLcaResults({
          scope: LCA_SCOPE,
          data_scope: dataScope,
          mode: 'process_all_impacts',
          process_id: selected.processId,
          process_version: selected.version,
          allow_fallback: false,
        });
        const payload = res.data as { values?: SolverLcaImpactValueRow[] } | undefined;
        const values = payload?.values;
        if (
          !Array.isArray(values) ||
          !values.length ||
          values.some((v) => !Number.isFinite(v?.value))
        ) {
          throw new ExactImpactQueryError('VALUE');
        }
        const metaMap = await getLcaMethodMetaMap(values.map((v) => v.impact_id));
        if (!isCurrent()) return;
        setProfileRows(buildMergedLcaRows([], values, metaMap));
        setProfileEvidence(res.meta?.calculation_evidence ?? null);
        setQueryMeta({
          snapshotId: res.snapshot_id,
          resultId: res.result_id,
          source: res.source,
          computedAt: res.meta?.computed_at,
        });
      }
    } catch (error) {
      if (!isCurrent()) return;
      setRunError(
        formatError(
          error,
          intl.formatMessage({
            id: 'pages.process.lca.page.profile.runFailed',
            defaultMessage: 'Failed to load the LCIA profile.',
          }),
        ),
      );
    } finally {
      if (isCurrent()) setRunning(false);
    }
  };

  const runCompare = async () => {
    setCompareModel(null);
    setQueryMeta(null);
    if (!impactId) {
      setRunError(
        intl.formatMessage({
          id: 'pages.process.lca.analysis.validation.impactRequired',
          defaultMessage: 'Please select an impact category.',
        }),
      );
      return;
    }
    const chosen = selectedProcessIds
      .map((id) => processOptionMap.get(id))
      .filter((item): item is LcaProcessOption => Boolean(item));
    if (chosen.length === 0) {
      setRunError(
        intl.formatMessage({
          id: 'pages.process.lca.analysis.validation.processRequired',
          defaultMessage: 'Please select at least one process.',
        }),
      );
      return;
    }
    if (hasAmbiguousAnalysisProcesses(chosen)) {
      setRunError(
        intl.formatMessage({
          id: 'pages.process.lca.analysis.validation.ambiguousVersions',
          defaultMessage: 'Select only one version of each process for this analysis.',
        }),
      );
      return;
    }
    const isCurrent = beginRun();
    setQueryMeta(null);
    setRunning(true);
    setRunError(null);
    try {
      const { values, meta, unit } = await queryExactImpactValues({
        processes: chosen,
        impactId: toLcaRequestImpactId(impactId, dataScope),
        expectedUnit: selectedImpact?.unit,
        dataScope,
        isCurrent,
      });
      if (!isCurrent()) return;
      setQueryMeta({
        ...meta,
        impactUnit: unit,
        impactLabel: selectedImpact?.label,
      });
      setCompareModel(buildLcaImpactCompareModel(chosen, values));
    } catch (error) {
      if (!isCurrent()) return;
      setRunError(
        formatError(
          error,
          intl.formatMessage({
            id: 'pages.process.lca.analysis.message.runFailed',
            defaultMessage: 'Failed to run impact analysis.',
          }),
        ),
      );
    } finally {
      if (isCurrent()) setRunning(false);
    }
  };

  const runGrouped = async () => {
    setGroupedModel(null);
    setQueryMeta(null);
    if (!impactId) {
      setRunError(
        intl.formatMessage({
          id: 'pages.process.lca.analysis.validation.impactRequired',
          defaultMessage: 'Please select an impact category.',
        }),
      );
      return;
    }
    const chosenOptions = selectedProcessIds
      .map((id) => processOptionMap.get(id))
      .filter((item): item is LcaProcessOption => Boolean(item));
    const chosenRows = selectedProcessIds
      .map((id) => processRowMap.get(id))
      .filter((item): item is ProcessTable => Boolean(item));
    if (chosenOptions.length === 0 || chosenRows.length === 0) {
      setRunError(
        intl.formatMessage({
          id: 'pages.process.lca.analysis.validation.processRequired',
          defaultMessage: 'Please select at least one process.',
        }),
      );
      return;
    }
    if (hasAmbiguousAnalysisProcesses(chosenOptions)) {
      setRunError(
        intl.formatMessage({
          id: 'pages.process.lca.analysis.validation.ambiguousVersions',
          defaultMessage: 'Select only one version of each process for this analysis.',
        }),
      );
      return;
    }
    const isCurrent = beginRun();
    setQueryMeta(null);
    setRunning(true);
    setRunError(null);
    try {
      const { values, meta, unit } = await queryExactImpactValues({
        processes: chosenOptions,
        impactId: toLcaRequestImpactId(impactId, dataScope),
        expectedUnit: selectedImpact?.unit,
        dataScope,
        isCurrent,
      });
      if (!isCurrent()) return;
      setQueryMeta({
        ...meta,
        impactUnit: unit,
        impactLabel: selectedImpact?.label,
      });
      setGroupedModel(
        buildGroupedResultModel(chosenRows, values, {
          groupBy,
          lang,
          teamNameMap,
          unknownGroupLabel: intl.formatMessage({
            id: 'pages.process.lca.page.grouped.groupLabel.unknown',
            defaultMessage: 'Unknown',
          }),
          noTeamLabel: intl.formatMessage({
            id: 'pages.process.lca.page.grouped.groupLabel.noTeam',
            defaultMessage: 'No team',
          }),
        }),
      );
    } catch (error) {
      if (!isCurrent()) return;
      setRunError(
        formatError(
          error,
          intl.formatMessage({
            id: 'pages.process.lca.page.grouped.runFailed',
            defaultMessage: 'Failed to run grouped analysis.',
          }),
        ),
      );
    } finally {
      if (isCurrent()) setRunning(false);
    }
  };

  const runContributionPath = async () => {
    const selected = processOptionMap.get(singleProcessId);
    const parsedAmount = Number(pathAmount);
    if (!selected) {
      setRunError(
        intl.formatMessage({
          id: 'pages.process.lca.error.processRequired',
          defaultMessage: 'Please select a process',
        }),
      );
      return;
    }
    if (!impactId) {
      setRunError(
        intl.formatMessage({
          id: 'pages.process.lca.analysis.validation.impactRequired',
          defaultMessage: 'Please select an impact category.',
        }),
      );
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount === 0) {
      setRunError(
        intl.formatMessage({
          id: 'pages.process.lca.page.path.validation.amountRequired',
          defaultMessage: 'Please enter a non-zero amount.',
        }),
      );
      return;
    }

    const options = {
      max_depth: Number(maxDepth),
      top_k_children: Number(topKChildren),
      cutoff_share: Number(cutoffShare),
      max_nodes: Number(maxNodes),
    };
    const bounded = (n: number, min: number, max: number) =>
      Number.isInteger(n) && n >= min && n <= max;
    if (
      !bounded(options.max_depth, 1, 8) ||
      !bounded(options.top_k_children, 1, 20) ||
      !bounded(options.max_nodes, 10, 2000) ||
      !cutoffShare.trim() ||
      !Number.isFinite(options.cutoff_share) ||
      options.cutoff_share < 0 ||
      options.cutoff_share > 1
    ) {
      setRunError(
        intl.formatMessage({
          id: 'pages.process.lca.analysis.error.pathOptions',
          defaultMessage:
            'Use whole numbers for depth (1\u20138), children (1\u201320) and nodes (10\u20132000). The cutoff share must be between 0 and 1.',
        }),
      );
      return;
    }

    const isCurrent = beginRun();
    setQueryMeta(null);
    setRunning(true);
    setRunError(null);
    try {
      const submitted = await submitLcaContributionPath({
        scope: LCA_SCOPE,
        data_scope: dataScope,
        process_id: selected.processId,
        process_version: selected.version,
        impact_id: toLcaRequestImpactId(impactId, dataScope),
        amount: parsedAmount,
        options,
      });

      if (!isCurrent()) return;
      if (submitted.mode === 'snapshot_building') {
        setRunError({
          pending: true,
          message: intl.formatMessage(
            {
              id: 'pages.process.lca.analysis.error.snapshotBuildingWithJob',
              defaultMessage:
                'Snapshot build job {jobId} is still running. Wait for it to finish, then rerun the analysis.',
            },
            { jobId: submitted.build_job_id },
          ),
        });
        return;
      }

      let resultId = submitted.mode === 'cache_hit' ? submitted.result_id : '';
      if (submitted.mode !== 'cache_hit') {
        const terminal = await pollLcaJobUntilTerminal(submitted.job_id);
        if (!isCurrent()) return;
        if (terminal.status === 'failed' || terminal.status === 'stale') {
          setRunError(
            intl.formatMessage({
              id: 'pages.process.lca.page.path.jobFailed',
              defaultMessage: 'Contribution path analysis failed.',
            }),
          );
          return;
        }
        resultId = terminal.result?.result_id ?? '';
      }

      if (!resultId) {
        setRunError(
          intl.formatMessage({
            id: 'pages.process.lca.page.path.jobMissingResult',
            defaultMessage: 'Contribution path analysis finished without a result.',
          }),
        );
        return;
      }

      const resultRes = await getLcaContributionPathResult(resultId);
      if (!isCurrent()) return;
      const rawModel = buildLcaContributionPathModel(resultRes.data);
      if (!rawModel) {
        setRunError(
          intl.formatMessage({
            id: 'pages.process.lca.page.path.invalidPayload',
            defaultMessage: 'Unexpected contribution path payload returned from the analysis API.',
          }),
        );
        return;
      }

      const metaMap = new Map<string, LcaContributionPathProcessMeta>();
      for (const opt of knownOptions) {
        metaMap.set(opt.processId, { label: opt.name, version: opt.version });
      }
      metaMap.set(selected.processId, { label: selected.name, version: selected.version });
      setQueryMeta({
        snapshotId: resultRes.snapshot_id,
        resultId,
        source: rawModel.source,
        computedAt: rawModel.summary.computedAt,
      });
      setPathModel(applyLcaContributionPathProcessMeta(rawModel, metaMap));
    } catch (error) {
      if (!isCurrent()) return;
      setRunError(
        formatError(
          error,
          intl.formatMessage({
            id: 'pages.process.lca.page.path.runFailed',
            defaultMessage: 'Failed to run contribution path analysis.',
          }),
        ),
      );
    } finally {
      if (isCurrent()) setRunning(false);
    }
  };

  const pathSankeyRaw = useMemo(
    () => (pathModel ? buildLcaContributionPathSankeyData(pathModel) : null),
    [pathModel],
  );
  const pathSankeyData = useMemo(
    () => (pathSankeyRaw ? toRechartsSankeyData(pathSankeyRaw) : null),
    [pathSankeyRaw],
  );

  const totalPages = Math.max(1, Math.ceil(processTotal / pageSize));

  return (
    <div className='space-y-4'>
      {/* Header */}
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div className='space-y-1'>
          <div className='flex items-center gap-2'>
            <Button type='button' variant='outline' onClick={() => navigate('/mydata/processes')}>
              <ArrowLeft className='size-4' />
              {intl.formatMessage({
                id: 'pages.process.lca.page.action.back',
                defaultMessage: 'Back to processes',
              })}
            </Button>
            <h1 className='text-lg font-semibold'>
              {intl.formatMessage({
                id: 'pages.process.lca.page.title',
                defaultMessage: 'LCA Analysis',
              })}
            </h1>
          </div>
          <p className='text-muted-foreground max-w-2xl text-sm leading-relaxed'>
            {intl.formatMessage({
              id: 'pages.process.lca.page.description',
              defaultMessage:
                'Compare processes, group results or trace contributions for the selected impact category.',
            })}
          </p>
        </div>

        <div className='flex flex-wrap items-center gap-2'>
          <Select
            value={dataScope}
            onValueChange={(next) => {
              setDataScope(next as LcaAnalysisDataScope);
              setPage(1);
              setProfileRows(null);
              setCompareModel(null);
              setGroupedModel(null);
              setPathModel(null);
            }}
          >
            <SelectTrigger
              className='h-9 w-auto min-w-[12rem] max-w-[20rem] shrink-0'
              aria-label={intl.formatMessage({
                id: 'pages.process.lca.page.dataScope.label',
                defaultMessage: 'Data scope',
              })}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='public_plus_owner_draft'>
                {intl.formatMessage({
                  id: 'pages.process.lca.page.dataScope.option.publicPlusOwnerDraft',
                  defaultMessage: 'Public data + my drafts',
                })}
              </SelectItem>
              <SelectItem value='current_user'>
                {intl.formatMessage({
                  id: 'pages.process.lca.page.dataScope.option.currentUser',
                  defaultMessage: 'Current user data',
                })}
              </SelectItem>
              <SelectItem value='open_data'>
                {intl.formatMessage({
                  id: 'pages.process.lca.page.dataScope.option.openData',
                  defaultMessage: 'Open data',
                })}
              </SelectItem>
              <SelectItem value='all_data'>
                {intl.formatMessage({
                  id: 'pages.process.lca.page.dataScope.option.allData',
                  defaultMessage: 'All data',
                })}
              </SelectItem>
            </SelectContent>
          </Select>

          <Button
            type='button'
            variant='outline'
            disabled={loadingProcesses}
            onClick={() => void loadProcesses()}
          >
            <RefreshCw className='size-4' />
            {intl.formatMessage({
              id: 'pages.process.lca.page.action.refresh',
              defaultMessage: 'Refresh options',
            })}
          </Button>
        </div>
      </div>

      {/* Process selection card */}
      <Card className='gap-3 p-4'>
        <CardHeader className='flex-row flex-wrap items-baseline gap-x-3 gap-y-1'>
          <CardTitle className='text-base'>
            {intl.formatMessage({
              id: 'pages.process.lca.page.processes.title',
              defaultMessage: 'Analysis inputs',
            })}
          </CardTitle>
          <CardDescription
            aria-live='polite'
            className='flex flex-wrap items-baseline gap-x-2 text-sm tabular-nums'
          >
            {!loadingProcesses && !processLoadError && (
              <>
                <span>
                  {intl.formatMessage(
                    {
                      id: 'pages.process.lca.page.processes.count',
                      defaultMessage: '{count, plural, one {# match} other {# matches}}',
                    },
                    { count: processTotal },
                  )}
                </span>
                <span aria-hidden='true'>·</span>
              </>
            )}
            <span className='text-link font-medium'>
              {intl.formatMessage(
                {
                  id: 'pages.process.lca.page.compare.selectionHint',
                  defaultMessage: '{selectedCount} selected across pages',
                },
                { selectedCount: selectedProcessIds.length },
              )}
            </span>
            {!loadingProcesses && offPage.length > 0 && (
              <span>
                {intl.formatMessage(
                  {
                    id: 'pages.process.lca.page.compare.offPage',
                    defaultMessage: '{count} outside this page',
                  },
                  { count: offPage.length },
                )}
              </span>
            )}
          </CardDescription>
        </CardHeader>
        <CardContent className='space-y-3'>
          <div
            data-slot='analysis-toolbar'
            className='flex flex-wrap items-center justify-between gap-2 [&_button]:min-h-9'
          >
            <Input
              className='min-w-[min(100%,12rem)] flex-1'
              aria-label={intl.formatMessage({
                id: 'pages.process.lca.page.processes.searchLabel',
                defaultMessage: 'Process search',
              })}
              placeholder={intl.formatMessage({
                id: 'pages.process.lca.page.processes.searchPlaceholder',
                defaultMessage: 'Search processes in the selected data scope',
              })}
              value={searchKeyword}
              onChange={(e) => {
                setSearchKeyword(e.target.value);
                setPage(1);
              }}
            />
            <div className='flex flex-wrap items-center gap-2'>
              <TaxonomyCascader
                clearRequiresConfirmation
                options={taxonomyOptions}
                value={classification}
                onChange={(next) => {
                  setClassification(next);
                  setPage(1);
                }}
                placeholder={intl.formatMessage({
                  id: 'pages.table.title.classification',
                  defaultMessage: 'Classification',
                })}
                className='w-40'
              />
              <Select
                value={String(pageSize)}
                onValueChange={(value) => {
                  setPageSize(Number(value));
                  setPage(1);
                }}
              >
                <SelectTrigger
                  aria-label={intl.formatMessage({
                    id: 'pages.table.pagination.pageSize',
                    defaultMessage: 'Results per page',
                  })}
                  className='w-24'
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[20, 50, 100].map((size) => (
                    <SelectItem key={size} value={String(size)}>
                      {size}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                type='button'
                variant='outline'
                size='sm'
                disabled={loadingProcesses || processOptions.length === 0}
                onClick={() =>
                  setSelectedProcessIds((known) => [
                    ...new Set([...known, ...processOptions.map((o) => o.selectionKey)]),
                  ])
                }
              >
                {intl.formatMessage({
                  id: 'pages.process.lca.analysis.action.selectAllVisible',
                  defaultMessage: 'Select all visible',
                })}
              </Button>
              <Button
                type='button'
                variant='outline'
                size='sm'
                onClick={() => {
                  initializedScopeRef.current = true;
                  setSelectedProcessIds([]);
                }}
              >
                {intl.formatMessage({
                  id: 'pages.process.lca.analysis.action.clearSelection',
                  defaultMessage: 'Clear selection',
                })}
              </Button>
              <div className='flex max-w-full flex-wrap items-center gap-2 max-sm:w-full max-sm:justify-between max-sm:gap-1 max-sm:[&>button]:px-2'>
                <Button
                  type='button'
                  variant='outline'
                  size='sm'
                  disabled={loadingProcesses || page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  {intl.formatMessage({
                    id: 'pages.process.lca.page.processes.action.previousPage',
                    defaultMessage: 'Previous page',
                  })}
                </Button>
                <span className='text-muted-foreground text-xs tabular-nums'>
                  {page} / {totalPages}
                </span>
                <Button
                  type='button'
                  variant='outline'
                  size='sm'
                  disabled={loadingProcesses || page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  {intl.formatMessage({
                    id: 'pages.process.lca.page.processes.action.nextPage',
                    defaultMessage: 'Next page',
                  })}
                </Button>
              </div>
            </div>
          </div>

          {loadingProcesses ? (
            <p
              role='status'
              className='text-muted-foreground flex items-center justify-center gap-2 py-5 text-sm'
            >
              <RefreshCw className='size-4 motion-safe:animate-spin' aria-hidden='true' />
              {intl.formatMessage({
                id: 'pages.process.lca.page.processes.loading',
                defaultMessage: 'Loading processes…',
              })}
            </p>
          ) : processLoadError ? (
            <Alert variant='destructive'>
              <AlertDescription className='text-xs'>{processLoadError}</AlertDescription>
            </Alert>
          ) : processOptions.length === 0 ? (
            <p className='text-muted-foreground py-3 text-center text-xs'>
              {intl.formatMessage({
                id: 'pages.process.lca.page.processes.empty',
                defaultMessage: 'No processes are available for the selected data scope.',
              })}
            </p>
          ) : (
            <div className='rounded-md border [&>[data-slot=table-container]]:max-h-64'>
              <Table className='table-fixed max-xl:[&_col:not(:first-child)]:hidden max-xl:[&_tr>*:not(:first-child):not(:nth-child(3))]:hidden [&_thead]:sticky [&_thead]:top-0 [&_thead]:z-10 [&_thead]:bg-muted [&_tr[data-state=selected]>td:first-child]:shadow-[inset_3px_0_0_var(--primary)]'>
                <colgroup>
                  <col style={{ width: '2.5rem' }} />
                  <col style={{ width: '4.5rem' }} />
                  <col />
                  <col style={{ width: '8.5rem' }} />
                  <col style={{ width: '7rem' }} />
                  <col style={{ width: '11.5rem' }} />
                  <col style={{ width: '8.25rem' }} />
                </colgroup>
                <TableHeader>
                  <TableRow>
                    <TableHead className='w-10' />
                    <TableHead className='text-center'>
                      <TruncatedCell as='span' className='block'>
                        {intl.formatMessage({
                          id: 'pages.table.title.index',
                          defaultMessage: 'Index',
                        })}
                      </TruncatedCell>
                    </TableHead>
                    <TableHead>
                      <TruncatedCell as='span' className='block'>
                        {intl.formatMessage({
                          id: 'pages.table.title.name',
                          defaultMessage: 'Name',
                        })}
                      </TruncatedCell>
                    </TableHead>
                    <TableHead>
                      <TruncatedCell as='span' className='block'>
                        {intl.formatMessage({
                          id: 'pages.process.location',
                          defaultMessage: 'Location',
                        })}
                      </TruncatedCell>
                    </TableHead>
                    <TableHead>
                      <TruncatedCell as='span' className='block'>
                        {intl.formatMessage({
                          id: 'pages.process.referenceYear',
                          defaultMessage: 'Reference year',
                        })}
                      </TruncatedCell>
                    </TableHead>
                    <TableHead>
                      <TruncatedCell as='span' className='block'>
                        {intl.formatMessage({
                          id: 'pages.table.filter.all.datasetType',
                          defaultMessage: 'Type of data set',
                        })}
                      </TruncatedCell>
                    </TableHead>
                    <TableHead>
                      <TruncatedCell as='span' className='block'>
                        {intl.formatMessage({
                          id: 'pages.table.title.version',
                          defaultMessage: 'Version',
                        })}
                      </TruncatedCell>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {processOptions.map((opt, idx) => (
                    <TableRow
                      key={opt.selectionKey}
                      data-state={
                        selectedProcessIds.includes(opt.selectionKey) ? 'selected' : undefined
                      }
                    >
                      <TableCell>
                        <Checkbox
                          aria-label={`${intl.formatMessage({
                            id: 'pages.button.select',
                            defaultMessage: 'Select',
                          })} ${opt.name} (${versionLabel(opt)})`}
                          checked={selectedProcessIds.includes(opt.selectionKey)}
                          onCheckedChange={(checked) =>
                            toggleProcessSelection(opt.selectionKey, Boolean(checked))
                          }
                        />
                      </TableCell>
                      <TableCell className='text-muted-foreground text-center text-sm tabular-nums'>
                        {(page - 1) * pageSize + idx + 1}
                      </TableCell>
                      <TableCell className='max-w-0'>
                        <TruncatedCell
                          text={opt.name}
                          className='text-sm font-medium max-xl:whitespace-normal max-xl:wrap-anywhere max-xl:overflow-visible'
                        />
                        <span className='text-muted-foreground mt-1 block text-xs tabular-nums whitespace-normal wrap-anywhere xl:hidden'>
                          <span>{versionLabel(opt)}</span>
                          {[opt.location, opt.referenceYear].map((value) =>
                            value && value !== '-' ? ' · ' + value : null,
                          )}
                        </span>
                      </TableCell>
                      <TableCell className='max-w-0'>
                        <TruncatedCell
                          text={formatMetadataValue(opt.location)}
                          fallback='—'
                          className='text-foreground/85 text-sm'
                        />
                      </TableCell>
                      <TableCell className='max-w-0'>
                        <TruncatedCell
                          text={formatMetadataValue(opt.referenceYear)}
                          fallback='—'
                          className='text-foreground/85 text-sm tabular-nums'
                        />
                      </TableCell>
                      <TableCell className='max-w-0'>
                        <TruncatedCell
                          text={formatMetadataValue(
                            formatLocalizedOption(
                              PROCESS_TYPE_OF_DATASET_OPTIONS,
                              opt.typeOfDataSet,
                              intl,
                            ),
                          )}
                          fallback='—'
                          className='text-foreground/85 text-sm'
                        />
                      </TableCell>
                      <TableCell className='text-sm tabular-nums whitespace-normal wrap-anywhere'>
                        {versionLabel(opt)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {runError && (
        <Alert
          ref={runFeedback}
          variant={taskNotice?.pending ? 'default' : 'destructive'}
          className='scroll-mt-20'
          role={taskNotice?.pending ? 'status' : 'alert'}
        >
          <AlertDescription className='flex flex-wrap items-center justify-between gap-2 wrap-anywhere'>
            <span>{typeof runError === 'string' ? runError : runError.message}</span>
            {missing.length > 0 && (
              <div className='w-full space-y-2'>
                <ul className='max-h-44 space-y-1 overflow-y-auto'>
                  {missing.map((key) => {
                    const item = processOptionMap.get(key);
                    return (
                      <li key={key} className='text-sm'>
                        {item && (
                          <span>
                            {item.name} · {item.version}{' '}
                          </span>
                        )}
                        <code className='text-xs'>{item?.processId ?? key}</code>
                      </li>
                    );
                  })}
                </ul>
                {(activeTab === 'compare' || activeTab === 'grouped') && (
                  <Button
                    variant='outline'
                    size='sm'
                    type='button'
                    onClick={() =>
                      setSelectedProcessIds((keys) => keys.filter((key) => !missing.includes(key)))
                    }
                  >
                    {intl.formatMessage({
                      id: 'pages.process.lca.removeMissing',
                      defaultMessage: 'Remove unavailable selections',
                    })}
                  </Button>
                )}
              </div>
            )}
            {taskNotice && (
              <Button type='button' variant='outline' size='sm' onClick={requestOpenLcaTaskCenter}>
                {intl.formatMessage({
                  id: 'pages.process.lca.taskCenter.title',
                  defaultMessage: 'Task Center',
                })}
              </Button>
            )}
          </AlertDescription>
        </Alert>
      )}

      {queryMeta && (
        <div data-testid='analysis-query-evidence' className='space-y-2'>
          {'calculationEvidence' in queryMeta && (
            <LcaCalculationEvidenceBanner
              calculationEvidence={queryMeta.calculationEvidence ?? null}
            />
          )}
          <details className='border-border bg-muted/25 rounded-lg border px-4 py-2 text-sm'>
            <summary className='cursor-pointer text-sm font-semibold'>
              {intl.formatMessage({
                id: 'pages.process.lca.page.evidence',
                defaultMessage: 'Calculation details',
              })}
            </summary>
            <div className='text-muted-foreground mt-2 grid gap-2 text-xs wrap-anywhere sm:grid-cols-2'>
              {queryMeta.impactLabel && (
                <div>
                  {queryMeta.impactLabel} ({queryMeta.impactUnit})
                </div>
              )}
              <div>
                {intl.formatMessage({
                  id: 'pages.process.lca.taskCenter.detail.snapshotId',
                  defaultMessage: 'Snapshot ID',
                })}{' '}
                {queryMeta.snapshotId}
              </div>
              <div>
                {intl.formatMessage({
                  id: 'pages.process.lca.taskCenter.detail.resultId',
                  defaultMessage: 'Result ID',
                })}{' '}
                {queryMeta.resultId}
              </div>
              <div>
                {intl.formatMessage({
                  id: 'pages.process.lca.analysis.meta.source',
                  defaultMessage: 'Result source',
                })}{' '}
                {queryMeta.source}
              </div>
              <div>
                {intl.formatMessage({
                  id: 'pages.process.lca.analysis.meta.computedAt',
                  defaultMessage: 'Computed at',
                })}{' '}
                {queryMeta.computedAt && formatLocaleDateTime(queryMeta.computedAt, intl.locale)}
              </div>
            </div>
          </details>
        </div>
      )}

      {/* Analysis Tabs */}
      <Tabs
        value={activeTab}
        onValueChange={(next) => {
          setActiveTab(next as 'profile' | 'compare' | 'grouped' | 'path');
          setRunError(null);
        }}
      >
        <TabsList className='h-auto max-w-full flex-wrap justify-start'>
          <TabsTrigger value='profile'>
            {intl.formatMessage({
              id: 'pages.process.lca.page.tab.profile',
              defaultMessage: 'Process profile',
            })}
          </TabsTrigger>
          <TabsTrigger value='compare'>
            {intl.formatMessage({
              id: 'pages.process.lca.page.tab.compare',
              defaultMessage: 'Impact comparison',
            })}
          </TabsTrigger>
          <TabsTrigger value='grouped'>
            {intl.formatMessage({
              id: 'pages.process.lca.page.tab.grouped',
              defaultMessage: 'Grouped results',
            })}
          </TabsTrigger>
          <TabsTrigger value='path'>
            {intl.formatMessage({
              id: 'pages.process.lca.page.tab.path',
              defaultMessage: 'Contribution path',
            })}
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Process Profile */}
        <TabsContent value='profile' className='space-y-4'>
          <Card>
            <CardContent className='flex flex-row flex-wrap items-end gap-3'>
              <div className='min-w-[240px] flex-1 space-y-1.5'>
                <Label>
                  {intl.formatMessage({
                    id: 'pages.process.lca.page.profile.field.process',
                    defaultMessage: 'Process',
                  })}
                </Label>
                <Select value={singleProcessId} onValueChange={setSingleProcessId}>
                  <SelectTrigger
                    aria-label={intl.formatMessage({
                      id: 'pages.validationIssues.datasetType.process',
                      defaultMessage: 'Process',
                    })}
                  >
                    <SelectValue>{singleLabel}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {pickerOptions.map((opt) => (
                      <SelectItem key={opt.selectionKey} value={opt.selectionKey}>
                        {opt.name} ({versionLabel(opt)})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button type='button' disabled={running} onClick={() => void runProfile()}>
                <Play className='mr-1.5 h-3.5 w-3.5' />
                {intl.formatMessage({
                  id: 'pages.process.lca.page.profile.action.run',
                  defaultMessage: 'Load LCIA profile',
                })}
              </Button>
            </CardContent>
          </Card>

          {!profileRows ? (
            runError || running || selectedSingle ? null : (
              <p className='text-muted-foreground rounded-md border border-dashed p-6 text-center text-xs'>
                {intl.formatMessage({
                  id: 'pages.process.lca.page.profile.empty',
                  defaultMessage: 'Select one process, then load its LCIA profile.',
                })}
              </p>
            )
          ) : (
            <div className='space-y-4'>
              <LcaCalculationEvidenceBanner calculationEvidence={profileEvidence} />
              <LcaProfileSummaryCard rows={profileRows} lang={lang} />
              <LciaResultsTable rows={profileRows} lang={lang} />
            </div>
          )}
        </TabsContent>

        {/* Tab 2: Impact Comparison */}
        <TabsContent value='compare' className='space-y-4'>
          <Card>
            <CardContent className='flex flex-row flex-wrap items-end gap-3'>
              <div className='min-w-[260px] flex-1 space-y-1.5'>
                <Label>
                  {intl.formatMessage({
                    id: 'pages.process.lca.analysis.field.impact',
                    defaultMessage: 'Impact category',
                  })}
                </Label>
                <Select value={impactId} onValueChange={setImpactId}>
                  <SelectTrigger
                    aria-label={intl.formatMessage({
                      id: 'pages.process.lca.analysis.field.impact',
                      defaultMessage: 'Impact category',
                    })}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {impactOptions.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label} ({opt.unit})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button type='button' disabled={running} onClick={() => void runCompare()}>
                <Play className='mr-1.5 h-3.5 w-3.5' />
                {intl.formatMessage({
                  id: 'pages.process.lca.analysis.action.run',
                  defaultMessage: 'Run analysis',
                })}
              </Button>
              {compareModel && (
                <Button type='button' variant='outline' onClick={revealResults}>
                  {intl.formatMessage({
                    id: 'pages.process.lca.page.compare.jump',
                    defaultMessage: 'View results',
                  })}
                </Button>
              )}
            </CardContent>
          </Card>

          {!compareModel ? (
            runError || running || (selectedProcessIds.length && impactId) ? null : (
              <p className='text-muted-foreground rounded-md border border-dashed p-6 text-center text-xs'>
                {intl.formatMessage({
                  id: 'pages.process.lca.analysis.empty.results',
                  defaultMessage:
                    'Select one impact category and at least one process, then run the analysis.',
                })}
              </p>
            )
          ) : (
            <div className='space-y-4'>
              <div
                ref={resultSummary}
                tabIndex={-1}
                data-slot='compare-summary'
                role='status'
                className='bg-card scroll-mt-20 rounded-xl border px-4 py-3 focus-visible:outline-2 focus-visible:outline-ring'
              >
                <div className='mb-2 text-base font-semibold wrap-anywhere'>
                  {queryMeta?.impactLabel}
                </div>
                <dl className='grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-x-8'>
                  <div className='sm:order-last'>
                    <dt>
                      {intl.formatMessage({
                        id: 'pages.process.lca.analysis.summary.processCount',
                        defaultMessage: 'Compared processes',
                      })}
                    </dt>
                    <dd className='mt-1 text-base tabular-nums'>{compareModel.items.length}</dd>
                  </div>
                  <div>
                    <dt>
                      {intl.formatMessage({
                        id: 'pages.process.lca.analysis.summary.totalAbsolute',
                        defaultMessage: 'Absolute total',
                      })}
                    </dt>
                    <dd className='mt-1 flex flex-wrap items-baseline gap-1 text-xl font-semibold text-link tabular-nums'>
                      <AlignedNumber value={compareModel.totalAbsoluteValue} />{' '}
                      <span className='text-sm'>{queryMeta?.impactUnit}</span>
                    </dd>
                  </div>
                  <div className='col-span-2 min-w-0 sm:col-span-1'>
                    <dt>
                      {intl.formatMessage({
                        id: 'pages.process.lca.analysis.summary.topContributor',
                        defaultMessage: 'Top contributor',
                      })}
                    </dt>
                    <dd className='mt-1.5 text-sm leading-relaxed wrap-anywhere'>
                      {compareModel.topItem?.displayName ?? '—'}
                    </dd>
                  </div>
                </dl>
              </div>

              <Card>
                <CardHeader className='pb-2'>
                  <CardTitle>
                    {intl.formatMessage({
                      id: 'pages.process.lca.page.compare.chart.title',
                      defaultMessage: 'Impact comparison chart',
                    })}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {compareModel.totalAbsoluteValue === 0 ? (
                    <p
                      className='text-sm text-muted-foreground'
                      role='status'
                      data-testid='compare-zero'
                    >
                      {intl.formatMessage({
                        id: 'pages.process.lca.compare.zero',
                        defaultMessage: 'All selected processes have a value of zero.',
                      })}
                    </p>
                  ) : (
                    <HorizontalImpactBarChart
                      kind='compare'
                      data={compareModel.items.map((item) => ({
                        key: item.processId,
                        name: item.displayName,
                        value: item.value,
                        magnitude: item.absoluteValue,
                      }))}
                      unit={queryMeta?.impactUnit}
                    />
                  )}
                </CardContent>
              </Card>

              <div className='overflow-x-auto rounded-md border'>
                <Table className={RESULT_TABLE_CLASS}>
                  <TableHeader className='max-sm:sr-only'>
                    <TableRow>
                      <TableHead>#</TableHead>
                      <TableHead>
                        {intl.formatMessage({
                          id: 'pages.table.title.name',
                          defaultMessage: 'Name',
                        })}
                      </TableHead>
                      <TableHead className='text-right'>{resultLabels.value}</TableHead>
                      <TableHead className='text-right'>{resultLabels.share}</TableHead>
                      <TableHead className='text-right'>{resultLabels.cumulativeShare}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {compareModel.items.map((item) => (
                      <TableRow key={item.processId}>
                        <TableCell className='text-muted-foreground text-sm tabular-nums'>
                          {item.rank}
                        </TableCell>
                        <TableCell className='min-w-40 text-sm font-medium wrap-anywhere'>
                          <div className='flex items-center gap-1'>
                            <span>{item.displayName}</span>
                            <Button
                              type='button'
                              variant='ghost'
                              size='icon-sm'
                              aria-label={`${intl.formatMessage({ id: 'pages.detail.copyId', defaultMessage: 'Copy ID' })} · ${item.displayName}`}
                              title={item.processId}
                              onClick={() => void copyProcessId(item.processId)}
                            >
                              <Copy className='size-3.5' />
                            </Button>
                          </div>
                        </TableCell>
                        <TableCell data-label={resultLabels.value} className={RESULT_VALUE_CLASS}>
                          <AlignedNumber value={item.value} />
                        </TableCell>
                        <TableCell data-label={resultLabels.share} className={RESULT_VALUE_CLASS}>
                          {formatPercent(item.share)}
                        </TableCell>
                        <TableCell
                          data-label={resultLabels.cumulativeShare}
                          className={RESULT_VALUE_CLASS}
                        >
                          {formatPercent(item.cumulativeShare)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}
        </TabsContent>

        {/* Tab 3: Grouped Results */}
        <TabsContent value='grouped' className='space-y-4'>
          <Card>
            <CardContent className='flex flex-row flex-wrap items-end gap-3'>
              <div className='min-w-[220px] flex-1 space-y-1.5'>
                <Label>
                  {intl.formatMessage({
                    id: 'pages.process.lca.analysis.field.impact',
                    defaultMessage: 'Impact category',
                  })}
                </Label>
                <Select value={impactId} onValueChange={setImpactId}>
                  <SelectTrigger
                    aria-label={intl.formatMessage({
                      id: 'pages.process.lca.analysis.field.impact',
                      defaultMessage: 'Impact category',
                    })}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {impactOptions.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label} ({opt.unit})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className='w-[180px] space-y-1.5'>
                <Label>
                  {intl.formatMessage({
                    id: 'pages.process.lca.page.grouped.groupBy.label',
                    defaultMessage: 'Group by',
                  })}
                </Label>
                <Select
                  value={groupBy}
                  onValueChange={(next) => setGroupBy(next as LcaGroupedResultBy)}
                >
                  <SelectTrigger
                    aria-label={intl.formatMessage({
                      id: 'pages.process.lca.page.grouped.groupBy.label',
                      defaultMessage: 'Group by',
                    })}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value='location'>
                      {intl.formatMessage({
                        id: 'pages.process.lca.page.grouped.groupBy.option.location',
                        defaultMessage: 'Location',
                      })}
                    </SelectItem>
                    <SelectItem value='classification'>
                      {intl.formatMessage({
                        id: 'pages.process.lca.page.grouped.groupBy.option.classification',
                        defaultMessage: 'Classification',
                      })}
                    </SelectItem>
                    <SelectItem value='typeOfDataSet'>
                      {intl.formatMessage({
                        id: 'pages.process.lca.page.grouped.groupBy.option.typeOfDataSet',
                        defaultMessage: 'Dataset type',
                      })}
                    </SelectItem>
                    <SelectItem value='team'>
                      {intl.formatMessage({
                        id: 'pages.process.lca.page.grouped.groupBy.option.team',
                        defaultMessage: 'Team',
                      })}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button type='button' disabled={running} onClick={() => void runGrouped()}>
                <Play className='mr-1.5 h-3.5 w-3.5' />
                {intl.formatMessage({
                  id: 'pages.process.lca.page.grouped.action.run',
                  defaultMessage: 'Run grouped analysis',
                })}
              </Button>
            </CardContent>
          </Card>

          {!groupedModel ? (
            runError || running || (selectedProcessIds.length && impactId) ? null : (
              <p className='text-muted-foreground rounded-md border border-dashed p-6 text-center text-xs'>
                {intl.formatMessage({
                  id: 'pages.process.lca.page.grouped.empty.results',
                  defaultMessage:
                    'Select one impact category, one grouping rule, and at least one process, then run grouped analysis.',
                })}
              </p>
            )
          ) : (
            <div className='space-y-4'>
              <Card>
                <CardHeader className='pb-2'>
                  <CardTitle>
                    {intl.formatMessage({
                      id: 'pages.process.lca.page.grouped.chart.title',
                      defaultMessage: 'Grouped ranking chart',
                    })}
                  </CardTitle>
                  <CardDescription className='text-xs'>
                    {intl.formatMessage({
                      id: 'pages.process.lca.page.grouped.shareNote',
                      defaultMessage:
                        'Bars rank groups by aggregated absolute impact. Colors reflect the net signed direction, while the table below keeps exact net and absolute values.',
                    })}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <HorizontalImpactBarChart
                    kind='grouped'
                    groupedLabels={resultLabels}
                    data={groupedModel.items.map((item) => ({
                      key: item.groupKey,
                      magnitude: item.absoluteValue,
                      name: item.groupLabel,
                      value: item.value,
                    }))}
                    unit={queryMeta?.impactUnit}
                  />
                </CardContent>
              </Card>

              <div className='overflow-x-auto rounded-md border'>
                <Table className={RESULT_TABLE_CLASS}>
                  <TableHeader className='max-sm:sr-only'>
                    <TableRow>
                      <TableHead>
                        {intl.formatMessage({
                          id: 'pages.process.lca.page.grouped.table.rank',
                          defaultMessage: 'Rank',
                        })}
                      </TableHead>
                      <TableHead>
                        {intl.formatMessage({
                          id: 'pages.process.lca.page.grouped.table.group',
                          defaultMessage: 'Group',
                        })}
                      </TableHead>
                      <TableHead className='text-right'>{resultLabels.processCount}</TableHead>
                      <TableHead className='text-right'>{resultLabels.netValue}</TableHead>
                      <TableHead className='text-right'>{resultLabels.absoluteValue}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {groupedModel.items.map((item) => (
                      <TableRow key={item.groupKey}>
                        <TableCell className='text-muted-foreground text-sm tabular-nums'>
                          {item.rank}
                        </TableCell>
                        <TableCell className='text-sm font-medium'>{item.groupLabel}</TableCell>
                        <TableCell
                          data-label={resultLabels.processCount}
                          className={RESULT_VALUE_CLASS}
                        >
                          {item.processCount}
                        </TableCell>
                        <TableCell
                          data-label={resultLabels.netValue}
                          className={RESULT_VALUE_CLASS}
                        >
                          <AlignedNumber value={item.value} />
                        </TableCell>
                        <TableCell
                          data-label={resultLabels.absoluteValue}
                          className={RESULT_VALUE_CLASS}
                        >
                          <AlignedNumber value={item.absoluteValue} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}
        </TabsContent>

        {/* Tab 4: Contribution Path + Recharts Sankey */}
        <TabsContent value='path' className='space-y-4'>
          <Card>
            <CardContent className='space-y-3'>
              <div className='grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3'>
                <div className='space-y-1.5'>
                  <Label>
                    {intl.formatMessage({
                      id: 'pages.process.lca.page.path.field.process',
                      defaultMessage: 'Root process',
                    })}
                  </Label>
                  <Select value={singleProcessId} onValueChange={setSingleProcessId}>
                    <SelectTrigger
                      aria-label={intl.formatMessage({
                        id: 'pages.validationIssues.datasetType.process',
                        defaultMessage: 'Process',
                      })}
                    >
                      <SelectValue>{singleLabel}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {pickerOptions.map((opt) => (
                        <SelectItem key={opt.selectionKey} value={opt.selectionKey}>
                          {opt.name} ({versionLabel(opt)})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className='space-y-1.5'>
                  <Label>
                    {intl.formatMessage({
                      id: 'pages.process.lca.analysis.field.impact',
                      defaultMessage: 'Impact category',
                    })}
                  </Label>
                  <Select value={impactId} onValueChange={setImpactId}>
                    <SelectTrigger
                      aria-label={intl.formatMessage({
                        id: 'pages.process.lca.analysis.field.impact',
                        defaultMessage: 'Impact category',
                      })}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {impactOptions.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label} ({opt.unit})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className='space-y-1.5'>
                  <Label htmlFor='path-amount'>
                    {intl.formatMessage({
                      id: 'pages.process.lca.page.path.field.amount',
                      defaultMessage: 'Demand amount',
                    })}
                  </Label>
                  <Input
                    id='path-amount'
                    value={pathAmount}
                    onChange={(e) => setPathAmount(e.target.value)}
                  />
                </div>
              </div>

              <div className='grid grid-cols-2 gap-3 sm:grid-cols-5'>
                <div className='space-y-1.5'>
                  <Label htmlFor='path-max-depth'>
                    {intl.formatMessage({
                      id: 'pages.process.lca.page.path.field.maxDepth',
                      defaultMessage: 'Max depth',
                    })}
                  </Label>
                  <Input
                    id='path-max-depth'
                    value={maxDepth}
                    onChange={(e) => setMaxDepth(e.target.value)}
                  />
                </div>
                <div className='space-y-1.5'>
                  <Label htmlFor='path-top-k'>
                    {intl.formatMessage({
                      id: 'pages.process.lca.page.path.field.topKChildren',
                      defaultMessage: 'Top-K children',
                    })}
                  </Label>
                  <Input
                    id='path-top-k'
                    value={topKChildren}
                    onChange={(e) => setTopKChildren(e.target.value)}
                  />
                </div>
                <div className='space-y-1.5'>
                  <Label htmlFor='path-cutoff'>
                    {intl.formatMessage({
                      id: 'pages.process.lca.page.path.field.cutoffShare',
                      defaultMessage: 'Cutoff share',
                    })}
                  </Label>
                  <Input
                    id='path-cutoff'
                    value={cutoffShare}
                    onChange={(e) => setCutoffShare(e.target.value)}
                  />
                </div>
                <div className='space-y-1.5'>
                  <Label htmlFor='path-max-nodes'>
                    {intl.formatMessage({
                      id: 'pages.process.lca.page.path.field.maxNodes',
                      defaultMessage: 'Max nodes',
                    })}
                  </Label>
                  <Input
                    id='path-max-nodes'
                    value={maxNodes}
                    onChange={(e) => setMaxNodes(e.target.value)}
                  />
                </div>
                <div className='flex items-end'>
                  <Button
                    type='button'
                    className='w-full'
                    disabled={running}
                    onClick={() => void runContributionPath()}
                  >
                    <Play className='mr-1.5 h-3.5 w-3.5' />
                    {intl.formatMessage({
                      id: 'pages.process.lca.page.path.action.run',
                      defaultMessage: 'Run contribution path analysis',
                    })}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {!pathModel ? (
            <p className='text-muted-foreground rounded-md border border-dashed p-6 text-center text-xs'>
              {intl.formatMessage({
                id: 'pages.process.lca.page.path.empty.results',
                defaultMessage:
                  'Select one process and one impact category, then run contribution path analysis.',
              })}
            </p>
          ) : (
            <div className='space-y-4'>
              <div className='grid grid-cols-2 gap-3 sm:grid-cols-4'>
                <Card>
                  <CardContent>
                    <div className='field-label'>
                      {intl.formatMessage({
                        id: 'pages.process.lca.page.path.summary.totalImpact',
                        defaultMessage: 'Total impact',
                      })}
                    </div>
                    <div className='mt-1 text-lg font-semibold tabular-nums wrap-anywhere'>
                      <AlignedNumber value={pathModel.summary.totalImpact} />{' '}
                      <span className='text-muted-foreground text-xs'>
                        {pathModel.summary.unit}
                      </span>
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent>
                    <div className='field-label'>
                      {intl.formatMessage({
                        id: 'pages.process.lca.page.path.summary.coverage',
                        defaultMessage: 'Coverage',
                      })}
                    </div>
                    <div className='mt-1 text-lg font-semibold tabular-nums wrap-anywhere'>
                      {formatPercent(pathModel.summary.coverageRatio)}
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent>
                    <div className='field-label'>
                      {intl.formatMessage({
                        id: 'pages.process.lca.page.path.summary.expandedNodes',
                        defaultMessage: 'Expanded nodes',
                      })}
                    </div>
                    <div className='mt-1 text-lg font-semibold'>
                      {pathModel.summary.expandedNodeCount}
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent>
                    <div className='field-label'>
                      {intl.formatMessage({
                        id: 'pages.process.lca.page.path.summary.truncatedNodes',
                        defaultMessage: 'Truncated nodes',
                      })}
                    </div>
                    <div className='mt-1 text-lg font-semibold'>
                      {pathModel.summary.truncatedNodeCount}
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Pure React Recharts Sankey Diagram */}
              <Card>
                <CardHeader className='pb-2'>
                  <CardTitle>
                    {intl.formatMessage({
                      id: 'pages.process.lca.page.path.sankey.title',
                      defaultMessage: 'Contribution-path Sankey diagram',
                    })}
                  </CardTitle>
                  <CardDescription className='text-xs'>
                    {intl.formatMessage({
                      id: 'pages.process.lca.page.path.sankey.note',
                      defaultMessage:
                        'This Sankey diagram summarizes explored path links by absolute direct impact. Revisited processes are split by depth so all traversed links remain visible. Use the tables below for exact values and link diagnostics.',
                    })}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {pathSankeyData && pathSankeyData.links.length > 0 ? (
                    <div style={{ width: '100%', height: 380 }} data-testid='recharts-sankey-chart'>
                      <ResponsiveContainer width='100%' height='100%'>
                        <Sankey
                          data={pathSankeyData}
                          nodePadding={24}
                          nodeWidth={14}
                          margin={{ top: 16, right: 24, bottom: 16, left: 24 }}
                          link={{ stroke: 'var(--primary)', strokeOpacity: 0.35 }}
                        >
                          <Tooltip />
                        </Sankey>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <p className='text-muted-foreground py-4 text-center text-xs'>
                      {intl.formatMessage({
                        id: 'pages.process.lca.page.path.sankey.empty',
                        defaultMessage:
                          'No traversed links are available for Sankey visualization.',
                      })}
                    </p>
                  )}
                </CardContent>
              </Card>

              {/* Top direct contributors bar chart */}
              {pathModel.topContributors.length > 0 && (
                <Card>
                  <CardHeader className='pb-2'>
                    <CardTitle>
                      {intl.formatMessage({
                        id: 'pages.process.lca.page.path.chart.title',
                        defaultMessage: 'Top direct contributors',
                      })}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <HorizontalImpactBarChart
                      kind='path'
                      data={pathModel.topContributors.map((c) => ({
                        key: c.key,
                        magnitude: Math.abs(c.directImpact),
                        name: c.label,
                        value: c.directImpact,
                      }))}
                      unit={pathModel.summary.unit}
                    />
                  </CardContent>
                </Card>
              )}

              {/* Explored branches table */}
              {pathModel.branches.length > 0 && (
                <Card>
                  <CardHeader className='pb-2'>
                    <CardTitle>
                      {intl.formatMessage({
                        id: 'pages.process.lca.page.path.section.branches',
                        defaultMessage: 'Explored branches',
                      })}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>#</TableHead>
                          <TableHead>
                            {intl.formatMessage({
                              id: 'pages.process.lca.page.path.table.path',
                              defaultMessage: 'Path',
                            })}
                          </TableHead>
                          <TableHead className='text-right'>
                            {intl.formatMessage({
                              id: 'pages.process.lca.page.path.table.pathScore',
                              defaultMessage: 'Path score',
                            })}
                          </TableHead>
                          <TableHead>
                            {intl.formatMessage({
                              id: 'pages.process.lca.page.path.table.terminalReason',
                              defaultMessage: 'Terminal reason',
                            })}
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {pathModel.branches.map((branch) => (
                          <TableRow key={branch.key}>
                            <TableCell className='text-muted-foreground text-sm tabular-nums'>
                              {branch.rank}
                            </TableCell>
                            <TableCell className='text-sm'>{branch.pathLabel}</TableCell>
                            <TableCell className='text-right text-sm tabular-nums'>
                              <AlignedNumber value={branch.pathScore} />
                            </TableCell>
                            <TableCell>
                              <Badge variant='outline'>{branch.terminalReason}</Badge>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              )}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default ProcessAnalysisPage;
