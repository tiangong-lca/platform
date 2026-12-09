import { ChevronLeft, ChevronRight, Plus, RefreshCw, Search, X } from 'lucide-react';
import { useIntl } from 'react-intl';

import { Alert, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
import {
  deriveResultSetWorkflowSummary,
  resultSetActionMessage,
  resultSetStatusMessage,
} from '@/pages/DataProcessing/resultSetWorkflow';
import type { LciaResultPublication, LciaResultSetV1 } from '@/services/dataProducts';
import type { TaskSummaryV2 } from '@/services/taskCenter/types';

export interface ResultSetDirectoryProps {
  resultSets: LciaResultSetV1[];
  tasks: TaskSummaryV2[];
  publications: LciaResultPublication[];
  loading: boolean;
  error: string | null;
  search: string;
  onQueryChange: (search: string) => void;
  onOpen: (resultSet: LciaResultSetV1) => void;
  onCreate: () => void;
  onRefresh: () => void;
}

const DIRECTORY_PAGE_SIZES = [20, 50, 100] as const;

export function ResultSetDirectory(props: ResultSetDirectoryProps) {
  const intl = useIntl();
  const t = (id: string, defaultMessage: string) => intl.formatMessage({ id, defaultMessage });

  const params = new URLSearchParams(props.search);
  const query = params.get('rsQuery') ?? '';
  const filter = params.get('rsStatus') ?? 'all';
  const oldestFirst = params.get('rsOrder') === 'oldest';
  const parsedSize = Number(params.get('rsSize'));
  const pageSize = DIRECTORY_PAGE_SIZES.includes(parsedSize as 20 | 50 | 100) ? parsedSize : 50;

  const update = (values: Record<string, string>) => {
    const next = new URLSearchParams(props.search);
    Object.entries(values).forEach(([key, value]) => {
      if (value) next.set(key, value);
      else next.delete(key);
    });
    props.onQueryChange(`?${next.toString()}`);
  };

  const rows = props.resultSets
    .map((resultSet) => ({
      ...resultSet,
      summary: deriveResultSetWorkflowSummary(
        resultSet.resultSetId,
        props.tasks,
        props.publications,
      ),
    }))
    .filter(
      (row) =>
        `${row.name} ${row.resultSetId}`
          .toLocaleLowerCase()
          .includes(query.trim().toLocaleLowerCase()) &&
        (filter === 'all' || row.summary.buildStatus === filter),
    )
    .sort(
      (a, b) =>
        (oldestFirst ? 1 : -1) *
        (a.createdAt.localeCompare(b.createdAt) || a.resultSetId.localeCompare(b.resultSetId)),
    );

  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const requestedPage = Number(params.get('rsPage'));
  const page = Math.min(
    Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1,
    totalPages,
  );
  const visibleRows = rows.slice((page - 1) * pageSize, page * pageSize);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('pages.dataProcessing.resultSets.title', 'Result sets')}</CardTitle>
      </CardHeader>
      <CardContent className='flex flex-col gap-4'>
        <div className='flex flex-wrap items-center justify-between gap-2'>
          <div className='flex flex-1 flex-wrap items-center gap-2'>
            <div className='relative w-full max-w-xs'>
              <Search className='text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2' />
              <Input
                aria-label={t(
                  'pages.dataProcessing.workspace.search',
                  'Search loaded names or IDs',
                )}
                placeholder={t(
                  'pages.dataProcessing.workspace.search',
                  'Search loaded names or IDs',
                )}
                value={query}
                onChange={(event) => update({ rsQuery: event.target.value, rsPage: '1' })}
                className='pr-8 pl-8'
              />
              {query && (
                <button
                  type='button'
                  aria-label={t('pages.button.clear', 'Clear')}
                  onClick={() => update({ rsQuery: '', rsPage: '1' })}
                  className='text-muted-foreground hover:text-foreground absolute top-1/2 right-2 -translate-y-1/2'
                >
                  <X className='size-3.5' />
                </button>
              )}
            </div>

            <Select
              value={filter}
              onValueChange={(value) => update({ rsStatus: value, rsPage: '1' })}
            >
              <SelectTrigger
                className='w-48'
                aria-label={t('pages.dataProcessing.resultSets.status.build', 'Calculation')}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='all'>
                  {t('pages.dataProcessing.workspace.allStatuses', 'All calculation states')}
                </SelectItem>
                {(['ready', 'running', 'failed', 'unknown'] as const).map((status) => (
                  <SelectItem key={status} value={status}>
                    {resultSetStatusMessage(t, 'build', status)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={oldestFirst ? 'oldest' : 'newest'}
              onValueChange={(value) => update({ rsOrder: value, rsPage: '1' })}
            >
              <SelectTrigger
                className='w-36'
                aria-label={t('pages.dataProcessing.workspace.sort', 'Creation order')}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='newest'>
                  {t('pages.dataProcessing.workspace.newest', 'Newest first')}
                </SelectItem>
                <SelectItem value='oldest'>
                  {t('pages.dataProcessing.workspace.oldest', 'Oldest first')}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className='flex items-center gap-2'>
            <Button variant='outline' disabled={props.loading} onClick={props.onRefresh}>
              <RefreshCw className='size-4' />
              {t('pages.dataProcessing.resultSets.refresh', 'Refresh')}
            </Button>
            <Button
              aria-label={t('pages.dataProcessing.resultSets.create', 'Create result set')}
              onClick={props.onCreate}
            >
              <Plus className='size-4' />
              {t('pages.dataProcessing.resultSets.create', 'Create result set')}
            </Button>
          </div>
        </div>

        <p className='text-muted-foreground text-xs'>
          {intl.formatMessage(
            {
              id: 'pages.dataProcessing.workspace.loaded',
              defaultMessage:
                '{count} records loaded (up to 200). Search and filters apply only to these records.',
            },
            { count: props.resultSets.length },
          )}
        </p>

        {props.error && (
          <Alert variant='destructive'>
            <AlertTitle>{props.error}</AlertTitle>
          </Alert>
        )}

        <div className='rounded-lg border'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>
                  {t('pages.dataProcessing.form.packageName', 'Result set name')}
                </TableHead>
                <TableHead>
                  {t('pages.dataProcessing.resultSets.status.closure', 'Completeness')}
                </TableHead>
                <TableHead>
                  {t('pages.dataProcessing.resultSets.status.build', 'Calculation')}
                </TableHead>
                <TableHead>{t('pages.dataProcessing.tabs.publication', 'Publication')}</TableHead>
                <TableHead>{t('pages.dataProcessing.workspace.created', 'Created')}</TableHead>
                <TableHead>{t('pages.dataProcessing.jobs.action', 'Action')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {props.loading ? (
                Array.from({ length: 3 }).map((_, idx) => (
                  <TableRow key={`sk-${idx}`}>
                    {Array.from({ length: 6 }).map((__, colIdx) => (
                      <TableCell key={`sk-${idx}-${colIdx}`}>
                        <Skeleton className='h-4 w-full max-w-36' />
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              ) : visibleRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className='text-muted-foreground h-24 text-center text-sm'>
                    {intl.formatMessage({
                      id: 'pages.table.empty',
                      defaultMessage: 'No records found',
                    })}
                  </TableCell>
                </TableRow>
              ) : (
                visibleRows.map((row) => (
                  <TableRow
                    key={row.resultSetId}
                    data-testid={`data-processing-result-set-${row.resultSetId}`}
                  >
                    <TableCell>
                      <button
                        type='button'
                        className='text-primary cursor-pointer text-left font-medium hover:underline'
                        onClick={() => props.onOpen(row)}
                      >
                        {row.name}
                      </button>
                    </TableCell>
                    <TableCell>
                      {resultSetStatusMessage(t, 'closure', row.summary.closureStatus)}
                    </TableCell>
                    <TableCell>
                      {resultSetStatusMessage(t, 'build', row.summary.buildStatus)}
                    </TableCell>
                    <TableCell>
                      {resultSetStatusMessage(t, 'publication', row.summary.publicationStatus)}
                    </TableCell>
                    <TableCell className='text-xs tabular-nums'>
                      {new Date(row.createdAt).toLocaleString(intl.locale)}
                    </TableCell>
                    <TableCell>
                      <Button variant='outline' size='sm' onClick={() => props.onOpen(row)}>
                        {resultSetActionMessage(t, row.summary.nextAction)}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        <div className='flex flex-wrap items-center justify-between gap-2 text-sm'>
          <span className='text-muted-foreground tabular-nums'>{`${rows.length} · ${page} / ${totalPages}`}</span>
          <div className='flex items-center gap-2'>
            <Select
              value={String(pageSize)}
              onValueChange={(next) => update({ rsPage: '1', rsSize: next })}
            >
              <SelectTrigger
                className='h-8 w-auto min-w-[6.75rem]'
                aria-label={intl.formatMessage({
                  id: 'pages.table.pagination.pageSize',
                  defaultMessage: 'Results per page',
                })}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DIRECTORY_PAGE_SIZES.map((size) => (
                  <SelectItem key={size} value={String(size)}>
                    {intl.formatMessage(
                      {
                        id: 'pages.table.pagination.perPage',
                        defaultMessage: '{size} / page',
                      },
                      { size },
                    )}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              variant='outline'
              size='icon-sm'
              disabled={page <= 1}
              aria-label={intl.formatMessage({
                id: 'pages.table.pagination.previous',
                defaultMessage: 'Previous page',
              })}
              onClick={() => update({ rsPage: String(page - 1), rsSize: String(pageSize) })}
            >
              <ChevronLeft className='size-4' />
            </Button>
            <Button
              variant='outline'
              size='icon-sm'
              disabled={page >= totalPages}
              aria-label={intl.formatMessage({
                id: 'pages.table.pagination.next',
                defaultMessage: 'Next page',
              })}
              onClick={() => update({ rsPage: String(page + 1), rsSize: String(pageSize) })}
            >
              <ChevronRight className='size-4' />
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
