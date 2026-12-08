import {
  ChevronDown,
  Download,
  ExternalLink,
  History,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import { toast } from 'sonner';

import { buildDownloadableImportReport } from '@/components/ImportTidasPackage/reportContent';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/cn';
import { fetchPackageReport, getTidasPackageJobApi } from '@/services/general/api';
import { getDocumentationUrl } from '@/services/general/runtimeLocale';
import {
  currentFinalPublication,
  finalPublicationHistory,
  finalResultDownload,
  type CurrentFinalPublication,
  type PublicationHistoryCursor,
  type PublicationHistoryPage,
} from '@/services/lcaReleases/finalResults';
import { getSystemUserRoleApi } from '@/services/roles/api';
import {
  getTidasPackageTaskGeneration,
  getTidasPackageTaskOwnerId,
  submitTidasPackageExportTask,
  submitTidasPackageImportTask,
} from '@/services/tidasPackage/taskCenter';

const TIDAS_PACKAGE_IMPORT_DOCS_PATH = '/docs/openapi/tidas-package-import';

export function TidasImportReportButton({
  jobId,
  reportAvailable,
}: {
  jobId: string;
  reportAvailable?: boolean;
}) {
  const intl = useIntl();
  const [loading, setLoading] = useState(false);
  const requestGeneration = useRef(0);
  const activeDownload = useRef<AbortController | null>(null);

  useEffect(() => {
    setLoading(false);
    return () => {
      requestGeneration.current += 1;
      activeDownload.current?.abort();
    };
  }, [jobId]);

  const handleDownload = async () => {
    const generation = requestGeneration.current;
    const controller = new AbortController();
    activeDownload.current = controller;
    setLoading(true);
    try {
      const result = await getTidasPackageJobApi(jobId);
      if (generation === requestGeneration.current) {
        const artifact = result.data?.artifacts_by_kind?.import_report;
        if (result.error || !result.data?.ok || !artifact?.signed_download_url) {
          throw new Error('report_unavailable');
        }
        const report = await fetchPackageReport<unknown>(artifact, controller.signal);
        if (generation === requestGeneration.current) {
          const downloadable = buildDownloadableImportReport(report, jobId);
          const url = URL.createObjectURL(
            new Blob([JSON.stringify(downloadable, null, 2)], {
              type: 'application/json;charset=utf-8',
            }),
          );
          const link = document.createElement('a');
          link.href = url;
          link.download = `tidas-import-report-${jobId.replace(/[^a-zA-Z0-9_-]/g, '_')}.json`;
          document.body.appendChild(link);
          try {
            link.click();
          } finally {
            link.remove();
            URL.revokeObjectURL(url);
          }
        }
      }
    } catch {
      if (generation === requestGeneration.current) {
        toast.warning(
          intl.formatMessage({
            id: 'component.tidasPackage.import.result.unavailable',
            defaultMessage:
              'Unable to load the latest result. This does not mean the import failed.',
          }),
        );
      }
    } finally {
      if (activeDownload.current === controller) activeDownload.current = null;
      if (generation === requestGeneration.current) setLoading(false);
    }
  };

  const label = intl.formatMessage({
    id: 'component.tidasPackage.import.result.report',
    defaultMessage: 'Download report',
  });

  return (
    <Button
      variant='ghost'
      size='icon-sm'
      aria-label={label}
      title={label}
      disabled={loading || reportAvailable === false}
      onClick={() => void handleDownload()}
    >
      <Download className='size-4' />
    </Button>
  );
}

export function TidasImportPanel({ onImported }: { onImported?: () => void }) {
  const intl = useIntl();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const importSequenceRef = useRef(0);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);

  const docsUrl = `${getDocumentationUrl(intl.locale)}${TIDAS_PACKAGE_IMPORT_DOCS_PATH}`;

  const handleSelectFile = (file: File | undefined) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.zip')) {
      toast.error(
        intl.formatMessage({
          id: 'component.tidasPackage.import.fileTypeError',
          defaultMessage: 'Only ZIP packages are supported',
        }),
      );
      return;
    }
    setSelectedFile(file);
  };

  const handleImport = async () => {
    if (selectedFile) {
      const generation = getTidasPackageTaskGeneration();
      const ownerId = getTidasPackageTaskOwnerId();
      const sequence = ++importSequenceRef.current;
      const isCurrent = () =>
        sequence === importSequenceRef.current &&
        generation === getTidasPackageTaskGeneration() &&
        ownerId === getTidasPackageTaskOwnerId();

      try {
        setLoading(true);
        await submitTidasPackageImportTask(selectedFile, onImported);
        if (isCurrent()) {
          toast.success(
            intl.formatMessage({
              id: 'component.tidasPackage.import.queued',
              defaultMessage: 'Import submitted. View progress and results in Task Center.',
            }),
          );
          setSelectedFile(null);
        }
      } catch {
        if (isCurrent()) {
          toast.error(
            intl.formatMessage({
              id: 'component.tidasPackage.import.error',
              defaultMessage: 'Failed to import TIDAS package',
            }),
          );
        }
      } finally {
        if (sequence === importSequenceRef.current) setLoading(false);
      }
    }
  };

  return (
    <div className='flex flex-col gap-4'>
      <div
        className='border-border bg-muted/20 flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-8 text-center'
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          handleSelectFile(e.dataTransfer.files?.[0]);
        }}
      >
        <input
          ref={inputRef}
          id={inputId}
          type='file'
          accept='.zip'
          className='sr-only'
          onChange={(e) => {
            handleSelectFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <Upload className='text-primary size-8' />
        <p className='text-sm font-medium'>
          <FormattedMessage
            id='component.tidasPackage.import.uploadText'
            defaultMessage='Click or drag a ZIP package to this area to upload'
          />
        </p>
        <p className='text-muted-foreground text-xs'>
          <FormattedMessage
            id='component.tidasPackage.import.uploadHint'
            defaultMessage='The package will be validated before any data is imported'
          />
        </p>
        <Button
          type='button'
          variant='outline'
          size='sm'
          className='mt-2'
          onClick={() => inputRef.current?.click()}
        >
          <FormattedMessage id='pages.button.upload' defaultMessage='Upload' />
        </Button>
      </div>

      {selectedFile && (
        <div className='flex items-center justify-between rounded-md border px-3 py-2 text-sm'>
          <span className='truncate font-medium'>{selectedFile.name}</span>
          <Button
            variant='ghost'
            size='icon-sm'
            aria-label={intl.formatMessage({ id: 'pages.button.delete', defaultMessage: 'Delete' })}
            onClick={() => setSelectedFile(null)}
          >
            <Trash2 className='size-4' />
          </Button>
        </div>
      )}

      <Alert>
        <AlertTitle>
          <FormattedMessage
            id='component.tidasPackage.import.apiGuide.title'
            defaultMessage='API import'
          />
        </AlertTitle>
        <AlertDescription className='mt-1 flex flex-col gap-1'>
          <span>
            <FormattedMessage
              id='component.tidasPackage.import.apiGuide.summary'
              defaultMessage='See the English API import documentation for the full request flow and integration details.'
            />
          </span>
          <a
            href={docsUrl}
            target='_blank'
            rel='noreferrer'
            className='text-primary inline-flex items-center gap-1 underline underline-offset-4'
          >
            <FormattedMessage
              id='component.tidasPackage.import.apiGuide.docs'
              defaultMessage='Open English API import docs'
            />
            <ExternalLink className='size-3.5' />
          </a>
        </AlertDescription>
      </Alert>

      <div className='flex justify-end'>
        <Button disabled={!selectedFile || loading} onClick={() => void handleImport()}>
          <FormattedMessage id='component.tidasPackage.import.confirm' defaultMessage='Import' />
        </Button>
      </div>
    </div>
  );
}

