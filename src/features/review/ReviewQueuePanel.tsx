import {
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Crown,
  Eye,
  FileSearch,
  FlaskConical,
  ListChecks,
  MessageSquareWarning,
  Plus,
  Search,
  Trash2,
  User,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import { toast } from 'sonner';

import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { formatMetadataValue, TruncatedCell } from '@/components/shared/TruncatedCell';
import { Alert, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Sheet, SheetContent } from '@/components/ui/sheet';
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
  DatasetPreviewHost,
  ReviewDetailSheet,
  type DatasetPreviewTarget,
  type ReviewDetailTarget,
} from '@/features/review/ReviewDetailSheet';
import {
  BatchReviewActions,
  RejectReasonDialog,
  RejectionDetailsSheet,
  ReviewProgressSheet,
  ReviewSheetHeader,
  SelectReviewerSheet,
} from '@/features/review/ReviewDialogs';
import { cn } from '@/lib/cn';
import { getLang } from '@/services/general/util';
import { genProcessName } from '@/services/processes/util';
import {
  approveReviewApi,
  getReviewBatchEligibility,
  getReviewsTableDataOfReviewAdmin,
  getReviewsTableDataOfReviewerWorkload,
  getReviewsTableDataOfReviewMember,
  getRootReviewReferenceProgress,
  rejectReviewApi,
  submitSimpleReviewDecision,
  type ReviewDisplayMode,
  type ReviewQueueFilters,
  type ReviewSubmitDatasetTable,
  type RootReviewReferenceProgress,
} from '@/services/reviews/api';
import type { ReviewsTable } from '@/services/reviews/data';
import { hasCurrentReviewerApproval } from '@/services/reviews/util';
import {
  addReviewMemberApi,
  delRoleApi,
  getUserManageTableData,
  updateRoleApi,
} from '@/services/roles/api';
import type { TeamMemberTable } from '@/services/teams/data';
import { getUserInfoByEmail } from '@/services/users/api';
import { formatLocaleDateTime } from '@/utils/localeFormatting';

export type ReviewQueueTableType =
  'unassigned' | 'in-progress' | 'completed' | 'pending' | 'submitted' | 'assigned' | 'reviewed';

const MODEL_PROCESS_REVIEW_TABLES: ReviewSubmitDatasetTable[] = ['processes', 'lifecyclemodels'];

export function isReferenceMatchingReviewTab(
  record: RootReviewReferenceProgress,
  tableType: ReviewQueueTableType,
): boolean {
  switch (tableType) {
    case 'unassigned':
      return record.state_code === 0;
    case 'in-progress':
    case 'assigned':
      return record.state_code === 1;
    case 'completed':
      return [-1, 2].includes(record.state_code);
    case 'pending':
      return record.state_code > 0 && record.actor_comment_state_code === 0;
    case 'submitted':
    case 'reviewed':
      return record.state_code === 1 && [1, -3].includes(record.actor_comment_state_code as number);
  }
}

export function isExpandableRootReview(
  record: Pick<ReviewsTable, 'reviewKind' | 'targetTable'>,
): boolean {
  return (
    record.reviewKind === 'root' &&
    Boolean(record.targetTable) &&
    MODEL_PROCESS_REVIEW_TABLES.includes(record.targetTable as ReviewSubmitDatasetTable)
  );
}

export function isReviewTargetTableCompatible(
  displayMode: ReviewDisplayMode,
  targetTable?: ReviewSubmitDatasetTable,
): boolean {
  if (!targetTable || displayMode === 'all') return true;
  const isModelProcess = MODEL_PROCESS_REVIEW_TABLES.includes(targetTable);
  return displayMode === 'model_process' ? isModelProcess : !isModelProcess;
}

function isSimpleReview(record: ReviewsTable): boolean {
  return (
    record.reviewKind === 'reference' ||
    (record.reviewKind === 'root' &&
      Boolean(record.targetTable) &&
      !MODEL_PROCESS_REVIEW_TABLES.includes(record.targetTable as ReviewSubmitDatasetTable))
  );
}

const TARGET_TABLE_CANDIDATES: Array<{
  value: ReviewSubmitDatasetTable;
  labelId: string;
  defaultLabel: string;
}> = [
  { value: 'processes', labelId: 'menu.processes', defaultLabel: 'Processes' },
  { value: 'lifecyclemodels', labelId: 'menu.lifeCycleModels', defaultLabel: 'Models' },
  { value: 'flows', labelId: 'menu.mydata.flows', defaultLabel: 'Flows' },
  {
    value: 'flowproperties',
    labelId: 'menu.mydata.flowproperties',
    defaultLabel: 'Flow Properties',
  },
  { value: 'unitgroups', labelId: 'menu.mydata.unitgroups', defaultLabel: 'Unit Groups' },
  { value: 'sources', labelId: 'menu.mydata.sources', defaultLabel: 'Sources' },
  { value: 'contacts', labelId: 'menu.mydata.contacts', defaultLabel: 'Contacts' },
];

export interface ReviewQueuePanelProps {
  userData: { user_id: string; role: string };
  tableType: ReviewQueueTableType;
  actionFrom?: 'reviewMember';
  hideReviewButton?: boolean;
  onOpenQualityDiagnostic?: () => void;
}

