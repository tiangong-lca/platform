import { genProcessName } from '@/services/processes/util';
import {
  getReviewBatchEligibility,
  getRootReviewReferenceProgress,
  submitReviewerBatchDecision,
  type ReviewBatchDecision,
  type ReviewBatchDecisionResult,
  type ReviewSubmitDatasetTable,
  type RootReviewReferenceProgress,
} from '@/services/reviews/api';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useIntl, type IntlShape } from 'react-intl';
import { Alert, AlertDescription } from '@/components/ui/alert';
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

export type LinkedReferenceItem = {
  reviewId: string;
  targetTable: ReviewSubmitDatasetTable;
  dataVersion: string;
  name: string;
};

export type LinkedReferenceLoadResult = {
  items: LinkedReferenceItem[];
  error: boolean;
};

export type LinkedReferenceSubmitOutcome =
  | { status: 'none' }
  | { status: 'success'; succeeded: number }
  | { status: 'partial'; succeeded: number; failed: number }
  | { status: 'error' };

export async function loadEligiblePendingLinkedReferences(
  reviewId: string,
  decision: ReviewBatchDecision,
  lang: string,
): Promise<LinkedReferenceLoadResult> {
  try {
    const progress = await getRootReviewReferenceProgress(reviewId);
    if (progress.error) {
      return { items: [], error: true };
    }

    const pendingById = new Map<string, RootReviewReferenceProgress>();
    for (const item of progress.data) {
      if (
        item.reference_review_id !== reviewId &&
        item.state_code > 0 &&
        item.actor_comment_state_code === 0 &&
        !pendingById.has(item.reference_review_id)
      ) {
        pendingById.set(item.reference_review_id, item);
      }
    }

    if (pendingById.size === 0) {
      return { items: [], error: false };
    }

    const operation = decision === 'approve' ? 'reviewer-approve' : 'reviewer-reject';
    const eligibility = await getReviewBatchEligibility([...pendingById.keys()], operation);
    if (eligibility.error) {
      return { items: [], error: true };
    }

    const eligibleIds = new Set(
      eligibility.data.filter((item) => item.eligible).map((item) => item.review_id),
    );
    const items: LinkedReferenceItem[] = [...pendingById.values()]
      .filter((item) => eligibleIds.has(item.reference_review_id))
      .map((item) => ({
        reviewId: item.reference_review_id,
        targetTable: item.target_table,
        dataVersion: item.data_version,
        name: genProcessName(item.data_name, lang),
      }));

    return { items, error: false };
  } catch {
    return { items: [], error: true };
  }
}

export async function submitLinkedReferenceDecisions(
  selectedReviewIds: string[],
  decision: ReviewBatchDecision,
  reason?: string,
): Promise<LinkedReferenceSubmitOutcome> {
  if (selectedReviewIds.length === 0) {
    return { status: 'none' };
  }

  try {
    const result = await submitReviewerBatchDecision(selectedReviewIds, decision, reason);
    const payload = result.data?.[0] as ReviewBatchDecisionResult | undefined;
    if (result.error || !payload) {
      return { status: 'error' };
    }
    if (payload.summary.failed > 0) {
      return {
        status: 'partial',
        succeeded: payload.summary.succeeded,
        failed: payload.summary.failed,
      };
    }
    return {
      status: 'success',
      succeeded: payload.summary.succeeded,
    };
  } catch {
    return { status: 'error' };
  }
}

