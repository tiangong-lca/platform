import { Eye, Plus, Pencil } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import { toast } from 'sonner';
import { v4 as uuidv4 } from 'uuid';

import { useLoadingSurface } from '@/components/shared/useDelayedLoading';
import { DatasetBodySkeleton } from '@/features/datasets/shared/DatasetFormShell';
import { cn } from '@/lib/cn';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { MultiLangField, type MultiLangEntry } from '@/components/shared/MultiLangField';
import { Alert, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ContactViewSheet } from '@/features/datasets/contacts/ContactViewSheet';
import { FlowpropertyViewSheet } from '@/features/datasets/flowproperties/FlowpropertyViewSheet';
import { FlowViewSheet } from '@/features/datasets/flows/FlowViewSheet';
import { ModelViewWorkspace } from '@/features/datasets/lifecyclemodels/ModelViewWorkspace';
import {
  ProcessComplianceFormSection,
  ProcessComplianceViewSection,
  ValidationReviewFormSection,
  ValidationReviewViewSection,
} from '@/features/datasets/processes/ProcessReviewComplianceTabs';
import { ProcessViewSheet } from '@/features/datasets/processes/ProcessViewSheet';
import { SourceViewSheet } from '@/features/datasets/sources/SourceViewSheet';
import { UnitgroupViewSheet } from '@/features/datasets/unitgroups/UnitgroupViewSheet';
import {
  LinkedReferenceApproveDialog,
  LinkedReferenceSelectionSection,
  notifyLinkedReviewDecisionResult,
  submitLinkedReferenceDecisions,
  useLinkedReferenceSelection,
} from './LinkedReferenceDecision';
import { RejectReasonDialog, ReviewSheetHeader } from '@/features/review/ReviewDialogs';
import { validateCommentApproval } from '@/pages/Review/Components/validateComment';
import {
  checkReferences,
  getAllRefObj,
  getRejectedComments,
  ReffPath,
  type refDataType,
} from '@/pages/Utils/review';
import {
  getCommentApi,
  saveReviewCommentDraftApi,
  submitReviewCommentApi,
} from '@/services/comments/api';
import { genContactFromData } from '@/services/contacts/util';
import { CANONICAL_CONTENT_LANGUAGE } from '@/services/general/contentLanguageRegistry';
import { initVersion } from '@/services/general/data';
import {
  formatDateTime,
  getLang,
  getLangList,
  getLangText,
  jsonToList,
} from '@/services/general/util';
import { getLifeCycleModelDetail } from '@/services/lifeCycleModels/api';
import { genLifeCycleModelInfoFromData } from '@/services/lifeCycleModels/util';
import { getProcessDetail } from '@/services/processes/api';
import type { ProcessComplianceItem, ProcessReviewItem } from '@/services/processes/data';
import { genProcessFromData } from '@/services/processes/util';
import {
  activateReviewerContact,
  type ReviewerContactStatus,
} from '@/services/reviewerContacts/api';
import type { ReviewSubmitDatasetTable } from '@/services/reviews/api';
import { getUserTeamId } from '@/services/roles/api';

const DEFAULT_REVIEW_COMPLIANCES: ProcessComplianceItem[] = [
  {
    'common:referenceToComplianceSystem': {
      '@refObjectId': '1ea48531-e397-4ca7-ac08-056e4fa11826',
      '@type': 'source data set',
      '@uri': '../sources/1ea48531-e397-4ca7-ac08-056e4fa11826.xml',
      '@version': '20.20.002',
      'common:shortDescription': [
        {
          '@xml:lang': CANONICAL_CONTENT_LANGUAGE,
          '#text':
            'ISO 14040 Environmental Management – Life Cycle Assessment – Principles and Framework, 2006',
        },
      ],
    },
    'common:approvalOfOverallCompliance': 'Fully compliant',
    'common:nomenclatureCompliance': 'Not defined',
    'common:methodologicalCompliance': 'Fully compliant',
    'common:reviewCompliance': 'Fully compliant',
    'common:documentationCompliance': 'Not defined',
    'common:qualityCompliance': 'Not defined',
  },
];

function hasMeaningfulItems(value: unknown): boolean {
  return jsonToList(value).some((item: any) => item && Object.keys(item).length > 0);
}

export interface DatasetPreviewTarget {
  table: ReviewSubmitDatasetTable;
  id: string;
  version: string;
}

