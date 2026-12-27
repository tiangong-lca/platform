import { ChevronDown, ChevronLeft, ChevronRight, Download, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useIntl } from 'react-intl';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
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
import { saveBlobDownload } from '@/features/data-processing/dataProcessingHelpers';
import { cn } from '@/lib/cn';
import {
  fetchFreshCalculationExportBlob,
  getCalculationExport,
  requestCalculationExport,
  type CalculationExportFile,
  type CalculationExportFormat,
  type CalculationExportProjection,
} from '@/services/lcaReleases';

export function CalculationExportsPanel({
  packageId,
  onReviewCalculation,
}: {
  packageId: string;
  onReviewCalculation?: () => void;
}) {
  const intl = useIntl();
  const [format, setFormat] = useState<CalculationExportFormat>('parquet');
  const [projection, setProjection] = useState<CalculationExportProjection | null>(null);
  const [offset, setOffset] = useState(0);
  const [reload, setReload] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [evidenceOpen, setEvidenceOpen] = useState(false);
  const generation = useRef(0);

  const active =
    projection !== null && ['queued', 'running', 'waiting', 'stale'].includes(projection.status);

  useEffect(() => {
    const token = ++generation.current;
    let timer: ReturnType<typeof setTimeout> | undefined;
    setProjection(null);
    setError(null);
    setBusy(false);
    setDownloading(null);
    const read = async () => {
      try {
        const response = await getCalculationExport(packageId, format, offset);
        if (generation.current === token) {
          if (response.error || !response.data) {
            throw new Error(response.error?.message ?? 'Export status unavailable');
          }
          setProjection(response.data);
          if (['queued', 'running', 'waiting', 'stale'].includes(response.data.status)) {
            timer = setTimeout(() => void read(), 4000);
          }
        }
      } catch (cause) {
        if (generation.current === token) {
          setError(cause instanceof Error ? cause.message : String(cause));
        }
      }
    };
    void read();
    return () => {
      generation.current += 1;
      if (timer) clearTimeout(timer);
    };
  }, [packageId, format, offset, reload]);

  const start = async () => {
    const token = generation.current;
    setBusy(true);
    setError(null);
    try {
      const response = await requestCalculationExport(packageId, format);
      if (generation.current === token) {
        if (response.error || !response.data) {
          throw new Error(response.error?.message ?? 'Export request failed');
        }
        setProjection(response.data);
        setReload((value) => value + 1);
      }
    } catch (cause) {
      if (generation.current === token) {
        setError(cause instanceof Error ? cause.message : String(cause));
      }
    } finally {
      if (generation.current === token) setBusy(false);
    }
  };

  const download = useCallback(
    async (currentProjection: CalculationExportProjection, file: CalculationExportFile) => {
      const token = generation.current;
      setDownloading(file.fileName);
      setError(null);
      try {
        const blob = await fetchFreshCalculationExportBlob(currentProjection, file);
        if (generation.current === token) {
          saveBlobDownload(file.fileName, blob);
        }
      } catch (cause) {
        if (generation.current === token) {
          setError(cause instanceof Error ? cause.message : String(cause));
        }
      } finally {
        if (generation.current === token) setDownloading(null);
      }
    },
    [],
  );

  const terminal =
    projection !== null && ['failed', 'cancelled', 'blocked'].includes(projection.status);
  const result = projection?.result;
  const currentPage = Math.floor(offset / 20) + 1;
  const totalPages = Math.max(1, Math.ceil((result?.totalFiles ?? 0) / 20));

  return (
    <div className='flex w-full flex-col gap-3'>
      <div className='text-base font-semibold'>
        {intl.formatMessage({
          id: 'pages.dataProcessing.exports.title',
          defaultMessage: 'On-demand exports',
        })}
      </div>
      <p className='text-muted-foreground text-xs'>
        {intl.formatMessage({
          id: 'pages.dataProcessing.exports.description',
          defaultMessage:
            'Calculation results are ready independently of exports. CSV files contain at most 250,000 rows and 64 MiB each.',
        })}
      </p>
      <p className='text-muted-foreground text-xs'>
        {intl.formatMessage({
          id: 'pages.dataProcessing.workspace.exportScope',
          defaultMessage:
            'All results in this calculation version. Parquet and CSV parts contain LCI; LCIA formats contain impact results.',
        })}
      </p>

      <div className='flex flex-wrap items-center gap-2'>
        <Select
          value={format}
          onValueChange={(value) => {
            setFormat(value as CalculationExportFormat);
            setOffset(0);
          }}
        >
          <SelectTrigger
            className='h-auto min-h-9 w-auto min-w-44 max-w-full text-left [&>span]:whitespace-normal [&>span]:wrap-anywhere'
            aria-label={intl.formatMessage({
              id: 'pages.dataProcessing.exports.format',
              defaultMessage: 'Export format',
            })}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value='parquet'>Parquet</SelectItem>
            <SelectItem value='csv'>
              {intl.formatMessage({
                id: 'pages.dataProcessing.exports.csv',
                defaultMessage: 'CSV parts',
              })}
            </SelectItem>
            <SelectItem value='lcia_xlsx'>LCIA XLSX</SelectItem>
            <SelectItem value='lcia_csv'>LCIA CSV</SelectItem>
            <SelectItem value='matrix_report_xlsx'>
              {intl.formatMessage({
                id: 'pages.dataProcessing.exports.matrixReportXlsx',
                defaultMessage: 'Matrix calculation report (XLSX)',
              })}
            </SelectItem>
            <SelectItem value='audit'>
              {intl.formatMessage({
                id: 'pages.dataProcessing.exports.audit',
                defaultMessage: 'Audit files',
              })}
            </SelectItem>
          </SelectContent>
        </Select>

        <Button
          size='sm'
          disabled={!projection || projection.status !== 'not_requested' || busy}
          onClick={() => void start()}
        >
          {intl.formatMessage({
            id: 'pages.dataProcessing.exports.generate',
            defaultMessage: 'Generate export',
          })}
        </Button>

        <Button
          size='sm'
          variant='outline'
          disabled={busy}
          onClick={() => setReload((value) => value + 1)}
        >
          <RefreshCw className='size-3.5' />
          {intl.formatMessage({
            id: 'pages.dataProcessing.exports.refresh',
            defaultMessage: 'Refresh export status',
          })}
        </Button>

        {active && (
          <span className='text-muted-foreground text-xs'>
            {intl.formatMessage({
              id: 'pages.dataProcessing.exports.pending',
              defaultMessage: 'Export in progress',
            })}
            {projection.progress === null ? '' : ` ${Math.round(projection.progress * 100)}%`}
          </span>
        )}
      </div>

      {terminal && (
        <Alert variant='destructive'>
          <AlertTitle>
            {intl.formatMessage({
              id: 'pages.dataProcessing.exports.failed',
              defaultMessage: 'Export stopped. Calculation results remain available.',
            })}
          </AlertTitle>
          <AlertDescription className='mt-2 flex flex-col gap-2'>
            <span>
              {projection.errorCode === 'frozen_method_axis_missing'
                ? intl.formatMessage({
                    id: 'pages.dataProcessing.workspace.exportIncompatible',
                    defaultMessage:
                      'This calculation lacks the frozen method data required for this format. A compatible calculation is needed; refreshing or repeating the export will not repair it.',
                  })
                : intl.formatMessage({
                    id: 'pages.dataProcessing.workspace.exportRecovery',
                    defaultMessage:
                      'Refreshing only checks status. This screen cannot retry a stopped export. Review the calculation and share the technical details with an administrator.',
                  })}
            </span>
            <div className='flex flex-wrap items-center gap-2'>
              {onReviewCalculation && (
                <Button size='sm' variant='outline' onClick={onReviewCalculation}>
                  {intl.formatMessage({
                    id: 'pages.dataProcessing.workspace.reviewCalculation',
                    defaultMessage: 'Review calculation',
                  })}
                </Button>
              )}
              <Button size='sm' variant='ghost' onClick={() => setEvidenceOpen((prev) => !prev)}>
                {intl.formatMessage({
                  id: 'pages.dataProcessing.workspace.evidence',
                  defaultMessage: 'Technical evidence',
                })}
                <ChevronDown
                  className={cn('size-3.5 transition-transform', evidenceOpen && 'rotate-180')}
                />
              </Button>
            </div>
            {evidenceOpen && (
              <code className='font-mono text-xs break-all'>
                {`${projection.errorCode ?? projection.status} (${projection.workerJobId ?? ''}): ${projection.errorMessage ?? ''}`}
              </code>
            )}
          </AlertDescription>
        </Alert>
      )}

      {error && (
        <Alert variant='destructive'>
          <AlertTitle>{error}</AlertTitle>
        </Alert>
      )}

      {projection && result && (
        <div className='flex flex-col gap-3'>
          <div className='flex flex-wrap items-center gap-3'>
            <Button
              size='sm'
              variant='outline'
              disabled={downloading !== null}
              onClick={() => void download(projection, result.manifest)}
            >
              <Download className='size-3.5' />
              {intl.formatMessage({
                id: 'pages.dataProcessing.exports.manifest',
                defaultMessage: 'Download export manifest',
              })}
            </Button>
            <span className='text-muted-foreground text-xs'>
              {intl.formatMessage(
                {
                  id: 'pages.dataProcessing.workspace.fileCount',
                  defaultMessage:
                    '{count, plural, one {# file.} other {# files. Download files individually.}} The manifest describes the complete export.',
                },
                { count: result.totalFiles },
              )}
            </span>
          </div>

          <div className='rounded-lg border'>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>
                    {intl.formatMessage({
                      id: 'pages.dataProcessing.exports.file',
                      defaultMessage: 'File',
                    })}
                  </TableHead>
                  <TableHead>
                    {intl.formatMessage({
                      id: 'pages.dataProcessing.exports.rows',
                      defaultMessage: 'Rows',
                    })}
                  </TableHead>
                  <TableHead>
                    {intl.formatMessage({
                      id: 'pages.dataProcessing.exports.size',
                      defaultMessage: 'Size',
                    })}
                  </TableHead>
                  <TableHead>
                    {intl.formatMessage({
                      id: 'pages.dataProcessing.exports.download',
                      defaultMessage: 'Download',
                    })}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.files.map((file) => (
                  <TableRow key={file.fileName}>
                    <TableCell className='text-sm'>{file.fileName}</TableCell>
                    <TableCell className='tabular-nums'>{file.recordCount}</TableCell>
                    <TableCell className='tabular-nums'>
                      {`${(file.byteSize / 1024 / 1024).toFixed(2)} MiB`}
                    </TableCell>
                    <TableCell>
                      <Button
                        size='sm'
                        variant='outline'
                        aria-label={intl.formatMessage(
                          {
                            id: 'pages.dataProcessing.workspace.downloadFile',
                            defaultMessage: 'Download {name}',
                          },
                          { name: file.fileName },
                        )}
                        disabled={downloading !== null}
                        onClick={() => void download(projection, file)}
                      >
                        <Download className='size-3.5' />
                        {intl.formatMessage({
                          id: 'pages.dataProcessing.exports.download',
                          defaultMessage: 'Download',
                        })}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {totalPages > 1 && (
            <div className='flex items-center justify-end gap-2 text-xs'>
              <span className='text-muted-foreground tabular-nums'>{`${currentPage} / ${totalPages}`}</span>
              <Button
                variant='outline'
                size='icon-sm'
                disabled={currentPage <= 1}
                aria-label={intl.formatMessage({
                  id: 'pages.table.pagination.previous',
                  defaultMessage: 'Previous page',
                })}
                onClick={() => setOffset((currentPage - 2) * 20)}
              >
                <ChevronLeft className='size-4' />
              </Button>
              <Button
                variant='outline'
                size='icon-sm'
                disabled={currentPage >= totalPages}
                aria-label={intl.formatMessage({
                  id: 'pages.table.pagination.next',
                  defaultMessage: 'Next page',
                })}
                onClick={() => setOffset(currentPage * 20)}
              >
                <ChevronRight className='size-4' />
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
