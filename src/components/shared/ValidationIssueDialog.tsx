import { AlertTriangle, ExternalLink } from 'lucide-react';
import { useEffect, useState } from 'react';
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
import { formatDatasetTabLabel } from '@/pages/Utils/validation/tabMessages';
import {
  registerValidationIssueModalHandler,
  type ValidationIssueModalOptions,
} from '@/services/general/validationIssueBus';

export function ValidationIssueDialogHost() {
  const [payload, setPayload] = useState<ValidationIssueModalOptions | null>(null);

  useEffect(() => {
    registerValidationIssueModalHandler((options) => {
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

  return (
    <Dialog open onOpenChange={(open) => !open && handleClose()}>
      <DialogContent className='max-h-[85vh] overflow-hidden sm:max-w-2xl'>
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
            const tabName = issue.tabName ?? issue.tabNames?.[0];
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
                    <Badge variant='outline'>{issue.ref['@type']}</Badge>
                    <span className='font-mono text-xs'>{issue.ref['@refObjectId']}</span>
                    {issue.ref['@version'] && (
                      <Badge variant='outline' className='font-mono text-[0.6875rem]'>
                        {issue.ref['@version']}
                      </Badge>
                    )}
                    {sectionLabel && <Badge variant='warning'>{sectionLabel}</Badge>}
                  </div>
                  <div className='flex items-center gap-1.5'>
                    {payload.onNavigate && tabName && (
                      <Button
                        variant='outline'
                        size='xs'
                        onClick={() => {
                          payload.onNavigate?.({
                            tabName,
                            fieldPath: issue.sdkDetails?.[0]?.fieldPath,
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
                    {issue.link && (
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

                {issue.sdkDetails?.length ? (
                  <ul className='flex flex-col gap-1.5 pl-1'>
                    {issue.sdkDetails.map((detail) => (
                      <li
                        key={detail.key}
                        className='border-border/60 flex flex-wrap items-baseline justify-between gap-2 border-l-2 pl-2.5 text-xs'
                      >
                        <div>
                          <span className='font-medium'>{detail.fieldLabel}</span>
                          {detail.reasonMessage && (
                            <span className='text-muted-foreground ml-1.5'>
                              {detail.reasonMessage}
                            </span>
                          )}
                        </div>
                        {payload.onNavigate && (
                          <button
                            type='button'
                            className='text-link hover:underline'
                            onClick={() => {
                              payload.onNavigate?.({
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
                ) : (
                  <p className='text-muted-foreground font-mono text-xs'>{issue.code}</p>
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
