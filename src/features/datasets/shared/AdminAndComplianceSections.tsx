import { DatasetOptionItems } from './DatasetOptionItems';
import { ValidationField } from '@/features/datasets/shared/ValidationField';
import type { ReactNode } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';

import { DatasetText, useDatasetOptionIntl } from './DatasetReading';
import {
  ReferencePickerField,
  type TidasReferenceValue,
} from '@/components/shared/ReferencePickerField';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ContactPickerDialog } from '@/features/datasets/contacts/ContactPickerDialog';
import { SourcePickerDialog } from '@/features/datasets/sources/SourcePickerDialog';
import { initVersion } from '@/services/general/data';

import { FIELD_SPAN, FormGrid, FormSectionCard, ViewFieldGrid } from './DatasetFormShell';
import {
  COMPLIANCE_OPTIONS,
  formatLocalizedOption,
  refreshReferenceToLatest,
  type ReferenceDatasetKind,
} from './datasetOptions';

export interface AdminInfoFormSectionProps {
  admin: Record<string, any> | undefined;
  onUpdate: (path: readonly string[], value: unknown) => void;
  showPersonEntering?: boolean;
  precedingTable?: ReferenceDatasetKind;
  renderPrecedingPicker?: (controls: {
    open: boolean;
    onClose: () => void;
    onSelect: (ref: TidasReferenceValue) => void;
  }) => ReactNode;
  versionDisabled?: boolean;
}