export function notifyLinkedReviewDecisionResult(
  decision: ReviewBatchDecision,
  outcome: LinkedReferenceSubmitOutcome,
  intl: Pick<IntlShape, 'formatMessage'>,
  messageApi: { success: (message: string) => unknown; warning: (message: string) => unknown },
) {
  if (outcome.status === 'none') {
    messageApi.success(
      decision === 'approve'
        ? intl.formatMessage({
            id: 'pages.review.ReviewProcessDetail.edit.success',
            defaultMessage: 'Review submitted successfully',
          })
        : intl.formatMessage({
            id: 'component.rejectReview.success',
            defaultMessage: 'Rejected successfully!',
          }),
    );
    return;
  }

  if (outcome.status === 'success') {
    messageApi.success(
      decision === 'approve'
        ? intl.formatMessage(
            {
              id: 'pages.review.linkedReferences.approveSuccess',
              defaultMessage: 'Review submitted for the current task and {count} linked datasets.',
            },
            { count: outcome.succeeded },
          )
        : intl.formatMessage(
            {
              id: 'pages.review.linkedReferences.rejectSuccess',
              defaultMessage: 'Rejected the current task and {count} linked datasets.',
            },
            { count: outcome.succeeded },
          ),
    );
    return;
  }

  if (outcome.status === 'partial') {
    messageApi.warning(
      decision === 'approve'
        ? intl.formatMessage(
            {
              id: 'pages.review.linkedReferences.approvePartial',
              defaultMessage:
                'Current task submitted; linked datasets: {succeeded} succeeded, {failed} failed.',
            },
            { succeeded: outcome.succeeded, failed: outcome.failed },
          )
        : intl.formatMessage(
            {
              id: 'pages.review.linkedReferences.rejectPartial',
              defaultMessage:
                'Current task rejected; linked datasets: {succeeded} succeeded, {failed} failed.',
            },
            { succeeded: outcome.succeeded, failed: outcome.failed },
          ),
    );
    return;
  }

  messageApi.warning(
    decision === 'approve'
      ? intl.formatMessage({
          id: 'pages.review.linkedReferences.approveError',
          defaultMessage: 'Current task submitted, but linked datasets could not be processed.',
        })
      : intl.formatMessage({
          id: 'pages.review.linkedReferences.rejectError',
          defaultMessage: 'Current task rejected, but linked datasets could not be processed.',
        }),
  );
}

export function useLinkedReferenceSelection(reviewId: string, lang: string) {
  const [items, setItems] = useState<LinkedReferenceItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const epoch = useRef(0);
  const identity = JSON.stringify([reviewId, lang]);
  const identityRef = useRef(identity);
  identityRef.current = identity;

  const reset = useCallback(() => {
    epoch.current += 1;
    setItems([]);
    setSelectedIds([]);
    setLoading(false);
    setLoadError(false);
  }, []);
  useEffect(() => {
    reset();
    return () => {
      epoch.current += 1;
    };
  }, [identity, reset]);

  const load = useCallback(
    async (decision: ReviewBatchDecision) => {
      const request = ++epoch.current;
      setLoading(true);
      setLoadError(false);
      setItems([]);
      setSelectedIds([]);
      const result = await loadEligiblePendingLinkedReferences(reviewId, decision, lang);
      if (request !== epoch.current || identityRef.current !== identity) return null;
      setItems(result.items);
      setSelectedIds(result.items.map((item) => item.reviewId));
      setLoading(false);
      setLoadError(result.error);
      return result;
    },
    [identity, lang, reviewId],
  );

  const select = (ids: string[]) => {
    const allowed = new Set(items.map((item) => item.reviewId));
    setSelectedIds([...new Set(ids)].filter((id) => allowed.has(id)));
  };
  return { items, selectedIds, loading, loadError, load, reset, select };
}

type LinkedReferenceSelectionSectionProps = {
  decision: ReviewBatchDecision;
  items: LinkedReferenceItem[];
  selectedIds: string[];
  loading: boolean;
  loadError: boolean;
  disabled?: boolean;
  onSelectionChange: (ids: string[]) => void;
  onRetry: () => void;
};