export function DatasetPreviewHost({
  target,
  presentation = 'sheet',
  onClose,
}: {
  target: DatasetPreviewTarget | null;
  presentation?: 'sheet' | 'page' | 'embedded';
  onClose: () => void;
}) {
  if (!target) return null;
  const ref = { id: target.id, version: target.version };
  switch (target.table) {
    case 'contacts':
      return <ContactViewSheet target={ref} onClose={onClose} />;
    case 'sources':
      return <SourceViewSheet target={ref} onClose={onClose} />;
    case 'unitgroups':
      return <UnitgroupViewSheet target={ref} onClose={onClose} />;
    case 'flowproperties':
      return <FlowpropertyViewSheet target={ref} onClose={onClose} />;
    case 'flows':
      return <FlowViewSheet target={ref} onClose={onClose} />;
    case 'processes':
      return (
        <ProcessViewSheet
          id={target.id}
          version={target.version}
          presentation={presentation}
          onClose={onClose}
        />
      );
    case 'lifecyclemodels':
      return (
        <ModelViewWorkspace
          id={target.id}
          version={target.version}
          presentation={presentation}
          onClose={onClose}
        />
      );
  }
}

export interface ReviewDetailTarget {
  reviewId: string;
  dataId: string;
  version: string;
  isModel: boolean;
  mode: 'edit' | 'view';
  tabType: 'assigned' | 'review' | 'reviewer-rejected' | 'admin-rejected';
  hideActions?: boolean;
}

