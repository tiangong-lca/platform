import {
  CheckCircle2,
  ChevronDown,
  FlaskConical,
  RefreshCw,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useIntl } from 'react-intl';
import { toast } from 'sonner';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/cn';
import { getCommentApi, getReviewerIdsByReviewId } from '@/services/comments/api';
import {
  assignReviewersApi,
  getReviewBatchEligibility,
  getReviewerIdsApi,
  getReviewRejectionDetails,
  getReviewsDetail,
  requestReviewQualityDiagnosticApi,
  revokeReviewerApi,
  submitAdminReviewBatchDecision,
  submitReviewerBatchDecision,
  type ReviewBatchDecision,
  type ReviewBatchDecisionResult,
  type ReviewBatchEligibility,
  type ReviewQualityDiagnosticFinding,
  type ReviewQualityDiagnosticOutcome,
  type ReviewQualityDiagnosticRun,
  type ReviewQualityDiagnosticSection,
  type ReviewQualityDiagnosticStatus,
  type ReviewRejectionDetail,
} from '@/services/reviews/api';
import {
  hasCurrentReviewerApproval,
  isCurrentAssignedReviewerCommentState,
} from '@/services/reviews/util';
import { getReviewMembersApi } from '@/services/roles/api';
import type { TeamMemberTable } from '@/services/teams/data';
import { getUsersByIds } from '@/services/users/api';
import { formatLocaleDateTime } from '@/utils/localeFormatting';
import { parseAssignmentProposalJson } from './assignmentProposalImport';

const DIAGNOSTIC_POLL_INTERVAL_MS = 3000;
const ACTIVE_DIAGNOSTIC_STATUSES = new Set<ReviewQualityDiagnosticStatus>([
  'queued',
  'running',
  'waiting',
  'stale',
]);

