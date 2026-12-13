import { AlertTriangle, ExternalLink } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { getAdmittedSessionIdentity } from '@/services/auth/taskCenters';
import { upsertValidationIssueNotification } from '@/services/notifications/api';
import { FormattedMessage } from 'react-intl';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { ValidationIssue } from '@/pages/Utils/review';
import { getSdkSuggestedFixMessage } from '@/pages/Utils/validation/messages';
import { formatDatasetTabLabel } from '@/pages/Utils/validation/tabMessages';
import {
  registerValidationIssueModalHandler,
  type ValidationIssueModalOptions,
} from '@/services/general/validationIssueBus';

const ISSUE_DESCRIPTIONS = {
  sdkInvalid: {
    id: 'pages.validationIssues.issue.sdkInvalid',
    defaultMessage: 'Current dataset validation failed',
  },
  storedRuleVerificationFailed: {
    id: 'pages.validationIssues.issue.storedRuleVerificationFailed',
    defaultMessage:
      'The referenced dataset has a saved failed-validation status. Validate and save that dataset again.',
  },
  referenceUnavailable: {
    id: 'pages.validationIssues.issue.referenceUnavailable',
    defaultMessage: 'The referenced version does not exist or is not readable by the current user.',
  },
  checkIncomplete: {
    id: 'pages.validationIssues.issue.checkIncomplete',
    defaultMessage:
      'Validation could not finish because data could not be loaded. Retry the check.',
  },
  ruleVerificationFailed: {
    id: 'pages.validationIssues.issue.ruleVerificationFailed',
    defaultMessage: 'Dataset validation did not pass',
  },
  nonExistentRef: {
    id: 'pages.validationIssues.issue.nonExistentRef',
    defaultMessage: 'Dataset does not exist',
  },
  underReview: {
    id: 'pages.validationIssues.issue.underReview',
    defaultMessage: 'Dataset is under review',
  },
  versionUnderReview: {
    id: 'pages.validationIssues.issue.versionUnderReview',
    defaultMessage: 'Another version {underReviewVersion} of this dataset is already under review',
  },
  versionIsInTg: {
    id: 'pages.validationIssues.issue.versionIsInTg',
    defaultMessage: 'Current version is lower than the published version',
  },
} satisfies Record<ValidationIssue['code'], { id: string; defaultMessage: string }>;

const DATASET_TYPES: Record<string, { id: string; defaultMessage: string }> = {
  'contact data set': {
    id: 'pages.validationIssues.datasetType.contact',
    defaultMessage: 'Contact',
  },
  'source data set': { id: 'pages.validationIssues.datasetType.source', defaultMessage: 'Source' },
  'unit group data set': {
    id: 'pages.validationIssues.datasetType.unitgroup',
    defaultMessage: 'Unit group',
  },
  'flow property data set': {
    id: 'pages.validationIssues.datasetType.flowproperty',
    defaultMessage: 'Flow property',
  },
  'flow data set': { id: 'pages.validationIssues.datasetType.flow', defaultMessage: 'Flow' },
  'process data set': {
    id: 'pages.validationIssues.datasetType.process',
    defaultMessage: 'Process',
  },
  'lifeCycleModel data set': {
    id: 'pages.validationIssues.datasetType.lifecyclemodel',
    defaultMessage: 'Life cycle model',
  },
};

