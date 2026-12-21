import { DatasetOptionItems } from '../shared/DatasetOptionItems';
import { DatasetText, useDatasetOptionIntl } from '../shared/DatasetReading';
import { Download, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useIntl } from 'react-intl';
import { toast } from 'sonner';

import { MultiLangField } from '@/components/shared/MultiLangField';
import {
  ReferencePickerField,
  type TidasReferenceValue,
} from '@/components/shared/ReferencePickerField';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { reviewReportReferenceKey } from '@/pages/Processes/Components/Review/reportReferences';
import type { ReferenceItem } from '@/services/general/data';
import { getLangList, jsonToList } from '@/services/general/util';
import type {
  ProcessComplianceItem,
  ProcessReviewDataQualityIndicatorItem,
  ProcessReviewItem,
  ProcessReviewScopeItem,
} from '@/services/processes/data';
import {
  createReviewReportDownloads,
  triggerReviewReportDownloads,
} from '@/services/reviews/reportDownload';
import { ContactPickerDialog } from '../contacts/ContactPickerDialog';
import { ReferenceViewValue } from '../shared/AdminAndComplianceSections';
import { FormSectionCard, ViewFieldRow } from '../shared/DatasetFormShell';
import {
  formatLocalizedOption,
  refreshReferenceToLatest,
  type LocalizedOption,
} from '../shared/datasetOptions';
import { SourcePickerDialog } from '../sources/SourcePickerDialog';
import {
  DQI_NAME_OPTIONS,
  DQI_VALUE_OPTIONS,
  PROCESS_COMPLIANCE_LEVEL_OPTIONS,
  REVIEW_METHOD_NAME_OPTIONS,
  REVIEW_SCOPE_NAME_OPTIONS,
  REVIEW_TYPE_OPTIONS,
} from './processOptions';

function asSingleRef(value: unknown): TidasReferenceValue | undefined {
  const first = Array.isArray(value) ? value[0] : value;
  if (!first || typeof first !== 'object') return undefined;
  return first as TidasReferenceValue;
}

function OptionSelectField({
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  label: string;
  value: string;
  options: readonly LocalizedOption[];
  onChange: (next: string) => void;
  disabled?: boolean;
}) {
  return (
    <div className='space-y-1.5'>
      <Label>{label}</Label>
      <Select
        value={value || '__empty__'}
        onValueChange={(next) => onChange(next === '__empty__' ? '' : next)}
        disabled={disabled}
      >
        <SelectTrigger className='h-9'>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value='__empty__'>-</SelectItem>
          <DatasetOptionItems options={options} value={value} />
        </SelectContent>
      </Select>
    </div>
  );
}

export interface ValidationReviewFormSectionProps {
  reviews: ProcessReviewItem[];
  onChange: (next: ProcessReviewItem[]) => void;
  disabled?: boolean;
}

