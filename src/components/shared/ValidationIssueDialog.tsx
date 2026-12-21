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
import { validationReport } from './validationReport';
import { formatDatasetTabLabel } from '@/pages/Utils/validation/tabMessages';
import {
  registerValidationIssueModalHandler,
  type ValidationIssueModalOptions,
} from '@/services/general/validationIssueBus';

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
  const [technical, setTechnical] = useState(false);
  const [instance, setInstance] = useState(0);
  const [payload, setPayload] = useState<ValidationIssueModalOptions | null>(null);

  useEffect(() => {
    registerValidationIssueModalHandler((options) => {
      setTechnical(false);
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

  const report = validationReport(payload);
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
      <DialogContent
        key={instance}
        className='max-h-[90dvh] grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden sm:max-w-2xl'
      >
        <DialogHeader>
          <DialogTitle className='flex items-center gap-2'>
            <AlertTriangle className='text-warning size-5 shrink-0' />
            <span>{title}</span>
            <Badge variant='warning'>{report.count}</Badge>
          </DialogTitle>
          <DialogDescription>
            <FormattedMessage
              id='pages.validationIssues.instructions'
              defaultMessage='After making changes, run validation again to update these results.'
            />
          </DialogDescription>
        </DialogHeader>

        <div className='flex min-h-0 max-h-[60vh] flex-col gap-3 overflow-y-auto pr-2'>
          {report.groups.map(({ issue, sections, editable, local, description }, idx) => {
            const notification = byRow.get(idx);
            const navigate = editable ? payload.onNavigate : undefined;
            const tabName = issue.tabName ?? issue.tabNames?.[0];
            const datasetType = DATASET_TYPES[issue.ref['@type']];
            const linkUnavailable =
              issue.code === 'nonExistentRef' || issue.code === 'referenceUnavailable';
            const sectionLabel =
              !sections.size && tabName
                ? formatDatasetTabLabel(payload.intl, issue.ref['@type'], tabName)
                : undefined;
            return (
              <div
                key={`${issue.ref['@refObjectId']}-${issue.code}-${idx}`}
                className='border-border flex min-w-0 flex-col gap-2 border-b pb-3 text-sm last:border-0'
              >
                {(!local || !editable || !sections.size || technical) && (
                  <div className='flex flex-wrap items-center justify-between gap-2'>
                    <div className='flex flex-wrap items-center gap-1.5'>
                      <Badge variant='outline'>
                        {datasetType ? payload.intl.formatMessage(datasetType) : issue.ref['@type']}
                      </Badge>
                      <span className='text-muted-foreground font-mono text-xs break-all'>
                        {issue.ref['@refObjectId']}
                      </span>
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
                      {navigate && !sections.size && tabName && (
                        <Button
                          variant='outline'
                          size='xs'
                          onClick={() => {
                            navigate({
                              tabName,
                              fieldPath: undefined,
                            });
                            handleClose();
                          }}
                        >
                          <FormattedMessage
                            id='pages.validationIssues.locate'
                            defaultMessage='Locate'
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
                )}
                {(!sections.size || issue.code !== 'sdkInvalid') && <p>{description}</p>}
                {((issue.ownerName && issue.ownerName !== '-') || !sections.size) && (
                  <p className='text-muted-foreground text-xs'>
                    <FormattedMessage
                      id='pages.validationIssues.table.user'
                      defaultMessage='Data owner'
                    />
                    {' · '}
                    {issue.ownerName || '—'}
                  </p>
                )}
                {Array.from(sections, ([section, items]) => (
                  <section key={section ?? ''}>
                    <h3 className='bg-muted flex items-center gap-2 rounded-md px-3 py-2 font-semibold'>
                      {section
                        ? formatDatasetTabLabel(payload.intl, issue.ref['@type'], section)
                        : title}
                      <span className='text-destructive text-xs tabular-nums'>{items.length}</span>
                    </h3>
                    <ul className='divide-border/60 divide-y'>
                      {items.map(({ detail, language, label, rowLabel, message }) => (
                        <li
                          key={detail.key}
                          className='flex items-start justify-between gap-3 px-3 py-2.5'
                        >
                          <div className='min-w-0 break-words'>
                            <div className='flex flex-wrap items-baseline gap-2 font-medium'>
                              {rowLabel && <span>{rowLabel}</span>}
                              <span>{label}</span>
                              {language && (
                                <span className='text-muted-foreground font-mono text-xs'>
                                  {language.toUpperCase()}
                                </span>
                              )}
                            </div>
                            <p className='text-destructive mt-0.5'>{message}</p>
                            <code
                              hidden={!technical}
                              className='text-muted-foreground mt-1 text-xs break-all'
                            >
                              {detail.fieldPath}
                            </code>
                          </div>
                          {navigate &&
                            (section || detail.fieldPath.startsWith('processInstance[#')) && (
                              <Button
                                variant='ghost'
                                size='sm'
                                className='text-link shrink-0'
                                onClick={() => {
                                  navigate({ tabName: section, fieldPath: detail.fieldPath });
                                  handleClose();
                                }}
                              >
                                <FormattedMessage
                                  id='pages.validationIssues.locate'
                                  defaultMessage='Locate'
                                />
                              </Button>
                            )}
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            );
          })}
        </div>

        <DialogFooter>
          {report.groups.some((group) => group.sections.size > 0) && (
            <Button
              variant={technical ? 'secondary' : 'ghost'}
              className='mr-auto text-muted-foreground'
              aria-pressed={technical}
              onClick={() => setTechnical(!technical)}
            >
              <FormattedMessage
                id='pages.validationIssues.path'
                defaultMessage='Technical details'
              />
            </Button>
          )}
          <Button onClick={handleClose}>
            <FormattedMessage id='pages.validationIssues.confirm' defaultMessage='Got it' />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