function NotifyOwnerButton({
  issues,
  intl,
}: {
  issues: ValidationIssue[];
  intl: ValidationIssueModalOptions['intl'];
}) {
  const [issue] = issues;
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [session] = useState(getAdmittedSessionIdentity);
  const live = useRef(false);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  const current = () =>
    live.current && getAdmittedSessionIdentity().generation === session.generation;
  const notify = async () => {
    if (!current()) return;
    const recipientUserId = issue.ownerUserId?.trim();
    if (!recipientUserId || !session.ownerId || recipientUserId === session.ownerId) {
      toast.error(
        intl.formatMessage({
          id: 'pages.validationIssues.notifyDataOwner.ownerMissing',
          defaultMessage: 'Unable to identify the data owner.',
        }),
      );
      return;
    }
    setStatus('sending');
    try {
      const result = await upsertValidationIssueNotification({
        expectedSenderUserId: session.ownerId,
        recipientUserId,
        ref: issue.ref,
        link: issue.link,
        issues: issues.map(({ code, tabName, tabNames, underReviewVersion }) => ({
          code,
          tabName,
          tabNames,
          underReviewVersion,
        })),
      });
      if (!result.success) throw result.error;
      if (current()) {
        setStatus('sent');
        toast.success(
          intl.formatMessage({
            id: 'pages.validationIssues.notifyDataOwner.success',
            defaultMessage: 'Notification sent to the data owner.',
          }),
        );
      }
    } catch {
      if (current()) {
        setStatus('idle');
        toast.error(
          intl.formatMessage({
            id: 'pages.validationIssues.notifyDataOwner.error',
            defaultMessage: 'Failed to notify the data owner.',
          }),
        );
      }
    }
  };
  return (
    <Button
      variant='outline'
      size='xs'
      disabled={status !== 'idle'}
      aria-busy={status === 'sending'}
      onClick={notify}
    >
      {status === 'sent' ? (
        <FormattedMessage id='pages.validationIssues.dataOwnerNotified' defaultMessage='Notified' />
      ) : (
        <FormattedMessage
          id='pages.validationIssues.notifyDataOwner'
          defaultMessage='Notify data owner'
        />
      )}
    </Button>
  );
}