export function ReviewQueuePanel({
  userData,
  tableType,
  actionFrom,
  hideReviewButton = false,
  onOpenQualityDiagnostic,
}: ReviewQueuePanelProps) {
  const intl = useIntl();
  const lang = getLang(intl.locale);
  const [rows, setRows] = useState<ReviewsTable[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 20;
  const [loading, setLoading] = useState(false);
  const [queryFailed, setQueryFailed] = useState(false);

  const [searchInput, setSearchInput] = useState('');
  const [keyword, setKeyword] = useState('');
  const [displayMode, setDisplayMode] = useState<ReviewDisplayMode>('all');
  const [targetTable, setTargetTable] = useState<ReviewSubmitDatasetTable | undefined>();
  const [reloadTick, setReloadTick] = useState(0);

  const [expandedRowIds, setExpandedRowIds] = useState<string[]>([]);
  const [subRows, setSubRows] = useState<Record<string, RootReviewReferenceProgress[]>>({});
  const [referenceProgress, setReferenceProgress] = useState<
    Record<string, RootReviewReferenceProgress[]>
  >({});
  const [unpublishedReferenceCount, setUnpublishedReferenceCount] = useState(0);
  const [approving, setApproving] = useState(false);
  const [subLoading, setSubLoading] = useState<Record<string, boolean>>({});
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const reviewNamesRef = useRef<Record<string, string>>({});

  // Sub-modals & sheets
  const [datasetPreview, setDatasetPreview] = useState<DatasetPreviewTarget | null>(null);
  const [assignTarget, setAssignTarget] = useState<{
    reviewIds: string[];
    tabType: 'unassigned' | 'assigned';
  } | null>(null);
  const [progressReviewId, setProgressReviewId] = useState<string | null>(null);
  const [rejectionReviewId, setRejectionReviewId] = useState<string | null>(null);
  const [detailTarget, setDetailTarget] = useState<ReviewDetailTarget | null>(null);
  const [approveTarget, setApproveTarget] = useState<{
    reviewId: string;
    targetTable: ReviewSubmitDatasetTable;
    role: 'admin' | 'reviewer';
    expandable?: boolean;
    version?: string;
    approveCount?: number;
    rejectCount?: number;
  } | null>(null);
  const [rejectTarget, setRejectTarget] = useState<{
    reviewId: string;
    targetTable: ReviewSubmitDatasetTable;
    role: 'admin' | 'reviewer';
  } | null>(null);

  const supportsBatchSelection = ['unassigned', 'in-progress', 'assigned', 'pending'].includes(
    tableType,
  );
  const isAdmin = userData.role === 'review-admin';

  const formatTargetTableLabel = (table?: string | null) => {
    const opt = TARGET_TABLE_CANDIDATES.find((item) => item.value === table);
    return opt
      ? intl.formatMessage({ id: opt.labelId, defaultMessage: opt.defaultLabel })
      : (table ?? '-');
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setQueryFailed(false);
    const filters: ReviewQueueFilters | undefined =
      displayMode === 'all' && !targetTable && !keyword
        ? undefined
        : {
            displayMode,
            ...(keyword ? { query: keyword } : {}),
            ...(targetTable ? { targetTable } : {}),
          };
    const pagination = { current: page, pageSize };
    try {
      let result: { data: ReviewsTable[]; success: boolean; total: number };
      if (
        tableType === 'unassigned' ||
        tableType === 'in-progress' ||
        tableType === 'assigned' ||
        (tableType === 'completed' && isAdmin)
      ) {
        result = filters
          ? await getReviewsTableDataOfReviewAdmin(pagination, {}, tableType, lang, filters)
          : await getReviewsTableDataOfReviewAdmin(pagination, {}, tableType, lang);
      } else if (
        actionFrom === 'reviewMember' &&
        (tableType === 'pending' || tableType === 'reviewed')
      ) {
        result = filters
          ? await getReviewsTableDataOfReviewerWorkload(
              pagination,
              {},
              tableType,
              lang,
              userData.user_id,
              filters,
            )
          : await getReviewsTableDataOfReviewerWorkload(
              pagination,
              {},
              tableType,
              lang,
              userData.user_id,
            );
      } else {
        result = filters
          ? await getReviewsTableDataOfReviewMember(
              pagination,
              {},
              tableType,
              lang,
              undefined,
              filters,
            )
          : await getReviewsTableDataOfReviewMember(pagination, {}, tableType, lang, undefined);
      }

      if (result.success === false) {
        setRows([]);
        setTotal(0);
        setQueryFailed(true);
      } else {
        const list = result.data ?? [];
        setRows(list);
        setTotal(result.total ?? list.length);
        list.forEach((item) => {
          if (item.name && item.name !== '-') reviewNamesRef.current[item.id] = item.name;
        });
      }
    } catch {
      setRows([]);
      setTotal(0);
      setQueryFailed(true);
    } finally {
      setLoading(false);
    }
  }, [
    actionFrom,
    displayMode,
    isAdmin,
    keyword,
    lang,
    page,
    tableType,
    targetTable,
    userData.user_id,
  ]);

  useEffect(() => {
    setExpandedRowIds([]);
    setSubRows({});
    setReferenceProgress({});
    setSelectedIds([]);
  }, [actionFrom, displayMode, keyword, tableType, targetTable, userData.user_id]);

  useEffect(() => {
    void loadData();
  }, [loadData, reloadTick]);

  useEffect(() => {
    setUnpublishedReferenceCount(0);
    if (approveTarget?.role !== 'admin' || !approveTarget.expandable) return;
    const cached = referenceProgress[approveTarget.reviewId];
    if (cached) {
      setUnpublishedReferenceCount(cached.filter((item) => item.state_code !== 2).length);
      return;
    }
    let active = true;
    const load = async () => {
      try {
        const result = await getRootReviewReferenceProgress(approveTarget.reviewId);
        if (active && !result.error) {
          setUnpublishedReferenceCount(result.data.filter((item) => item.state_code !== 2).length);
        }
      } catch {
        // This reminder is informational; a failed read must not block approval.
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [approveTarget, referenceProgress]);

  const reload = (retainFailedIds: string[] = []) => {
    setExpandedRowIds([]);
    setSubRows({});
    setReferenceProgress({});
    setSelectedIds(retainFailedIds);
    setReloadTick((prev) => prev + 1);
  };

  const toggleExpand = async (record: ReviewsTable) => {
    if (expandedRowIds.includes(record.id)) {
      setExpandedRowIds((prev) => prev.filter((id) => id !== record.id));
      return;
    }
    setExpandedRowIds((prev) => [...prev, record.id]);
    if (subRows[record.id]) return;

    setSubLoading((prev) => ({ ...prev, [record.id]: true }));
    try {
      const res = await getRootReviewReferenceProgress(record.id);
      if (res.error) throw res.error;
      setReferenceProgress((prev) => ({ ...prev, [record.id]: res.data }));
      let matching = res.data.filter((item) => isReferenceMatchingReviewTab(item, tableType));
      if (tableType === 'in-progress' || tableType === 'assigned') {
        const assigned = matching.filter((item) => item.reviewer_count > 0);
        if (assigned.length > 0) {
          const eligibility = await getReviewBatchEligibility(
            assigned.map((item) => item.reference_review_id),
            'admin-approve',
          );
          if (!eligibility.error) {
            const byId = new Map(eligibility.data.map((item) => [item.review_id, item]));
            matching = matching.map((item) => ({
              ...item,
              approve_opinion_count: byId.get(item.reference_review_id)?.approve_opinion_count,
              reject_opinion_count: byId.get(item.reference_review_id)?.reject_opinion_count,
            }));
          }
        }
      }
      matching.forEach((item) => {
        const name = genProcessName(item.data_name ?? {}, lang);
        if (name && name !== '-') reviewNamesRef.current[item.reference_review_id] = name;
      });
      setSubRows((prev) => ({ ...prev, [record.id]: matching }));
    } catch {
      setSubRows((prev) => ({ ...prev, [record.id]: [] }));
    } finally {
      setSubLoading((prev) => ({ ...prev, [record.id]: false }));
    }
  };

  const toggleSelection = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const approveDisabledReason = (reviewerCount: number, approveCount?: number) => {
    if (reviewerCount === 0) {
      return intl.formatMessage({
        id: 'pages.review.approve.disabled.noReviewers',
        defaultMessage: 'Assign at least one reviewer before final approval.',
      });
    }
    if (approveCount === undefined) {
      return intl.formatMessage({
        id: 'pages.review.approve.disabled.opinionsUnavailable',
        defaultMessage: 'Unable to verify reviewer opinions. Refresh and try again.',
      });
    }
    if (!hasCurrentReviewerApproval(reviewerCount, approveCount)) {
      return intl.formatMessage({
        id: 'pages.review.approve.disabled.approvalRequired',
        defaultMessage: 'At least one assigned reviewer must approve before final approval.',
      });
    }
    return undefined;
  };

  const executeApprove = async () => {
    const current = approveTarget!;
    setApproving(true);
    try {
      const result =
        current.role === 'admin'
          ? await approveReviewApi(current.reviewId, current.targetTable)
          : await submitSimpleReviewDecision(current.reviewId, 'approve');
      if (result.error) throw result.error;
      toast.success(
        intl.formatMessage({
          id: 'pages.review.simpleDecision.approveSuccess',
          defaultMessage: 'Review approved.',
        }),
      );
      setApproveTarget(null);
      reload();
    } catch {
      toast.error(
        intl.formatMessage({
          id: 'pages.review.simpleDecision.error',
          defaultMessage: 'Unable to submit the review decision.',
        }),
      );
    } finally {
      setApproving(false);
      setApproveTarget(null);
    }
  };

  const executeReject = async (reason: string): Promise<boolean> => {
    const current = rejectTarget!;
    try {
      const result =
        current.role === 'admin'
          ? await rejectReviewApi(current.reviewId, current.targetTable, reason)
          : await submitSimpleReviewDecision(current.reviewId, 'reject', reason);
      if (result.error) throw result.error;
      toast.success(
        intl.formatMessage({
          id:
            current.role === 'admin'
              ? 'component.rejectReview.success'
              : 'pages.review.simpleDecision.rejectSuccess',
          defaultMessage:
            current.role === 'admin' ? 'Rejected successfully!' : 'Review rejection submitted.',
        }),
      );
      reload();
      return true;
    } catch {
      toast.error(
        current.role === 'admin'
          ? intl.formatMessage({
              id: 'component.rejectReview.error',
              defaultMessage: 'Failed to reject, please try again!',
            })
          : intl.formatMessage({
              id: 'pages.review.simpleDecision.error',
              defaultMessage: 'Unable to submit the review decision.',
            }),
      );
      return false;
    }
  };

  const renderStatus = (record: ReviewsTable) => {
    if (tableType === 'completed') {
      const showRejection = isAdmin ? record.hasRejectionInfo : record.actorHasRejectionInfo;
      return (
        <div className='flex items-center gap-1'>
          <Badge variant={record.stateCode === 2 ? 'default' : 'destructive'}>
            {record.stateCode === 2
              ? intl.formatMessage({
                  id: 'pages.review.result.approved',
                  defaultMessage: 'Approved',
                })
              : intl.formatMessage({
                  id: 'pages.review.result.returned',
                  defaultMessage: 'Returned',
                })}
          </Badge>
          {showRejection && (
            <Button
              size='icon-sm'
              variant='ghost'
              aria-label={intl.formatMessage({
                id: 'pages.review.rejection.viewDetails',
                defaultMessage: 'View rejection reasons',
              })}
              onClick={() => setRejectionReviewId(record.id)}
            >
              <MessageSquareWarning className='text-destructive size-4' />
            </Button>
          )}
        </div>
      );
    }
    if (!isAdmin) {
      if (record.actorCommentStateCode === 1) {
        return (
          <Badge variant='default'>
            {intl.formatMessage({ id: 'pages.review.opinion.approve', defaultMessage: 'Approve' })}
          </Badge>
        );
      }
      if (record.actorCommentStateCode === -3) {
        return (
          <div className='flex items-center gap-1'>
            <Badge variant='destructive'>
              {intl.formatMessage({ id: 'pages.review.opinion.reject', defaultMessage: 'Reject' })}
            </Badge>
            {record.actorHasRejectionInfo && (
              <Button
                size='icon-sm'
                variant='ghost'
                aria-label={intl.formatMessage({
                  id: 'pages.review.rejection.viewDetails',
                  defaultMessage: 'View rejection reasons',
                })}
                onClick={() => setRejectionReviewId(record.id)}
              >
                <MessageSquareWarning className='text-destructive size-4' />
              </Button>
            )}
          </div>
        );
      }
      return (
        <Badge variant='secondary'>
          {intl.formatMessage({ id: 'pages.review.opinion.pending', defaultMessage: 'Pending' })}
        </Badge>
      );
    }
    return (
      <Badge variant={tableType === 'unassigned' ? 'outline' : 'secondary'}>
        {tableType === 'unassigned'
          ? intl.formatMessage({
              id: 'pages.review.tabs.unassigned',
              defaultMessage: 'Unassigned Task',
            })
          : intl.formatMessage({
              id: 'pages.review.result.inProgress',
              defaultMessage: 'In progress',
            })}
      </Badge>
    );
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const compatibleTargetTables = TARGET_TABLE_CANDIDATES.filter((opt) =>
    isReviewTargetTableCompatible(displayMode, opt.value),
  );

  return (
    <div data-slot='review-queue' aria-busy={loading} className='flex flex-col gap-4'>
      {queryFailed && (
        <Alert variant='destructive'>
          <AlertTitle>
            {intl.formatMessage({
              id: 'component.request.failed',
              defaultMessage: 'Request failed. Please try again.',
            })}
          </AlertTitle>
        </Alert>
      )}

      <div data-slot='list-toolbar' className='flex w-full flex-wrap items-center gap-2'>
        {!actionFrom && (
          <form
            className='flex min-w-[240px] flex-1 items-center'
            onSubmit={(event) => {
              event.preventDefault();
              setPage(1);
              setKeyword(searchInput.trim());
            }}
          >
            <Input
              className='min-w-0 flex-1 rounded-r-none border-r-0'
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              aria-label={intl.formatMessage({
                id: 'pages.search.keyWord',
                defaultMessage: 'Full-text search: Enter one or more keywords.',
              })}
              placeholder={intl.formatMessage({
                id: 'pages.search.keyWord',
                defaultMessage: 'Full-text search: Enter one or more keywords.',
              })}
            />
            {searchInput && (
              <Button
                type='button'
                variant='outline'
                size='icon'
                aria-label={intl.formatMessage({
                  id: 'pages.button.clear',
                  defaultMessage: 'Clear',
                })}
                onClick={() => {
                  setSearchInput('');
                  setKeyword('');
                  setPage(1);
                }}
              >
                <XCircle className='size-4' />
              </Button>
            )}
            <Button
              type='submit'
              size='icon'
              className='rounded-l-none shadow-xs'
              aria-label={intl.formatMessage({
                id: 'pages.button.search',
                defaultMessage: 'Search',
              })}
            >
              <Search className='size-4' />
            </Button>
          </form>
        )}

        <Select
          value={displayMode}
          onValueChange={(next) => {
            const mode = next as ReviewDisplayMode;
            setDisplayMode(mode);
            setPage(1);
            setTargetTable((curr) =>
              isReviewTargetTableCompatible(mode, curr) ? curr : undefined,
            );
          }}
        >
          <SelectTrigger
            className='w-auto min-w-[10rem] max-w-[16rem] shrink-0'
            aria-label={intl.formatMessage({
              id: 'pages.review.filters.displayMode.label',
              defaultMessage: 'Display mode',
            })}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value='all'>
              {intl.formatMessage({
                id: 'pages.review.filters.displayMode.all',
                defaultMessage: 'All reviews',
              })}
            </SelectItem>
            <SelectItem value='model_process'>
              {intl.formatMessage({
                id: 'pages.review.filters.displayMode.modelProcess',
                defaultMessage: 'Process and model reviews',
              })}
            </SelectItem>
            <SelectItem value='other'>
              {intl.formatMessage({
                id: 'pages.review.filters.displayMode.other',
                defaultMessage: 'Other reviews',
              })}
            </SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={targetTable ?? 'all'}
          onValueChange={(next) => {
            setTargetTable(next === 'all' ? undefined : (next as ReviewSubmitDatasetTable));
            setPage(1);
          }}
        >
          <SelectTrigger
            className='w-auto min-w-[9.5rem] max-w-[15rem] shrink-0'
            aria-label={intl.formatMessage({
              id: 'pages.review.filters.dataType.label',
              defaultMessage: 'Data type',
            })}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value='all'>
              {intl.formatMessage({
                id: 'pages.review.filters.dataType.all',
                defaultMessage: 'All data types',
              })}
            </SelectItem>
            {compatibleTargetTables.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {intl.formatMessage({ id: opt.labelId, defaultMessage: opt.defaultLabel })}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className='ml-auto flex flex-wrap items-center gap-2'>
          {supportsBatchSelection && selectedIds.length > 0 && (
            <>
              <span className='text-muted-foreground text-xs'>
                {intl.formatMessage(
                  {
                    id: 'pages.review.batch.count.selected',
                    defaultMessage: 'Selected {count}',
                  },
                  { count: selectedIds.length },
                )}
              </span>
              {tableType === 'unassigned' && (
                <Button
                  variant='outline'
                  onClick={() => setAssignTarget({ reviewIds: selectedIds, tabType: 'unassigned' })}
                >
                  <UserPlus className='size-4' />
                  {intl.formatMessage({
                    id: 'pages.review.selectReviewer.button',
                    defaultMessage: 'Assign for review',
                  })}
                </Button>
              )}
              <BatchReviewActions
                role={tableType === 'pending' ? 'reviewer' : 'admin'}
                reviewIds={selectedIds}
                allowApprove={
                  tableType === 'in-progress' || tableType === 'assigned' || tableType === 'pending'
                }
                getReviewName={(id) => reviewNamesRef.current[id]}
                onFinished={(failedIds) => reload(failedIds)}
              />
              <Button variant='ghost' onClick={() => setSelectedIds([])}>
                {intl.formatMessage({
                  id: 'pages.searchTable.clearSelection',
                  defaultMessage: 'Clear selection',
                })}
              </Button>
            </>
          )}

          {isAdmin && tableType !== 'completed' && onOpenQualityDiagnostic && (
            <Button
              variant='outline'
              aria-label={intl.formatMessage({
                id: 'pages.review.qualityDiagnostic.run',
                defaultMessage: 'Run quality diagnostic',
              })}
              onClick={onOpenQualityDiagnostic}
            >
              <FlaskConical className='size-4' />
              {intl.formatMessage({
                id: 'pages.review.qualityDiagnostic.run',
                defaultMessage: 'Run quality diagnostic',
              })}
            </Button>
          )}
        </div>
      </div>

      {loading ? (
        <Skeleton className='h-48 w-full' />
      ) : (
        <div className='rounded-lg border'>
          <Table className='min-w-[74rem] table-fixed'>
            <colgroup>
              {supportsBatchSelection && <col style={{ width: '2.5rem' }} />}
              <col style={{ width: '2.5rem' }} />
              <col style={{ width: '4.5rem' }} />
              <col />
              <col style={{ width: '11.5rem' }} />
              <col style={{ width: '10rem' }} />
              <col style={{ width: '10rem' }} />
              <col style={{ width: '9rem' }} />
              {(tableType === 'in-progress' || tableType === 'assigned') && (
                <col style={{ width: '9rem' }} />
              )}
              <col style={{ width: '10rem' }} />
            </colgroup>
            <TableHeader>
              <TableRow>
                {supportsBatchSelection && <TableHead className='w-10' />}
                <TableHead className='w-10' />
                <TableHead className='text-center'>
                  <TruncatedCell as='span' className='block'>
                    {intl.formatMessage({ id: 'pages.table.title.index', defaultMessage: 'Index' })}
                  </TruncatedCell>
                </TableHead>
                <TableHead>
                  <TruncatedCell as='span' className='block'>
                    {intl.formatMessage({
                      id: 'pages.review.table.column.dataName',
                      defaultMessage: 'Data name',
                    })}
                  </TruncatedCell>
                </TableHead>
                <TableHead>
                  <TruncatedCell as='span' className='block'>
                    {intl.formatMessage({
                      id: 'pages.review.table.column.userName',
                      defaultMessage: 'User Name',
                    })}
                  </TruncatedCell>
                </TableHead>
                <TableHead>
                  <TruncatedCell as='span' className='block'>
                    {intl.formatMessage({
                      id: 'pages.review.table.column.createAt',
                      defaultMessage: 'Submitted at',
                    })}
                  </TruncatedCell>
                </TableHead>
                <TableHead>
                  <TruncatedCell as='span' className='block'>
                    {intl.formatMessage({
                      id: 'pages.review.table.column.deadline',
                      defaultMessage: 'Deadline',
                    })}
                  </TruncatedCell>
                </TableHead>
                <TableHead>
                  <TruncatedCell as='span' className='block'>
                    {intl.formatMessage({
                      id: 'pages.review.table.status',
                      defaultMessage: 'Status',
                    })}
                  </TruncatedCell>
                </TableHead>
                {(tableType === 'in-progress' || tableType === 'assigned') && (
                  <TableHead>
                    <TruncatedCell as='span' className='block'>
                      {intl.formatMessage({
                        id: 'pages.review.progress.button',
                        defaultMessage: 'Review Progress',
                      })}
                    </TruncatedCell>
                  </TableHead>
                )}
                <TableHead>
                  <TruncatedCell as='span' className='block'>
                    {intl.formatMessage({ id: 'pages.review.actions', defaultMessage: 'Actions' })}
                  </TruncatedCell>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={
                      (supportsBatchSelection ? 1 : 0) +
                      (tableType === 'in-progress' || tableType === 'assigned' ? 9 : 8)
                    }
                    className='text-muted-foreground h-24 text-center'
                  >
                    {intl.formatMessage({
                      id: 'pages.table.empty',
                      defaultMessage: 'No records found',
                    })}
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((record, rowIdx) => {
                  const expandable = isExpandableRootReview(record);
                  const expanded = expandedRowIds.includes(record.id);
                  const tbl = record.targetTable as ReviewSubmitDatasetTable | undefined;
                  const resolvedTable: ReviewSubmitDatasetTable =
                    tbl ?? (record.isFromLifeCycle ? 'lifecyclemodels' : 'processes');
                  const dataId = record.json?.data?.id as string | undefined;
                  const dataVersion = record.json?.data?.version as string | undefined;
                  const refRows = subRows[record.id] ?? [];
                  const disabledApprove = approveDisabledReason(
                    record.reviewerCount ?? 0,
                    record.approveOpinionCount,
                  );
                  return (
                    <Fragment key={record.id}>
                      <TableRow data-review-id={record.id}>
                        {supportsBatchSelection && (
                          <TableCell>
                            <Checkbox
                              checked={selectedIds.includes(record.id)}
                              disabled={record.rootMatchesStatus === false}
                              aria-label={`${intl.formatMessage({
                                id: 'pages.button.select',
                                defaultMessage: 'Select',
                              })} ${record.name}`}
                              onCheckedChange={() => toggleSelection(record.id)}
                            />
                          </TableCell>
                        )}
                        <TableCell>
                          {expandable && (
                            <Button
                              size='icon-sm'
                              variant='ghost'
                              aria-label={`${intl.formatMessage({
                                id: 'pages.review.reference.paths',
                                defaultMessage: 'Relation paths',
                              })} ${record.name}`}
                              aria-expanded={expanded}
                              onClick={() => void toggleExpand(record)}
                            >
                              <ChevronDown
                                className={cn(
                                  'size-4 transition-transform',
                                  expanded && 'rotate-180',
                                )}
                              />
                            </Button>
                          )}
                        </TableCell>
                        <TableCell className='text-muted-foreground text-center text-sm tabular-nums'>
                          {(page - 1) * pageSize + rowIdx + 1}
                        </TableCell>
                        <TableCell className='max-w-0'>
                          <div className='flex min-w-0 flex-col gap-1'>
                            <div className='flex min-w-0 items-center gap-1.5'>
                              <TruncatedCell
                                text={record.name}
                                className='min-w-0 flex-1 font-medium'
                              />
                              {record.rootCanRead !== false && tbl && dataId && dataVersion && (
                                <Button
                                  size='icon-sm'
                                  variant='ghost'
                                  className='shrink-0'
                                  aria-label={intl.formatMessage({
                                    id: 'pages.review.actions.viewData',
                                    defaultMessage: 'View data',
                                  })}
                                  onClick={() =>
                                    setDatasetPreview({
                                      table: tbl,
                                      id: dataId,
                                      version: dataVersion,
                                    })
                                  }
                                >
                                  <Eye className='size-3.5' />
                                </Button>
                              )}
                            </div>
                            <div className='flex flex-wrap gap-1'>
                              <Badge variant='outline' className='text-xs'>
                                {formatTargetTableLabel(tbl)}
                              </Badge>
                              <Badge variant='outline' className='text-xs'>
                                {dataVersion ?? '-'}
                              </Badge>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className='max-w-0'>
                          <TruncatedCell
                            text={formatMetadataValue(record.userName)}
                            fallback='—'
                            className='text-sm'
                          />
                        </TableCell>
                        <TableCell className='max-w-0'>
                          <TruncatedCell
                            text={
                              record.createAt
                                ? formatLocaleDateTime(record.createAt, intl.locale)
                                : '—'
                            }
                            fallback='—'
                            className='text-foreground/70 text-sm tabular-nums'
                          />
                        </TableCell>
                        <TableCell className='max-w-0'>
                          <TruncatedCell
                            text={
                              record.deadline
                                ? formatLocaleDateTime(record.deadline, intl.locale)
                                : '—'
                            }
                            fallback='—'
                            className='text-foreground/70 text-sm tabular-nums'
                          />
                        </TableCell>
                        <TableCell>{renderStatus(record)}</TableCell>
                        {(tableType === 'in-progress' || tableType === 'assigned') && (
                          <TableCell>
                            <div className='flex items-center gap-1.5 text-xs tabular-nums'>
                              <span>{`${record.completedReviewerCount ?? 0}/${record.reviewerCount ?? 0}`}</span>
                              {record.rootMatchesStatus !== false && (
                                <Button
                                  size='icon-sm'
                                  variant='ghost'
                                  aria-label={intl.formatMessage({
                                    id: 'pages.review.progress.viewDetails',
                                    defaultMessage: 'View review progress',
                                  })}
                                  onClick={() => setProgressReviewId(record.id)}
                                >
                                  <ListChecks className='size-3.5' />
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        )}
                        <TableCell>
                          {record.rootMatchesStatus !== false && (
                            <div className='flex items-center gap-1'>
                              {tableType === 'unassigned' && (
                                <>
                                  <Button
                                    size='icon-sm'
                                    variant='ghost'
                                    aria-label={intl.formatMessage({
                                      id: 'pages.review.selectReviewer.button',
                                      defaultMessage: 'Assign for review',
                                    })}
                                    onClick={() =>
                                      setAssignTarget({
                                        reviewIds: [record.id],
                                        tabType: 'unassigned',
                                      })
                                    }
                                  >
                                    <UserPlus className='size-4' />
                                  </Button>
                                  <Button
                                    size='icon-sm'
                                    variant='ghost'
                                    aria-label={intl.formatMessage({
                                      id: 'component.rejectReview.button.tooltip',
                                      defaultMessage: 'Reject',
                                    })}
                                    onClick={() =>
                                      setRejectTarget({
                                        reviewId: record.id,
                                        targetTable: resolvedTable,
                                        role: 'admin',
                                      })
                                    }
                                  >
                                    <XCircle className='text-destructive size-4' />
                                  </Button>
                                </>
                              )}

                              {(tableType === 'in-progress' || tableType === 'assigned') && (
                                <>
                                  <Button
                                    size='icon-sm'
                                    variant='ghost'
                                    aria-label={intl.formatMessage({
                                      id: 'pages.review.selectReviewer.button',
                                      defaultMessage: 'Assign for review',
                                    })}
                                    onClick={() =>
                                      setAssignTarget({
                                        reviewIds: [record.id],
                                        tabType: 'assigned',
                                      })
                                    }
                                  >
                                    <UserPlus className='size-4' />
                                  </Button>
                                  <Button
                                    size='icon-sm'
                                    variant='ghost'
                                    disabled={Boolean(disabledApprove)}
                                    title={disabledApprove}
                                    aria-label={intl.formatMessage({
                                      id: 'pages.review.simpleDecision.approve',
                                      defaultMessage: 'Approve',
                                    })}
                                    onClick={() =>
                                      setApproveTarget({
                                        reviewId: record.id,
                                        targetTable: resolvedTable,
                                        role: 'admin',
                                        expandable: isExpandableRootReview(record),
                                        version: dataVersion,
                                        approveCount: record.approveOpinionCount,
                                        rejectCount: record.rejectOpinionCount ?? 0,
                                      })
                                    }
                                  >
                                    <CheckCircle2 className='size-4 text-emerald-600' />
                                  </Button>
                                  <Button
                                    size='icon-sm'
                                    variant='ghost'
                                    aria-label={intl.formatMessage({
                                      id: 'component.rejectReview.button.tooltip',
                                      defaultMessage: 'Reject',
                                    })}
                                    onClick={() =>
                                      setRejectTarget({
                                        reviewId: record.id,
                                        targetTable: resolvedTable,
                                        role: 'admin',
                                      })
                                    }
                                  >
                                    <XCircle className='text-destructive size-4' />
                                  </Button>
                                  {!isSimpleReview(record) && dataId && dataVersion && (
                                    <Button
                                      size='icon-sm'
                                      variant='ghost'
                                      aria-label={intl.formatMessage({
                                        id: 'pages.review.actions.viewDetails',
                                        defaultMessage: 'View review details',
                                      })}
                                      onClick={() =>
                                        setDetailTarget({
                                          reviewId: record.id,
                                          dataId,
                                          version: dataVersion,
                                          isModel: Boolean(record.isFromLifeCycle),
                                          mode: 'view',
                                          tabType: 'assigned',
                                        })
                                      }
                                    >
                                      <FileSearch className='size-4' />
                                    </Button>
                                  )}
                                </>
                              )}

                              {(tableType === 'pending' ||
                                tableType === 'submitted' ||
                                tableType === 'reviewed') &&
                                (isSimpleReview(record) ? (
                                  tableType === 'pending' && tbl ? (
                                    <>
                                      <Button
                                        size='icon-sm'
                                        variant='ghost'
                                        aria-label={intl.formatMessage({
                                          id: 'pages.review.simpleDecision.approve',
                                          defaultMessage: 'Approve',
                                        })}
                                        onClick={() =>
                                          setApproveTarget({
                                            reviewId: record.id,
                                            targetTable: tbl,
                                            role: 'reviewer',
                                          })
                                        }
                                      >
                                        <CheckCircle2 className='size-4 text-emerald-600' />
                                      </Button>
                                      <Button
                                        size='icon-sm'
                                        variant='ghost'
                                        aria-label={intl.formatMessage({
                                          id: 'pages.review.simpleDecision.reject',
                                          defaultMessage: 'Reject',
                                        })}
                                        onClick={() =>
                                          setRejectTarget({
                                            reviewId: record.id,
                                            targetTable: tbl,
                                            role: 'reviewer',
                                          })
                                        }
                                      >
                                        <XCircle className='text-destructive size-4' />
                                      </Button>
                                    </>
                                  ) : null
                                ) : (
                                  dataId &&
                                  dataVersion && (
                                    <Button
                                      size='icon-sm'
                                      variant='ghost'
                                      aria-label={intl.formatMessage({
                                        id: hideReviewButton
                                          ? 'pages.review.actions.viewDetails'
                                          : 'pages.review.actions.review',
                                        defaultMessage: hideReviewButton
                                          ? 'View review details'
                                          : 'Review',
                                      })}
                                      onClick={() =>
                                        setDetailTarget({
                                          reviewId: record.id,
                                          dataId,
                                          version: dataVersion,
                                          isModel: Boolean(record.isFromLifeCycle),
                                          mode: hideReviewButton ? 'view' : 'edit',
                                          tabType: 'review',
                                          hideActions: hideReviewButton,
                                        })
                                      }
                                    >
                                      {hideReviewButton ? (
                                        <FileSearch className='size-4' />
                                      ) : (
                                        <ClipboardCheck className='size-4' />
                                      )}
                                    </Button>
                                  )
                                ))}

                              {tableType === 'completed' &&
                                !isSimpleReview(record) &&
                                dataId &&
                                dataVersion && (
                                  <Button
                                    size='icon-sm'
                                    variant='ghost'
                                    aria-label={intl.formatMessage({
                                      id: 'pages.review.actions.viewDetails',
                                      defaultMessage: 'View review details',
                                    })}
                                    onClick={() =>
                                      setDetailTarget({
                                        reviewId: record.id,
                                        dataId,
                                        version: dataVersion,
                                        isModel: Boolean(record.isFromLifeCycle),
                                        mode: 'view',
                                        tabType: isAdmin ? 'admin-rejected' : 'reviewer-rejected',
                                        hideActions: true,
                                      })
                                    }
                                  >
                                    <FileSearch className='size-4' />
                                  </Button>
                                )}
                            </div>
                          )}
                        </TableCell>
                      </TableRow>

                      {expanded && (
                        <TableRow data-review-expansion={record.id}>
                          <TableCell
                            colSpan={
                              (supportsBatchSelection ? 1 : 0) +
                              (tableType === 'in-progress' || tableType === 'assigned' ? 9 : 8)
                            }
                            className='bg-muted/20 p-3'
                          >
                            {subLoading[record.id] ? (
                              <Skeleton className='h-16 w-full' />
                            ) : refRows.length === 0 ? (
                              <p className='text-muted-foreground text-xs'>
                                {intl.formatMessage({
                                  id: 'pages.table.empty',
                                  defaultMessage: 'No records found',
                                })}
                              </p>
                            ) : (
                              <div className='flex flex-col gap-2'>
                                {refRows.map((ref) => (
                                  <div
                                    key={ref.reference_review_id}
                                    className='bg-background flex flex-wrap items-center justify-between gap-2 rounded border px-3 py-2 text-xs'
                                  >
                                    <div className='flex items-center gap-2'>
                                      {supportsBatchSelection && (
                                        <Checkbox
                                          checked={selectedIds.includes(ref.reference_review_id)}
                                          aria-label={`${intl.formatMessage({
                                            id: 'pages.button.select',
                                            defaultMessage: 'Select',
                                          })} ${ref.reference_review_id}`}
                                          onCheckedChange={() =>
                                            toggleSelection(ref.reference_review_id)
                                          }
                                        />
                                      )}
                                      <span className='font-medium'>
                                        {genProcessName(ref.data_name ?? {}, lang)}
                                      </span>
                                      <Badge variant='outline'>
                                        {formatTargetTableLabel(ref.target_table)}
                                      </Badge>
                                      <span>{ref.data_version}</span>
                                      <span className='text-muted-foreground'>{`${ref.completed_reviewer_count}/${ref.reviewer_count}`}</span>
                                    </div>
                                    <Button
                                      size='icon-sm'
                                      variant='ghost'
                                      aria-label={`${intl.formatMessage({
                                        id: 'pages.button.view',
                                        defaultMessage: 'View',
                                      })} ${ref.reference_review_id}`}
                                      onClick={() =>
                                        setDatasetPreview({
                                          table: ref.target_table,
                                          id: ref.data_id,
                                          version: ref.data_version,
                                        })
                                      }
                                    >
                                      <Eye className='size-3.5' />
                                    </Button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      )}

      {totalPages > 1 && (
        <div className='flex items-center justify-end gap-2 text-sm'>
          <span className='text-muted-foreground tabular-nums'>{`${total} · ${page} / ${totalPages}`}</span>
          <Button
            size='icon-sm'
            variant='outline'
            disabled={page <= 1}
            aria-label={intl.formatMessage({
              id: 'pages.table.pagination.previous',
              defaultMessage: 'Previous page',
            })}
            onClick={() => setPage((p) => p - 1)}
          >
            <ChevronLeft className='size-4' />
          </Button>
          <Button
            size='icon-sm'
            variant='outline'
            disabled={page >= totalPages}
            aria-label={intl.formatMessage({
              id: 'pages.table.pagination.next',
              defaultMessage: 'Next page',
            })}
            onClick={() => setPage((p) => p + 1)}
          >
            <ChevronRight className='size-4' />
          </Button>
        </div>
      )}

      <DatasetPreviewHost target={datasetPreview} onClose={() => setDatasetPreview(null)} />

      <SelectReviewerSheet
        open={Boolean(assignTarget)}
        onOpenChange={(open) => {
          if (!open) setAssignTarget(null);
        }}
        reviewIds={assignTarget?.reviewIds ?? []}
        tabType={assignTarget?.tabType ?? 'unassigned'}
        onSaved={() => reload()}
      />

      <ReviewProgressSheet reviewId={progressReviewId} onClose={() => setProgressReviewId(null)} />

      <RejectionDetailsSheet
        reviewId={rejectionReviewId}
        onClose={() => setRejectionReviewId(null)}
      />

      <ReviewDetailSheet
        target={detailTarget}
        onClose={() => setDetailTarget(null)}
        onSaved={() => reload()}
      />

      <Dialog
        open={Boolean(approveTarget)}
        onOpenChange={(open) => {
          if (!open && !approving) setApproveTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {intl.formatMessage({
                id: 'pages.review.simpleDecision.approveConfirm',
                defaultMessage: 'Confirm approval?',
              })}
            </DialogTitle>
            {approveTarget?.role === 'admin' && (
              <DialogDescription>
                {intl.formatMessage(
                  {
                    id: 'pages.review.simpleDecision.approveSummary',
                    defaultMessage:
                      'Version {version}; approve opinions: {approve}; reject opinions: {reject}.',
                  },
                  {
                    version: approveTarget.version ?? '-',
                    approve: approveTarget.approveCount,
                    reject: approveTarget.rejectCount,
                  },
                )}
              </DialogDescription>
            )}
          </DialogHeader>
          {unpublishedReferenceCount > 0 && (
            <Alert variant='warning'>
              <AlertTitle>
                {intl.formatMessage(
                  {
                    id: 'pages.review.approve.unpublishedReferencesWarning',
                    defaultMessage:
                      'Unpublished linked reference reviews: {count}. Approve them as well so the published dataset does not point to unpublished references.',
                  },
                  { count: unpublishedReferenceCount },
                )}
              </AlertTitle>
            </Alert>
          )}
          <DialogFooter>
            <Button variant='outline' disabled={approving} onClick={() => setApproveTarget(null)}>
              {intl.formatMessage({ id: 'pages.button.cancel', defaultMessage: 'Cancel' })}
            </Button>
            <Button disabled={approving} onClick={() => void executeApprove()}>
              {intl.formatMessage({ id: 'pages.button.confirm', defaultMessage: 'Confirm' })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <RejectReasonDialog
        open={Boolean(rejectTarget)}
        onOpenChange={(open) => {
          if (!open) setRejectTarget(null);
        }}
        onConfirm={executeReject}
      />
    </div>
  );
}

export function ReviewMembersTab({ userData }: { userData: { user_id: string; role: string } }) {
  const intl = useIntl();
  const [members, setMembers] = useState<TeamMemberTable[]>([]);
  const [loading, setLoading] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [emailError, setEmailError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<TeamMemberTable | null>(null);
  const [workloadSheet, setWorkloadSheet] = useState<{
    tabType: 'pending' | 'reviewed';
    user: { user_id: string; role: string };
  } | null>(null);

  const loadMembers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getUserManageTableData({ current: 1, pageSize: 200 }, {});
      setMembers(res?.data ?? []);
    } catch {
      setMembers([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMembers();
  }, [loadMembers]);

  const handleUpdateRole = async (
    teamId: string,
    userId: string,
    role: 'review-admin' | 'review-member',
  ) => {
    setSubmitting(true);
    try {
      const { error } = await updateRoleApi(teamId, userId, role);
      if (error) {
        toast.error(
          intl.formatMessage({
            id: 'pages.review.members.actionError',
            defaultMessage: 'Operation failed',
          }),
        );
      } else {
        toast.success(
          intl.formatMessage({
            id: 'pages.review.members.actionSuccess',
            defaultMessage: 'Operation successful',
          }),
        );
        void loadMembers();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    const target = deleteTarget!;
    const { error } = await delRoleApi(target.team_id, target.user_id, target.role);
    if (error) {
      toast.error(
        intl.formatMessage({
          id: 'pages.review.members.actionError',
          defaultMessage: 'Operation failed',
        }),
      );
    } else {
      toast.success(
        intl.formatMessage({
          id: 'pages.review.members.actionSuccess',
          defaultMessage: 'Operation successful',
        }),
      );
    }
    setDeleteTarget(null);
    void loadMembers();
  };

  const handleAddMember = async () => {
    const trimmed = newEmail.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setEmailError(
        intl.formatMessage({
          id: 'pages.review.members.email.invalid',
          defaultMessage: 'Please enter a valid email address',
        }),
      );
      return;
    }
    setEmailError('');
    setSubmitting(true);
    try {
      const lookup = await getUserInfoByEmail(trimmed);
      if (!lookup.success || !lookup.user?.id) {
        toast.error(
          intl.formatMessage({
            id: 'pages.review.members.userNotFound',
            defaultMessage: 'User Not Found',
          }),
        );
        return;
      }
      const res = await addReviewMemberApi(lookup.user.id);
      if (res?.error?.code === '23505') {
        toast.error(
          intl.formatMessage({
            id: 'pages.review.members.addError.duplicate',
            defaultMessage: 'User is already a reviewer, please do not add again',
          }),
        );
        return;
      }
      if (!res?.success) {
        toast.error(
          intl.formatMessage({
            id: 'pages.review.members.addError',
            defaultMessage: 'Failed to add member',
          }),
        );
        return;
      }
      toast.success(
        intl.formatMessage({
          id: 'pages.review.members.addSuccess',
          defaultMessage: 'Member added successfully',
        }),
      );
      setNewEmail('');
      setAddOpen(false);
      void loadMembers();
    } finally {
      setSubmitting(false);
    }
  };

  const isAdmin = userData.role === 'review-admin';

  return (
    <div className='flex flex-col gap-4'>
      <div className='flex justify-end'>
        <Button size='sm' disabled={!isAdmin} onClick={() => setAddOpen(true)}>
          <Plus className='size-3.5' />
          {intl.formatMessage({ id: 'pages.review.members.add', defaultMessage: 'Add Member' })}
        </Button>
      </div>

      {loading ? (
        <Skeleton className='h-40 w-full' />
      ) : (
        <div className='rounded-lg border'>
          <Table className='min-w-[52rem] table-fixed'>
            <colgroup>
              <col />
              <col style={{ width: '8.5rem' }} />
              <col style={{ width: '7.5rem' }} />
              <col style={{ width: '11.5rem' }} />
              <col style={{ width: '8.5rem' }} />
              <col style={{ width: '8.5rem' }} />
            </colgroup>
            <TableHeader>
              <TableRow>
                <TableHead>
                  <TruncatedCell as='span' className='block'>
                    {intl.formatMessage({
                      id: 'pages.review.members.email',
                      defaultMessage: 'Email',
                    })}
                  </TruncatedCell>
                </TableHead>
                <TableHead>
                  <TruncatedCell as='span' className='block'>
                    {intl.formatMessage({
                      id: 'pages.review.members.pending',
                      defaultMessage: 'Pending Review',
                    })}
                  </TruncatedCell>
                </TableHead>
                <TableHead>
                  <TruncatedCell as='span' className='block'>
                    {intl.formatMessage({
                      id: 'pages.review.members.reviewed',
                      defaultMessage: 'Reviewed',
                    })}
                  </TruncatedCell>
                </TableHead>
                <TableHead>
                  <TruncatedCell as='span' className='block'>
                    {intl.formatMessage({
                      id: 'pages.review.members.memberName',
                      defaultMessage: 'Member Name',
                    })}
                  </TruncatedCell>
                </TableHead>
                <TableHead>
                  <TruncatedCell as='span' className='block'>
                    {intl.formatMessage({
                      id: 'pages.review.members.role',
                      defaultMessage: 'Role',
                    })}
                  </TruncatedCell>
                </TableHead>
                <TableHead>
                  <TruncatedCell as='span' className='block'>
                    {intl.formatMessage({ id: 'pages.review.actions', defaultMessage: 'Actions' })}
                  </TruncatedCell>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {members.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className='text-muted-foreground h-20 text-center'>
                    {intl.formatMessage({
                      id: 'pages.table.empty',
                      defaultMessage: 'No records found',
                    })}
                  </TableCell>
                </TableRow>
              ) : (
                members.map((member) => {
                  const pendingCount = Number(member.pendingCount ?? 0);
                  const reviewedCount = Number(member.reviewedCount ?? 0);
                  return (
                    <TableRow key={member.email}>
                      <TableCell className='max-w-0'>
                        <TruncatedCell text={member.email} />
                      </TableCell>
                      <TableCell>
                        <Button
                          size='sm'
                          variant='link'
                          disabled={!(pendingCount > 0 && isAdmin)}
                          onClick={() =>
                            setWorkloadSheet({
                              tabType: 'pending',
                              user: { user_id: member.user_id, role: member.role },
                            })
                          }
                        >
                          {pendingCount}
                        </Button>
                      </TableCell>
                      <TableCell>
                        <Button
                          size='sm'
                          variant='link'
                          disabled={!(reviewedCount > 0 && isAdmin)}
                          onClick={() =>
                            setWorkloadSheet({
                              tabType: 'reviewed',
                              user: { user_id: member.user_id, role: member.role },
                            })
                          }
                        >
                          {reviewedCount}
                        </Button>
                      </TableCell>
                      <TableCell className='max-w-0'>
                        <TruncatedCell text={member.display_name} />
                      </TableCell>
                      <TableCell>
                        <Badge variant='outline'>
                          {member.role === 'review-admin'
                            ? intl.formatMessage({
                                id: 'pages.review.members.role.admin',
                                defaultMessage: 'Administrator',
                              })
                            : intl.formatMessage({
                                id: 'pages.review.members.role.member',
                                defaultMessage: 'Member',
                              })}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className='flex items-center gap-1'>
                          <Button
                            size='icon-sm'
                            variant='ghost'
                            disabled={!(isAdmin && member.role === 'review-member')}
                            aria-label={intl.formatMessage({
                              id: 'pages.review.members.delete',
                              defaultMessage: 'Delete',
                            })}
                            onClick={() => setDeleteTarget(member)}
                          >
                            <Trash2 className='text-destructive size-4' />
                          </Button>
                          <Button
                            size='icon-sm'
                            variant='ghost'
                            disabled={!(isAdmin && member.role === 'review-member') || submitting}
                            aria-label={intl.formatMessage({
                              id: 'pages.review.members.setAdmin',
                              defaultMessage: 'Set as Administrator',
                            })}
                            onClick={() =>
                              void handleUpdateRole(member.team_id, member.user_id, 'review-admin')
                            }
                          >
                            <Crown className='size-4' />
                          </Button>
                          <Button
                            size='icon-sm'
                            variant='ghost'
                            disabled={!(isAdmin && member.role === 'review-admin') || submitting}
                            aria-label={intl.formatMessage({
                              id: 'pages.review.members.setMember',
                              defaultMessage: 'Set as Member',
                            })}
                            onClick={() =>
                              void handleUpdateRole(member.team_id, member.user_id, 'review-member')
                            }
                          >
                            <User className='size-4' />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      )}

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className='max-w-md'>
          <DialogHeader>
            <DialogTitle>
              {intl.formatMessage({ id: 'pages.review.members.add', defaultMessage: 'Add Member' })}
            </DialogTitle>
          </DialogHeader>
          <div className='flex flex-col gap-1.5'>
            <Label htmlFor='review-add-member-email'>
              {intl.formatMessage({ id: 'pages.review.members.email', defaultMessage: 'Email' })}
            </Label>
            <Input
              id='review-add-member-email'
              type='email'
              value={newEmail}
              onChange={(event) => setNewEmail(event.target.value)}
              placeholder={intl.formatMessage({
                id: 'pages.review.members.email.placeholder',
                defaultMessage: 'Please enter email and click query',
              })}
            />
            {emailError && <p className='text-destructive text-xs'>{emailError}</p>}
          </div>
          <DialogFooter>
            <Button variant='outline' onClick={() => setAddOpen(false)}>
              {intl.formatMessage({ id: 'pages.button.cancel', defaultMessage: 'Cancel' })}
            </Button>
            <Button disabled={submitting} onClick={() => void handleAddMember()}>
              {intl.formatMessage({ id: 'pages.button.confirm', defaultMessage: 'Confirm' })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={intl.formatMessage({
          id: 'pages.review.members.deleteConfirm.title',
          defaultMessage: 'Delete Member',
        })}
        description={intl.formatMessage({
          id: 'pages.review.members.deleteConfirm.content',
          defaultMessage: 'Are you sure you want to delete this member?',
        })}
        destructive
        onConfirm={handleDelete}
      />

      <Sheet
        open={Boolean(workloadSheet)}
        onOpenChange={(open) => {
          if (!open) setWorkloadSheet(null);
        }}
      >
        <SheetContent
          side='right'
          showCloseButton={false}
          className='flex w-full max-w-full flex-col gap-0 p-0 sm:max-w-5xl'
        >
          <ReviewSheetHeader
            title={
              workloadSheet &&
              intl.formatMessage({
                id: `pages.review.members.${workloadSheet.tabType}`,
                defaultMessage: workloadSheet.tabType === 'pending' ? 'Pending Review' : 'Reviewed',
              })
            }
          />
          <div className='min-h-0 flex-1 overflow-y-auto px-6 py-4'>
            {workloadSheet && (
              <ReviewQueuePanel
                userData={workloadSheet.user}
                tableType={workloadSheet.tabType}
                actionFrom='reviewMember'
                hideReviewButton
              />
            )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