export function AdminInfoFormSection({
  admin,
  onUpdate,
  showPersonEntering = false,
  precedingTable,
  renderPrecedingPicker,
  versionDisabled = false,
}: AdminInfoFormSectionProps) {
  const intl = useIntl();
  const dataEntryBy = admin?.dataEntryBy ?? {};
  const pub = admin?.publicationAndOwnership ?? {};

  const handleUpdateRef = async (
    table: ReferenceDatasetKind,
    path: readonly string[],
    current: TidasReferenceValue | undefined,
  ) => {
    const updated = await refreshReferenceToLatest(table, current);
    if (updated) onUpdate(path, updated);
  };

  return (
    <div className='flex flex-col gap-4'>
      <FormSectionCard
        title={<FormattedMessage id='pages.contact.dataEntryBy' defaultMessage='Data entry by' />}
      >
        <FormGrid>
          <ValidationField name='timeStamp' className={`${FIELD_SPAN.md} flex flex-col gap-1.5`}>
            <Label htmlFor='admin-timestamp'>
              <FormattedMessage
                id='pages.contact.timeStamp'
                defaultMessage='Time stamp (last saved)'
              />
            </Label>
            <Input id='admin-timestamp' disabled value={dataEntryBy['common:timeStamp'] ?? ''} />
          </ValidationField>

          <ValidationField name='referenceToDataSetFormat' className={FIELD_SPAN.md}>
            <ReferencePickerField
              required
              label={intl.formatMessage({
                id: 'pages.contact.referenceToDataSetFormat',
                defaultMessage: 'Data set format(s)',
              })}
              value={dataEntryBy['common:referenceToDataSetFormat']}
              onChange={(next) =>
                onUpdate(
                  ['administrativeInformation', 'dataEntryBy', 'common:referenceToDataSetFormat'],
                  next ?? {},
                )
              }
              onUpdateLatest={() =>
                handleUpdateRef(
                  'sources',
                  ['administrativeInformation', 'dataEntryBy', 'common:referenceToDataSetFormat'],
                  dataEntryBy['common:referenceToDataSetFormat'],
                )
              }
              renderPicker={({ open, onClose, onSelect }) => (
                <SourcePickerDialog open={open} onClose={onClose} onSelect={onSelect} />
              )}
            />
          </ValidationField>

          {showPersonEntering && (
            <ValidationField
              name='referenceToPersonOrEntityEnteringTheData'
              className={FIELD_SPAN.full}
            >
              <ReferencePickerField
                label={intl.formatMessage({
                  id: 'pages.flow.view.administrativeInformation.referenceToPersonOrEntityEnteringTheData',
                  defaultMessage: 'Data entry by:',
                })}
                value={dataEntryBy['common:referenceToPersonOrEntityEnteringTheData']}
                onChange={(next) =>
                  onUpdate(
                    [
                      'administrativeInformation',
                      'dataEntryBy',
                      'common:referenceToPersonOrEntityEnteringTheData',
                    ],
                    next ?? {},
                  )
                }
                onUpdateLatest={() =>
                  handleUpdateRef(
                    'contacts',
                    [
                      'administrativeInformation',
                      'dataEntryBy',
                      'common:referenceToPersonOrEntityEnteringTheData',
                    ],
                    dataEntryBy['common:referenceToPersonOrEntityEnteringTheData'],
                  )
                }
                renderPicker={({ open, onClose, onSelect }) => (
                  <ContactPickerDialog open={open} onClose={onClose} onSelect={onSelect} />
                )}
              />
            </ValidationField>
          )}
        </FormGrid>
      </FormSectionCard>

      <FormSectionCard
        title={
          <FormattedMessage
            id='pages.contact.publicationAndOwnership'
            defaultMessage='Publication and ownership'
          />
        }
      >
        <FormGrid>
          <ValidationField
            name='dataSetVersion'
            className={`${FIELD_SPAN.third} flex flex-col gap-1.5`}
          >
            <Label htmlFor='admin-dataset-version'>
              <FormattedMessage
                id='pages.contact.dataSetVersion'
                defaultMessage='Data set version'
              />
              <span className='text-destructive ml-0.5'>*</span>
            </Label>
            <Input
              id='admin-dataset-version'
              disabled={versionDisabled}
              placeholder={initVersion}
              spellCheck={false}
              value={pub['common:dataSetVersion'] ?? ''}
              onChange={(event) =>
                onUpdate(
                  ['administrativeInformation', 'publicationAndOwnership', 'common:dataSetVersion'],
                  event.target.value,
                )
              }
            />
          </ValidationField>

          <ValidationField name='referenceToOwnershipOfDataSet' className={FIELD_SPAN.wide}>
            <ReferencePickerField
              required
              label={intl.formatMessage({
                id: 'pages.contact.referenceToOwnershipOfDataSet',
                defaultMessage: 'Owner of data set',
              })}
              value={pub['common:referenceToOwnershipOfDataSet']}
              onChange={(next) =>
                onUpdate(
                  [
                    'administrativeInformation',
                    'publicationAndOwnership',
                    'common:referenceToOwnershipOfDataSet',
                  ],
                  next ?? {},
                )
              }
              onUpdateLatest={() =>
                handleUpdateRef(
                  'contacts',
                  [
                    'administrativeInformation',
                    'publicationAndOwnership',
                    'common:referenceToOwnershipOfDataSet',
                  ],
                  pub['common:referenceToOwnershipOfDataSet'],
                )
              }
              renderPicker={({ open, onClose, onSelect }) => (
                <ContactPickerDialog open={open} onClose={onClose} onSelect={onSelect} />
              )}
            />
          </ValidationField>

          {precedingTable && renderPrecedingPicker && (
            <ValidationField name='referenceToPrecedingDataSetVersion' className={FIELD_SPAN.md}>
              <ReferencePickerField
                label={intl.formatMessage({
                  id: 'pages.contact.referenceToPrecedingDataSetVersion',
                  defaultMessage: 'Preceding data set version',
                })}
                value={pub['common:referenceToPrecedingDataSetVersion']}
                onChange={(next) =>
                  onUpdate(
                    [
                      'administrativeInformation',
                      'publicationAndOwnership',
                      'common:referenceToPrecedingDataSetVersion',
                    ],
                    next ?? {},
                  )
                }
                onUpdateLatest={() =>
                  handleUpdateRef(
                    precedingTable,
                    [
                      'administrativeInformation',
                      'publicationAndOwnership',
                      'common:referenceToPrecedingDataSetVersion',
                    ],
                    pub['common:referenceToPrecedingDataSetVersion'],
                  )
                }
                renderPicker={renderPrecedingPicker}
              />
            </ValidationField>
          )}

          <ValidationField
            name='permanentDataSetURI'
            className={`${precedingTable && renderPrecedingPicker ? FIELD_SPAN.md : FIELD_SPAN.full} flex flex-col gap-1.5`}
          >
            <Label htmlFor='admin-permanent-uri'>
              <FormattedMessage
                id='pages.contact.permanentDataSetURI'
                defaultMessage='Permanent data set URI'
              />
            </Label>
            <Input
              id='admin-permanent-uri'
              disabled
              value={
                pub['common:permanentDataSetURI'] ||
                intl.formatMessage({
                  id: 'pages.contact.permanentDataSetURI.default',
                  defaultMessage: 'Automatically generated',
                })
              }
            />
          </ValidationField>
        </FormGrid>
      </FormSectionCard>
    </div>
  );
}

