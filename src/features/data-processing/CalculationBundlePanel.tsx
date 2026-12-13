import { ChevronDown, ChevronLeft, ChevronRight, Download, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useIntl } from 'react-intl';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { CalculationExportsPanel } from '@/features/data-processing/CalculationExportsPanel';
import {
  artifactForProcess,
  assertInlineArtifact,
  formatBundleNumber,
  hashValue,
  processOptionLabel,
  recordsToCsv,
  saveBlobDownload,
} from '@/features/data-processing/dataProcessingHelpers';
import { cn } from '@/lib/cn';
import { resolveContentLanguage } from '@/services/general/contentLanguageRegistry';
import {
  fetchCalculationBundleArtifactText,
  fetchCalculationBundleRecords,
  fetchFreshCalculationBundleDownloadBlob,
  getCalculationBundle,
  type CalculationBundleLciRecord,
  type CalculationBundleLciaRecord,
  type CalculationBundleProcessRecord,
  type CalculationBundleProjection,
  type CalculationBundleSignedDownload,
  type CalculationProductDownload,
} from '@/services/lcaReleases';
import {
  createResultMetadataReader,
  resultMethodMetadata,
  resultReferenceKey,
  type ResultMetadata,
  type ResultReference,
} from '@/services/lcaReleases/presentation';

type ResultKind = 'lci' | 'lcia';

const LCI_ROW_CLASSES =
  'max-[600px]:grid max-[600px]:grid-cols-[minmax(0,1fr)_3.75rem_7.625rem_2.75rem] max-[600px]:items-baseline';

function downloadText(filename: string, text: string, mediaType: string): void {
  saveBlobDownload(filename, new Blob([text], { type: mediaType }));
}