export function ValidationReviewFormSection({
  reviews,
  onChange,
  disabled = false,
}: ValidationReviewFormSectionProps) {
  const intl = useIntl();
  const items = jsonToList(reviews) as ProcessReviewItem[];

  const updateItem = (index: number, patch: Partial<ProcessReviewItem>) => {
    onChange(items.map((item, idx) => (idx === index ? { ...item, ...patch } : item)));
  };

  return (
    <div className='space-y-4'>
      <div className='flex items-center justify-between'>
        <h3 className='text-foreground text-base font-semibold'>
          {intl.formatMessage({
            id: 'pages.process.modellingAndValidation.validation.review',
            defaultMessage: 'Review',
          })}
        </h3>
        {!disabled && (
          <Button
            type='button'
            variant='outline'
            size='sm'
            onClick={() =>
              onChange([
                ...items,
                {
                  '@type': 'Dependent internal review',
                  'common:scope': [],
                  'common:dataQualityIndicators': { 'common:dataQualityIndicator': [] },
                  'common:reviewDetails': [],
                  'common:otherReviewDetails': [],
                },
              ])
            }
          >
            <Plus className='mr-1 h-3.5 w-3.5' />
            {intl.formatMessage({ id: 'pages.button.add', defaultMessage: 'Add' })}
          </Button>
        )}
      </div>

      {items.length === 0 ? (
        <p className='text-muted-foreground rounded-md border border-dashed p-4 text-center text-xs'>
          {intl.formatMessage({
            id: 'pages.table.empty',
            defaultMessage: 'No records found',
          })}
        </p>
      ) : (
        items.map((review, index) => {
          const scopes = jsonToList(review['common:scope']) as ProcessReviewScopeItem[];
          const dqis = jsonToList(
            review['common:dataQualityIndicators']?.['common:dataQualityIndicator'],
          ) as ProcessReviewDataQualityIndicatorItem[];
          const reviewerRef = asSingleRef(review['common:referenceToNameOfReviewerAndInstitution']);
          const reportRef = asSingleRef(review['common:referenceToCompleteReviewReport']);

          return (
            <FormSectionCard
              key={`review-${index}`}
              title={`${intl.formatMessage({
                id: 'pages.process.validation.review',
                defaultMessage: 'Review',
              })} #${index + 1}`}
              actions={
                !disabled ? (
                  <Button
                    type='button'
                    variant='ghost'
                    size='sm'
                    className='text-destructive hover:text-destructive'
                    aria-label={`${intl.formatMessage({
                      id: 'pages.button.delete',
                      defaultMessage: 'Delete',
                    })} ${intl.formatMessage({
                      id: 'pages.process.validation.review',
                      defaultMessage: 'Review',
                    })} ${index + 1}`}
                    onClick={() => onChange(items.filter((_, idx) => idx !== index))}
                  >
                    <Trash2 className='h-3.5 w-3.5' />
                  </Button>
                ) : undefined
              }
            >
              <OptionSelectField
                label={intl.formatMessage({
                  id: 'pages.process.validation.modellingAndValidation.review.type',
                  defaultMessage: 'Type of review',
                })}
                value={review['@type'] ?? ''}
                options={REVIEW_TYPE_OPTIONS}
                onChange={(next) => updateItem(index, { '@type': next })}
                disabled={disabled}
              />

              <div className='space-y-2 rounded border p-3'>
                <div className='flex items-center justify-between'>
                  <span className='field-label'>
                    {intl.formatMessage({
                      id: 'pages.process.modellingAndValidation.validation.review.scope',
                      defaultMessage: 'Scope',
                    })}
                  </span>
                  {!disabled && (
                    <Button
                      type='button'
                      variant='outline'
                      size='xs'
                      onClick={() =>
                        updateItem(index, {
                          'common:scope': [
                            ...scopes,
                            { '@name': '', 'common:method': { '@name': '' } },
                          ],
                        })
                      }
                    >
                      <Plus className='mr-1 h-3 w-3' />
                      {intl.formatMessage({ id: 'pages.button.add', defaultMessage: 'Add' })}
                    </Button>
                  )}
                </div>
                {scopes.map((scope, sIdx) => {
                  const methodObj = Array.isArray(scope['common:method'])
                    ? scope['common:method'][0]
                    : scope['common:method'];
                  return (
                    <div
                      key={`scope-${sIdx}`}
                      className='grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_auto]'
                    >
                      <OptionSelectField
                        label={intl.formatMessage({
                          id: 'pages.process.modellingAndValidation.validation.review.scope.name',
                          defaultMessage: 'Scope name',
                        })}
                        value={scope['@name'] ?? ''}
                        options={REVIEW_SCOPE_NAME_OPTIONS}
                        onChange={(next) =>
                          updateItem(index, {
                            'common:scope': scopes.map((s, i) =>
                              i === sIdx ? { ...s, '@name': next } : s,
                            ),
                          })
                        }
                        disabled={disabled}
                      />
                      <OptionSelectField
                        label={intl.formatMessage({
                          id: 'pages.process.modellingAndValidation.validation.review.scope.method.name',
                          defaultMessage: 'Method name',
                        })}
                        value={methodObj?.['@name'] ?? ''}
                        options={REVIEW_METHOD_NAME_OPTIONS}
                        onChange={(next) =>
                          updateItem(index, {
                            'common:scope': scopes.map((s, i) =>
                              i === sIdx ? { ...s, 'common:method': { '@name': next } } : s,
                            ),
                          })
                        }
                        disabled={disabled}
                      />
                      {!disabled && (
                        <Button
                          type='button'
                          variant='ghost'
                          size='sm'
                          className='text-destructive hover:text-destructive mt-5'
                          aria-label={`${intl.formatMessage({
                            id: 'pages.button.delete',
                            defaultMessage: 'Delete',
                          })} ${intl.formatMessage({
                            id: 'pages.process.modellingAndValidation.validation.review.scope',
                            defaultMessage: 'Scope',
                          })} ${sIdx + 1}`}
                          onClick={() =>
                            updateItem(index, {
                              'common:scope': scopes.filter((_, i) => i !== sIdx),
                            })
                          }
                        >
                          <Trash2 className='h-3.5 w-3.5' />
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className='space-y-2 rounded border p-3'>
                <div className='flex items-center justify-between'>
                  <span className='field-label'>
                    {intl.formatMessage({
                      id: 'pages.process.modellingAndValidation.validation.review.dataQualityIndicators',
                      defaultMessage: 'Data quality indicators',
                    })}
                  </span>
                  {!disabled && (
                    <Button
                      type='button'
                      variant='outline'
                      size='xs'
                      onClick={() =>
                        updateItem(index, {
                          'common:dataQualityIndicators': {
                            'common:dataQualityIndicator': [...dqis, { '@name': '', '@value': '' }],
                          },
                        })
                      }
                    >
                      <Plus className='mr-1 h-3 w-3' />
                      {intl.formatMessage({ id: 'pages.button.add', defaultMessage: 'Add' })}
                    </Button>
                  )}
                </div>
                {dqis.map((dqi, dIdx) => (
                  <div
                    key={`dqi-${dIdx}`}
                    className='grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_auto]'
                  >
                    <OptionSelectField
                      label={intl.formatMessage({
                        id: 'pages.process.modellingAndValidation.validation.review.dataQualityIndicator.name',
                        defaultMessage: 'Name of data quality indicator',
                      })}
                      value={dqi['@name'] ?? ''}
                      options={DQI_NAME_OPTIONS}
                      onChange={(next) =>
                        updateItem(index, {
                          'common:dataQualityIndicators': {
                            'common:dataQualityIndicator': dqis.map((d, i) =>
                              i === dIdx ? { ...d, '@name': next } : d,
                            ),
                          },
                        })
                      }
                      disabled={disabled}
                    />
                    <OptionSelectField
                      label={intl.formatMessage({
                        id: 'pages.process.modellingAndValidation.validation.review.dataQualityIndicator.value',
                        defaultMessage: 'Value of data quality indicator',
                      })}
                      value={dqi['@value'] ?? ''}
                      options={DQI_VALUE_OPTIONS}
                      onChange={(next) =>
                        updateItem(index, {
                          'common:dataQualityIndicators': {
                            'common:dataQualityIndicator': dqis.map((d, i) =>
                              i === dIdx ? { ...d, '@value': next } : d,
                            ),
                          },
                        })
                      }
                      disabled={disabled}
                    />
                    {!disabled && (
                      <Button
                        type='button'
                        variant='ghost'
                        size='sm'
                        className='text-destructive hover:text-destructive mt-5'
                        aria-label={`${intl.formatMessage({
                          id: 'pages.button.delete',
                          defaultMessage: 'Delete',
                        })} ${intl.formatMessage({
                          id: 'pages.process.modellingAndValidation.validation.review.dataQualityIndicators',
                          defaultMessage: 'Data quality indicators',
                        })} ${dIdx + 1}`}
                        onClick={() =>
                          updateItem(index, {
                            'common:dataQualityIndicators': {
                              'common:dataQualityIndicator': dqis.filter((_, i) => i !== dIdx),
                            },
                          })
                        }
                      >
                        <Trash2 className='h-3.5 w-3.5' />
                      </Button>
                    )}
                  </div>
                ))}
              </div>

              <MultiLangField
                label={intl.formatMessage({
                  id: 'pages.process.validation.modellingAndValidation.review.reviewDetails',
                  defaultMessage: 'Review details',
                })}
                value={getLangList(review['common:reviewDetails'])}
                onChange={(next) => updateItem(index, { 'common:reviewDetails': next })}
                multiline
                disabled={disabled}
              />

              <ReferencePickerField
                label={intl.formatMessage({
                  id: 'pages.process.validation.modellingAndValidation.review.referenceToNameOfReviewerAndInstitution',
                  defaultMessage: 'Reviewer name and institution',
                })}
                value={reviewerRef}
                onChange={(next) =>
                  updateItem(index, {
                    'common:referenceToNameOfReviewerAndInstitution': (next ?? undefined) as
                      ReferenceItem | undefined,
                  })
                }
                onUpdateLatest={async () => {
                  const updated = await refreshReferenceToLatest('contacts', reviewerRef);
                  if (updated) {
                    updateItem(index, {
                      'common:referenceToNameOfReviewerAndInstitution': updated as ReferenceItem,
                    });
                  }
                }}
                renderPicker={({ open, onClose, onSelect }) => (
                  <ContactPickerDialog open={open} onClose={onClose} onSelect={onSelect} />
                )}
                disabled={disabled}
              />

              <MultiLangField
                label={intl.formatMessage({
                  id: 'pages.process.validation.modellingAndValidation.review.otherReviewDetails',
                  defaultMessage: 'Other review details',
                })}
                value={getLangList(review['common:otherReviewDetails'])}
                onChange={(next) => updateItem(index, { 'common:otherReviewDetails': next })}
                multiline
                disabled={disabled}
              />

              <ReferencePickerField
                label={intl.formatMessage({
                  id: 'pages.process.validation.modellingAndValidation.review.referenceToCompleteReviewReport',
                  defaultMessage: 'Complete review report',
                })}
                value={reportRef}
                onChange={(next) =>
                  updateItem(index, {
                    'common:referenceToCompleteReviewReport': (next ?? undefined) as
                      ReferenceItem | undefined,
                  })
                }
                onUpdateLatest={async () => {
                  const updated = await refreshReferenceToLatest('sources', reportRef);
                  if (updated) {
                    updateItem(index, {
                      'common:referenceToCompleteReviewReport': updated as ReferenceItem,
                    });
                  }
                }}
                renderPicker={({ open, onClose, onSelect }) => (
                  <SourcePickerDialog open={open} onClose={onClose} onSelect={onSelect} />
                )}
                disabled={disabled}
              />
            </FormSectionCard>
          );
        })
      )}
    </div>
  );
}

export function ReviewReportDownloadButton({
  processId,
  processVersion,
  sourceId,
  sourceVersion,
}: {
  processId: string;
  processVersion: string;
  sourceId: string;
  sourceVersion: string;
}) {
  const intl = useIntl();
  const [loading, setLoading] = useState(false);

  const handleDownload = async () => {
    setLoading(true);
    try {
      const result = await createReviewReportDownloads({
        processId,
        processVersion,
        sourceId,
        sourceVersion,
      });
      if (result.error || !result.data) {
        const noAttachments = result.error?.code === 'REVIEW_REPORT_NO_ATTACHMENTS';
        toast.error(
          noAttachments
            ? intl.formatMessage({
                id: 'pages.process.reviewReport.noAttachments',
                defaultMessage: 'The review report has no current attachments.',
              })
            : intl.formatMessage({
                id: 'pages.process.reviewReport.downloadFailed',
                defaultMessage: 'Failed to download the review report.',
              }),
        );
        return;
      }
      triggerReviewReportDownloads(result.data);
    } catch {
      toast.error(
        intl.formatMessage({
          id: 'pages.process.reviewReport.downloadFailed',
          defaultMessage: 'Failed to download the review report.',
        }),
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Button
      type='button'
      variant='outline'
      size='xs'
      disabled={loading}
      onClick={() => void handleDownload()}
    >
      <Download className='mr-1 h-3 w-3' />
      {intl.formatMessage({
        id: 'pages.process.reviewReport.download',
        defaultMessage: 'Download report',
      })}
    </Button>
  );
}

export interface ValidationReviewViewSectionProps {
  reviews: ProcessReviewItem | ProcessReviewItem[] | undefined;
  lang: string;
  processId?: string;
  processVersion?: string;
}

export function ValidationReviewViewSection({
  reviews,
  lang,
  processId,
  processVersion,
}: ValidationReviewViewSectionProps) {
  const optionIntl = useDatasetOptionIntl();
  const intl = useIntl();
  const items = jsonToList(reviews) as ProcessReviewItem[];

  if (items.length === 0) {
    return (
      <p className='text-muted-foreground text-sm'>
        {intl.formatMessage({
          id: 'pages.table.empty',
          defaultMessage: 'No records found',
        })}
      </p>
    );
  }

  return (
    <div className='space-y-4'>
      {items.map((review, index) => {
        const scopes = jsonToList(review['common:scope']) as ProcessReviewScopeItem[];
        const dqis = jsonToList(
          review['common:dataQualityIndicators']?.['common:dataQualityIndicator'],
        ) as ProcessReviewDataQualityIndicatorItem[];
        const reviewerRef = asSingleRef(review['common:referenceToNameOfReviewerAndInstitution']);
        const reportRef = asSingleRef(review['common:referenceToCompleteReviewReport']);
        const reportKey = reviewReportReferenceKey(
          reportRef?.['@refObjectId'],
          reportRef?.['@version'],
        );

        return (
          <FormSectionCard
            key={`view-review-${index}`}
            title={`${intl.formatMessage({
              id: 'pages.process.validation.review',
              defaultMessage: 'Review',
            })} #${index + 1}`}
          >
            <dl>
              <ViewFieldRow
                label={intl.formatMessage({
                  id: 'pages.process.validation.modellingAndValidation.review.type',
                  defaultMessage: 'Type of review',
                })}
                value={formatLocalizedOption(REVIEW_TYPE_OPTIONS, review['@type'], optionIntl)}
              />
              {scopes.length > 0 && (
                <ViewFieldRow
                  label={intl.formatMessage({
                    id: 'pages.process.modellingAndValidation.validation.review.scope',
                    defaultMessage: 'Scope',
                  })}
                  value={
                    <ul className='list-disc space-y-1 pl-4 text-sm'>
                      {scopes.map((scope, sIdx) => {
                        const methodObj = Array.isArray(scope['common:method'])
                          ? scope['common:method'][0]
                          : scope['common:method'];
                        return (
                          <li key={`vs-${sIdx}`}>
                            {formatLocalizedOption(
                              REVIEW_SCOPE_NAME_OPTIONS,
                              scope['@name'],
                              optionIntl,
                            )}{' '}
                            —{' '}
                            {formatLocalizedOption(
                              REVIEW_METHOD_NAME_OPTIONS,
                              methodObj?.['@name'],
                              optionIntl,
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  }
                />
              )}
              {dqis.length > 0 && (
                <ViewFieldRow
                  label={intl.formatMessage({
                    id: 'pages.process.modellingAndValidation.validation.review.dataQualityIndicators',
                    defaultMessage: 'Data quality indicators',
                  })}
                  value={
                    <ul className='list-disc space-y-1 pl-4 text-sm'>
                      {dqis.map((dqi, dIdx) => (
                        <li key={`vd-${dIdx}`}>
                          {formatLocalizedOption(DQI_NAME_OPTIONS, dqi['@name'], optionIntl)}:{' '}
                          {formatLocalizedOption(DQI_VALUE_OPTIONS, dqi['@value'], optionIntl)}
                        </li>
                      ))}
                    </ul>
                  }
                />
              )}
              <ViewFieldRow
                label={intl.formatMessage({
                  id: 'pages.process.validation.modellingAndValidation.review.reviewDetails',
                  defaultMessage: 'Review details',
                })}
                value={<DatasetText value={review['common:reviewDetails']} lang={lang} />}
              />
              <ViewFieldRow
                label={intl.formatMessage({
                  id: 'pages.process.validation.modellingAndValidation.review.referenceToNameOfReviewerAndInstitution',
                  defaultMessage: 'Reviewer name and institution',
                })}
                value={<ReferenceViewValue value={reviewerRef} />}
              />
              <ViewFieldRow
                label={intl.formatMessage({
                  id: 'pages.process.validation.modellingAndValidation.review.otherReviewDetails',
                  defaultMessage: 'Other review details',
                })}
                value={<DatasetText value={review['common:otherReviewDetails']} lang={lang} />}
              />
              <ViewFieldRow
                label={intl.formatMessage({
                  id: 'pages.process.validation.modellingAndValidation.review.referenceToCompleteReviewReport',
                  defaultMessage: 'Complete review report',
                })}
                value={
                  <div className='flex flex-wrap items-center gap-2'>
                    <ReferenceViewValue value={reportRef} />
                    {processId &&
                      processVersion &&
                      reportKey &&
                      reportRef?.['@refObjectId'] &&
                      reportRef?.['@version'] && (
                        <ReviewReportDownloadButton
                          processId={processId}
                          processVersion={processVersion}
                          sourceId={reportRef['@refObjectId']}
                          sourceVersion={reportRef['@version']}
                        />
                      )}
                  </div>
                }
              />
            </dl>
          </FormSectionCard>
        );
      })}
    </div>
  );
}

export interface ProcessComplianceFormSectionProps {
  compliances: ProcessComplianceItem[];
  onChange: (next: ProcessComplianceItem[]) => void;
  disabled?: boolean;
}

export function ProcessComplianceFormSection({
  compliances,
  onChange,
  disabled = false,
}: ProcessComplianceFormSectionProps) {
  const intl = useIntl();
  const items = jsonToList(compliances) as ProcessComplianceItem[];

  const updateItem = (index: number, patch: Partial<ProcessComplianceItem>) => {
    onChange(items.map((item, idx) => (idx === index ? { ...item, ...patch } : item)));
  };

  return (
    <div className='space-y-4'>
      <div className='flex items-center justify-between'>
        <h3 className='text-foreground text-base font-semibold'>
          {intl.formatMessage({
            id: 'pages.process.complianceDeclarations',
            defaultMessage: 'Compliance declarations',
          })}
        </h3>
        {!disabled && (
          <Button
            type='button'
            variant='outline'
            size='sm'
            onClick={() =>
              onChange([
                ...items,
                {
                  'common:approvalOfOverallCompliance': 'Fully compliant',
                  'common:nomenclatureCompliance': 'Fully compliant',
                  'common:methodologicalCompliance': 'Fully compliant',
                  'common:reviewCompliance': 'Fully compliant',
                  'common:documentationCompliance': 'Fully compliant',
                  'common:qualityCompliance': 'Fully compliant',
                },
              ])
            }
          >
            <Plus className='mr-1 h-3.5 w-3.5' />
            {intl.formatMessage({ id: 'pages.button.add', defaultMessage: 'Add' })}
          </Button>
        )}
      </div>

      {items.length === 0 ? (
        <p className='text-muted-foreground rounded-md border border-dashed p-4 text-center text-xs'>
          {intl.formatMessage({
            id: 'pages.table.empty',
            defaultMessage: 'No records found',
          })}
        </p>
      ) : (
        items.map((item, index) => {
          const sysRef = asSingleRef(item['common:referenceToComplianceSystem']);
          return (
            <FormSectionCard
              key={`compliance-${index}`}
              title={`${intl.formatMessage({
                id: 'pages.process.modellingAndValidation.compliance',
                defaultMessage: 'Compliance',
              })} #${index + 1}`}
              actions={
                !disabled ? (
                  <Button
                    type='button'
                    variant='ghost'
                    size='sm'
                    className='text-destructive hover:text-destructive'
                    aria-label={`${intl.formatMessage({
                      id: 'pages.button.delete',
                      defaultMessage: 'Delete',
                    })} ${intl.formatMessage({
                      id: 'pages.process.modellingAndValidation.compliance',
                      defaultMessage: 'Compliance',
                    })} ${index + 1}`}
                    onClick={() => onChange(items.filter((_, idx) => idx !== index))}
                  >
                    <Trash2 className='h-3.5 w-3.5' />
                  </Button>
                ) : undefined
              }
            >
              <ReferencePickerField
                label={intl.formatMessage({
                  id: 'pages.process.view.modellingAndValidation.referenceToComplianceSystem',
                  defaultMessage: 'Compliance system name',
                })}
                value={sysRef}
                onChange={(next) =>
                  updateItem(index, {
                    'common:referenceToComplianceSystem': (next ?? undefined) as
                      ReferenceItem | undefined,
                  })
                }
                onUpdateLatest={async () => {
                  const updated = await refreshReferenceToLatest('sources', sysRef);
                  if (updated) {
                    updateItem(index, {
                      'common:referenceToComplianceSystem': updated as ReferenceItem,
                    });
                  }
                }}
                renderPicker={({ open, onClose, onSelect }) => (
                  <SourcePickerDialog open={open} onClose={onClose} onSelect={onSelect} />
                )}
                disabled={disabled}
              />

              <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
                <OptionSelectField
                  label={intl.formatMessage({
                    id: 'pages.process.validation.modellingAndValidation.compliance.approvalOfOverallCompliance',
                    defaultMessage: 'Approval of overall compliance',
                  })}
                  value={item['common:approvalOfOverallCompliance'] ?? ''}
                  options={PROCESS_COMPLIANCE_LEVEL_OPTIONS}
                  onChange={(next) =>
                    updateItem(index, { 'common:approvalOfOverallCompliance': next })
                  }
                  disabled={disabled}
                />
                <OptionSelectField
                  label={intl.formatMessage({
                    id: 'pages.process.validation.modellingAndValidation.compliance.nomenclatureCompliance',
                    defaultMessage: 'Nomenclature compliance',
                  })}
                  value={item['common:nomenclatureCompliance'] ?? ''}
                  options={PROCESS_COMPLIANCE_LEVEL_OPTIONS}
                  onChange={(next) => updateItem(index, { 'common:nomenclatureCompliance': next })}
                  disabled={disabled}
                />
                <OptionSelectField
                  label={intl.formatMessage({
                    id: 'pages.process.validation.modellingAndValidation.compliance.methodologicalCompliance',
                    defaultMessage: 'Methodological compliance',
                  })}
                  value={item['common:methodologicalCompliance'] ?? ''}
                  options={PROCESS_COMPLIANCE_LEVEL_OPTIONS}
                  onChange={(next) =>
                    updateItem(index, { 'common:methodologicalCompliance': next })
                  }
                  disabled={disabled}
                />
                <OptionSelectField
                  label={intl.formatMessage({
                    id: 'pages.process.validation.modellingAndValidation.compliance.reviewCompliance',
                    defaultMessage: 'Review compliance',
                  })}
                  value={item['common:reviewCompliance'] ?? ''}
                  options={PROCESS_COMPLIANCE_LEVEL_OPTIONS}
                  onChange={(next) => updateItem(index, { 'common:reviewCompliance': next })}
                  disabled={disabled}
                />
                <OptionSelectField
                  label={intl.formatMessage({
                    id: 'pages.process.validation.modellingAndValidation.compliance.documentationCompliance',
                    defaultMessage: 'Documentation compliance',
                  })}
                  value={item['common:documentationCompliance'] ?? ''}
                  options={PROCESS_COMPLIANCE_LEVEL_OPTIONS}
                  onChange={(next) => updateItem(index, { 'common:documentationCompliance': next })}
                  disabled={disabled}
                />
                <OptionSelectField
                  label={intl.formatMessage({
                    id: 'pages.process.validation.modellingAndValidation.compliance.qualityCompliance',
                    defaultMessage: 'Quality compliance',
                  })}
                  value={item['common:qualityCompliance'] ?? ''}
                  options={PROCESS_COMPLIANCE_LEVEL_OPTIONS}
                  onChange={(next) => updateItem(index, { 'common:qualityCompliance': next })}
                  disabled={disabled}
                />
              </div>
            </FormSectionCard>
          );
        })
      )}
    </div>
  );
}

export function ProcessComplianceViewSection({
  compliances,
}: {
  compliances: ProcessComplianceItem | ProcessComplianceItem[] | undefined;
}) {
  const optionIntl = useDatasetOptionIntl();
  const intl = useIntl();
  const items = jsonToList(compliances) as ProcessComplianceItem[];

  if (items.length === 0) {
    return (
      <p className='text-muted-foreground text-sm'>
        {intl.formatMessage({
          id: 'pages.table.empty',
          defaultMessage: 'No records found',
        })}
      </p>
    );
  }

  return (
    <div className='space-y-4'>
      {items.map((item, index) => (
        <FormSectionCard
          key={`view-compliance-${index}`}
          title={`${intl.formatMessage({
            id: 'pages.process.modellingAndValidation.compliance',
            defaultMessage: 'Compliance',
          })} #${index + 1}`}
        >
          <dl>
            <ViewFieldRow
              label={intl.formatMessage({
                id: 'pages.process.view.modellingAndValidation.referenceToComplianceSystem',
                defaultMessage: 'Compliance system name',
              })}
              value={
                <ReferenceViewValue
                  value={asSingleRef(item['common:referenceToComplianceSystem'])}
                />
              }
            />
            <ViewFieldRow
              label={intl.formatMessage({
                id: 'pages.process.validation.modellingAndValidation.compliance.approvalOfOverallCompliance',
                defaultMessage: 'Approval of overall compliance',
              })}
              value={formatLocalizedOption(
                PROCESS_COMPLIANCE_LEVEL_OPTIONS,
                item['common:approvalOfOverallCompliance'],
                optionIntl,
              )}
            />
            <ViewFieldRow
              label={intl.formatMessage({
                id: 'pages.process.validation.modellingAndValidation.compliance.nomenclatureCompliance',
                defaultMessage: 'Nomenclature compliance',
              })}
              value={formatLocalizedOption(
                PROCESS_COMPLIANCE_LEVEL_OPTIONS,
                item['common:nomenclatureCompliance'],
                optionIntl,
              )}
            />
            <ViewFieldRow
              label={intl.formatMessage({
                id: 'pages.process.validation.modellingAndValidation.compliance.methodologicalCompliance',
                defaultMessage: 'Methodological compliance',
              })}
              value={formatLocalizedOption(
                PROCESS_COMPLIANCE_LEVEL_OPTIONS,
                item['common:methodologicalCompliance'],
                optionIntl,
              )}
            />
            <ViewFieldRow
              label={intl.formatMessage({
                id: 'pages.process.validation.modellingAndValidation.compliance.reviewCompliance',
                defaultMessage: 'Review compliance',
              })}
              value={formatLocalizedOption(
                PROCESS_COMPLIANCE_LEVEL_OPTIONS,
                item['common:reviewCompliance'],
                optionIntl,
              )}
            />
            <ViewFieldRow
              label={intl.formatMessage({
                id: 'pages.process.validation.modellingAndValidation.compliance.documentationCompliance',
                defaultMessage: 'Documentation compliance',
              })}
              value={formatLocalizedOption(
                PROCESS_COMPLIANCE_LEVEL_OPTIONS,
                item['common:documentationCompliance'],
                optionIntl,
              )}
            />
            <ViewFieldRow
              label={intl.formatMessage({
                id: 'pages.process.validation.modellingAndValidation.compliance.qualityCompliance',
                defaultMessage: 'Quality compliance',
              })}
              value={formatLocalizedOption(
                PROCESS_COMPLIANCE_LEVEL_OPTIONS,
                item['common:qualityCompliance'],
                optionIntl,
              )}
            />
          </dl>
        </FormSectionCard>
      ))}
    </div>
  );
}