export function ReferenceViewValue({ value }: { value?: TidasReferenceValue | null }) {
  const refId = value?.['@refObjectId'];
  if (!refId) return <>-</>;
  const version = value?.['@version'];
  return (
    <div className='flex flex-col gap-0.5'>
      <DatasetText value={value?.['common:shortDescription']} emptyText={refId} />
      <span className='text-muted-foreground flex items-center gap-2 text-xs tabular-nums'>
        {version}
        <span title={refId} className='max-w-28 truncate'>
          {refId}
        </span>
      </span>
    </div>
  );
}

export function AdminInfoViewSection({
  admin,
  showPersonEntering = false,
}: {
  admin: Record<string, any> | undefined;
  showPersonEntering?: boolean;
}) {
  const dataEntryBy = admin?.dataEntryBy ?? {};
  const pub = admin?.publicationAndOwnership ?? {};
  const formatRef = dataEntryBy['common:referenceToDataSetFormat'];
  const enteringRef = dataEntryBy['common:referenceToPersonOrEntityEnteringTheData'];
  const ownerRef = pub['common:referenceToOwnershipOfDataSet'];
  const precedingRef = pub['common:referenceToPrecedingDataSetVersion'];

  return (
    <div className='flex flex-col gap-4'>
      <FormSectionCard
        title={<FormattedMessage id='pages.contact.dataEntryBy' defaultMessage='Data entry by' />}
      >
        <ViewFieldGrid
          items={[
            {
              key: 'timeStamp',
              label: (
                <FormattedMessage
                  id='pages.contact.timeStamp'
                  defaultMessage='Time stamp (last saved)'
                />
              ),
              value: dataEntryBy['common:timeStamp'] || '-',
              alwaysShow: true,
            },
            {
              key: 'format',
              label: (
                <FormattedMessage
                  id='pages.contact.referenceToDataSetFormat'
                  defaultMessage='Data set format(s)'
                />
              ),
              value: <ReferenceViewValue value={formatRef} />,
              isEmpty: !formatRef?.['@refObjectId'],
              span: 'md',
            },
            ...(showPersonEntering
              ? [
                  {
                    key: 'personEntering',
                    label: (
                      <FormattedMessage
                        id='pages.flow.view.administrativeInformation.referenceToPersonOrEntityEnteringTheData'
                        defaultMessage='Data entry by:'
                      />
                    ),
                    value: <ReferenceViewValue value={enteringRef} />,
                    isEmpty: !enteringRef?.['@refObjectId'],
                    span: 'full' as const,
                  },
                ]
              : []),
          ]}
        />
      </FormSectionCard>

      <FormSectionCard
        title={
          <FormattedMessage
            id='pages.contact.publicationAndOwnership'
            defaultMessage='Publication and ownership'
          />
        }
      >
        <ViewFieldGrid
          items={[
            {
              key: 'version',
              label: (
                <FormattedMessage
                  id='pages.contact.dataSetVersion'
                  defaultMessage='Data set version'
                />
              ),
              value: pub['common:dataSetVersion'] || '-',
              alwaysShow: true,
              span: 'third',
            },
            {
              key: 'owner',
              label: (
                <FormattedMessage
                  id='pages.contact.referenceToOwnershipOfDataSet'
                  defaultMessage='Owner of data set'
                />
              ),
              value: <ReferenceViewValue value={ownerRef} />,
              isEmpty: !ownerRef?.['@refObjectId'],
              span: 'wide',
            },
            {
              key: 'preceding',
              label: (
                <FormattedMessage
                  id='pages.contact.referenceToPrecedingDataSetVersion'
                  defaultMessage='Preceding data set version'
                />
              ),
              value: <ReferenceViewValue value={precedingRef} />,
              isEmpty: !precedingRef?.['@refObjectId'],
            },
            {
              key: 'uri',
              label: (
                <FormattedMessage
                  id='pages.contact.permanentDataSetURI'
                  defaultMessage='Permanent data set URI'
                />
              ),
              value: pub['common:permanentDataSetURI'] || '-',
              span: 'md',
            },
          ]}
        />
      </FormSectionCard>
    </div>
  );
}