export function ValidationIssueDialogHost() {
  const [instance, setInstance] = useState(0);
  const [payload, setPayload] = useState<ValidationIssueModalOptions | null>(null);

  useEffect(() => {
    registerValidationIssueModalHandler((options) => {
      setInstance((n) => n + 1);
      setPayload(options);
    });
    return () => {
      registerValidationIssueModalHandler(null);
    };
  }, []);

  if (!payload) {
    return null;
  }

  const title = payload.title
    ? payload.intl.formatMessage(payload.title)
    : payload.intl.formatMessage({
        id: 'pages.validationIssues.modal.title',
        defaultMessage: 'Validation issues',
      });

  const handleClose = () => setPayload(null);
  // Keep individual explanations but send one notification per owner and exact revision.
  const recipients = new Map<string, ValidationIssue[]>();
  const byRow = new Map<number, ValidationIssue[]>();
  payload.issues.forEach((issue, index) => {
    if (issue.isOwnedByCurrentUser !== false) return;
    const ref = issue.ref;
    const key = JSON.stringify([
      issue.ownerUserId,
      ref['@type'],
      ref['@refObjectId'],
      ref['@version'],
    ]);
    const group = recipients.get(key);
    if (group) group.push(issue);
    else {
      const entries = [issue];
      recipients.set(key, entries);
      byRow.set(index, entries);
    }
  });

  return (
    <Dialog open onOpenChange={(open) => !open && handleClose()}>
      <DialogContent key={instance} className='max-h-[85vh] overflow-hidden sm:max-w-2xl'>
        <DialogHeader>
          <DialogTitle className='flex items-center gap-2'>
            <AlertTriangle className='text-warning size-5 shrink-0' />
            <span>{title}</span>
            <Badge variant='warning'>{payload.issues.length}</Badge>
          </DialogTitle>
          <DialogDescription>
            <FormattedMessage
              id='pages.button.check.error'
              defaultMessage='Data check failed, please check the data!'
            />
          </DialogDescription>
        </DialogHeader>

        <div className='flex max-h-[55vh] flex-col gap-3 overflow-y-auto pr-1'>
          {payload.issues.map((issue, idx) => {
            const notification = byRow.get(idx);
            const navigate = issue.isOwnedByCurrentUser === false ? undefined : payload.onNavigate;
            const details = (issue.sdkDetails ?? []).filter(
              (detail, index, all) => all.findIndex((item) => item.key === detail.key) === index,
            );
            const tabName =
              issue.tabName ??
              issue.tabNames?.[0] ??
              details.find((detail) => detail.tabName)?.tabName;
            const firstDetail = details.find(
              (detail) => !detail.tabName || detail.tabName === tabName,
            );
            const datasetType = DATASET_TYPES[issue.ref['@type']];
            const linkUnavailable =
              issue.code === 'nonExistentRef' || issue.code === 'referenceUnavailable';
            const sectionLabel = tabName
              ? formatDatasetTabLabel(payload.intl, issue.ref['@type'], tabName)
              : undefined;
            return (
              <div
                key={`${issue.ref['@refObjectId']}-${issue.code}-${idx}`}
                className='border-border bg-card flex flex-col gap-2 rounded-lg border p-3 text-sm'
              >
                <div className='flex flex-wrap items-center justify-between gap-2'>
                  <div className='flex flex-wrap items-center gap-1.5'>
                    <Badge variant='outline'>
                      {datasetType ? payload.intl.formatMessage(datasetType) : issue.ref['@type']}
                    </Badge>
                    <span className='font-mono text-xs'>{issue.ref['@refObjectId']}</span>
                    {issue.ref['@version'] && (
                      <Badge variant='outline' className='font-mono text-[0.6875rem]'>
                        {issue.ref['@version']}
                      </Badge>
                    )}
                    {sectionLabel && <Badge variant='warning'>{sectionLabel}</Badge>}
                  </div>
                  <div className='flex items-center gap-1.5'>
                    {notification && (
                      <NotifyOwnerButton issues={notification} intl={payload.intl} />
                    )}
                    {navigate && tabName && (
                      <Button
                        variant='outline'
                        size='xs'
                        onClick={() => {
                          navigate({
                            tabName,
                            fieldPath: firstDetail?.fieldPath,
                          });
                          handleClose();
                        }}
                      >
                        <FormattedMessage
                          id='pages.validationIssues.fixIssue'
                          defaultMessage='Fix issue'
                        />
                      </Button>
                    )}
                    {issue.link && !linkUnavailable && (
                      <Button variant='ghost' size='xs' asChild>
                        <a href={issue.link} target='_blank' rel='noreferrer'>
                          <ExternalLink className='size-3.5' />
                          <FormattedMessage
                            id='pages.validationIssues.table.link'
                            defaultMessage='Link'
                          />
                        </a>
                      </Button>
                    )}
                  </div>
                </div>

                <p>
                  {payload.intl.formatMessage(ISSUE_DESCRIPTIONS[issue.code], {
                    underReviewVersion: issue.underReviewVersion ?? '—',
                  })}
                </p>
                <p className='text-muted-foreground text-xs'>
                  <FormattedMessage
                    id='pages.validationIssues.table.user'
                    defaultMessage='Data owner'
                  />
                  {' · '}
                  {issue.ownerName || '—'}
                </p>
                {details.length > 0 && (
                  <ul className='flex flex-col gap-1.5 pl-1'>
                    {details.map((detail) => (
                      <li
                        key={detail.key}
                        className='border-border/60 flex flex-wrap items-baseline justify-between gap-2 border-l-2 pl-2.5 text-xs'
                      >
                        <div>
                          {(detail.processInstanceLabel || detail.processInstanceInternalId) && (
                            <span className='mr-1.5 font-medium'>
                              {detail.processInstanceLabel || detail.processInstanceInternalId}
                            </span>
                          )}
                          <span className='font-medium'>
                            {detail.fieldLabel || detail.fieldPath}
                          </span>
                          <span className='text-muted-foreground ml-1.5'>
                            {detail.validationCode
                              ? getSdkSuggestedFixMessage(payload.intl, detail)
                              : detail.suggestedFix || detail.reasonMessage}
                          </span>
                          <code className='text-muted-foreground mt-1 block break-all'>
                            {detail.fieldPath}
                          </code>
                        </div>
                        {navigate &&
                          (detail.tabName ||
                            tabName ||
                            detail.fieldPath.startsWith('processInstance[#')) && (
                            <button
                              type='button'
                              className='text-link hover:underline'
                              onClick={() => {
                                navigate({
                                  tabName: detail.tabName ?? tabName,
                                  fieldPath: detail.fieldPath,
                                });
                                handleClose();
                              }}
                            >
                              <FormattedMessage
                                id='pages.validationIssues.fixIssue'
                                defaultMessage='Fix issue'
                              />
                            </button>
                          )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>

        <DialogFooter>
          <Button onClick={handleClose}>
            <FormattedMessage id='pages.validationIssues.confirm' defaultMessage='Got it' />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
