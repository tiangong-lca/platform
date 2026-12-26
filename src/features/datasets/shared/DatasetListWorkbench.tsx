import type { ReadingChoice } from '../shared/DatasetReading';
import type { ColumnDef } from '@tanstack/react-table';
import {
  CloudUpload,
  Copy,
  Download,
  Eye,
  ListFilter,
  ChevronDown,
  History,
  MoreHorizontal,
  Maximize2,
  Minimize2,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  useCallback,
  useContext,
  useLayoutEffect,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import { useLocation } from 'react-router';
import { toast } from 'sonner';

import { SidebarCollapsedContext } from '@/app/layout/AppShell';
import { useAppLocale } from '@/app/providers/AppIntlProvider';
import {
  extractContributeDataError,
  getContributeDataErrorMessage,
} from '@/components/ContributeData/utils';
import { AllVersionsSheet, type VersionListItem } from '@/components/shared/AllVersionsSheet';
import {
  CatalogDisplayOptions,
  adjustCatalogColumns,
  useCatalogPreferences,
} from '@/components/shared/CatalogPreferences';
import { TruncatedCell } from '@/components/shared/TruncatedCell';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { DataTable, type DataTableSortState } from '@/components/shared/DataTable';
import { getDataListColumnId, normalizeDataListColumns } from '@/components/shared/dataListColumns';
import {
  TaxonomyCascader,
  type TaxonomyNode,
  type TaxonomySelection,
} from '@/components/shared/TaxonomyCascader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ActionTooltip } from '@/components/ui/tooltip';
import { cn } from '@/lib/cn';
import {
  getReferenceLookupUuid,
  showInvalidReferenceLookupUuidMessage,
  type DatasetSearchMode,
} from '@/pages/Utils/referenceLookup';
import { useSubmittedDatasetSearch } from '@/pages/Utils/useSubmittedDatasetSearch';
import {
  attachStateCodesToRows,
  getAllVersions,
  type TidasPackageRootTable,
} from '@/services/general/api';
import { contributeDatasetWithRefs } from '@/services/general/contribute';
import type { DataTabKey } from '@/services/general/data';
import { useDatasetPage } from '@/components/shared/useDatasetPage';
import type { DatasetClassificationFilterValue } from '@/services/general/datasetClassification';
import { resolveRouteViewState } from '@/services/general/routeViewState';
import { getDataSource, getLang, getLangText, isDataUnderReview } from '@/services/general/util';
import { getTeamById } from '@/services/teams/api';
import type { TeamTable } from '@/services/teams/data';
import { submitTidasPackageExportTask } from '@/services/tidasPackage/taskCenter';

import { CatalogReturnContext } from './CatalogReturn';
import { CatalogPreview } from './CatalogPreview';
import { DatasetImportDialog } from './DatasetImportDialog';
import { formatDateCell } from './datasetFormUtils';
import { loadClassificationTaxonomy, WORKFLOW_STATUS_OPTIONS } from './datasetOptions';

export type DatasetFormAction = 'create' | 'edit' | 'copy' | 'createVersion';

export interface DatasetFormOpenState {
  action: DatasetFormAction;
  initialTab?: string;
  initialReading?: ReadingChoice;
  id?: string;
  version?: string;
  newVersion?: string;
  importData?: unknown[];
  required?: boolean;
}

export interface DatasetWorkbenchRow {
  id: string;
  version: string;
  name?: string;
  shortName?: string;
  location?: string;
  locationOfSupply?: string;
  modifiedAt?: Date | string;
  stateCode?: number;
  teamId?: string;
}

type CatalogCellProps = { row: { original: DatasetWorkbenchRow } };

export function CatalogVersionCell({ row }: CatalogCellProps) {
  return <TruncatedCell as='span' text={row.original.version} className='tabular-nums' />;
}

export function CatalogUpdatedAtCell({ row }: CatalogCellProps) {
  return (
    <TruncatedCell
      as='span'
      text={formatDateCell(row.original.modifiedAt)}
      fallback='—'
      className='text-foreground/70 tabular-nums'
    />
  );
}

export interface DatasetWorkbenchFetchParams {
  page: number;
  pageSize: number;
  sort: DataTableSortState;
  lang: string;
  dataSource: DataTabKey;
  tid: string;
  stateCode?: number;
  classification: DatasetClassificationFilterValue[];
  keyword: string;
  searchMode: DatasetSearchMode;
}

export interface DatasetListWorkbenchProps<TRow extends DatasetWorkbenchRow> {
  tableName: TidasPackageRootTable;
  rootRefType: string;
  classificationCategory:
    'Contact' | 'Source' | 'UnitGroup' | 'FlowProperty' | 'Flow' | 'Process' | 'LifeCycleModel';
  allVersionsColumnsSql: string;
  domainTitle: ReactNode;
  domainSubtitle?: ReactNode;
  columns: ColumnDef<TRow, unknown>[];
  rowContext?: (item: TRow, rows: TRow[]) => string;
  tableClassName?: string;
  sortableColumns?: readonly string[];
  fetchRows: (
    params: DatasetWorkbenchFetchParams,
  ) => Promise<{ data?: TRow[]; total?: number; success?: boolean }>;
  loadDetailForContribute: (id: string, version: string) => Promise<unknown>;
  deleteDataset: (id: string, version: string) => Promise<{ error?: { message?: string } | null }>;
  extraFilter?: ReactNode;
  extraFilterKey?: string;
  onResetExtraFilter?: () => void;
  headerActions?: ReactNode;
  onOpenView?: (target: { id: string; version: string }) => void;
  onOpenForm?: (state: DatasetFormOpenState) => void;
  renderFormSheet: (controls: {
    state: DatasetFormOpenState | null;
    onClose: () => void;
    onSaved: () => void;
  }) => ReactNode;
  renderViewSheet: (controls: {
    target: { id: string; version: string } | null;
    onEdit?: (tab: string, reading: ReadingChoice) => void;
    onClose: () => void;
  }) => ReactNode;
}

export function DatasetListWorkbench<TRow extends DatasetWorkbenchRow>({
  tableName,
  rootRefType,
  classificationCategory,
  allVersionsColumnsSql,
  domainTitle,
  domainSubtitle,
  columns,
  rowContext,
  tableClassName,
  sortableColumns = ['modifiedAt', 'version'],
  fetchRows,
  loadDetailForContribute,
  deleteDataset,
  extraFilter,
  extraFilterKey = '',
  onResetExtraFilter,
  headerActions,
  onOpenView,
  onOpenForm,
  renderFormSheet,
  renderViewSheet,
}: DatasetListWorkbenchProps<TRow>) {
  const intl = useIntl();
  const { locale } = useAppLocale();
  const lang = getLang(locale);
  const location = useLocation();

  const dataSource = getDataSource(location.pathname) as DataTabKey;
  const searchParams = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const tid = searchParams.get('tid') ?? '';
  const deepLinkId = searchParams.get('id') ?? '';
  const deepLinkVersion = searchParams.get('version') ?? '';
  const deepLinkRequired =
    resolveRouteViewState('dataset-required', searchParams.get('required')) === 'required';
  const deepLinkMode = resolveRouteViewState('dataset-drawer-mode', searchParams.get('mode'));

  const catalogReturn = useContext(CatalogReturnContext);
  const sidebarCollapsed = useContext(SidebarCollapsedContext);
  const [saved] = useState(() => {
    const snapshot = catalogReturn?.read();
    return snapshot?.tid === tid ? snapshot : undefined;
  });
  const { draftMode, setDraftMode, submitted, submitSearch } = useSubmittedDatasetSearch(
    'normal',
    '',
    saved?.search,
  );
  const [team, setTeam] = useState<TeamTable | null>(null);
  const [page, setPage] = useState(saved?.page ?? 1);
  const [pageSize, setPageSize] = useState(saved?.pageSize ?? 50);
  const [sort, setSort] = useState<DataTableSortState>(saved?.sort ?? {});
  const [narrowScreen] = useState(() => window.matchMedia('(max-width: 47.999rem)'));
  const [narrow, setNarrow] = useState(narrowScreen.matches);
  const [showFilters, setShowFilters] = useState(false);
  const [showActions, setShowActions] = useState(false);
  useEffect(() => {
    const sync = () => setNarrow(narrowScreen.matches);
    narrowScreen.addEventListener('change', sync);
    return () => narrowScreen.removeEventListener('change', sync);
  }, [narrowScreen]);
  const [workflowStatus, setWorkflowStatus] = useState<string>(saved?.workflowStatus ?? 'all');
  const [taxonomyOptions, setTaxonomyOptions] = useState<TaxonomyNode[]>([]);
  const [classificationSel, setClassificationSel] = useState<TaxonomySelection>(
    saved?.classification ?? {
      ids: [],
      values: [],
      labels: [],
    },
  );
  const [formState, setFormState] = useState<DatasetFormOpenState | null>(null);
  const [viewTarget, setViewTarget] = useState<{ id: string; version: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TRow | null>(null);
  const [contributeTarget, setContributeTarget] = useState<TRow | null>(null);
  const [versionsTarget, setVersionsTarget] = useState<{
    id: string;
    version: string;
    title: string;
  } | null>(null);

  const previewButton = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (!viewTarget) {
      previewButton.current?.focus({ preventScroll: true });
      previewButton.current = null;
    }
  }, [viewTarget]);

  const triggerView = useCallback(
    (target: { id: string; version: string }, button: HTMLButtonElement | null = null) => {
      if (onOpenView) {
        onOpenView(target);
        return;
      }
      previewButton.current = button;
      setViewTarget(target);
    },
    [onOpenView],
  );

  const triggerForm = useCallback(
    (next: DatasetFormOpenState) => {
      if (onOpenForm) {
        onOpenForm(next);
        return;
      }
      setFormState(next);
    },
    [onOpenForm],
  );

  useEffect(() => {
    if (!tid) {
      setTeam(null);
      return;
    }
    let active = true;
    void getTeamById(tid).then((res) => {
      if (active && res?.data?.[0]) setTeam(res.data[0] as TeamTable);
    });
    return () => {
      active = false;
    };
  }, [tid]);

  useEffect(() => {
    let active = true;
    void loadClassificationTaxonomy(classificationCategory, lang).then((nodes) => {
      if (active) setTaxonomyOptions(nodes);
    });
    return () => {
      active = false;
    };
  }, [classificationCategory, lang]);

  useEffect(() => {
    if (deepLinkId && deepLinkVersion) {
      if (dataSource === 'my' && deepLinkMode === 'edit') {
        setViewTarget(null);
        setFormState({
          action: 'edit',
          id: deepLinkId,
          version: deepLinkVersion,
          required: deepLinkRequired,
        });
      } else {
        setFormState(null);
        setViewTarget({ id: deepLinkId, version: deepLinkVersion });
      }
    }
  }, [dataSource, deepLinkId, deepLinkMode, deepLinkRequired, deepLinkVersion]);

  const classificationFilters: DatasetClassificationFilterValue[] = useMemo(() => {
    const code = classificationSel.ids[classificationSel.ids.length - 1];
    if (!code) return [];
    return [{ scope: 'classification', code, path: classificationSel.ids }];
  }, [classificationSel.ids]);

  const parsedStateCode = workflowStatus === 'all' ? undefined : Number(workflowStatus);

  const filterCount =
    Number(classificationFilters.length > 0) +
    Number(workflowStatus !== 'all') +
    Number(Boolean(extraFilterKey) && extraFilterKey !== 'all');
  const resetFilters = () => {
    setWorkflowStatus('all');
    setClassificationSel({ ids: [], values: [], labels: [] });
    onResetExtraFilter?.();
    setPage(1);
  };

  const fetchPage = useCallback(async () => {
    const res = await fetchRows({
      page,
      pageSize,
      sort,
      lang,
      dataSource,
      tid,
      stateCode: parsedStateCode,
      classification: classificationFilters,
      keyword: submitted.keyword,
      searchMode: submitted.mode,
    });
    if (dataSource === 'my' && Array.isArray(res?.data) && res.data.length > 0) {
      const withState = await attachStateCodesToRows(tableName, res.data);
      return { ...res, data: withState };
    }
    return res;
  }, [
    classificationFilters,
    dataSource,
    extraFilterKey,
    fetchRows,
    lang,
    page,
    pageSize,
    parsedStateCode,
    sort,
    submitted.keyword,
    submitted.mode,
    submitted.revision,
    tableName,
    tid,
  ]);

  const {
    rows,
    total,
    loading,
    failed,
    reload: loadRows,
  } = useDatasetPage(fetchPage, true, `${tableName}:${dataSource}:${tid}`);

  const handleSearch = (keyword: string) => {
    if (draftMode === 'reference' && !getReferenceLookupUuid(keyword)) {
      showInvalidReferenceLookupUuidMessage(intl);
      return;
    }
    setPage(1);
    submitSearch(keyword);
  };

  const handleExportRow = (row: TRow) => {
    submitTidasPackageExportTask({
      roots: [{ table: tableName, id: row.id, version: row.version }],
    });
    toast.success(
      intl.formatMessage({
        id: 'component.tidasPackage.export.submitted',
        defaultMessage: 'Export task submitted. Check the task center for progress and download.',
      }),
    );
  };

  const handleConfirmDelete = async () => {
    const target = deleteTarget!;
    const res = await deleteDataset(target.id, target.version);
    if (res?.error) {
      toast.error(
        res.error.message ||
          intl.formatMessage({ id: 'pages.action.error', defaultMessage: 'Action failed' }),
      );
      return;
    }
    toast.success(
      intl.formatMessage({
        id: 'pages.button.delete.success',
        defaultMessage: 'Selected record has been deleted.',
      }),
    );
    void loadRows();
  };

  const handleConfirmContribute = async () => {
    const target = contributeTarget!;
    const res = await contributeDatasetWithRefs({
      id: target.id,
      version: target.version,
      rootType: rootRefType,
      loadDetail: () => loadDetailForContribute(target.id, target.version),
    });
    const error = extractContributeDataError(res);
    if (error) {
      toast.error(getContributeDataErrorMessage(intl, error));
      return;
    }
    toast.success(
      intl.formatMessage({
        id: 'component.contributeData.success',
        defaultMessage: 'Data contributed to the team successfully.',
      }),
    );
    void loadRows();
  };

  const loadVersions = useCallback(
    async (datasetId: string, current: number, pageSize: number) => {
      const res = await getAllVersions(
        allVersionsColumnsSql,
        tableName,
        datasetId,
        { current, pageSize },
        { version: 'descend' },
        lang,
        dataSource,
        parsedStateCode,
      );
      const list = (res?.data ?? []) as Array<Record<string, unknown>>;
      const data: VersionListItem[] = list.map((item) => {
        const locationValue = item.location ?? item.locationOfSupply;
        const dataTypeValue = item.typeOfDataSet ?? item.flowType;
        return {
          id: String(item.id),
          version: String(item.version),
          name: String(item.name ?? item.shortName ?? '-'),
          location: locationValue ? String(locationValue) : undefined,
          referenceYear: item.referenceYear ? String(item.referenceYear) : undefined,
          dataType: dataTypeValue ? String(dataTypeValue) : undefined,
          modifiedAt: formatDateCell(item.modifiedAt as Date | string | undefined),
          stateCode: typeof item.stateCode === 'number' ? item.stateCode : undefined,
        };
      });
      return { data, success: res.success, total: res.total };
    },
    [allVersionsColumnsSql, dataSource, lang, parsedStateCode, tableName],
  );

  const tableColumns = useMemo<ColumnDef<TRow, unknown>[]>(() => {
    const context = rowContext && ((item: TRow) => rowContext(item, rows));
    const actionsCol: ColumnDef<TRow, unknown> = {
      id: 'actions',
      meta: {
        widthRem: narrow ? 3.5 : dataSource === 'my' ? 7.5 : 5.5,
        headerClassName: 'text-right',
      },
      header: () => <FormattedMessage id='pages.table.title.option' defaultMessage='Actions' />,
      cell: ({ row }) => {
        const record = row.original;
        const underReview = isDataUnderReview(record.stateCode);
        const canContribute = dataSource === 'my' && !underReview && !record.teamId;
        const viewLabel = intl.formatMessage({ id: 'pages.button.view', defaultMessage: 'View' });
        const editLabel = intl.formatMessage({ id: 'pages.button.edit', defaultMessage: 'Edit' });
        const moreLabel = intl.formatMessage({
          id: 'pages.table.moreActions',
          defaultMessage: 'More actions',
        });
        return (
          <div className='flex items-center justify-end gap-0.5 whitespace-nowrap'>
            {!narrow && (
              <ActionTooltip label={viewLabel}>
                <Button
                  variant='ghost'
                  size='icon-sm'
                  onClick={(event) =>
                    triggerView({ id: record.id, version: record.version }, event.currentTarget)
                  }
                  aria-description={context?.(record)}
                  aria-label={viewLabel}
                >
                  <Eye className='size-4' />
                </Button>
              </ActionTooltip>
            )}
            {!narrow && dataSource === 'my' && (
              <ActionTooltip label={editLabel}>
                <Button
                  variant='ghost'
                  size='icon-sm'
                  disabled={underReview}
                  onClick={() =>
                    triggerForm({ action: 'edit', id: record.id, version: record.version })
                  }
                  aria-label={editLabel}
                >
                  <Pencil className='size-4' />
                </Button>
              </ActionTooltip>
            )}
            <DropdownMenu>
              <ActionTooltip label={moreLabel}>
                <DropdownMenuTrigger asChild>
                  <Button variant='ghost' size='icon-sm' aria-label={moreLabel}>
                    <MoreHorizontal className='size-4' />
                  </Button>
                </DropdownMenuTrigger>
              </ActionTooltip>
              <DropdownMenuContent align='end' className='w-48'>
                {narrow && dataSource === 'my' && (
                  <DropdownMenuItem
                    disabled={underReview}
                    onSelect={() =>
                      triggerForm({ action: 'edit', id: record.id, version: record.version })
                    }
                  >
                    <Pencil className='size-4' />
                    {editLabel}
                  </DropdownMenuItem>
                )}
                {dataSource === 'my' && (
                  <>
                    <DropdownMenuItem
                      onSelect={() =>
                        triggerForm({ action: 'copy', id: record.id, version: record.version })
                      }
                    >
                      <Copy className='size-4' />
                      <FormattedMessage id='pages.button.copy' defaultMessage='Copy' />
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      disabled={!canContribute}
                      onSelect={() => setContributeTarget(record)}
                    >
                      <CloudUpload className='size-4' />
                      <FormattedMessage
                        id='pages.button.contribute'
                        defaultMessage='Contribute to team'
                      />
                    </DropdownMenuItem>
                  </>
                )}
                <DropdownMenuItem
                  onSelect={() =>
                    setVersionsTarget({
                      id: record.id,
                      version: record.version,
                      title: record.name || record.shortName || record.id,
                    })
                  }
                >
                  <History className='size-4' />
                  <FormattedMessage id='pages.button.allVersion' defaultMessage='All Versions' />
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => handleExportRow(record)}>
                  <Download className='size-4' />
                  <FormattedMessage id='pages.button.export' defaultMessage='Export' />
                </DropdownMenuItem>
                {dataSource === 'my' && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      disabled={underReview}
                      className='text-destructive focus:text-destructive'
                      onSelect={() => setDeleteTarget(record)}
                    >
                      <Trash2 className='size-4' />
                      <FormattedMessage id='pages.button.delete' defaultMessage='Delete' />
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        );
      },
    };
    const normalized = normalizeDataListColumns([...columns, actionsCol], {
      page,
      pageSize,
      defaultDataType: domainTitle,
      context,
    });
    if (!narrow) return normalized;
    return normalized
      .filter((column) =>
        ['name', 'shortName', 'baseName', 'actions'].includes(getDataListColumnId(column)),
      )
      .map((column) => {
        if (!['name', 'shortName', 'baseName'].includes(getDataListColumnId(column))) return column;
        return {
          ...column,
          meta: { ...column.meta, minWidthRem: 9 },
          cell: ({ row }) => {
            const item = row.original;
            const name = item.name || item.shortName || item.id;
            const area = item.location || item.locationOfSupply;
            const detail = context?.(item);
            return (
              <button
                type='button'
                className='group/name block min-h-11 w-full min-w-0 text-left focus-visible:ring-2 focus-visible:ring-ring rounded-sm'
                aria-label={`${intl.formatMessage({ id: 'pages.button.view', defaultMessage: 'View' })} · ${name} · ${item.version}`}
                aria-description={detail}
                onClick={(event) =>
                  triggerView({ id: item.id, version: item.version }, event.currentTarget)
                }
              >
                <TruncatedCell
                  as='span'
                  lines={2}
                  className='text-foreground whitespace-normal group-hover/name:underline'
                  text={name}
                />
                {detail && (
                  <span className='text-muted-foreground block text-xs whitespace-normal wrap-anywhere'>
                    {detail}
                  </span>
                )}
                <span className='text-foreground/70 mt-0.5 block text-sm whitespace-normal tabular-nums wrap-anywhere'>
                  <span>{item.version}</span>
                  {area && area !== '-' && ` · ${area}`}
                </span>
              </button>
            );
          },
        } satisfies ColumnDef<TRow, unknown>;
      });
  }, [
    columns,
    dataSource,
    domainTitle,
    intl,
    page,
    pageSize,
    triggerForm,
    triggerView,
    narrow,
    rows,
    rowContext,
  ]);

  const [fullscreen, setFullscreen] = useState(Boolean(document.fullscreenElement));
  useEffect(() => {
    const sync = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);
  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      toast.error(
        intl.formatMessage({
          id: 'pages.table.fullscreenFailed',
          defaultMessage: 'Fullscreen is unavailable in this browser.',
        }),
      );
    }
  };
  const preferences = useCatalogPreferences(tableName);
  const tableHost = useRef<HTMLDivElement>(null);
  const restorePosition = useRef(saved);
  useLayoutEffect(() => {
    const previous = restorePosition.current;
    if (!previous || loading || !rows.length) return;
    const table = tableHost.current?.querySelector('[data-slot="table-container"]');
    if (table) {
      table.scrollTop = previous.scrollTop;
      table.scrollLeft = previous.scrollLeft;
    }
    restorePosition.current = undefined;
  }, [loading, rows]);
  useLayoutEffect(() => {
    const host = tableHost.current;
    return () => {
      const table = host?.querySelector('[data-slot="table-container"]');
      catalogReturn?.remember({
        tid,
        page,
        pageSize,
        sort,
        search: submitted,
        workflowStatus,
        classification: classificationSel,
        extraFilterKey,
        scrollTop: table?.scrollTop ?? 0,
        scrollLeft: table?.scrollLeft ?? 0,
      });
    };
  }, [
    catalogReturn,
    tid,
    page,
    pageSize,
    sort,
    submitted,
    workflowStatus,
    classificationSel,
    extraFilterKey,
  ]);

  const [availableRem, setAvailableRem] = useState(Infinity);
  useLayoutEffect(() => {
    const host = tableHost.current!;
    const measure = (width: number) => {
      const rootSize = parseFloat(getComputedStyle(document.documentElement).fontSize);
      if (width > 0 && rootSize > 0) setAvailableRem(width / rootSize);
    };
    measure(host.getBoundingClientRect().width);
    const observer = new ResizeObserver(([entry]) => measure(entry.contentRect.width));
    observer.observe(host);
    return () => observer.disconnect();
  }, []);
  const showVersionLocation = columns.some((column) =>
    ['location', 'locationOfSupply'].includes(getDataListColumnId(column)),
  );
  const showVersionReferenceYear = columns.some(
    (column) => getDataListColumnId(column) === 'referenceYear',
  );
  const showVersionDataType = columns.some((column) =>
    ['dataType', 'datasetType', 'typeOfDataSet', 'flowType', 'datasetKind'].includes(
      getDataListColumnId(column),
    ),
  );
  const visibleColumns = useMemo(
    () => adjustCatalogColumns(tableColumns, preferences.prefs, availableRem),
    [tableColumns, preferences.prefs, availableRem],
  );
  const teamDisplayName = team ? getLangText(team.json?.title, lang) : '';
  const contextBadge = teamDisplayName ? (
    <Badge variant='secondary'>{teamDisplayName}</Badge>
  ) : (dataSource as string) === 'ex' ? (
    <Badge variant='secondary'>
      <FormattedMessage id='menu.exampledata' defaultMessage='Example Data' />
    </Badge>
  ) : null;
  const showTopHeader = narrow || Boolean(contextBadge) || Boolean(domainSubtitle);
  const fullscreenLabel = intl.formatMessage({
    id: 'pages.table.fullscreen',
    defaultMessage: 'Fullscreen',
  });

  const searchPlaceholder =
    draftMode === 'smart'
      ? intl.formatMessage({
          id: 'pages.search.placeholder',
          defaultMessage:
            'AI Search: Describe the data you need in one sentence or a few keywords.',
        })
      : draftMode === 'reference'
        ? intl.formatMessage({
            id: 'pages.search.referenceLookup.placeholder',
            defaultMessage: 'Reference Lookup: Enter a complete dataset UUID.',
          })
        : intl.formatMessage({
            id: 'pages.search.compactKeywords',
            defaultMessage: 'Search keywords',
          });

  const createButton =
    dataSource === 'my' ? (
      <Button onClick={() => triggerForm({ action: 'create' })}>
        <Plus className='size-4' />
        <FormattedMessage id='pages.button.create' defaultMessage='Create' />
      </Button>
    ) : null;
  const secondaryActions = (
    <>
      {headerActions}
      {dataSource === 'my' && (
        <DatasetImportDialog
          onImport={(items) => triggerForm({ action: 'create', importData: items })}
        />
      )}
    </>
  );
  return (
    <div
      className='flex h-[calc(100dvh-5.5rem)] min-h-[30rem] flex-col gap-3'
      data-testid={`dataset-page-${tableName}`}
    >
      {showTopHeader && (
        <div className='flex flex-wrap items-center justify-between gap-2'>
          <div className='flex min-w-0 flex-1 flex-wrap items-center gap-2'>
            {narrow && <h1 className='font-heading text-lg font-semibold'>{domainTitle}</h1>}
            {contextBadge}
            {domainSubtitle && <p className='text-muted-foreground text-xs'>{domainSubtitle}</p>}
          </div>

          {narrow && dataSource === 'my' && (
            <div className='flex flex-wrap items-center gap-2'>
              <Button
                variant='outline'
                size='icon'
                aria-label={intl.formatMessage({
                  id: 'pages.table.collectionActions',
                  defaultMessage: 'Dataset actions',
                })}
                aria-expanded={showActions}
                onClick={() => setShowActions(!showActions)}
              >
                <MoreHorizontal />
              </Button>
              {createButton}
            </div>
          )}
        </div>
      )}
      {narrow && dataSource === 'my' && (
        <div hidden={!showActions} className='flex flex-wrap items-center gap-2'>
          {secondaryActions}
        </div>
      )}

      <div className='flex min-h-0 flex-1 gap-4'>
        <div ref={tableHost} className='flex min-h-0 min-w-0 flex-1 flex-col'>
          <DataTable
            columns={visibleColumns}
            className={cn(
              'min-h-0 flex-1 [&>[data-slot=table-frame]]:flex-1',
              '[&_th]:font-medium [&_tbody_[data-slot=truncated-cell]]:font-normal',
              '[&_tbody_.text-muted-foreground]:text-foreground/70 [&>[data-slot=table-pagination]>span]:text-foreground/70',
            )}
            toolbarLeading={
              !narrow && sidebarCollapsed ? (
                <div className='flex shrink-0 items-center gap-2.5'>
                  <h1 className='font-heading text-base font-semibold whitespace-nowrap'>
                    {domainTitle}
                  </h1>
                  <div aria-hidden='true' className='bg-border h-5 w-px' />
                </div>
              ) : undefined
            }
            toolbarEnd={
              <>
                <CatalogDisplayOptions {...preferences} columns={tableColumns} />
                {document.fullscreenEnabled && (
                  <ActionTooltip label={fullscreenLabel}>
                    <Button
                      type='button'
                      className='hidden sm:inline-flex'
                      variant='outline'
                      size='icon'
                      aria-pressed={fullscreen}
                      aria-label={fullscreenLabel}
                      onClick={toggleFullscreen}
                    >
                      {fullscreen ? <Minimize2 /> : <Maximize2 />}
                    </Button>
                  </ActionTooltip>
                )}
              </>
            }
            toolbarActions={
              !narrow && (dataSource === 'my' || Boolean(headerActions)) ? (
                <>
                  {secondaryActions}
                  {createButton}
                </>
              ) : undefined
            }
            tableLayout='fixed'
            tableClassName={
              preferences.prefs.compact
                ? `${tableClassName ?? ''} [&_tbody_td]:py-1`
                : tableClassName
            }
            data={rows}
            selectedRowKeys={viewTarget ? [`${viewTarget.id}:${viewTarget.version}`] : []}
            total={total}
            page={page}
            pageSize={pageSize}
            loading={loading}
            failed={failed}
            pageSizeOptions={[20, 50, 100]}
            sort={sort}
            sortableColumns={sortableColumns}
            onSortChange={(nextSort) => {
              setSort(nextSort);
              setPage(1);
            }}
            onPageChange={(nextPage, nextSize) => {
              setPage(nextPage);
              setPageSize(nextSize);
            }}
            searchPlaceholder={searchPlaceholder}
            searchValue={submitted.keyword}
            searchAddonStart={
              <Select
                value={draftMode}
                onValueChange={(val) => setDraftMode(val as DatasetSearchMode)}
              >
                <SelectTrigger
                  className='h-9 w-auto shrink-0 max-sm:w-22 max-sm:min-w-0 max-sm:gap-0.5 max-sm:px-1.5 sm:max-w-[15rem]'
                  aria-label={intl.formatMessage({
                    id: 'pages.search.mode',
                    defaultMessage: 'Search mode',
                  })}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value='normal'>
                    <FormattedMessage
                      id='pages.search.fullText'
                      defaultMessage='Full-text search'
                    />
                  </SelectItem>
                  <SelectItem value='smart'>
                    <FormattedMessage id='pages.search.openAI' defaultMessage='AI Recommendation' />
                  </SelectItem>
                  <SelectItem value='reference'>
                    <FormattedMessage
                      id='pages.search.referenceLookup'
                      defaultMessage='Reference Lookup'
                    />
                  </SelectItem>
                </SelectContent>
              </Select>
            }
            onSearch={handleSearch}
            onRefresh={() => void loadRows()}
            onRowClick={(row) => triggerView({ id: row.id, version: row.version })}
            getRowId={(row) => `${row.id}:${row.version}`}
            toolbarStart={
              <>
                {narrow && (
                  <Button
                    variant='outline'
                    size='sm'
                    aria-expanded={showFilters}
                    onClick={() => setShowFilters(!showFilters)}
                  >
                    <ListFilter />
                    <FormattedMessage id='pages.table.refine' defaultMessage='Filters' />
                    {filterCount > 0 && (
                      <span className='text-primary tabular-nums'>{filterCount}</span>
                    )}
                    <ChevronDown className='size-3.5' />
                  </Button>
                )}
                <div
                  data-slot='catalog-filters'
                  hidden={narrow && !showFilters}
                  className='flex min-w-0 max-w-full flex-wrap items-center gap-2 max-md:order-last max-md:w-full'
                >
                  <TaxonomyCascader
                    clearRequiresConfirmation
                    options={taxonomyOptions}
                    value={classificationSel}
                    onChange={(next) => {
                      setClassificationSel(next);
                      setPage(1);
                    }}
                    placeholder={intl.formatMessage({
                      id: 'pages.table.title.classification',
                      defaultMessage: 'Classification',
                    })}
                    className='w-auto min-w-[5.5rem] max-w-[10rem] 2xl:max-w-[13rem]'
                  />

                  {extraFilter}

                  {dataSource === 'my' && (
                    <Select
                      value={workflowStatus}
                      onValueChange={(val) => {
                        setWorkflowStatus(val);
                        setPage(1);
                      }}
                    >
                      <SelectTrigger
                        className='h-9 w-auto min-w-[7.5rem] max-w-[10.5rem] shrink-0 2xl:max-w-[14rem]'
                        aria-label={intl.formatMessage({
                          id: 'pages.table.filter.all.workflowStatus',
                          defaultMessage: 'All workflow statuses',
                        })}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {WORKFLOW_STATUS_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            <FormattedMessage id={opt.id} defaultMessage={opt.defaultMessage} />
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  {narrow && filterCount > 0 && (
                    <Button size='sm' variant='ghost' onClick={resetFilters}>
                      <FormattedMessage
                        id='pages.table.resetFilters'
                        defaultMessage='Clear filters'
                      />
                    </Button>
                  )}
                </div>
              </>
            }
          />
        </div>

        <CatalogPreview key={viewTarget && `${viewTarget.id}:${viewTarget.version}`}>
          {' '}
          {renderViewSheet({
            target: viewTarget,
            onEdit:
              viewTarget &&
              dataSource === 'my' &&
              rows.some(
                (row) =>
                  row.id === viewTarget.id &&
                  row.version === viewTarget.version &&
                  !isDataUnderReview(row.stateCode),
              )
                ? (tab, initialReading) => {
                    setViewTarget(null);
                    triggerForm({
                      action: 'edit',
                      ...viewTarget,
                      initialTab: tab,
                      initialReading,
                    });
                  }
                : undefined,
            onClose: () => setViewTarget(null),
          })}
        </CatalogPreview>
      </div>

      {renderFormSheet({
        state: formState,
        onClose: () => setFormState(null),
        onSaved: () => {
          setFormState(null);
          void loadRows();
        },
      })}

      <AllVersionsSheet
        key={versionsTarget?.id}
        open={Boolean(versionsTarget)}
        onOpenChange={(open) => {
          if (!open) setVersionsTarget(null);
        }}
        datasetId={versionsTarget?.id ?? ''}
        version={versionsTarget?.version}
        title={versionsTarget?.title}
        defaultDataType={domainTitle}
        showLocation={showVersionLocation}
        showReferenceYear={showVersionReferenceYear}
        showDataType={showVersionDataType}
        loadVersions={loadVersions}
        renderActions={(item, nextVersionHint) => (
          <div className='flex items-center justify-end gap-1'>
            <Button
              variant='ghost'
              size='xs'
              onClick={() => {
                setVersionsTarget(null);
                triggerView({ id: item.id, version: item.version });
              }}
            >
              <FormattedMessage id='pages.button.view' defaultMessage='View' />
            </Button>
            {dataSource === 'my' && (
              <Button
                variant='outline'
                size='xs'
                onClick={() => {
                  setVersionsTarget(null);
                  triggerForm({
                    action: 'createVersion',
                    id: item.id,
                    version: item.version,
                    newVersion: nextVersionHint,
                  });
                }}
              >
                <FormattedMessage id='pages.button.createVersion' defaultMessage='Create Version' />
              </Button>
            )}
          </div>
        )}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={intl.formatMessage({ id: 'pages.button.delete', defaultMessage: 'Delete' })}
        description={intl.formatMessage({
          id: 'pages.button.delete.confirm',
          defaultMessage: 'Are you sure you want to delete this data?',
        })}
        destructive
        onConfirm={handleConfirmDelete}
      />

      <ConfirmDialog
        open={Boolean(contributeTarget)}
        onOpenChange={(open) => {
          if (!open) setContributeTarget(null);
        }}
        title={intl.formatMessage({
          id: 'component.contributeData.confirm',
          defaultMessage: 'Contribute data',
        })}
        description={intl.formatMessage({
          id: 'component.contributeData.confirmContent',
          defaultMessage: 'Are you sure you want to contribute this data?',
        })}
        onConfirm={handleConfirmContribute}
      />
    </div>
  );
}