export function ReviewDetailSheet({
  target,
  onClose,
  onSaved,
}: {
  target: ReviewDetailTarget | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const intl = useIntl();
  const lang = getLang(intl.locale);
  const [loadedIdentity, setLoadedIdentity] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [activeTab, setActiveTab] = useState('validation');
  const [datasetTitle, setDatasetTitle] = useState('');
  const [reviews, setReviews] = useState<ProcessReviewItem[]>([]);
  const [compliances, setCompliances] = useState<ProcessComplianceItem[]>([]);
  const [draftRejectReason, setDraftRejectReason] = useState('');
  const [hasSavedDraft, setHasSavedDraft] = useState(false);
  const [rejectedComments, setRejectedComments] = useState<any[]>([]);
  const [refIssues, setRefIssues] = useState<Array<{ id: string; version: string }>>([]);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [approveOpen, setApproveOpen] = useState(false);
  const [pendingApproveJson, setPendingApproveJson] = useState<any>(null);
  const mutationPendingRef = useRef(false);
  const targetIdentity = JSON.stringify([
    target?.reviewId,
    target?.dataId,
    target?.version,
    target?.isModel,
    target?.mode,
    target?.tabType,
  ]);
  const loading = Boolean(target) && loadedIdentity !== targetIdentity;
  const { showSkeleton, reveal } = useLoadingSurface(loading);
  const identityRef = useRef(targetIdentity);
  identityRef.current = targetIdentity;
  const approveLinked = useLinkedReferenceSelection(target?.reviewId ?? '', lang);
  const rejectLinked = useLinkedReferenceSelection(target?.reviewId ?? '', lang);
  useEffect(() => {
    setApproveOpen(false);
    setPendingApproveJson(null);
    setRejectOpen(false);
  }, [targetIdentity]);
  useEffect(() => {
    if (rejectOpen) void rejectLinked.load('reject');
    else rejectLinked.reset();
  }, [rejectOpen, rejectLinked.load, rejectLinked.reset]);
  const isCurrentTarget = () => identityRef.current === targetIdentity;

  useEffect(() => {
    if (target) {
      let active = true;
      setActiveTab('validation');
      setRefIssues([]);
      setDraftRejectReason('');
      setHasSavedDraft(false);

      const load = async () => {
        try {
          const detailRes = target.isModel
            ? await getLifeCycleModelDetail(target.dataId, target.version)
            : await getProcessDetail(target.dataId, target.version);
          const commentRes = await getCommentApi(target.reviewId, target.tabType);
          const detailData = detailRes?.data as any;
          const datasetObj = (
            target.isModel
              ? genLifeCycleModelInfoFromData(detailData?.json?.lifeCycleModelDataSet ?? {})
              : genProcessFromData(detailData?.json?.processDataSet ?? {})
          ) as any;
          const baseName = target.isModel
            ? getLangText(
                datasetObj?.lifeCycleModelInformation?.dataSetInformation?.name?.baseName,
                lang,
              )
            : getLangText(datasetObj?.processInformation?.dataSetInformation?.name?.baseName, lang);

          const commentReviews: ProcessReviewItem[] = [];
          const commentCompliances: ProcessComplianceItem[] = [];
          let seeded = false;
          let savedReason = '';
          let savedDraft = false;
          (commentRes.data ?? []).forEach((item: any) => {
            const rItems = jsonToList(item?.json?.modellingAndValidation?.validation?.review);
            if (rItems.length) commentReviews.push(...rItems);
            const cItems = jsonToList(
              item?.json?.modellingAndValidation?.complianceDeclarations?.compliance,
            );
            if (target.tabType === 'review' && target.mode === 'edit' && item?.state_code === 0) {
              const reason = [item?.json?.comment?.message, item?.json?.reason].find(
                (value) => typeof value === 'string' && value.trim(),
              );
              if (typeof reason === 'string') savedReason = reason.trim().slice(0, 1000);
              if (hasMeaningfulItems(rItems) || hasMeaningfulItems(cItems) || savedReason) {
                savedDraft = true;
              }
            }
            if (hasMeaningfulItems(cItems)) {
              commentCompliances.push(...cItems);
            } else if (target.tabType === 'review' && target.mode === 'edit' && !seeded) {
              commentCompliances.push(...DEFAULT_REVIEW_COMPLIANCES);
              seeded = true;
            }
          });

          const baseReviews = jsonToList(datasetObj?.modellingAndValidation?.validation?.review);
          const baseCompliances = jsonToList(
            datasetObj?.modellingAndValidation?.complianceDeclarations?.compliance,
          );
          const isReviewerScope =
            target.tabType === 'review' || target.tabType === 'reviewer-rejected';
          const mergedReviews = isReviewerScope
            ? commentReviews.length
              ? commentReviews
              : [{ 'common:scope': [{}] }]
            : [...baseReviews, ...commentReviews];
          const mergedCompliances = isReviewerScope
            ? commentCompliances.length
              ? commentCompliances
              : target.mode === 'edit'
                ? DEFAULT_REVIEW_COMPLIANCES
                : []
            : [...baseCompliances, ...commentCompliances];

          const rejected =
            (detailData?.stateCode ?? 100) < 100
              ? await getRejectedComments(target.dataId, target.version)
              : [];

          if (active) {
            setDatasetTitle(baseName && baseName !== '-' ? baseName : target.dataId);
            setReviews(mergedReviews as ProcessReviewItem[]);
            setCompliances(mergedCompliances as ProcessComplianceItem[]);
            setDraftRejectReason(savedReason);
            setHasSavedDraft(savedDraft);
            setRejectedComments(rejected ?? []);
          }
        } finally {
          if (active) setLoadedIdentity(targetIdentity);
        }
      };
      void load();
      return () => {
        active = false;
      };
    }
    setLoadedIdentity(null);
  }, [lang, target, targetIdentity]);

  const buildPayload = () => ({
    modellingAndValidation: {
      validation: { review: reviews },
      complianceDeclarations: { compliance: compliances },
    },
  });

  const handleTemporarySave = async () => {
    if (mutationPendingRef.current) return;
    mutationPendingRef.current = true;
    const current = target!;
    setSubmitting(true);
    try {
      const reason = draftRejectReason.trim();
      const result = await saveReviewCommentDraftApi(current.reviewId, {
        ...buildPayload(),
        ...(reason ? { comment: { message: reason } } : {}),
      });
      if (result.error) throw result.error;
      if (!isCurrentTarget()) return;
      toast.success(
        intl.formatMessage({
          id: 'pages.review.temporarySaveSuccess',
          defaultMessage: 'Temporarily saved successfully.',
        }),
      );
      onClose();
      onSaved();
    } catch {
      if (!isCurrentTarget()) return;
      toast.error(
        intl.formatMessage({ id: 'pages.action.error', defaultMessage: 'Action failed' }),
      );
    } finally {
      mutationPendingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleReject = async (reason: string): Promise<boolean> => {
    if (mutationPendingRef.current || rejectLinked.loading) return false;
    mutationPendingRef.current = true;
    const current = target!;
    setSubmitting(true);
    try {
      const result = await submitReviewCommentApi(
        current.reviewId,
        { ...buildPayload(), comment: { message: reason } },
        -3,
      );
      if (result.error) throw result.error;
      if (!isCurrentTarget()) return false;
      const outcome = await submitLinkedReferenceDecisions(
        rejectLinked.selectedIds,
        'reject',
        reason,
      );
      if (!isCurrentTarget()) return false;
      notifyLinkedReviewDecisionResult('reject', outcome, intl, toast);
      onClose();
      onSaved();
      return true;
    } catch {
      if (!isCurrentTarget()) return false;
      toast.error(
        intl.formatMessage({
          id: 'component.rejectReview.error',
          defaultMessage: 'Failed to reject, please try again!',
        }),
      );
      return false;
    } finally {
      mutationPendingRef.current = false;
      setSubmitting(false);
    }
  };

  const cancelApprove = () => {
    setApproveOpen(false);
    setPendingApproveJson(null);
    approveLinked.reset();
  };
  const finalizeApprove = async (json: any, ids: string[]) => {
    const result = await submitReviewCommentApi(target!.reviewId, json);
    if (result.error) throw result.error;
    if (!isCurrentTarget()) return;
    const outcome = await submitLinkedReferenceDecisions(ids, 'approve');
    if (!isCurrentTarget()) return;
    notifyLinkedReviewDecisionResult('approve', outcome, intl, toast);
    cancelApprove();
    onClose();
    onSaved();
  };
  const confirmApprove = async () => {
    if (mutationPendingRef.current || approveLinked.loading || !pendingApproveJson) return;
    mutationPendingRef.current = true;
    setSubmitting(true);
    try {
      await finalizeApprove(pendingApproveJson, approveLinked.selectedIds);
    } catch {
      if (isCurrentTarget())
        toast.error(
          intl.formatMessage({ id: 'pages.action.error', defaultMessage: 'Action failed' }),
        );
    } finally {
      mutationPendingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleSubmitReview = async () => {
    if (mutationPendingRef.current) return;
    mutationPendingRef.current = true;
    const current = target!;
    setSubmitting(true);
    try {
      const prepared = validateCommentApproval(
        buildPayload(),
        current.isModel ? 'lifeCycleModel' : 'process',
        {
          '@type': current.isModel ? 'lifeCycleModel data set' : 'process data set',
          '@refObjectId': current.dataId,
          '@version': current.version,
        },
        intl,
        (tabName) => setActiveTab(tabName),
      );
      if (!prepared.valid) return;

      const refObjs = getAllRefObj(prepared.json);
      const unReview: refDataType[] = [];
      const underReview: refDataType[] = [];
      const unRuleVerification: refDataType[] = [];
      const nonExistentRef: refDataType[] = [];
      const userTeamId = await getUserTeamId();
      if (!isCurrentTarget()) return;
      const path = await checkReferences(
        refObjs,
        new Map<string, any>(),
        userTeamId,
        unReview,
        underReview,
        unRuleVerification,
        nonExistentRef,
        new ReffPath({ '@refObjectId': '', '@version': '', '@type': '' }, true, false),
      );
      if (!isCurrentTarget()) return;
      const problems =
        underReview.length > 0
          ? underReview.map((item) => ({ id: item['@refObjectId'], version: item['@version'] }))
          : (path?.findProblemNodes() ?? []).map((item: any) => ({
              id: item['@refObjectId'],
              version: item['@version'],
            }));
      if (problems.length > 0) {
        setRefIssues(problems);
        return;
      }
      setRefIssues([]);

      const linked = await approveLinked.load('approve');
      if (!isCurrentTarget() || !linked) return;
      if (!linked.error && linked.items.length === 0) {
        await finalizeApprove(prepared.json, []);
      } else {
        setPendingApproveJson(prepared.json);
        setApproveOpen(true);
      }
    } catch {
      if (!isCurrentTarget()) return;
      toast.error(
        intl.formatMessage({ id: 'pages.action.error', defaultMessage: 'Action failed' }),
      );
    } finally {
      mutationPendingRef.current = false;
      setSubmitting(false);
    }
  };

  const pendingPanel = showSkeleton ? (
    <DatasetBodySkeleton />
  ) : (
    <div aria-hidden='true' className='h-96' />
  );
  const panelClass = cn('mt-3', reveal && 'surface-reveal');
  const canEdit =
    Boolean(target) &&
    target!.tabType === 'review' &&
    target!.mode === 'edit' &&
    !target!.hideActions;

  return (
    <>
      <Sheet
        open={Boolean(target)}
        onOpenChange={(open) => {
          if (!open && !mutationPendingRef.current) onClose();
        }}
      >
        <SheetContent
          side='right'
          showCloseButton={false}
          className={
            previewOpen
              ? 'flex w-full max-w-full flex-col gap-0 p-0 sm:max-w-[96vw] xl:max-w-[1440px]'
              : 'flex w-full max-w-full flex-col gap-0 p-0 sm:max-w-4xl'
          }
        >
          <ReviewSheetHeader
            title={
              target?.mode === 'edit'
                ? target.isModel
                  ? intl.formatMessage({
                      id: 'pages.review.ReviewLifeCycleModelsDetail.edit.title',
                      defaultMessage: 'Review Model',
                    })
                  : intl.formatMessage({
                      id: 'pages.review.ReviewProcessDetail.edit.title',
                      defaultMessage: 'Review Process',
                    })
                : intl.formatMessage({
                    id: 'pages.review.ReviewProcessDetail.view.title',
                    defaultMessage: 'View Review',
                  })
            }
          >
            {target && (
              <Button
                size='sm'
                variant={previewOpen ? 'secondary' : 'outline'}
                onClick={() => setPreviewOpen((prev) => !prev)}
              >
                <Eye className='size-3.5' />
                {intl.formatMessage({
                  id: 'pages.review.actions.viewData',
                  defaultMessage: 'View data',
                })}
              </Button>
            )}
          </ReviewSheetHeader>

          <div
            className={
              previewOpen
                ? 'grid min-h-0 flex-1 grid-cols-1 grid-rows-2 overflow-hidden xl:grid-cols-12 xl:grid-rows-1'
                : 'min-h-0 flex-1 overflow-y-auto px-6 py-4'
            }
          >
            {previewOpen && target && (
              <div className='border-border flex min-h-0 flex-col overflow-hidden border-b xl:col-span-7 xl:border-r xl:border-b-0'>
                <DatasetPreviewHost
                  presentation='embedded'
                  target={{
                    table: target.isModel ? 'lifecyclemodels' : 'processes',
                    id: target.dataId,
                    version: target.version,
                  }}
                  onClose={() => setPreviewOpen(false)}
                />
              </div>
            )}

            <div
              className={
                previewOpen ? 'min-h-0 overflow-y-auto px-6 py-4 xl:col-span-5' : undefined
              }
            >
              {target ? (
                <div className='flex flex-col gap-4'>
                  <div className='bg-muted/30 flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-xs'>
                    <strong className='text-sm'>{loading ? target.dataId : datasetTitle}</strong>
                    <Badge variant='outline'>{target.version}</Badge>
                    <Badge variant='secondary'>
                      {target.isModel
                        ? intl.formatMessage({
                            id: 'pages.validationIssues.datasetType.lifecyclemodel',
                            defaultMessage: 'Life cycle model',
                          })
                        : intl.formatMessage({
                            id: 'pages.validationIssues.datasetType.process',
                            defaultMessage: 'Process',
                          })}
                    </Badge>
                  </div>

                  {!loading && refIssues.length > 0 && (
                    <Alert variant='destructive'>
                      <AlertTitle>
                        {intl.formatMessage({
                          id: 'pages.validationIssues.modal.reviewTitle',
                          defaultMessage: 'Review submission blocked',
                        })}
                      </AlertTitle>
                    </Alert>
                  )}

                  {canEdit && !loading && hasSavedDraft && (
                    <Alert>
                      <AlertTitle>
                        {intl.formatMessage({
                          id: 'pages.review.draft.prefilledNotice',
                          defaultMessage:
                            'A saved draft has been prefilled. It has not been submitted yet.',
                        })}
                      </AlertTitle>
                    </Alert>
                  )}

                  <Tabs
                    aria-busy={loading || undefined}
                    value={activeTab}
                    onValueChange={setActiveTab}
                  >
                    <TabsList>
                      <TabsTrigger value='validation'>
                        {intl.formatMessage({
                          id: 'pages.process.validation',
                          defaultMessage: 'Validation',
                        })}
                      </TabsTrigger>
                      <TabsTrigger value='complianceDeclarations'>
                        {intl.formatMessage({
                          id: 'pages.process.complianceDeclarations',
                          defaultMessage: 'Compliance declarations',
                        })}
                      </TabsTrigger>
                      {!loading && rejectedComments.length > 0 && (
                        <TabsTrigger value='rejected'>
                          {intl.formatMessage({
                            id: 'pages.review.rejection.drawer.title',
                            defaultMessage: 'Rejection reasons',
                          })}
                        </TabsTrigger>
                      )}
                    </TabsList>

                    <TabsContent value='validation' className={panelClass}>
                      {loading ? (
                        pendingPanel
                      ) : canEdit ? (
                        <ValidationReviewFormSection reviews={reviews} onChange={setReviews} />
                      ) : (
                        <ValidationReviewViewSection reviews={reviews} lang={lang} />
                      )}
                    </TabsContent>

                    <TabsContent value='complianceDeclarations' className={panelClass}>
                      {loading ? (
                        pendingPanel
                      ) : canEdit ? (
                        <ProcessComplianceFormSection
                          compliances={compliances}
                          onChange={setCompliances}
                        />
                      ) : (
                        <ProcessComplianceViewSection compliances={compliances} />
                      )}
                    </TabsContent>

                    {!loading && rejectedComments.length > 0 && (
                      <TabsContent value='rejected' className='mt-3'>
                        <div className='flex flex-col gap-2'>
                          {rejectedComments.map((item, idx) => (
                            <div key={idx} className='rounded-lg border p-3 text-sm'>
                              {item?.comment?.message ?? JSON.stringify(item)}
                            </div>
                          ))}
                        </div>
                      </TabsContent>
                    )}
                  </Tabs>
                </div>
              ) : null}
            </div>
          </div>
          {canEdit && !loading && target && (
            <div className='border-border bg-background flex shrink-0 flex-wrap items-center justify-end gap-2 border-t px-6 py-3'>
              <Button
                variant='destructive'
                disabled={submitting}
                onClick={() => setRejectOpen(true)}
              >
                {intl.formatMessage({
                  id: 'pages.review.ReviewProcessDetail.assigned.reject',
                  defaultMessage: 'Reject Review',
                })}
              </Button>
              <Button
                variant='outline'
                disabled={submitting}
                onClick={() => void handleTemporarySave()}
              >
                {intl.formatMessage({
                  id: 'pages.button.temporarySave',
                  defaultMessage: 'Temporary Save',
                })}
              </Button>
              <Button disabled={submitting} onClick={() => void handleSubmitReview()}>
                {intl.formatMessage({
                  id: 'pages.review.button.submitReview',
                  defaultMessage: 'Submit Review',
                })}
              </Button>
            </div>
          )}
        </SheetContent>
      </Sheet>

      <RejectReasonDialog
        open={rejectOpen}
        initialReason={draftRejectReason}
        onOpenChange={setRejectOpen}
        onConfirm={handleReject}
        confirmDisabled={rejectLinked.loading}
        subtitle={
          <LinkedReferenceSelectionSection
            decision='reject'
            {...rejectLinked}
            disabled={submitting}
            onSelectionChange={rejectLinked.select}
            onRetry={() => void rejectLinked.load('reject')}
          />
        }
      />
      <LinkedReferenceApproveDialog
        open={approveOpen}
        selection={approveLinked}
        submitting={submitting}
        onCancel={cancelApprove}
        onConfirm={() => void confirmApprove()}
      />
    </>
  );
}

export interface ReviewerProfileCardProps {
  status: ReviewerContactStatus | null;
  loading: boolean;
  error: unknown;
  onRefresh: () => Promise<unknown>;
}

export function ReviewerProfileCard({
  status,
  loading,
  error,
  onRefresh,
}: ReviewerProfileCardProps) {
  const intl = useIntl();
  const lang = getLang(intl.locale);
  const [editorOpen, setEditorOpen] = useState(false);
  const [versionConfirmOpen, setVersionConfirmOpen] = useState(false);
  const [publishConfirmOpen, setPublishConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [shortName, setShortName] = useState<MultiLangEntry[]>([]);
  const [name, setName] = useState<MultiLangEntry[]>([]);
  const [email, setEmail] = useState('');
  const [validationError, setValidationError] = useState('');

  const creatingVersion = Boolean(status?.contact);
  const contactId = useMemo(() => status?.contact?.['@refObjectId'] ?? uuidv4(), [status?.contact]);
  const contactName = getLangText(
    status?.dataset?.json_ordered?.contactDataSet?.contactInformation?.dataSetInformation?.[
      'common:name'
    ],
    lang,
  );

  useEffect(() => {
    if (editorOpen) {
      setValidationError('');
      if (status?.dataset?.json_ordered?.contactDataSet) {
        const parsed = genContactFromData(status.dataset.json_ordered.contactDataSet) as any;
        const info = parsed.contactInformation.dataSetInformation;
        setShortName(getLangList(info['common:shortName']) as MultiLangEntry[]);
        setName(getLangList(info['common:name']) as MultiLangEntry[]);
        setEmail(String(info.email ?? ''));
      } else {
        setShortName([]);
        setName([]);
        setEmail('');
      }
    }
  }, [editorOpen, status]);

  const activate = async (bind: boolean) => {
    setSaving(true);
    try {
      const ownerRef = {
        '@refObjectId': contactId,
        '@type': 'contact data set',
        '@uri': `../contacts/${contactId}.xml`,
        '@version': initVersion,
        'common:shortDescription': [],
      };
      const formData = {
        contactInformation: {
          dataSetInformation: {
            'common:shortName': shortName,
            'common:name': name,
            email: email.trim(),
          },
        },
        administrativeInformation: {
          dataEntryBy: { 'common:timeStamp': formatDateTime(new Date()) },
          publicationAndOwnership: {
            'common:dataSetVersion': initVersion,
            'common:referenceToOwnershipOfDataSet': ownerRef,
          },
        },
      };
      const result = await activateReviewerContact({
        mode: creatingVersion ? 'createVersion' : 'create',
        id: contactId,
        sourceVersion: status?.contact?.['@version'],
        formData,
        bind,
        expectedContact: status?.contact ?? null,
      });
      if (result.error || result.data?.ok === false) {
        toast.error(
          result.error?.message ??
            intl.formatMessage({ id: 'pages.action.error', defaultMessage: 'Action failed' }),
        );
        return;
      }
      toast.success(
        intl.formatMessage({
          id: bind
            ? 'pages.review.reviewerProfile.publishBindSuccess'
            : 'pages.review.reviewerProfile.publishOnlySuccess',
          defaultMessage: bind
            ? 'Reviewer profile published and bound.'
            : 'New version published. The previous version remains bound.',
        }),
      );
      setPublishConfirmOpen(false);
      setEditorOpen(false);
      await onRefresh();
    } catch {
      toast.error(
        intl.formatMessage({ id: 'pages.action.error', defaultMessage: 'Action failed' }),
      );
    } finally {
      setSaving(false);
    }
  };

  const { showSkeleton, reveal } = useLoadingSurface(loading);
  if (loading)
    return (
      <Card aria-busy='true' className='min-h-60'>
        {showSkeleton && (
          <>
            <CardHeader className='flex-row items-center justify-between gap-2'>
              <Skeleton className='h-5 w-36' />
              <Skeleton className='h-8 w-28' />
            </CardHeader>
            <CardContent className='grid gap-4 sm:grid-cols-2'>
              {['w-1/2', 'w-4/5', 'w-1/3', 'w-2/3'].map((width) => (
                <div key={width} className='space-y-1.5'>
                  <Skeleton className='h-4 w-24' />
                  <Skeleton className={cn('h-5', width)} />
                </div>
              ))}
            </CardContent>
          </>
        )}
      </Card>
    );
  if (error) {
    return (
      <Alert variant='destructive'>
        <AlertTitle className='flex items-center justify-between gap-2'>
          <span>
            {intl.formatMessage({
              id: 'pages.review.reviewerProfile.loadError',
              defaultMessage: 'Failed to load the reviewer profile. Please retry.',
            })}
          </span>
          <Button size='sm' variant='outline' onClick={() => void onRefresh()}>
            {intl.formatMessage({
              id: 'pages.review.reviewerProfile.retry',
              defaultMessage: 'Retry',
            })}
          </Button>
        </AlertTitle>
      </Alert>
    );
  }

  return (
    <>
      <Card className={cn(reveal && 'surface-reveal')}>
        <CardHeader className='flex flex-row items-center justify-between gap-2'>
          <CardTitle>
            {intl.formatMessage({
              id: 'pages.review.reviewerProfile.title',
              defaultMessage: 'Reviewer profile',
            })}
          </CardTitle>
          <Button
            size='sm'
            onClick={() => (creatingVersion ? setVersionConfirmOpen(true) : setEditorOpen(true))}
          >
            {creatingVersion ? <Pencil className='size-3.5' /> : <Plus className='size-3.5' />}
            {intl.formatMessage({
              id: creatingVersion
                ? 'pages.review.reviewerProfile.update'
                : 'pages.review.reviewerProfile.create',
              defaultMessage: creatingVersion ? 'Update profile' : 'Create profile',
            })}
          </Button>
        </CardHeader>
        <CardContent className='flex flex-col gap-4'>
          {status?.status !== 'ready' && (
            <Alert>
              <AlertTitle>
                {intl.formatMessage({
                  id: 'pages.review.reviewerProfile.required',
                  defaultMessage:
                    'Complete and publish your reviewer profile before handling review tasks.',
                })}
              </AlertTitle>
            </Alert>
          )}
          {status?.contact && (
            <dl className='grid gap-4 [&_dd]:mt-1.5 text-sm sm:grid-cols-2'>
              <div>
                <dt>
                  {intl.formatMessage({
                    id: 'pages.review.reviewerProfile.contactName',
                    defaultMessage: 'Contact name',
                  })}
                </dt>
                <dd>{contactName}</dd>
              </div>
              <div>
                <dt>
                  {intl.formatMessage({
                    id: 'pages.review.reviewerProfile.contactId',
                    defaultMessage: 'Contact ID',
                  })}
                </dt>
                <dd className='text-sm tabular-nums'>{status.contact['@refObjectId']}</dd>
              </div>
              <div>
                <dt>
                  {intl.formatMessage({
                    id: 'pages.review.reviewerProfile.version',
                    defaultMessage: 'Current version',
                  })}
                </dt>
                <dd>{status.contact['@version']}</dd>
              </div>
              <div>
                <dt>
                  {intl.formatMessage({
                    id: 'pages.review.reviewerProfile.state',
                    defaultMessage: 'Status',
                  })}
                </dt>
                <dd>
                  <Badge variant={status.ready ? 'default' : 'destructive'}>
                    {status.ready
                      ? intl.formatMessage({
                          id: 'pages.review.reviewerProfile.ready',
                          defaultMessage: 'Ready',
                        })
                      : intl.formatMessage({
                          id: 'pages.review.reviewerProfile.invalid',
                          defaultMessage: 'Update required',
                        })}
                  </Badge>
                </dd>
              </div>
            </dl>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={versionConfirmOpen}
        onOpenChange={setVersionConfirmOpen}
        title={intl.formatMessage({
          id: 'pages.review.reviewerProfile.versionRequired.title',
          defaultMessage: 'Create a new version to update',
        })}
        description={intl.formatMessage({
          id: 'pages.review.reviewerProfile.versionRequired.content',
          defaultMessage:
            'The current reviewer profile is open data and cannot be edited directly. A new version will be created.',
        })}
        onConfirm={() => {
          setVersionConfirmOpen(false);
          setEditorOpen(true);
        }}
      />

      <Sheet open={editorOpen} onOpenChange={setEditorOpen}>
        <SheetContent
          side='right'
          showCloseButton={false}
          className='flex w-full max-w-full flex-col gap-0 p-0 sm:max-w-xl'
        >
          <ReviewSheetHeader
            title={intl.formatMessage({
              id: creatingVersion
                ? 'pages.review.reviewerProfile.update'
                : 'pages.review.reviewerProfile.create',
              defaultMessage: creatingVersion ? 'Update profile' : 'Create profile',
            })}
          />
          <div className='min-h-0 flex-1 overflow-y-auto px-6 py-4'>
            <div className='flex flex-col gap-4'>
              <MultiLangField
                label={intl.formatMessage({
                  id: 'pages.contact.shortName',
                  defaultMessage: 'Short name for contact',
                })}
                value={shortName}
                onChange={setShortName}
              />
              <MultiLangField
                label={intl.formatMessage({
                  id: 'pages.contact.name',
                  defaultMessage: 'Name of contact',
                })}
                value={name}
                onChange={setName}
              />
              <div className='flex flex-col gap-1.5'>
                <Label htmlFor='reviewer-profile-email'>
                  {intl.formatMessage({ id: 'pages.contact.email', defaultMessage: 'E-mail' })}
                </Label>
                <Input
                  id='reviewer-profile-email'
                  type='email'
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              {validationError && <p className='text-destructive text-xs'>{validationError}</p>}
            </div>
          </div>
          <div className='border-border bg-background flex shrink-0 flex-wrap items-center justify-end gap-2 border-t px-6 py-3'>
            <Button variant='outline' onClick={() => setEditorOpen(false)}>
              {intl.formatMessage({ id: 'pages.button.cancel', defaultMessage: 'Cancel' })}
            </Button>
            <Button
              disabled={saving}
              onClick={() => {
                if (shortName.length === 0 || name.length === 0) {
                  setValidationError(
                    intl.formatMessage({
                      id: 'pages.review.reviewerProfile.required',
                      defaultMessage:
                        'Complete and publish your reviewer profile before handling review tasks.',
                    }),
                  );
                  return;
                }
                setValidationError('');
                setPublishConfirmOpen(true);
              }}
            >
              {intl.formatMessage({
                id: 'pages.review.reviewerProfile.validateAndPublish',
                defaultMessage: 'Validate and publish',
              })}
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      <Dialog open={publishConfirmOpen} onOpenChange={setPublishConfirmOpen}>
        <DialogContent className='max-w-md'>
          <DialogHeader>
            <DialogTitle>
              {intl.formatMessage({
                id: creatingVersion
                  ? 'pages.review.reviewerProfile.bindVersion.title'
                  : 'pages.review.reviewerProfile.openData.title',
                defaultMessage: creatingVersion
                  ? 'Bind the new version?'
                  : 'Publish reviewer profile',
              })}
            </DialogTitle>
            <DialogDescription>
              {intl.formatMessage({
                id: creatingVersion
                  ? 'pages.review.reviewerProfile.bindVersion.content'
                  : 'pages.review.reviewerProfile.openData.content',
                defaultMessage: creatingVersion
                  ? 'After publishing, do you want to use the new version as your current reviewer profile?'
                  : 'After validation, this profile will be published as open data and bound to your reviewer account.',
              })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            {creatingVersion ? (
              <Button variant='outline' disabled={saving} onClick={() => void activate(false)}>
                {intl.formatMessage({
                  id: 'pages.review.reviewerProfile.publishOnly',
                  defaultMessage: 'Publish only',
                })}
              </Button>
            ) : (
              <Button
                variant='outline'
                disabled={saving}
                onClick={() => setPublishConfirmOpen(false)}
              >
                {intl.formatMessage({ id: 'pages.button.cancel', defaultMessage: 'Cancel' })}
              </Button>
            )}
            <Button disabled={saving} onClick={() => void activate(true)}>
              {intl.formatMessage({
                id: creatingVersion
                  ? 'pages.review.reviewerProfile.publishAndBind'
                  : 'pages.button.confirm',
                defaultMessage: creatingVersion ? 'Publish and bind' : 'Confirm',
              })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