function PublicationHistoryPanel({
  downloading,
  onDownload,
}: {
  downloading?: string;
  onDownload: (id: string, format: 'tidas' | 'ilcd') => void;
}) {
  const intl = useIntl();
  const [rows, setRows] = useState<PublicationHistoryPage['publications']>([]);
  const [cursor, setCursor] = useState<PublicationHistoryCursor | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const controller = useRef<AbortController | undefined>(undefined);

  const load = useCallback(async (before?: PublicationHistoryCursor) => {
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    setLoading(true);
    setError(false);
    try {
      const reply = await finalPublicationHistory(request.signal, before);
      if (!request.signal.aborted) {
        if (reply.status !== 'ready') throw new Error('History unavailable');
        setRows((old) =>
          before
            ? [
                ...old,
                ...reply.page.publications.filter(
                  (row) => !old.some((p) => p.publicationId === row.publicationId),
                ),
              ]
            : reply.page.publications,
        );
        setCursor(reply.page.nextCursor);
      }
    } catch {
      if (!request.signal.aborted) setError(true);
    } finally {
      if (!request.signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    return () => controller.current?.abort();
  }, [load]);

  return (
    <div className='flex flex-col gap-2 pt-3'>
      {rows.map((row) => (
        <div
          key={row.publicationId}
          className='flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm'
        >
          <div className='flex items-center gap-3'>
            <span className='font-medium'>{row.releaseVersion}</span>
            <span className='text-muted-foreground text-xs'>
              {new Intl.DateTimeFormat(intl.locale, {
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
              }).format(new Date(row.publishedAt))}
            </span>
          </div>
          {row.formats.length > 0 ? (
            <div className='flex flex-wrap items-center gap-1'>
              {row.formats.map((format) => (
                <Button
                  key={format}
                  variant='ghost'
                  size='sm'
                  disabled={Boolean(downloading)}
                  onClick={() => onDownload(row.publicationId, format)}
                >
                  <Download className='size-3.5' />
                  {intl.formatMessage(
                    { id: 'component.dataTransfer.archiveLabel', defaultMessage: '{format} 7z' },
                    { format: format.toUpperCase() },
                  )}
                </Button>
              ))}
            </div>
          ) : (
            <span className='text-muted-foreground text-xs'>
              {intl.formatMessage({
                id: 'component.dataTransfer.archiveUnavailable',
                defaultMessage: 'No download available',
              })}
            </span>
          )}
        </div>
      ))}

      {loading && <Skeleton className='h-12 w-full' />}

      {error && (
        <Alert variant='destructive'>
          <AlertTitle>
            {intl.formatMessage({
              id: 'component.dataTransfer.historyError',
              defaultMessage: 'Could not load previous releases',
            })}
          </AlertTitle>
          <AlertDescription className='mt-2'>
            <Button size='sm' variant='outline' onClick={() => void load(cursor ?? undefined)}>
              {intl.formatMessage({
                id: 'component.dataTransfer.retry',
                defaultMessage: 'Retry',
              })}
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {!loading && !error && rows.length === 0 && (
        <p className='text-muted-foreground text-xs'>
          {intl.formatMessage({
            id: 'component.dataTransfer.noHistory',
            defaultMessage: 'No previous releases',
          })}
        </p>
      )}

      {!loading && !error && cursor && (
        <div>
          <Button variant='outline' size='sm' onClick={() => void load(cursor)}>
            {intl.formatMessage({
              id: 'component.dataTransfer.moreHistory',
              defaultMessage: 'Load more',
            })}
          </Button>
        </div>
      )}
    </div>
  );
}

export function DataTransferPage() {
  const intl = useIntl();
  const [activeTab, setActiveTab] = useState('export');
  const [admin, setAdmin] = useState(false);
  const [release, setRelease] = useState<CurrentFinalPublication>();
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [downloading, setDownloading] = useState<string>();
  const [historyOpen, setHistoryOpen] = useState(false);
  const downloadController = useRef<AbortController | undefined>(undefined);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setError(false);
    setDownloading(undefined);
    setRelease(undefined);

    void currentFinalPublication(controller.signal)
      .then((reply) => {
        if (active) {
          setError(reply.status !== 'ready');
          setRelease(reply.status === 'ready' ? reply.publication : null);
        }
      })
      .catch(() => {
        if (active) {
          setError(true);
          setRelease(null);
        }
      });

    void getSystemUserRoleApi()
      .then((role) => {
        if (active) setAdmin(role?.role === 'admin' || role?.role === 'owner');
      })
      .catch(() => {
        if (active) setAdmin(false);
      });

    return () => {
      active = false;
      controller.abort();
      downloadController.current?.abort();
    };
  }, [retry]);

  const handleSubmitExport = (scope: 'current_user' | 'open_data') => {
    try {
      submitTidasPackageExportTask({ scope });
      toast.success(
        intl.formatMessage({
          id: 'component.dataTransfer.submitted',
          defaultMessage: 'Export submitted. View progress in Task Center.',
        }),
      );
    } catch {
      toast.error(
        intl.formatMessage({
          id: 'component.dataTransfer.error',
          defaultMessage: 'Could not read or download. Please retry.',
        }),
      );
    }
  };

  const handleDownloadArchive = async (format: 'tidas' | 'ilcd', publicationId: string) => {
    downloadController.current?.abort();
    const controller = new AbortController();
    downloadController.current = controller;
    setDownloading(`${publicationId}:${format}`);
    try {
      const reply = await finalResultDownload(publicationId, format, controller.signal);
      if (!controller.signal.aborted) {
        if (reply.status !== 'ready') throw new Error('Download unavailable');
        const link = document.createElement('a');
        link.href = reply.download.url;
        link.download = reply.download.file.name;
        link.rel = 'noopener noreferrer';
        document.body.appendChild(link);
        link.click();
        link.remove();
      }
    } catch {
      if (!controller.signal.aborted) {
        toast.error(
          intl.formatMessage({
            id: 'component.dataTransfer.error',
            defaultMessage: 'Could not read or download. Please retry.',
          }),
        );
      }
    } finally {
      if (!controller.signal.aborted) setDownloading(undefined);
    }
  };

  return (
    <div className='mx-auto flex max-w-5xl flex-col gap-6'>
      <div>
        <h1 className='font-heading text-2xl font-semibold tracking-tight'>
          <FormattedMessage
            id='component.dataTransfer.title'
            defaultMessage='Data import and export'
          />
        </h1>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value='import'>
            <FormattedMessage id='component.dataTransfer.import' defaultMessage='Import' />
          </TabsTrigger>
          <TabsTrigger value='export'>
            <FormattedMessage
              id='component.dataTransfer.export'
              defaultMessage='Export & download'
            />
          </TabsTrigger>
        </TabsList>

        <TabsContent value='import'>
          <Card>
            <CardContent className='pt-6'>
              <TidasImportPanel />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value='export' className='flex flex-col gap-4'>
          <p className='text-muted-foreground text-sm'>
            <FormattedMessage
              id='component.dataTransfer.taskHint'
              defaultMessage='View import and export progress and files in Task Center.'
            />
          </p>

          <Card>
            <CardHeader>
              <CardTitle className='text-base'>
                <FormattedMessage id='component.dataTransfer.myData' defaultMessage='My datasets' />
              </CardTitle>
              <CardDescription>
                <FormattedMessage
                  id='component.dataTransfer.myDescription'
                  defaultMessage='Export the processes, flows, and other datasets you created, together with their referenced data, for backup and migration.'
                />
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button variant='outline' onClick={() => handleSubmitExport('current_user')}>
                <Download className='size-4' />
                <FormattedMessage
                  id='component.dataTransfer.exportTidas'
                  defaultMessage='Export TIDAS ZIP'
                />
              </Button>
            </CardContent>
          </Card>

          {admin && (
            <Card>
              <CardHeader>
                <CardTitle className='text-base'>
                  <FormattedMessage
                    id='component.dataTransfer.publicData'
                    defaultMessage='Public datasets'
                  />
                </CardTitle>
                <CardDescription>
                  <FormattedMessage
                    id='component.dataTransfer.publicDescription'
                    defaultMessage='Export public datasets and required references.'
                  />
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button variant='outline' onClick={() => handleSubmitExport('open_data')}>
                  <Download className='size-4' />
                  <FormattedMessage
                    id='component.dataTransfer.exportTidas'
                    defaultMessage='Export TIDAS ZIP'
                  />
                </Button>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className='flex flex-row items-start justify-between gap-2'>
              <div>
                <CardTitle className='text-base'>
                  <FormattedMessage
                    id='component.dataTransfer.resultLibrary'
                    defaultMessage='Result database'
                  />
                </CardTitle>
                <CardDescription>
                  <FormattedMessage
                    id='component.dataTransfer.resultDescription'
                    defaultMessage='Results calculated and published by the TianGong LCA platform, including life cycle inventory (LCI) and life cycle impact assessment (LCIA) results, for use as background data in LCA modeling.'
                  />
                </CardDescription>
              </div>
              <Button
                variant='ghost'
                size='icon-sm'
                aria-label={intl.formatMessage({
                  id: 'component.dataTransfer.refresh',
                  defaultMessage: 'Refresh release',
                })}
                onClick={() => setRetry((v) => v + 1)}
              >
                <RefreshCw className='size-4' />
              </Button>
            </CardHeader>
            <CardContent className='flex flex-col gap-4'>
              {release === undefined ? (
                <Skeleton className='h-12 w-full' />
              ) : error ? (
                <Alert variant='destructive'>
                  <AlertTitle>
                    <FormattedMessage
                      id='component.dataTransfer.error'
                      defaultMessage='Could not read or download. Please retry.'
                    />
                  </AlertTitle>
                </Alert>
              ) : release ? (
                <div className='flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2.5'>
                  <div className='flex items-center gap-2'>
                    <span className='font-semibold'>{release.releaseVersion}</span>
                    <Badge>
                      <FormattedMessage
                        id='component.dataTransfer.currentVersion'
                        defaultMessage='Current'
                      />
                    </Badge>
                  </div>
                  <div className='flex flex-wrap items-center gap-1'>
                    {(['tidas', 'ilcd'] as const).map((format) => (
                      <Button
                        key={format}
                        variant='ghost'
                        size='sm'
                        disabled={Boolean(downloading)}
                        onClick={() => void handleDownloadArchive(format, release.publicationId)}
                      >
                        <Download className='size-3.5' />
                        {intl.formatMessage(
                          {
                            id: 'component.dataTransfer.archiveLabel',
                            defaultMessage: '{format} 7z',
                          },
                          { format: format.toUpperCase() },
                        )}
                      </Button>
                    ))}
                  </div>
                </div>
              ) : (
                <p className='text-muted-foreground text-sm'>
                  <FormattedMessage
                    id='component.dataTransfer.noRelease'
                    defaultMessage='No published result library is available.'
                  />
                </p>
              )}

              <div className='border-t pt-2'>
                <Button
                  variant='ghost'
                  size='sm'
                  className='w-full justify-between'
                  aria-expanded={historyOpen}
                  onClick={() => setHistoryOpen((prev) => !prev)}
                >
                  <span className='flex items-center gap-2'>
                    <History className='size-4' />
                    <FormattedMessage
                      id='component.dataTransfer.history'
                      defaultMessage='Previous releases'
                    />
                  </span>
                  <ChevronDown
                    className={cn('size-4 transition-transform', historyOpen && 'rotate-180')}
                  />
                </Button>

                {historyOpen && (
                  <PublicationHistoryPanel
                    key={retry}
                    downloading={downloading}
                    onDownload={(id, format) => void handleDownloadArchive(format, id)}
                  />
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