export function LinkedReferenceSelectionSection({
  decision,
  items,
  selectedIds,
  loading,
  loadError,
  disabled = false,
  onSelectionChange,
  onRetry,
}: LinkedReferenceSelectionSectionProps) {
  const intl = useIntl();
  const id = useId();
  if (loading)
    return (
      <p role='status' className='text-muted-foreground text-sm'>
        {intl.formatMessage({
          id: 'pages.review.selection.loading',
          defaultMessage: 'Loading referenced reviews...',
        })}
      </p>
    );
  if (loadError)
    return (
      <Alert>
        <AlertDescription>
          {intl.formatMessage({
            id: 'pages.review.linkedReferences.loadError',
            defaultMessage:
              'Unable to load linked pending datasets. Retry, or continue to submit only the current task.',
          })}
        </AlertDescription>
        <Button type='button' variant='outline' size='sm' disabled={disabled} onClick={onRetry}>
          {intl.formatMessage({
            id: 'pages.review.reviewerProfile.retry',
            defaultMessage: 'Retry',
          })}
        </Button>
      </Alert>
    );
  if (!items.length) return null;
  const allSelected = selectedIds.length === items.length;
  const someSelected = selectedIds.length > 0 && !allSelected;
  return (
    <section className='space-y-3'>
      <label className='flex items-center gap-2 text-sm font-semibold' htmlFor={`${id}-all`}>
        <Checkbox
          id={`${id}-all`}
          disabled={disabled}
          checked={someSelected ? 'indeterminate' : allSelected}
          onCheckedChange={(checked) =>
            onSelectionChange(checked ? items.map((item) => item.reviewId) : [])
          }
        />
        {decision === 'approve'
          ? intl.formatMessage(
              {
                id: 'pages.review.linkedReferences.selectAllApprove',
                defaultMessage: 'Also approve linked pending datasets ({selected}/{total})',
              },
              { selected: selectedIds.length, total: items.length },
            )
          : intl.formatMessage(
              {
                id: 'pages.review.linkedReferences.selectAllReject',
                defaultMessage: 'Also reject linked pending datasets ({selected}/{total})',
              },
              { selected: selectedIds.length, total: items.length },
            )}
      </label>
      <p className='text-muted-foreground text-xs'>
        {intl.formatMessage({
          id: 'pages.review.linkedReferences.sharedHint',
          defaultMessage:
            'Linked datasets may be shared by other review tasks. Uncheck any item you want to handle separately.',
        })}
      </p>
      <ul className='max-h-52 overflow-auto rounded-md border divide-y'>
        {items.map((item, index) => (
          <li key={item.reviewId} className='flex items-center justify-between gap-3 p-3'>
            <label
              htmlFor={`${id}-${index}`}
              className='flex min-w-0 flex-1 items-center gap-2 text-sm'
            >
              <Checkbox
                id={`${id}-${index}`}
                disabled={disabled}
                checked={selectedIds.includes(item.reviewId)}
                onCheckedChange={(checked) =>
                  onSelectionChange(
                    checked
                      ? [...new Set([...selectedIds, item.reviewId])]
                      : selectedIds.filter((selected) => selected !== item.reviewId),
                  )
                }
              />
              <span className='truncate' title={item.name}>
                {item.name}
              </span>
            </label>
            <div className='flex shrink-0 gap-1'>
              <Badge variant='outline'>{item.targetTable}</Badge>
              <Badge variant='outline'>{item.dataVersion}</Badge>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function LinkedReferenceApproveDialog({
  open,
  selection,
  submitting,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  selection: ReturnType<typeof useLinkedReferenceSelection>;
  submitting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const intl = useIntl();
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !submitting) onCancel();
      }}
    >
      <DialogContent className='max-w-xl'>
        <DialogHeader>
          <DialogTitle>
            {intl.formatMessage({
              id: 'pages.review.linkedReferences.approveModal.title',
              defaultMessage: 'Confirm review submission',
            })}
          </DialogTitle>
          <DialogDescription>
            {intl.formatMessage({
              id: 'pages.review.linkedReferences.approveModal.description',
              defaultMessage:
                'The current task will be submitted as approved. Selected linked pending datasets will also receive your approval opinion.',
            })}
          </DialogDescription>
        </DialogHeader>
        <LinkedReferenceSelectionSection
          decision='approve'
          {...selection}
          disabled={submitting}
          onSelectionChange={selection.select}
          onRetry={() => void selection.load('approve')}
        />
        <DialogFooter>
          <Button type='button' variant='outline' disabled={submitting} onClick={onCancel}>
            {intl.formatMessage({
              id: 'component.rejectReview.modal.cancel',
              defaultMessage: 'Cancel',
            })}
          </Button>
          <Button type='button' disabled={submitting || selection.loading} onClick={onConfirm}>
            {selection.selectedIds.length
              ? intl.formatMessage(
                  {
                    id: 'pages.review.linkedReferences.approveModal.okWithLinked',
                    defaultMessage: 'Submit current and {count} linked',
                  },
                  { count: selection.selectedIds.length },
                )
              : intl.formatMessage({
                  id: 'pages.review.linkedReferences.approveModal.okCurrentOnly',
                  defaultMessage: 'Submit current only',
                })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