function defaultDeadlineLocalInput(): string {
  const date = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function isoToLocalInput(value?: string | null): string {
  if (!value) return defaultDeadlineLocalInput();
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return defaultDeadlineLocalInput();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}T${pad(parsed.getHours())}:${pad(parsed.getMinutes())}`;
}

function extractRejectCommentMessage(json: any): string {
  if (typeof json?.reason === 'string' && json.reason.trim()) return json.reason.trim();
  const comment = json?.comment;
  if (typeof comment === 'string') {
    try {
      const parsed = JSON.parse(comment);
      return typeof parsed?.message === 'string' ? parsed.message : '';
    } catch {
      return '';
    }
  }
  if (comment && typeof comment === 'object' && typeof comment.message === 'string') {
    return comment.message;
  }
  return '';
}

export interface RejectReasonDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  subtitle?: ReactNode;
  confirmLabel?: string;
  placeholder?: string;
  initialReason?: string;
  onConfirm: (reason: string) => Promise<boolean | void>;
  confirmDisabled?: boolean;
}

export function RejectReasonDialog({
  open,
  onOpenChange,
  title,
  subtitle,
  confirmLabel,
  placeholder,
  initialReason,
  onConfirm,
  confirmDisabled = false,
}: RejectReasonDialogProps) {
  const intl = useIntl();
  const [reason, setReason] = useState('');
  const pendingRef = useRef(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setReason(open ? (initialReason ?? '').slice(0, 1000) : '');
    setError('');
  }, [open, initialReason]);

  const handleSubmit = async () => {
    if (pendingRef.current || confirmDisabled) return;
    const trimmed = reason.trim();
    if (!trimmed) {
      setError(
        intl.formatMessage({
          id: 'component.rejectReview.reason.required',
          defaultMessage: 'Please enter the reject reason!',
        }),
      );
      return;
    }
    pendingRef.current = true;
    setError('');
    setSubmitting(true);
    try {
      const result = await onConfirm(trimmed);
      if (result !== false) {
        onOpenChange(false);
      }
    } finally {
      pendingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!submitting) onOpenChange(nextOpen);
      }}
    >
      <DialogContent className='max-w-xl'>
        <DialogHeader>
          <DialogTitle>
            {title ??
              intl.formatMessage({
                id: 'component.rejectReview.modal.title',
                defaultMessage: 'Reject Review',
              })}
          </DialogTitle>
        </DialogHeader>
        <div className='flex flex-col gap-3'>
          {subtitle}
          <div className='flex flex-col gap-1.5'>
            <Label htmlFor='reject-reason-textarea'>
              {intl.formatMessage({
                id: 'component.rejectReview.reason.label',
                defaultMessage: 'Reject Reason',
              })}
            </Label>
            <Textarea
              id='reject-reason-textarea'
              aria-label={intl.formatMessage({
                id: 'component.rejectReview.reason.label',
                defaultMessage: 'Reject Reason',
              })}
              rows={4}
              maxLength={1000}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder={
                placeholder ??
                intl.formatMessage({
                  id: 'component.rejectReview.reason.placeholder',
                  defaultMessage:
                    'Please provide detailed reasons for rejection so that the submitter can understand what needs to be modified...',
                })
              }
            />
            <div className='flex items-center justify-between text-xs'>
              <span className='text-destructive'>{error}</span>
              <span className='text-muted-foreground tabular-nums'>{`${reason.length}/1000`}</span>
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant='outline' disabled={submitting} onClick={() => onOpenChange(false)}>
            {intl.formatMessage({
              id: 'component.rejectReview.modal.cancel',
              defaultMessage: 'Cancel',
            })}
          </Button>
          <Button
            variant='destructive'
            disabled={submitting || confirmDisabled}
            onClick={() => void handleSubmit()}
          >
            {confirmLabel ??
              intl.formatMessage({
                id: 'component.rejectReview.modal.confirm',
                defaultMessage: 'Confirm Reject',
              })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ReviewSheetHeader({ title, children }: { title: ReactNode; children?: ReactNode }) {
  const intl = useIntl();
  return (
    <SheetHeader className='border-border flex shrink-0 flex-row items-center justify-between gap-3 border-b px-6 py-4 pr-4 text-left'>
      <div className='min-w-0 flex-1'>
        <SheetTitle>{title}</SheetTitle>
        <SheetDescription className='sr-only'>{title}</SheetDescription>
      </div>
      <div className='flex shrink-0 items-center gap-2'>
        {children && (
          <>
            {children}
            <div className='h-5 w-px bg-border' />
          </>
        )}
        <SheetClose asChild>
          <Button
            type='button'
            variant='ghost'
            size='icon-sm'
            className='text-muted-foreground hover:text-foreground shrink-0'
            aria-label={intl.formatMessage({ id: 'pages.button.close', defaultMessage: 'Close' })}
          >
            <X className='size-4' />
          </Button>
        </SheetClose>
      </div>
    </SheetHeader>
  );
}

export interface SelectReviewerSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reviewIds: string[];
  tabType: 'unassigned' | 'assigned';
  onSaved: () => void;
}

type CurrentReviewerRow = {
  reviewer_id: string;
  reviewer_name?: string;
  state_code: number;
};

export function SelectReviewerSheet({
  open,
  onOpenChange,
  reviewIds,
  tabType,
  onSaved,
}: SelectReviewerSheetProps) {
  const intl = useIntl();
  const requestKey = open ? `${tabType}:${reviewIds.join(',')}` : null;
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const loading = open && loadedKey !== requestKey;
  const [saving, setSaving] = useState(false);
  const [members, setMembers] = useState<TeamMemberTable[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [currentReviewers, setCurrentReviewers] = useState<CurrentReviewerRow[]>([]);
  const [deadline, setDeadline] = useState(defaultDeadlineLocalInput);
  const [importOpen, setImportOpen] = useState(false);
  const [proposalJson, setProposalJson] = useState('');
  const [proposalResult, setProposalResult] = useState<ReturnType<
    typeof parseAssignmentProposalJson
  > | null>(null);

  useEffect(() => {
    setImportOpen(false);
    setProposalJson('');
    setProposalResult(null);
  }, [requestKey]);

  useEffect(() => {
    if (open) {
      let active = true;
      setDeadline(defaultDeadlineLocalInput());
      setCurrentReviewers([]);
      setSelectedIds([]);

      const load = async () => {
        try {
          const [membersRes] = await Promise.all([
            getReviewMembersApi({ current: 1, pageSize: 200 }, {}, 'review-member'),
          ]);
          if (active) setMembers(membersRes?.data ?? []);

          if (tabType === 'unassigned') {
            const existing = await getReviewerIdsApi(reviewIds);
            if (active) setSelectedIds((existing ?? []).map(String));
          } else {
            const rawReviewers = await getReviewerIdsByReviewId(reviewIds[0]);
            const current = (rawReviewers ?? []).filter((item: any) =>
              isCurrentAssignedReviewerCommentState(item.state_code),
            );
            const keys = current.map((item: any) => String(item.reviewer_id));
            const [users, detail] = await Promise.all([
              keys.length > 0 ? getUsersByIds(keys) : Promise.resolve([]),
              getReviewsDetail(reviewIds[0]),
            ]);
            if (active) {
              setCurrentReviewers(
                current.map((item: any) => ({
                  reviewer_id: String(item.reviewer_id),
                  state_code: Number(item.state_code),
                  reviewer_name: users?.find((u: any) => u.id === item.reviewer_id)?.display_name,
                })),
              );
              setSelectedIds(keys);
              setDeadline(isoToLocalInput(detail?.deadline));
            }
          }
        } finally {
          if (active) setLoadedKey(requestKey);
        }
      };
      void load();
      return () => {
        active = false;
      };
    }
    setLoadedKey(null);
  }, [open, requestKey, reviewIds, tabType]);

  const toggleMember = (userId: string) => {
    setSelectedIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
    );
  };

  const applyProposal = () => {
    const result = parseAssignmentProposalJson(proposalJson, {
      reviewIds,
      memberIds: members.map((member) => String(member.user_id)),
    });
    setProposalResult(result);
    if (result.ok) setSelectedIds(result.selectedReviewerIds);
  };

  const proposalErrors = {
    INVALID_JSON: intl.formatMessage({
      id: 'pages.review.assignment.invalidJson',
      defaultMessage: 'Enter valid JSON.',
    }),
    INVALID_SCHEMA: intl.formatMessage({
      id: 'pages.review.assignment.invalidSchema',
      defaultMessage:
        'Use a reviewId and reviewerIds, or an assignments array. Every reviewer ID must be a UUID.',
    }),
    REVIEW_MISMATCH: intl.formatMessage({
      id: 'pages.review.assignment.reviewMismatch',
      defaultMessage: 'The proposal does not match any selected review task.',
    }),
    NO_VALID_REVIEWERS: intl.formatMessage({
      id: 'pages.review.assignment.noValidReviewers',
      defaultMessage: 'The proposal contains no current review team members.',
    }),
  };

  const handleRevoke = async (reviewerId: string) => {
    setSaving(true);
    try {
      const result = await revokeReviewerApi(reviewIds[0], reviewerId);
      if (result.error || !result.data?.length) throw new Error('revoke failed');
      setCurrentReviewers((prev) => prev.filter((item) => item.reviewer_id !== reviewerId));
      setSelectedIds((prev) => prev.filter((id) => id !== reviewerId));
      toast.success(
        intl.formatMessage({
          id: 'pages.review.progress.delete.success',
          defaultMessage: 'Reviewer assignment revoked.',
        }),
      );
      onSaved();
    } catch {
      toast.error(
        intl.formatMessage({
          id: 'pages.review.progress.delete.error',
          defaultMessage: 'Failed to revoke the reviewer assignment.',
        }),
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const mergedIds = Array.from(
        new Set([...currentReviewers.map((item) => item.reviewer_id), ...selectedIds]),
      );
      const deadlineIso = deadline ? new Date(deadline).toISOString() : null;
      const result = await assignReviewersApi(reviewIds, mergedIds, deadlineIso);
      if (result.error) throw result.error;
      toast.success(
        intl.formatMessage({
          id: 'pages.review.saveSuccess',
          defaultMessage: 'Reviewer assignments saved successfully.',
        }),
      );
      onOpenChange(false);
      onSaved();
    } catch {
      toast.error(
        intl.formatMessage({
          id: 'pages.review.saveError',
          defaultMessage: 'Save failed',
        }),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side='right'
        showCloseButton={false}
        className='flex w-full max-w-full flex-col gap-0 p-0 sm:max-w-3xl'
      >
        <ReviewSheetHeader
          title={intl.formatMessage({
            id: 'pages.review.drawer.title',
            defaultMessage: 'Assign for review',
          })}
        />

        <div className='min-h-0 flex-1 overflow-y-auto px-6 py-4'>
          <div className='flex flex-col gap-5'>
            {loading ? (
              <Skeleton className='h-40 w-full' />
            ) : (
              <>
                {tabType === 'unassigned' && (
                  <div className='flex flex-col gap-2'>
                    <Button
                      size='sm'
                      variant='outline'
                      className='self-start'
                      aria-expanded={importOpen}
                      aria-controls='assignment-proposal-input'
                      disabled={saving}
                      onClick={() => setImportOpen((prev) => !prev)}
                    >
                      {intl.formatMessage({
                        id: 'pages.review.assignment.importProposal',
                        defaultMessage: 'Import assignment proposal',
                      })}
                    </Button>
                    {importOpen && (
                      <>
                        <Label htmlFor='assignment-proposal-input'>
                          {intl.formatMessage({
                            id: 'pages.review.assignment.proposalJson',
                            defaultMessage: 'Assignment proposal JSON',
                          })}
                        </Label>
                        <Textarea
                          id='assignment-proposal-input'
                          rows={4}
                          value={proposalJson}
                          disabled={saving}
                          onChange={(event) => {
                            setProposalJson(event.target.value);
                            setProposalResult(null);
                          }}
                        />
                        <Button
                          size='sm'
                          variant='secondary'
                          className='self-start'
                          disabled={saving}
                          onClick={applyProposal}
                        >
                          {intl.formatMessage({
                            id: 'pages.review.assignment.applyProposal',
                            defaultMessage: 'Apply proposal',
                          })}
                        </Button>
                        {proposalResult && (
                          <Alert
                            role={proposalResult.ok ? 'status' : 'alert'}
                            variant={
                              !proposalResult.ok
                                ? 'destructive'
                                : proposalResult.unknownReviewerIds.length > 0
                                  ? 'warning'
                                  : 'default'
                            }
                          >
                            <AlertDescription>
                              {proposalResult.ok ? (
                                <>
                                  {intl.formatMessage(
                                    {
                                      id: 'pages.review.assignment.proposalApplied',
                                      defaultMessage:
                                        'Reviewers selected: {count}; matching tasks: {reviews}. Check the selection, then click Confirm assignment to save.',
                                    },
                                    {
                                      count: proposalResult.selectedReviewerIds.length,
                                      reviews: proposalResult.matchedReviewCount,
                                    },
                                  )}
                                  {proposalResult.unknownReviewerIds.length > 0 && (
                                    <span className='block'>
                                      {intl.formatMessage(
                                        {
                                          id: 'pages.review.assignment.unknownReviewers',
                                          defaultMessage: 'Unknown reviewer IDs skipped: {count}.',
                                        },
                                        { count: proposalResult.unknownReviewerIds.length },
                                      )}
                                    </span>
                                  )}
                                </>
                              ) : (
                                proposalErrors[proposalResult.code]
                              )}
                            </AlertDescription>
                          </Alert>
                        )}
                      </>
                    )}
                  </div>
                )}
                {tabType === 'assigned' && currentReviewers.length > 0 && (
                  <div className='flex flex-col gap-2'>
                    <h3 className='text-base font-semibold'>
                      {intl.formatMessage({
                        id: 'pages.review.assignment.current',
                        defaultMessage: 'Current reviewers',
                      })}
                    </h3>
                    <div className='rounded-lg border'>
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>
                              {intl.formatMessage({
                                id: 'pages.review.members.memberName',
                                defaultMessage: 'Member Name',
                              })}
                            </TableHead>
                            <TableHead>
                              {intl.formatMessage({
                                id: 'pages.review.progress.table.status',
                                defaultMessage: 'Review Status',
                              })}
                            </TableHead>
                            <TableHead className='w-24'>
                              {intl.formatMessage({
                                id: 'pages.review.actions',
                                defaultMessage: 'Actions',
                              })}
                            </TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {currentReviewers.map((item) => (
                            <TableRow key={item.reviewer_id}>
                              <TableCell>{item.reviewer_name ?? item.reviewer_id}</TableCell>
                              <TableCell>
                                <Badge variant={item.state_code === 0 ? 'secondary' : 'default'}>
                                  {item.state_code === 0
                                    ? intl.formatMessage({
                                        id: 'pages.review.progress.status.pending',
                                        defaultMessage: 'Pending Review',
                                      })
                                    : intl.formatMessage({
                                        id: 'pages.review.progress.status.reviewed',
                                        defaultMessage: 'Reviewed',
                                      })}
                                </Badge>
                              </TableCell>
                              <TableCell>
                                <Button
                                  size='icon-sm'
                                  variant='ghost'
                                  disabled={item.state_code !== 0 || saving}
                                  aria-label={intl.formatMessage({
                                    id: 'pages.review.progress.tooltip.revoke',
                                    defaultMessage: 'Revoke reviewer assignment',
                                  })}
                                  onClick={() => void handleRevoke(item.reviewer_id)}
                                >
                                  <Trash2 className='text-destructive size-4' />
                                </Button>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </div>
                )}

                <div className='flex flex-wrap items-center gap-3'>
                  <Label htmlFor='review-deadline-input'>
                    {intl.formatMessage({
                      id: 'pages.review.deadline',
                      defaultMessage: 'Review Deadline',
                    })}
                  </Label>
                  <Input
                    id='review-deadline-input'
                    type='datetime-local'
                    className='w-64'
                    value={deadline}
                    onChange={(event) => setDeadline(event.target.value)}
                  />
                </div>

                <div className='rounded-lg border'>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className='w-10' />
                        <TableHead>
                          {intl.formatMessage({
                            id: 'pages.review.members.email',
                            defaultMessage: 'Email',
                          })}
                        </TableHead>
                        <TableHead>
                          {intl.formatMessage({
                            id: 'pages.review.members.memberName',
                            defaultMessage: 'Member Name',
                          })}
                        </TableHead>
                        <TableHead>
                          {intl.formatMessage({
                            id: 'pages.review.members.role',
                            defaultMessage: 'Role',
                          })}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {members.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={4} className='text-muted-foreground h-20 text-center'>
                            {intl.formatMessage({
                              id: 'pages.table.empty',
                              defaultMessage: 'No records found',
                            })}
                          </TableCell>
                        </TableRow>
                      ) : (
                        members.map((member) => {
                          const isLocked = currentReviewers.some(
                            (item) => item.reviewer_id === String(member.user_id),
                          );
                          const checked = selectedIds.includes(String(member.user_id));
                          return (
                            <TableRow key={member.user_id}>
                              <TableCell>
                                <Checkbox
                                  checked={checked}
                                  disabled={isLocked}
                                  aria-label={`${intl.formatMessage({
                                    id: 'pages.button.select',
                                    defaultMessage: 'Select',
                                  })} ${member.email}`}
                                  onCheckedChange={() => toggleMember(String(member.user_id))}
                                />
                              </TableCell>
                              <TableCell>{member.email}</TableCell>
                              <TableCell>{member.display_name}</TableCell>
                              <TableCell>
                                {member.role === 'review-admin'
                                  ? intl.formatMessage({
                                      id: 'pages.review.members.role.admin',
                                      defaultMessage: 'Administrator',
                                    })
                                  : intl.formatMessage({
                                      id: 'pages.review.members.role.member',
                                      defaultMessage: 'Member',
                                    })}
                              </TableCell>
                            </TableRow>
                          );
                        })
                      )}
                    </TableBody>
                  </Table>
                </div>
              </>
            )}
          </div>
        </div>
        <div className='border-border bg-background flex shrink-0 flex-wrap items-center justify-end gap-2 border-t px-6 py-3'>
          <Button variant='outline' onClick={() => onOpenChange(false)}>
            {intl.formatMessage({ id: 'pages.button.cancel', defaultMessage: 'Cancel' })}
          </Button>
          <Button
            disabled={loading || saving || (tabType === 'unassigned' && selectedIds.length === 0)}
            onClick={() => void handleSave()}
          >
            {intl.formatMessage({
              id: 'pages.review.assignment.confirm',
              defaultMessage: 'Confirm assignment',
            })}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function ReviewProgressSheet({
  reviewId,
  onClose,
}: {
  reviewId: string | null;
  onClose: () => void;
}) {
  const intl = useIntl();
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const loading = Boolean(reviewId) && loadedId !== reviewId;
  const [rows, setRows] = useState<
    Array<{
      reviewer_id: string;
      reviewer_name?: string;
      state_code: number;
      modified_at?: string;
      json: any;
    }>
  >([]);

  useEffect(() => {
    if (reviewId) {
      let active = true;
      const load = async () => {
        try {
          const { data } = await getCommentApi(reviewId, 'assigned');
          const filtered = (data ?? []).filter((item: any) =>
            isCurrentAssignedReviewerCommentState(item.state_code),
          );
          const ids = filtered.map((item: any) => String(item.reviewer_id));
          const users = ids.length > 0 ? await getUsersByIds(ids) : [];
          if (active) {
            setRows(
              filtered.map((item: any) => ({
                reviewer_id: String(item.reviewer_id),
                reviewer_name: users?.find((u: any) => u.id === item.reviewer_id)?.display_name,
                state_code: Number(item.state_code),
                modified_at: item.modified_at,
                json: item.json,
              })),
            );
          }
        } catch {
          if (active) setRows([]);
        } finally {
          if (active) setLoadedId(reviewId);
        }
      };
      void load();
      return () => {
        active = false;
      };
    }
    setLoadedId(null);
  }, [reviewId]);

  const statusBadge = (stateCode: number) => {
    if (stateCode === 1) {
      return (
        <Badge variant='default'>
          {intl.formatMessage({ id: 'pages.review.result.approved', defaultMessage: 'Approved' })}
        </Badge>
      );
    }
    if (stateCode === -3) {
      return (
        <Badge variant='destructive'>
          {intl.formatMessage({
            id: 'pages.review.progress.status.rejected',
            defaultMessage: 'Rejected',
          })}
        </Badge>
      );
    }
    if (stateCode === 0) {
      return (
        <Badge variant='secondary'>
          {intl.formatMessage({
            id: 'pages.review.progress.status.pending',
            defaultMessage: 'Pending Review',
          })}
        </Badge>
      );
    }
    return (
      <Badge variant='outline'>
        {intl.formatMessage({
          id: 'pages.review.progress.status.unknown',
          defaultMessage: 'Unknown Status',
        })}
      </Badge>
    );
  };

  return (
    <Sheet
      open={Boolean(reviewId)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent
        side='right'
        showCloseButton={false}
        className='flex w-full max-w-full flex-col gap-0 p-0 sm:max-w-3xl'
      >
        <ReviewSheetHeader
          title={intl.formatMessage({
            id: 'pages.review.progress.drawer.title',
            defaultMessage: 'Review Progress',
          })}
        />
        <div className='min-h-0 flex-1 overflow-y-auto px-6 py-4'>
          {loading ? (
            <Skeleton className='h-32 w-full' />
          ) : (
            <div className='rounded-lg border'>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>
                      {intl.formatMessage({
                        id: 'pages.review.progress.table.reviewerName',
                        defaultMessage: 'Name',
                      })}
                    </TableHead>
                    <TableHead>
                      {intl.formatMessage({
                        id: 'pages.review.progress.table.status',
                        defaultMessage: 'Review Status',
                      })}
                    </TableHead>
                    <TableHead>
                      {intl.formatMessage({
                        id: 'pages.review.progress.table.reviewComment',
                        defaultMessage: 'Review Comment',
                      })}
                    </TableHead>
                    <TableHead>
                      {intl.formatMessage({
                        id: 'pages.review.progress.table.updateTime',
                        defaultMessage: 'Update Time',
                      })}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className='text-muted-foreground h-20 text-center'>
                        {intl.formatMessage({
                          id: 'pages.table.empty',
                          defaultMessage: 'No records found',
                        })}
                      </TableCell>
                    </TableRow>
                  ) : (
                    rows.map((row) => (
                      <TableRow key={row.reviewer_id}>
                        <TableCell>{row.reviewer_name ?? row.reviewer_id}</TableCell>
                        <TableCell>{statusBadge(row.state_code)}</TableCell>
                        <TableCell className='max-w-xs break-words whitespace-pre-wrap text-xs'>
                          {row.state_code === -3
                            ? extractRejectCommentMessage(row.json) || '-'
                            : '-'}
                        </TableCell>
                        <TableCell className='text-xs tabular-nums'>
                          {row.modified_at
                            ? formatLocaleDateTime(row.modified_at, intl.locale)
                            : '-'}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function RejectionDetailsSheet({
  reviewId,
  onClose,
}: {
  reviewId: string | null;
  onClose: () => void;
}) {
  const intl = useIntl();
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const loading = Boolean(reviewId) && loadedId !== reviewId;
  const [details, setDetails] = useState<Array<ReviewRejectionDetail & { actorName: string }>>([]);

  useEffect(() => {
    if (reviewId) {
      let active = true;
      const load = async () => {
        try {
          const result = await getReviewRejectionDetails(reviewId);
          if (result.error) throw result.error;
          const actorIds = Array.from(
            new Set(
              result.data.map((item) => item.actor_id).filter((id): id is string => Boolean(id)),
            ),
          );
          const users = actorIds.length > 0 ? await getUsersByIds(actorIds) : [];
          if (active) {
            setDetails(
              result.data.map((item) => ({
                ...item,
                actorName:
                  users?.find((u: any) => u.id === item.actor_id)?.display_name ??
                  intl.formatMessage({
                    id:
                      item.source === 'review-admin'
                        ? 'pages.review.rejection.admin'
                        : 'pages.review.rejection.reviewer',
                    defaultMessage: item.source === 'review-admin' ? 'Review admin' : 'Reviewer',
                  }),
              })),
            );
          }
        } catch {
          if (active) setDetails([]);
        } finally {
          if (active) setLoadedId(reviewId);
        }
      };
      void load();
      return () => {
        active = false;
      };
    }
    setLoadedId(null);
  }, [intl, reviewId]);

  return (
    <Sheet
      open={Boolean(reviewId)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent
        side='right'
        showCloseButton={false}
        className='flex w-full max-w-full flex-col gap-0 p-0 sm:max-w-xl'
      >
        <ReviewSheetHeader
          title={intl.formatMessage({
            id: 'pages.review.rejection.drawer.title',
            defaultMessage: 'Rejection reasons',
          })}
        />
        <div className='min-h-0 flex-1 overflow-y-auto px-6 py-4'>
          <div className='flex flex-col gap-3'>
            {loading ? (
              <Skeleton className='h-28 w-full' />
            ) : details.length === 0 ? (
              <p className='text-muted-foreground py-8 text-center text-sm'>
                {intl.formatMessage({
                  id: 'pages.review.rejection.empty',
                  defaultMessage: 'No visible rejection reason',
                })}
              </p>
            ) : (
              details.map((item, idx) => (
                <div
                  key={`${item.source}-${item.actor_id ?? idx}`}
                  className='flex flex-col gap-2 rounded-lg border p-3 text-sm'
                >
                  <div className='flex flex-wrap items-center gap-2'>
                    <Badge variant={item.source === 'review-admin' ? 'destructive' : 'secondary'}>
                      {intl.formatMessage({
                        id:
                          item.source === 'review-admin'
                            ? 'pages.review.rejection.admin'
                            : 'pages.review.rejection.reviewer',
                        defaultMessage:
                          item.source === 'review-admin' ? 'Review admin' : 'Reviewer',
                      })}
                    </Badge>
                    <span className='font-medium'>{item.actorName}</span>
                    {item.reviewer_status === 'revoked' && (
                      <Badge variant='outline'>
                        {intl.formatMessage({
                          id: 'pages.review.rejection.revoked',
                          defaultMessage: 'Assignment revoked',
                        })}
                      </Badge>
                    )}
                  </div>
                  <p className='break-words whitespace-pre-wrap'>{item.reason}</p>
                  {item.submitted_at && (
                    <span className='text-muted-foreground text-xs'>
                      {formatLocaleDateTime(item.submitted_at, intl.locale)}
                    </span>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

type BatchPreview = {
  decision: ReviewBatchDecision;
  items: ReviewBatchEligibility[];
  submittedOpinions: Record<string, number | null>;
};

export interface BatchReviewActionsProps {
  role: 'admin' | 'reviewer';
  reviewIds: string[];
  allowApprove: boolean;
  disabled?: boolean;
  getReviewName?: (reviewId: string) => string | undefined;
  onFinished: (failedReviewIds: string[]) => void;
}

export function BatchReviewActions({
  role,
  reviewIds,
  allowApprove,
  disabled = false,
  getReviewName,
  onFinished,
}: BatchReviewActionsProps) {
  const intl = useIntl();
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState<BatchPreview | null>(null);
  const [approveOpen, setApproveOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);

  const prepare = async (decision: ReviewBatchDecision) => {
    setLoading(true);
    try {
      const result = await getReviewBatchEligibility(reviewIds, `${role}-${decision}`);
      if (result.error) throw result.error;
      const items = result.data.map((item) =>
        role === 'admin' &&
        decision === 'approve' &&
        item.eligible &&
        !hasCurrentReviewerApproval(item.reviewer_count, item.approve_opinion_count)
          ? { ...item, eligible: false, reason_code: 'REVIEWER_APPROVAL_REQUIRED' }
          : item,
      );
      const submittedOpinions: Record<string, number | null> = {};
      if (role === 'reviewer') {
        const alreadySubmitted = items.filter(
          (item) => !item.eligible && item.reason_code === 'OPINION_ALREADY_SUBMITTED',
        );
        await Promise.all(
          alreadySubmitted.map(async (item) => {
            try {
              const comment = await getCommentApi(item.review_id, 'review');
              submittedOpinions[item.review_id] = comment.error
                ? null
                : (comment.data[0]?.state_code ?? null);
            } catch {
              submittedOpinions[item.review_id] = null;
            }
          }),
        );
      }
      setPreview({ decision, items, submittedOpinions });
      if (decision === 'approve') setApproveOpen(true);
      else setRejectOpen(true);
    } catch {
      toast.error(
        intl.formatMessage({
          id: 'pages.review.batch.previewError',
          defaultMessage: 'Unable to check the selected review scope.',
        }),
      );
    } finally {
      setLoading(false);
    }
  };

  const reasonFor = (
    item: ReviewBatchEligibility,
    submittedOpinions: Record<string, number | null>,
  ) => {
    if (item.reason_code === 'OPINION_ALREADY_SUBMITTED') {
      const state = submittedOpinions[item.review_id];
      if (state === 1) {
        return intl.formatMessage({
          id: 'pages.review.batch.reason.submittedApprove',
          defaultMessage: 'You already submitted an approve opinion.',
        });
      }
      if (state === -3) {
        return intl.formatMessage({
          id: 'pages.review.batch.reason.submittedReject',
          defaultMessage: 'You already submitted a reject opinion.',
        });
      }
      return intl.formatMessage({
        id: 'pages.review.batch.reason.submittedUnknown',
        defaultMessage: 'Opinion submitted; its outcome is temporarily unavailable.',
      });
    }
    const reasonMap: Record<string, [string, string]> = {
      REVIEWER_APPROVAL_REQUIRED: [
        'pages.review.approve.disabled.approvalRequired',
        'At least one assigned reviewer must approve before final approval.',
      ],
      REVIEW_NOT_FOUND: [
        'pages.review.batch.reason.REVIEW_NOT_FOUND',
        'Review not found or unavailable.',
      ],
      REVIEW_ALREADY_COMPLETED: [
        'pages.review.batch.reason.REVIEW_ALREADY_COMPLETED',
        'This review is already completed.',
      ],
      REVIEW_NOT_IN_PROGRESS: [
        'pages.review.batch.reason.REVIEW_NOT_IN_PROGRESS',
        'This review is not in progress.',
      ],
      REVIEWER_REQUIRED: [
        'pages.review.batch.reason.REVIEWER_REQUIRED',
        'No reviewer is assigned, or you are not assigned to this review.',
      ],
      REVIEWER_OPINIONS_PENDING: [
        'pages.review.batch.reason.REVIEWER_OPINIONS_PENDING',
        'Some reviewers have not submitted their opinions.',
      ],
    };
    const matched = item.reason_code ? reasonMap[item.reason_code] : undefined;
    return matched
      ? intl.formatMessage({ id: matched[0], defaultMessage: matched[1] })
      : intl.formatMessage({
          id: 'pages.review.batch.reason.NOT_APPLICABLE',
          defaultMessage: 'This review cannot be processed.',
        });
  };

  const renderSummary = (current: BatchPreview) => {
    const eligibleCount = current.items.filter((item) => item.eligible).length;
    const skipped = current.items.filter((item) => !item.eligible);
    return (
      <div className='flex flex-col gap-3 text-sm'>
        <div className='flex flex-wrap gap-3 font-medium'>
          <span>
            {intl.formatMessage(
              { id: 'pages.review.batch.count.selected', defaultMessage: 'Selected {count}' },
              { count: current.items.length },
            )}
          </span>
          <span>
            {intl.formatMessage(
              { id: 'pages.review.batch.count.eligible', defaultMessage: 'Can process {count}' },
              { count: eligibleCount },
            )}
          </span>
          <span>
            {intl.formatMessage(
              { id: 'pages.review.batch.count.skipped', defaultMessage: 'Skipped {count}' },
              { count: skipped.length },
            )}
          </span>
        </div>
        {skipped.length > 0 && (
          <ul className='bg-muted/40 max-h-48 divide-y overflow-y-auto rounded-lg border text-xs'>
            {skipped.map((item) => (
              <li
                key={item.review_id}
                className='flex items-center justify-between gap-2 px-3 py-2'
              >
                <span className='truncate font-medium'>
                  {getReviewName?.(item.review_id) ??
                    intl.formatMessage({
                      id: 'pages.review.batch.nameUnavailable',
                      defaultMessage: 'Review name unavailable',
                    })}
                </span>
                <span className='text-muted-foreground shrink-0'>
                  {reasonFor(item, current.submittedOpinions)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  };

  const submitBatch = async (decision: ReviewBatchDecision, reason?: string): Promise<boolean> => {
    const current = preview!;
    const eligibleIds = current.items.filter((item) => item.eligible).map((item) => item.review_id);
    if (eligibleIds.length === 0) {
      toast.warning(
        intl.formatMessage({
          id: 'pages.review.batch.noneEligible',
          defaultMessage: 'None of the selected reviews can be processed.',
        }),
      );
      return false;
    }
    setLoading(true);
    try {
      const result =
        role === 'admin'
          ? await submitAdminReviewBatchDecision(eligibleIds, decision, reason)
          : await submitReviewerBatchDecision(eligibleIds, decision, reason);
      if (result.error) throw result.error;
      const payload = result.data?.[0] as ReviewBatchDecisionResult | undefined;
      if (!payload) throw new Error('Missing batch result');

      if (payload.summary.failed > 0) {
        toast.warning(
          intl.formatMessage(
            {
              id: 'pages.review.batch.partial',
              defaultMessage: '{succeeded} succeeded and {failed} failed.',
            },
            payload.summary,
          ),
        );
      } else {
        toast.success(
          intl.formatMessage(
            {
              id: 'pages.review.batch.success',
              defaultMessage: '{count} reviews processed successfully.',
            },
            { count: payload.summary.succeeded },
          ),
        );
      }
      const failedIds = [
        ...current.items.filter((item) => !item.eligible).map((item) => item.review_id),
        ...payload.results.filter((item) => !item.ok).map((item) => item.reviewId),
      ];
      onFinished(Array.from(new Set(failedIds)));
      return true;
    } catch {
      toast.error(
        intl.formatMessage({
          id: 'pages.review.batch.error',
          defaultMessage: 'Unable to process the selected reviews.',
        }),
      );
      return false;
    } finally {
      setLoading(false);
    }
  };

  const eligibleCount = preview ? preview.items.filter((item) => item.eligible).length : 0;

  return (
    <>
      <div className='flex items-center gap-1.5'>
        {allowApprove && (
          <Button
            variant='outline'
            disabled={disabled || loading || reviewIds.length === 0}
            onClick={() => void prepare('approve')}
          >
            <CheckCircle2 className='size-4' />
            {intl.formatMessage({
              id: 'pages.review.batch.approve',
              defaultMessage: 'Batch approve',
            })}
          </Button>
        )}
        <Button
          variant='outline'
          disabled={disabled || loading || reviewIds.length === 0}
          onClick={() => void prepare('reject')}
        >
          <XCircle className='size-4' />
          {intl.formatMessage({
            id: 'pages.review.batch.reject',
            defaultMessage: 'Batch reject',
          })}
        </Button>
      </div>

      <Dialog open={approveOpen} onOpenChange={setApproveOpen}>
        <DialogContent className='max-w-xl'>
          <DialogHeader>
            <DialogTitle>
              {intl.formatMessage(
                {
                  id: 'pages.review.batch.approve.confirm',
                  defaultMessage: 'Approve {count} selected reviews?',
                },
                { count: eligibleCount },
              )}
            </DialogTitle>
          </DialogHeader>
          {preview && renderSummary(preview)}
          <DialogFooter>
            <Button variant='outline' onClick={() => setApproveOpen(false)}>
              {intl.formatMessage({ id: 'pages.button.cancel', defaultMessage: 'Cancel' })}
            </Button>
            <Button
              disabled={loading}
              onClick={async () => {
                const ok = await submitBatch('approve');
                if (ok) setApproveOpen(false);
              }}
            >
              {intl.formatMessage({
                id: 'pages.review.batch.approve',
                defaultMessage: 'Batch approve',
              })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <RejectReasonDialog
        open={rejectOpen}
        onOpenChange={setRejectOpen}
        title={intl.formatMessage(
          {
            id: 'pages.review.batch.reject.confirm',
            defaultMessage: 'Reject {count} selected reviews',
          },
          { count: reviewIds.length },
        )}
        subtitle={preview ? renderSummary(preview) : null}
        confirmLabel={intl.formatMessage(
          {
            id: 'pages.review.batch.rejectCount',
            defaultMessage: 'Batch reject {count} items',
          },
          { count: eligibleCount },
        )}
        onConfirm={(reason) => submitBatch('reject', reason)}
      />
    </>
  );
}

export function ReviewQualityDiagnosticDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const intl = useIntl();
  const [diagnostic, setDiagnostic] = useState<ReviewQualityDiagnosticRun | undefined>();
  const [loading, setLoading] = useState(false);
  const [starting, setStarting] = useState(false);
  const [requestError, setRequestError] = useState<string | undefined>();
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});

  const readDiagnostic = useCallback(async (runId?: string) => {
    setLoading(true);
    try {
      const result = await requestReviewQualityDiagnosticApi(
        runId ? { action: 'read', runId } : { action: 'read' },
      );
      if (result.error) {
        setRequestError(result.error.message);
      } else {
        setRequestError(undefined);
        setDiagnostic(result.data?.[0]);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) void readDiagnostic();
  }, [open, readDiagnostic]);

  const isActive = Boolean(diagnostic && ACTIVE_DIAGNOSTIC_STATUSES.has(diagnostic.status));

  useEffect(() => {
    if (!open || !diagnostic?.runId || !isActive) return undefined;
    const id = window.setInterval(
      () => void readDiagnostic(diagnostic.runId),
      DIAGNOSTIC_POLL_INTERVAL_MS,
    );
    return () => window.clearInterval(id);
  }, [diagnostic?.runId, isActive, open, readDiagnostic]);

  const startDiagnostic = async () => {
    setStarting(true);
    setRequestError(undefined);
    try {
      const result = await requestReviewQualityDiagnosticApi({ action: 'start' });
      if (result.error) setRequestError(result.error.message);
      else setDiagnostic(result.data?.[0]);
    } finally {
      setStarting(false);
    }
  };

  const report = diagnostic?.report;
  const scope = report?.scope;
  const outcome: ReviewQualityDiagnosticOutcome | undefined =
    diagnostic?.outcome ?? report?.outcome;
  const findingCount = report?.summary?.findingCount ?? report?.findings?.length;

  const sectionLabel = (key: ReviewQualityDiagnosticSection['key']) =>
    key === 'completeness'
      ? intl.formatMessage({
          id: 'pages.review.qualityDiagnostic.section.completeness',
          defaultMessage: 'Data completeness',
        })
      : intl.formatMessage({
          id: 'pages.review.qualityDiagnostic.section.numericalStability',
          defaultMessage: 'Numerical stability',
        });

  const findingVariant = (level: ReviewQualityDiagnosticFinding['level']) =>
    level === 'error' ? 'destructive' : level === 'warning' ? 'secondary' : 'outline';

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <DialogContent className='max-h-[85vh] max-w-4xl overflow-y-auto'>
        <DialogHeader>
          <DialogTitle className='flex items-center gap-2'>
            <FlaskConical className='text-primary size-4' />
            <span>
              {intl.formatMessage({
                id: 'pages.review.qualityDiagnostic.title',
                defaultMessage: 'Pending-review quality diagnostic',
              })}
            </span>
          </DialogTitle>
        </DialogHeader>

        <div className='flex flex-col gap-4 text-sm'>
          <p className='text-muted-foreground text-xs'>
            {isActive
              ? intl.formatMessage({
                  id: 'pages.review.qualityDiagnostic.running',
                  defaultMessage:
                    'The diagnostic is checking the joint pending-review matrix in the background for information only; review actions remain available.',
                })
              : intl.formatMessage({
                  id: 'pages.review.qualityDiagnostic.nonBlockingNotice',
                  defaultMessage:
                    'This manual report checks the joint pending-review matrix. Its findings and failures never disable assignment, approval, or rejection.',
                })}
          </p>

          {requestError && (
            <Alert variant='destructive'>
              <AlertTitle>
                {intl.formatMessage({
                  id: 'pages.review.qualityDiagnostic.requestFailed',
                  defaultMessage: 'Quality diagnostic request failed',
                })}
              </AlertTitle>
              <AlertDescription>{requestError}</AlertDescription>
            </Alert>
          )}

          {loading && !diagnostic ? (
            <Skeleton className='h-24 w-full' />
          ) : !diagnostic ? (
            <p className='text-muted-foreground py-6 text-center'>
              {intl.formatMessage({
                id: 'pages.review.qualityDiagnostic.empty',
                defaultMessage: 'No quality diagnostic has been run yet.',
              })}
            </p>
          ) : (
            <>
              <div className='flex flex-wrap items-center gap-2'>
                <Badge
                  variant={
                    diagnostic.status === 'failed' || diagnostic.status === 'cancelled'
                      ? 'destructive'
                      : diagnostic.status === 'completed'
                        ? 'default'
                        : 'secondary'
                  }
                >
                  {diagnostic.status}
                </Badge>
                {outcome && <Badge variant='outline'>{outcome}</Badge>}
                <code className='text-muted-foreground font-mono text-xs'>{diagnostic.runId}</code>
              </div>

              {diagnostic.status === 'failed' && (
                <Alert variant='destructive'>
                  <AlertTitle>
                    {intl.formatMessage({
                      id: 'pages.review.qualityDiagnostic.runtimeFailed',
                      defaultMessage: 'The diagnostic did not produce a report.',
                    })}
                  </AlertTitle>
                  <AlertDescription>
                    {diagnostic.error?.message ?? diagnostic.error?.code}
                  </AlertDescription>
                </Alert>
              )}

              {report && (
                <>
                  <div className='grid grid-cols-2 gap-3 sm:grid-cols-4'>
                    {(
                      [
                        [
                          'reviews',
                          intl.formatMessage({
                            id: 'pages.review.qualityDiagnostic.scope.reviews',
                            defaultMessage: 'Reviews checked',
                          }),
                          scope?.reviewCount,
                        ],
                        [
                          'datasets',
                          intl.formatMessage({
                            id: 'pages.review.qualityDiagnostic.scope.datasets',
                            defaultMessage: 'Datasets checked',
                          }),
                          scope?.datasetCount,
                        ],
                        [
                          'processes',
                          intl.formatMessage({
                            id: 'pages.review.qualityDiagnostic.scope.processes',
                            defaultMessage: 'Pending Processes',
                          }),
                          scope?.pendingProcessCount,
                        ],
                        [
                          'findings',
                          intl.formatMessage({
                            id: 'pages.review.qualityDiagnostic.scope.findings',
                            defaultMessage: 'Findings',
                          }),
                          findingCount,
                        ],
                      ] as Array<[string, string, number | undefined]>
                    ).map(([key, label, value]) => (
                      <div key={key} className='bg-muted/30 rounded-lg border p-3'>
                        <div className='field-label'>{label}</div>
                        <div className='mt-1 text-lg font-semibold tabular-nums'>
                          {value ?? '—'}
                        </div>
                      </div>
                    ))}
                  </div>

                  {scope?.datasetCounts && Object.keys(scope.datasetCounts).length > 0 && (
                    <div className='flex flex-wrap items-center gap-1.5 text-xs'>
                      {Object.entries(scope.datasetCounts).map(([table, count]) => (
                        <Badge key={table} variant='secondary'>
                          {`${table}: ${count}`}
                        </Badge>
                      ))}
                    </div>
                  )}

                  {(report.sections ?? []).map((section) => {
                    const expanded = Boolean(expandedSections[section.key]);
                    const findings = section.findings ?? [];
                    return (
                      <div key={section.key} className='rounded-lg border'>
                        <button
                          type='button'
                          aria-expanded={expanded}
                          onClick={() =>
                            setExpandedSections((prev) => ({
                              ...prev,
                              [section.key]: !expanded,
                            }))
                          }
                          className='flex w-full items-center justify-between px-3 py-2 text-sm font-semibold'
                        >
                          <span className='flex items-center gap-2'>
                            <span>{sectionLabel(section.key)}</span>
                            <Badge variant='outline'>{section.status}</Badge>
                            <span className='text-muted-foreground text-xs'>
                              {intl.formatMessage(
                                {
                                  id: 'pages.review.qualityDiagnostic.findingCount',
                                  defaultMessage: '{count} findings',
                                },
                                { count: findings.length },
                              )}
                            </span>
                          </span>
                          <ChevronDown
                            className={cn('size-4 transition-transform', expanded && 'rotate-180')}
                          />
                        </button>
                        {expanded && (
                          <div className='border-t p-3 text-xs'>
                            {findings.length === 0 ? (
                              <span className='text-muted-foreground'>
                                {intl.formatMessage({
                                  id: 'pages.review.qualityDiagnostic.noSectionFindings',
                                  defaultMessage: 'No findings in this section.',
                                })}
                              </span>
                            ) : (
                              <div className='flex flex-col gap-2'>
                                {findings.map((finding, idx) => (
                                  <div
                                    key={`${finding.code}-${idx}`}
                                    className='flex flex-col gap-1 rounded border p-2'
                                  >
                                    <div className='flex items-center gap-2'>
                                      <Badge variant={findingVariant(finding.level)}>
                                        {finding.level}
                                      </Badge>
                                      <code className='font-mono'>{finding.code}</code>
                                    </div>
                                    <p>{finding.message}</p>
                                    {finding.details !== undefined && finding.details !== null && (
                                      <pre className='bg-muted overflow-x-auto rounded p-2 font-mono text-xs'>
                                        {typeof finding.details === 'string'
                                          ? finding.details
                                          : JSON.stringify(finding.details, null, 2)}
                                      </pre>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </>
              )}
            </>
          )}
        </div>

        <DialogFooter>
          <Button variant='outline' disabled={loading} onClick={() => void readDiagnostic()}>
            <RefreshCw className='size-3.5' />
            {intl.formatMessage({
              id: 'pages.review.qualityDiagnostic.refresh',
              defaultMessage: 'Refresh report',
            })}
          </Button>
          <Button disabled={starting || isActive} onClick={() => void startDiagnostic()}>
            <FlaskConical className='size-3.5' />
            {diagnostic?.status === 'failed'
              ? intl.formatMessage({
                  id: 'pages.review.qualityDiagnostic.retry',
                  defaultMessage: 'Run again',
                })
              : intl.formatMessage({
                  id: 'pages.review.qualityDiagnostic.run',
                  defaultMessage: 'Run quality diagnostic',
                })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