export function CalculationBundlePanel({
  packageId,
  view,
  onReviewCalculation,
  onOpenExports,
  initialProcessId,
  initialProcessVersion,
  processName,
}: {
  packageId: string;
  view?: 'results' | 'exports';
  onReviewCalculation?: () => void;
  onOpenExports?: () => void;
  initialProcessId?: string;
  initialProcessVersion?: string;
  processName?: string;
}) {
  const intl = useIntl();
  const t = useCallback(
    (id: string, defaultMessage: string) => intl.formatMessage({ id, defaultMessage }),
    [intl],
  );

  const [bundle, setBundle] = useState<CalculationBundleProjection | null>(null);
  const [processes, setProcesses] = useState<CalculationBundleProcessRecord[]>([]);
  const [selectedProcessIndex, setSelectedProcessIndex] = useState<number | undefined>();
  const [lciRows, setLciRows] = useState<CalculationBundleLciRecord[]>([]);
  const [lciaRows, setLciaRows] = useState<CalculationBundleLciaRecord[]>([]);
  const [coverage, setCoverage] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(false);
  const [issue, setIssue] = useState<{ code: string; message: string } | null>(null);
  const [recordStates, setRecordStates] = useState<Partial<Record<ResultKind, string | null>>>({});
  const [flowQuery, setFlowQuery] = useState('');
  const [directionFilter, setDirectionFilter] = useState('all');
  const [exporting, setExporting] = useState(false);
  const [downloadIssue, setDownloadIssue] = useState<string | null>(null);
  const [downloadingPath, setDownloadingPath] = useState<string | null>(null);
  const [evidenceOpen, setEvidenceOpen] = useState(false);

  const language = resolveContentLanguage(intl.locale);
  const readMetadata = useMemo(() => createResultMetadataReader(language), [language, packageId]);
  const [flowMetadata, setFlowMetadata] = useState<Record<string, ResultMetadata>>({});
  const [resolvedProcessName, setResolvedProcessName] = useState('');
  const [lciPage, setLciPage] = useState(1);
  const [resolvedReferences, setResolvedReferences] = useState<ResultReference[]>([]);
  const [metadataRetry, setMetadataRetry] = useState(0);
  const [reloadToken, setReloadToken] = useState(0);
  const [activeResultTab, setActiveResultTab] = useState(view === 'exports' ? 'downloads' : 'lcia');

  const filteredRows = useMemo(
    () =>
      lciRows.filter(
        (row) =>
          row.flow.id.toLowerCase().includes(flowQuery.trim().toLowerCase()) &&
          (directionFilter === 'all' || row.direction === directionFilter),
      ),
    [lciRows, flowQuery, directionFilter],
  );

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setIssue(null);
      setBundle(null);
      setProcesses([]);
      setLciRows([]);
      setLciaRows([]);
      setSelectedProcessIndex(undefined);
      setCoverage(null);
      setDownloadIssue(null);
      try {
        const result = await getCalculationBundle(packageId);
        if (active) {
          if (result.error || !result.data) {
            setIssue({
              code: result.error?.code ?? 'calculation_bundle_unavailable',
              message: result.error?.message ?? 'Calculation Bundle is unavailable.',
            });
            return;
          }
          const nextBundle = result.data;
          const processArtifacts = nextBundle.calculationBundle.artifacts.filter(
            (artifact) => view !== 'exports' && artifact.kind === 'process_axis',
          );
          processArtifacts.forEach(assertInlineArtifact);
          const processRows = (
            await Promise.all(
              processArtifacts.map((artifact) =>
                fetchCalculationBundleRecords<CalculationBundleProcessRecord>(artifact),
              ),
            )
          )
            .flat()
            .sort((left, right) => left.processIndex - right.processIndex);

          const coverageArtifact = nextBundle.calculationBundle.artifacts.find(
            (artifact) => view !== 'results' && artifact.kind === 'coverage',
          );
          if (coverageArtifact) assertInlineArtifact(coverageArtifact);
          const coveragePayload = coverageArtifact
            ? JSON.parse(await fetchCalculationBundleArtifactText(coverageArtifact))
            : null;
          if (active) {
            const preferred = processRows.find(
              (process) =>
                process.rootProcess.id === initialProcessId &&
                process.rootProcess.version === initialProcessVersion,
            );
            setBundle(nextBundle);
            setProcesses(processRows);
            setCoverage(coveragePayload);
            setSelectedProcessIndex(
              initialProcessId ? preferred?.processIndex : processRows[0]?.processIndex,
            );
          }
        }
      } catch (error) {
        if (active) {
          setIssue({
            code: 'calculation_bundle_preview_failed',
            message: error instanceof Error ? error.message : String(error),
          });
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [initialProcessId, initialProcessVersion, packageId, reloadToken, view]);

  useEffect(() => {
    let active = true;
    setRecordStates({});
    setLciRows([]);
    setLciaRows([]);
    if (view === 'exports' || !bundle || selectedProcessIndex === undefined) return;
    const artifacts = bundle.calculationBundle.artifacts;
    const loadKind = async <T extends { processIndex: number }>(
      kind: ResultKind,
      publish: (rows: T[]) => void,
    ) => {
      let nextIssue: string | null = null;
      try {
        const artifact = artifactForProcess(artifacts, kind, selectedProcessIndex);
        if (!artifact) {
          throw new Error('Calculation Bundle result chunks are incomplete for this process.');
        }
        assertInlineArtifact(artifact);
        const rows = await fetchCalculationBundleRecords<T>(artifact);
        if (active) publish(rows.filter((row) => row.processIndex === selectedProcessIndex));
      } catch (error) {
        nextIssue = error instanceof Error ? error.message : String(error);
      }
      if (active) setRecordStates((previous) => ({ ...previous, [kind]: nextIssue }));
    };
    void loadKind('lci', setLciRows);
    void loadKind('lcia', setLciaRows);
    return () => {
      active = false;
    };
  }, [bundle, selectedProcessIndex, view]);

  const selectedProcess = processes.find(
    (process) => process.processIndex === selectedProcessIndex,
  );

  useEffect(() => {
    let active = true;
    setResolvedProcessName('');
    if (selectedProcess && view !== 'exports') {
      void readMetadata('processes', [selectedProcess.rootProcess]).then((metadata) => {
        if (active) {
          setResolvedProcessName(
            metadata[resultReferenceKey(selectedProcess.rootProcess)]?.name ?? '',
          );
        }
      });
    }
    return () => {
      active = false;
    };
  }, [selectedProcess, readMetadata, view, metadataRetry]);

  useEffect(() => {
    setLciPage(1);
    setFlowQuery('');
    setDirectionFilter('all');
  }, [selectedProcess]);

  const references = useMemo(
    () =>
      selectedProcess
        ? [
            selectedProcess.quantitativeReference.flow,
            ...filteredRows.slice((lciPage - 1) * 25, lciPage * 25).map((row) => row.flow),
          ]
        : [],
    [selectedProcess, filteredRows, lciPage],
  );

  useEffect(() => {
    let active = true;
    if (references.length === 0 || view === 'exports') return;
    void readMetadata('flows', references).then((metadata) => {
      if (active) {
        setFlowMetadata(metadata);
        setResolvedReferences(references);
      }
    });
    return () => {
      active = false;
    };
  }, [references, readMetadata, view, metadataRetry]);

  if (loading) {
    return <Skeleton className='h-48 w-full' />;
  }

  if (issue) {
    const legacy = issue.code === 'calculation_bundle_not_available';
    return (
      <div className='flex flex-col gap-2'>
        <Alert variant={legacy ? 'default' : 'destructive'}>
          <AlertTitle>
            {legacy
              ? t(
                  'pages.dataProcessing.bundle.legacy',
                  'Legacy LCIA-only result set: no Calculation Bundle or directional LCI is available.',
                )
              : issue.message}
          </AlertTitle>
        </Alert>
        <div>
          <Button size='sm' variant='outline' onClick={() => setReloadToken((v) => v + 1)}>
            <RefreshCw className='size-3.5' />
            {t('pages.dataProcessing.bundle.retry', 'Retry')}
          </Button>
        </div>
      </div>
    );
  }

  const bundleData = bundle?.calculationBundle;
  const manifest = bundleData?.manifest;
  if (!bundleData || !manifest) return null;

  const displayName = processName || resolvedProcessName;
  const reference = selectedProcess?.quantitativeReference;
  const flowLabel = (flow: ResultReference, unavailable = flow.id) => {
    const key = resultReferenceKey(flow);
    return (
      (resolvedReferences === references && flowMetadata[key]?.name) ||
      readMetadata.cachedFlowName(flow) ||
      (resolvedReferences === references ? unavailable : '…')
    );
  };
  const metadataUnavailable =
    Boolean(selectedProcess) &&
    resolvedReferences === references &&
    (!displayName || references.some((ref) => !flowMetadata[resultReferenceKey(ref)]));

  const productDownloads = bundleData.downloads ?? [];
  const downloadsFor = (group: CalculationProductDownload['group']) =>
    productDownloads.filter((download) => download.group === group);

  const exportCsv = async (kind: ResultKind, process: CalculationBundleProcessRecord) => {
    setExporting(true);
    try {
      let csv: string;
      if (kind === 'lci') {
        const names = await readMetadata(
          'flows',
          lciRows.map((row) => row.flow),
        );
        csv = recordsToCsv(
          [
            'flow_uuid',
            'flow_version',
            'direction',
            'unit',
            'location',
            'mean_amount',
            'flow_name',
          ],
          lciRows.map((row) => [
            row.flow.id,
            row.flow.version,
            row.direction,
            row.unit,
            row.location,
            row.meanAmount,
            names[resultReferenceKey(row.flow)]?.name,
          ]),
        );
      } else {
        csv = recordsToCsv(
          ['method_uuid', 'method_version', 'method_name', 'mean_amount', 'unit'],
          lciaRows.map((row) => {
            const metadata = resultMethodMetadata(row.method, language);
            return [
              row.method.id,
              row.method.version,
              metadata.name,
              row.meanAmount,
              metadata.unit,
            ];
          }),
        );
      }
      downloadText(
        `${kind}-${process.rootProcess.id}-${process.rootProcess.version}.csv`,
        csv,
        'text/csv;charset=utf-8',
      );
    } finally {
      setExporting(false);
    }
  };

  const renderExportControl = (kind: ResultKind) => {
    const rows = kind === 'lci' ? lciRows : lciaRows;
    const label =
      kind === 'lci'
        ? t('pages.dataProcessing.resultView.exportLci', 'Export LCI')
        : t('pages.dataProcessing.resultView.exportLcia', 'Export LCIA');
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            size='sm'
            variant='outline'
            aria-label={label}
            disabled={!selectedProcess || rows.length === 0 || exporting}
          >
            <Download className='size-3.5' />
            {label}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align='end'>
          <DropdownMenuItem onSelect={() => void exportCsv(kind, selectedProcess!)}>
            {t('pages.dataProcessing.bundle.exportCsv', 'Export CSV')}
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() =>
              downloadText(
                `${kind}-${selectedProcess!.rootProcess.id}-${selectedProcess!.rootProcess.version}.json`,
                `${JSON.stringify(rows, null, 2)}\n`,
                'application/json',
              )
            }
          >
            {t('pages.dataProcessing.bundle.exportJson', 'Export JSON')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  };

  const downloadVerifiedArtifact = async (
    key: string,
    artifactPath: string | null,
    filename: string,
    download: Pick<
      CalculationBundleSignedDownload,
      'signedDownloadUrl' | 'sha256' | 'byteSize' | 'mediaType'
    >,
  ) => {
    setDownloadIssue(null);
    setDownloadingPath(key);
    try {
      const blob = await fetchFreshCalculationBundleDownloadBlob(packageId, artifactPath, download);
      saveBlobDownload(filename, blob);
    } catch (error) {
      setDownloadIssue(error instanceof Error ? error.message : String(error));
    } finally {
      setDownloadingPath(null);
    }
  };

  const renderResultNotice = (kind: ResultKind) => {
    if (recordStates[kind]) {
      return (
        <Alert variant='destructive'>
          <AlertTitle>{recordStates[kind]}</AlertTitle>
          {onOpenExports && (
            <AlertDescription className='mt-2'>
              <Button size='sm' variant='outline' onClick={onOpenExports}>
                {t('pages.dataProcessing.workspace.exports', 'Exports')}
              </Button>
            </AlertDescription>
          )}
        </Alert>
      );
    }
    if (initialProcessId && !selectedProcess) {
      return (
        <Alert>
          <AlertTitle>
            {t(
              'pages.dataProcessing.resultView.processUnavailable',
              'This process version is not included in this calculation.',
            )}
          </AlertTitle>
        </Alert>
      );
    }
    return null;
  };

  const renderProductDownloadCards = (downloads: CalculationProductDownload[]) => (
    <div className='grid gap-3 sm:grid-cols-2'>
      {downloads.map((download) => (
        <section
          key={download.role}
          className='flex flex-col justify-between gap-2 rounded-lg border p-3 text-xs'
        >
          <div className='flex flex-col gap-1'>
            <strong className='text-sm'>{download.fileName}</strong>
            <span className='text-muted-foreground'>
              {`${download.recordCount} ${t('pages.dataProcessing.bundle.records', 'records')}`}
            </span>
            <code className='text-muted-foreground font-mono text-xs break-all'>
              {download.sha256}
            </code>
          </div>
          <div>
            <Button
              size='sm'
              variant='outline'
              disabled={downloadingPath !== null}
              onClick={() =>
                void downloadVerifiedArtifact(
                  `download:${download.role}`,
                  `download:${download.role}`,
                  download.fileName,
                  download,
                )
              }
            >
              <Download className='size-3.5' />
              {t('pages.dataProcessing.bundle.download', 'Download')}
            </Button>
          </div>
        </section>
      ))}
    </div>
  );

  const lciTotalPages = Math.max(1, Math.ceil(filteredRows.length / 25));
  const pagedLciRows = filteredRows.slice((lciPage - 1) * 25, lciPage * 25);
  const currentTab = view === 'exports' ? 'downloads' : activeResultTab;

  const content = (
    <div className='flex w-full flex-col gap-4'>
      {view !== 'exports' && (
        <div className='bg-muted/30 flex flex-col gap-3 rounded-lg border p-3'>
          {initialProcessId ? (
            <div className='text-sm font-semibold'>
              {`${displayName || initialProcessId} · ${initialProcessVersion}`}
            </div>
          ) : (
            <Select
              value={selectedProcessIndex === undefined ? '' : String(selectedProcessIndex)}
              onValueChange={(val) => setSelectedProcessIndex(Number(val))}
            >
              <SelectTrigger
                className='max-w-lg'
                aria-label={t('pages.dataProcessing.bundle.process', 'Process')}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {processes.map((proc) => (
                  <SelectItem key={proc.processIndex} value={String(proc.processIndex)}>
                    {processOptionLabel(proc)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          {reference && (
            <dl className='grid gap-2 text-xs sm:grid-cols-2'>
              <div>
                <dt className='text-muted-foreground'>
                  {t('pages.dataProcessing.resultView.reference', 'Dataset reference quantity')}
                </dt>
                <dd className='font-semibold'>
                  {`${reference.meanAmount} ${reference.referenceUnit}`}
                </dd>
              </div>
              <div>
                <dt className='text-muted-foreground'>
                  {t('pages.process.view.exchange.referenceToReferenceFlow', 'Reference flow(s)')}
                </dt>
                <dd>{flowLabel(reference.flow)}</dd>
              </div>
            </dl>
          )}
        </div>
      )}

      {metadataUnavailable && view !== 'exports' && (
        <div className='flex flex-wrap items-center gap-2 text-xs'>
          <span className='text-muted-foreground'>
            {t(
              'pages.dataProcessing.resultView.metadataUnavailable',
              'Some names are unavailable. Exact identifiers remain visible; results are unchanged.',
            )}
          </span>
          <Button size='xs' variant='outline' onClick={() => setMetadataRetry((v) => v + 1)}>
            {t('pages.dataProcessing.bundle.retry', 'Retry')}
          </Button>
        </div>
      )}

      <Tabs value={currentTab} onValueChange={setActiveResultTab}>
        <TabsList>
          {view !== 'exports' && <TabsTrigger value='lci'>LCI</TabsTrigger>}
          {view !== 'exports' && <TabsTrigger value='lcia'>LCIA</TabsTrigger>}
          {view !== 'results' && (
            <TabsTrigger value='downloads'>
              {t('pages.dataProcessing.bundle.downloads', 'Downloads')}
            </TabsTrigger>
          )}
        </TabsList>

        {view !== 'exports' && (
          <TabsContent value='lci' className='flex flex-col gap-3'>
            {renderResultNotice('lci')}
            <div className='flex flex-wrap items-center gap-2'>
              <Input
                aria-label={t('pages.dataProcessing.bundle.flow', 'Flow UUID')}
                placeholder={t('pages.dataProcessing.bundle.flow', 'Flow UUID')}
                value={flowQuery}
                onChange={(event) => {
                  setFlowQuery(event.target.value);
                  setLciPage(1);
                }}
                className='max-w-xs'
              />
              <Select
                value={directionFilter}
                onValueChange={(value) => {
                  setDirectionFilter(value);
                  setLciPage(1);
                }}
              >
                <SelectTrigger
                  className='w-36'
                  aria-label={t('pages.dataProcessing.bundle.direction', 'Direction')}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value='all'>
                    {t('pages.dataProcessing.bundle.direction', 'Direction')}
                  </SelectItem>
                  <SelectItem value='Input'>
                    {t('pages.dataProcessing.resultView.input', 'Input')}
                  </SelectItem>
                  <SelectItem value='Output'>
                    {t('pages.dataProcessing.resultView.output', 'Output')}
                  </SelectItem>
                </SelectContent>
              </Select>
              {renderExportControl('lci')}
            </div>

            <div className='rounded-lg border'>
              <Table className='table-fixed max-[600px]:block'>
                <colgroup className='max-[600px]:hidden'>
                  <col />
                  <col style={{ width: '41%' }} />
                  <col style={{ width: '4.75rem' }} />
                  <col style={{ width: '8rem' }} />
                  <col style={{ width: '3.375rem' }} />
                </colgroup>
                <TableHeader className='max-[600px]:block'>
                  <TableRow className={LCI_ROW_CLASSES}>
                    <TableHead>{t('pages.dataProcessing.resultView.flow', 'Flow')}</TableHead>
                    <TableHead className='max-[600px]:hidden'>UUID</TableHead>
                    <TableHead>{t('pages.dataProcessing.bundle.direction', 'Direction')}</TableHead>
                    <TableHead className='text-right'>
                      {t('pages.dataProcessing.bundle.amount', 'Amount')}
                    </TableHead>
                    <TableHead>{t('pages.dataProcessing.bundle.unit', 'Unit')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className='max-[600px]:block'>
                  {pagedLciRows.length === 0 ? (
                    <TableRow className={LCI_ROW_CLASSES}>
                      <TableCell
                        colSpan={5}
                        className='text-muted-foreground h-20 text-center text-sm max-[600px]:col-span-full'
                      >
                        {intl.formatMessage({
                          id: 'pages.table.empty',
                          defaultMessage: 'No records found',
                        })}
                      </TableCell>
                    </TableRow>
                  ) : (
                    pagedLciRows.map((row) => (
                      <TableRow
                        className={LCI_ROW_CLASSES}
                        key={`${row.processIndex}:${row.flow.id}:${row.flow.version}:${row.direction}:${row.location ?? ''}`}
                      >
                        <TableCell
                          className='min-w-0'
                          title={[
                            `${t('pages.dataProcessing.bundle.version', 'Version')} · ${row.flow.version}`,
                            row.location &&
                              `${t('pages.dataProcessing.bundle.location', 'Location')} · ${row.location}`,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        >
                          <span className='block wrap-anywhere whitespace-normal'>
                            {flowLabel(row.flow, '—')}
                          </span>
                        </TableCell>
                        <TableCell className='font-mono text-xs wrap-anywhere max-[600px]:col-span-full max-[600px]:row-start-2 max-[600px]:pt-0'>
                          <code>{row.flow.id}</code>
                        </TableCell>
                        <TableCell className='max-[600px]:px-1'>
                          {row.direction === 'Input'
                            ? t('pages.dataProcessing.resultView.input', 'Input')
                            : row.direction === 'Output'
                              ? t('pages.dataProcessing.resultView.output', 'Output')
                              : row.direction}
                        </TableCell>
                        <TableCell className='text-right font-mono text-xs whitespace-nowrap tabular-nums'>
                          {formatBundleNumber(row.meanAmount)}
                        </TableCell>
                        <TableCell className='max-[600px]:px-1'>{row.unit}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>

            {lciTotalPages > 1 && (
              <div className='flex items-center justify-end gap-2 text-xs'>
                <span className='text-muted-foreground tabular-nums'>{`${lciPage} / ${lciTotalPages}`}</span>
                <Button
                  variant='outline'
                  size='icon-sm'
                  disabled={lciPage <= 1}
                  aria-label={intl.formatMessage({
                    id: 'pages.table.pagination.previous',
                    defaultMessage: 'Previous page',
                  })}
                  onClick={() => setLciPage((p) => p - 1)}
                >
                  <ChevronLeft className='size-4' />
                </Button>
                <Button
                  variant='outline'
                  size='icon-sm'
                  disabled={lciPage >= lciTotalPages}
                  aria-label={intl.formatMessage({
                    id: 'pages.table.pagination.next',
                    defaultMessage: 'Next page',
                  })}
                  onClick={() => setLciPage((p) => p + 1)}
                >
                  <ChevronRight className='size-4' />
                </Button>
              </div>
            )}
          </TabsContent>
        )}

        {view !== 'exports' && (
          <TabsContent value='lcia' className='flex flex-col gap-3'>
            {renderResultNotice('lcia')}
            <div className='flex justify-end'>{renderExportControl('lcia')}</div>
            <div className='rounded-lg border'>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>
                      {t('pages.dataProcessing.preview.lciaMethod', 'LCIA method')}
                    </TableHead>
                    <TableHead>{t('pages.dataProcessing.bundle.version', 'Version')}</TableHead>
                    <TableHead>{t('pages.dataProcessing.preview.value', 'Value')}</TableHead>
                    <TableHead>{t('pages.dataProcessing.bundle.unit', 'Unit')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lciaRows.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={4}
                        className='text-muted-foreground h-20 text-center text-sm'
                      >
                        {intl.formatMessage({
                          id: 'pages.table.empty',
                          defaultMessage: 'No records found',
                        })}
                      </TableCell>
                    </TableRow>
                  ) : (
                    lciaRows.map((row) => {
                      const metadata = resultMethodMetadata(row.method, language);
                      return (
                        <TableRow
                          key={`${row.processIndex}:${row.method.id}:${row.method.version}`}
                        >
                          <TableCell title={`${row.method.id} · ${row.method.version}`}>
                            {metadata.name === '-' ? row.method.id : metadata.name}
                          </TableCell>
                          <TableCell className='font-mono text-xs'>{row.method.version}</TableCell>
                          <TableCell className='font-mono text-xs tabular-nums'>
                            {formatBundleNumber(row.meanAmount)}
                          </TableCell>
                          <TableCell>{metadata.unit}</TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </TabsContent>
        )}

        {view !== 'results' && (
          <TabsContent value='downloads' className='flex flex-col gap-4'>
            {downloadIssue && (
              <Alert variant='destructive'>
                <AlertTitle>{downloadIssue}</AlertTitle>
                <AlertDescription className='mt-2'>
                  <Button size='sm' variant='outline' onClick={() => setReloadToken((v) => v + 1)}>
                    {t('pages.dataProcessing.bundle.refresh', 'Refresh secure links')}
                  </Button>
                </AlertDescription>
              </Alert>
            )}

            <CalculationExportsPanel
              packageId={packageId}
              onReviewCalculation={onReviewCalculation}
            />

            <div className='flex flex-col gap-2'>
              <strong className='text-sm'>
                {t('pages.dataProcessing.bundle.resultFiles', 'Result files')}
              </strong>
              {renderProductDownloadCards(downloadsFor('results'))}
            </div>

            <div className='flex flex-col gap-2'>
              <strong className='text-sm'>
                {t('pages.dataProcessing.bundle.advancedFiles', 'Advanced data')}
              </strong>
              {renderProductDownloadCards(downloadsFor('advanced_data'))}
            </div>

            <div className='flex flex-col gap-2'>
              <strong className='text-sm'>
                {t('pages.dataProcessing.bundle.auditFiles', 'Audit evidence')}
              </strong>
              <div className='grid gap-3 sm:grid-cols-2'>
                <section className='flex flex-col justify-between gap-2 rounded-lg border p-3 text-xs'>
                  <div className='flex flex-col gap-1'>
                    <strong className='text-sm'>calculation-bundle.json</strong>
                    <code className='text-muted-foreground font-mono text-xs break-all'>
                      {bundleData.manifestSha256}
                    </code>
                  </div>
                  <div>
                    <Button
                      size='sm'
                      variant='outline'
                      disabled={downloadingPath !== null}
                      onClick={() =>
                        void downloadVerifiedArtifact(
                          'calculation-bundle.json',
                          null,
                          'calculation-bundle.json',
                          bundleData.manifestDownload,
                        )
                      }
                    >
                      <Download className='size-3.5' />
                      {t('pages.dataProcessing.bundle.download', 'Download')}
                    </Button>
                  </div>
                </section>
              </div>
              {renderProductDownloadCards(downloadsFor('audit_evidence'))}
            </div>
          </TabsContent>
        )}
      </Tabs>

      {view !== 'results' && (
        <div className='rounded-lg border'>
          <button
            type='button'
            aria-expanded={evidenceOpen}
            onClick={() => setEvidenceOpen((prev) => !prev)}
            className='flex w-full items-center justify-between px-4 py-2.5 text-sm font-medium'
          >
            <span>{t('pages.dataProcessing.workspace.evidence', 'Technical evidence')}</span>
            <ChevronDown
              className={cn('size-4 transition-transform', evidenceOpen && 'rotate-180')}
            />
          </button>
          {evidenceOpen && (
            <dl className='grid gap-2 border-t p-4 text-xs sm:grid-cols-2'>
              <div>
                <dt className='text-muted-foreground'>
                  {t('pages.dataProcessing.bundle.selectionHash', 'Selection hash')}
                </dt>
                <dd className='font-mono break-all'>{manifest.scope.selectionManifestHash}</dd>
              </div>
              <div>
                <dt className='text-muted-foreground'>
                  {t('pages.dataProcessing.bundle.snapshotHash', 'Snapshot hash')}
                </dt>
                <dd className='font-mono break-all'>{manifest.snapshot.sha256}</dd>
              </div>
              <div>
                <dt className='text-muted-foreground'>
                  {t('pages.dataProcessing.bundle.methodSetHash', 'Method identity hash')}
                </dt>
                <dd className='font-mono break-all'>
                  {hashValue(manifest.methodSet.methodIdentityManifestSha256)}
                </dd>
              </div>
              <div>
                <dt className='text-muted-foreground'>
                  {t('pages.dataProcessing.bundle.factorHash', 'Factor hash')}
                </dt>
                <dd className='font-mono break-all'>
                  {hashValue(manifest.methodSet.factorManifestSha256)}
                </dd>
              </div>
              <div>
                <dt className='text-muted-foreground'>
                  {t('pages.dataProcessing.bundle.artifactCount', 'Verified artifacts')}
                </dt>
                <dd>{bundleData.artifactCount}</dd>
              </div>
              <div>
                <dt className='text-muted-foreground'>
                  {t('pages.dataProcessing.bundle.schema', 'Contract')}
                </dt>
                <dd>{manifest.schemaVersion}</dd>
              </div>
              <div>
                <dt className='text-muted-foreground'>
                  {t('pages.dataProcessing.bundle.coverage', 'Coverage')}
                </dt>
                <dd>
                  {coverage?.complete === true
                    ? t('pages.dataProcessing.bundle.complete', 'Complete')
                    : t('pages.dataProcessing.bundle.blocked', 'Incomplete / blocked')}
                </dd>
              </div>
              <div>
                <dt className='text-muted-foreground'>
                  {t('pages.dataProcessing.bundle.processCount', 'Processes')}
                </dt>
                <dd>{manifest.scope.processCount}</dd>
              </div>
              <div>
                <dt className='text-muted-foreground'>
                  {t('pages.dataProcessing.bundle.impactCount', 'LCIA methods')}
                </dt>
                <dd>{manifest.snapshot.impactCount}</dd>
              </div>
              <div>
                <dt className='text-muted-foreground'>
                  {t('pages.dataProcessing.bundle.snapshot', 'Snapshot')}
                </dt>
                <dd className='font-mono break-all'>{manifest.snapshot.id}</dd>
              </div>
              <div className='sm:col-span-2'>
                <dt className='text-muted-foreground'>
                  {t('pages.dataProcessing.bundle.contentHash', 'Bundle hash')}
                </dt>
                <dd className='font-mono break-all'>{manifest.bundleContentHash}</dd>
              </div>
            </dl>
          )}
        </div>
      )}
    </div>
  );

  if (view === 'results') return content;

  return (
    <Card>
      <CardHeader>
        <CardTitle className='text-base'>
          {view === 'exports'
            ? t('pages.dataProcessing.workspace.exports', 'Exports')
            : t('pages.dataProcessing.resultView.title', 'Process results')}
        </CardTitle>
      </CardHeader>
      <CardContent>{content}</CardContent>
    </Card>
  );
}