export function ComplianceFormSection({
  compliance,
  onUpdate,
}: {
  compliance: Record<string, any> | undefined;
  onUpdate: (path: readonly string[], value: unknown) => void;
}) {
  const intl = useIntl();
  const basePath = ['modellingAndValidation', 'complianceDeclarations', 'compliance'] as const;

  return (
    <FormSectionCard
      title={
        <FormattedMessage
          id='pages.flow.view.modellingAndValidation.complianceDeclarations'
          defaultMessage='Compliance declarations'
        />
      }
    >
      <FormGrid>
        <ValidationField name='referenceToComplianceSystem' className={FIELD_SPAN.md}>
          <ReferencePickerField
            required
            label={intl.formatMessage({
              id: 'pages.unitgroup.referenceToComplianceSystem',
              defaultMessage: 'Compliance system name',
            })}
            value={compliance?.['common:referenceToComplianceSystem']}
            onChange={(next) =>
              onUpdate([...basePath, 'common:referenceToComplianceSystem'], next ?? {})
            }
            onUpdateLatest={async () => {
              const updated = await refreshReferenceToLatest(
                'sources',
                compliance?.['common:referenceToComplianceSystem'],
              );
              if (updated) onUpdate([...basePath, 'common:referenceToComplianceSystem'], updated);
            }}
            renderPicker={({ open, onClose, onSelect }) => (
              <SourcePickerDialog open={open} onClose={onClose} onSelect={onSelect} />
            )}
          />
        </ValidationField>

        <ValidationField
          name='approvalOfOverallCompliance'
          className={`${FIELD_SPAN.md} flex flex-col gap-1.5`}
        >
          <Label htmlFor='compliance-overall-approval'>
            <FormattedMessage
              id='pages.unitgroup.approvalOfOverallCompliance'
              defaultMessage='Approval of overall compliance'
            />
          </Label>
          <Select
            value={compliance?.['common:approvalOfOverallCompliance'] ?? ''}
            onValueChange={(next) =>
              onUpdate([...basePath, 'common:approvalOfOverallCompliance'], next)
            }
          >
            <SelectTrigger
              id='compliance-overall-approval'
              aria-label={intl.formatMessage({
                id: 'pages.unitgroup.approvalOfOverallCompliance',
                defaultMessage: 'Approval of overall compliance',
              })}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <DatasetOptionItems
                options={COMPLIANCE_OPTIONS}
                value={compliance?.['common:approvalOfOverallCompliance']}
              />
            </SelectContent>
          </Select>
        </ValidationField>
      </FormGrid>
    </FormSectionCard>
  );
}

export function ComplianceViewSection({
  compliance,
}: {
  compliance: Record<string, any> | undefined;
}) {
  const optionIntl = useDatasetOptionIntl();
  const sysRef = compliance?.['common:referenceToComplianceSystem'];
  return (
    <FormSectionCard
      title={
        <FormattedMessage
          id='pages.flow.view.modellingAndValidation.complianceDeclarations'
          defaultMessage='Compliance declarations'
        />
      }
    >
      <ViewFieldGrid
        items={[
          {
            key: 'system',
            label: (
              <FormattedMessage
                id='pages.unitgroup.referenceToComplianceSystem'
                defaultMessage='Compliance system name'
              />
            ),
            value: <ReferenceViewValue value={sysRef} />,
            isEmpty: !sysRef?.['@refObjectId'],
            alwaysShow: true,
            span: 'md',
          },
          {
            key: 'approval',
            label: (
              <FormattedMessage
                id='pages.unitgroup.approvalOfOverallCompliance'
                defaultMessage='Approval of overall compliance'
              />
            ),
            value: formatLocalizedOption(
              COMPLIANCE_OPTIONS,
              compliance?.['common:approvalOfOverallCompliance'],
              optionIntl,
            ),
            alwaysShow: true,
          },
        ]}
      />
    </FormSectionCard>
  );
}
