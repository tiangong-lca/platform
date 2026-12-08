import type { ReactNode } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';

import { useAppLocale } from '@/app/providers/AppIntlProvider';
import {
  ReferencePickerField,
  type TidasReferenceValue,
} from '@/components/shared/ReferencePickerField';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ContactPickerDialog } from '@/features/datasets/contacts/ContactPickerDialog';
import { SourcePickerDialog } from '@/features/datasets/sources/SourcePickerDialog';
import { initVersion } from '@/services/general/data';
import { getLang, getLangText } from '@/services/general/util';

import { FormSectionCard, ViewFieldRow } from './DatasetFormShell';
import {
  COMPLIANCE_OPTIONS,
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
        <div className='flex flex-col gap-1.5'>
          <Label htmlFor='admin-timestamp'>
            <FormattedMessage
              id='pages.contact.timeStamp'
              defaultMessage='Time stamp (last saved)'
            />
          </Label>
          <Input id='admin-timestamp' disabled value={dataEntryBy['common:timeStamp'] ?? ''} />
        </div>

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

        {showPersonEntering && (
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
        )}
      </FormSectionCard>

      <FormSectionCard
        title={
          <FormattedMessage
            id='pages.contact.publicationAndOwnership'
            defaultMessage='Publication and ownership'
          />
        }
      >
        <div className='flex flex-col gap-1.5'>
          <Label htmlFor='admin-dataset-version'>
            <FormattedMessage id='pages.contact.dataSetVersion' defaultMessage='Data set version' />
            <span className='text-destructive ml-0.5'>*</span>
          </Label>
          <Input
            id='admin-dataset-version'
            disabled={versionDisabled}
            placeholder={initVersion}
            value={pub['common:dataSetVersion'] ?? ''}
            onChange={(event) =>
              onUpdate(
                ['administrativeInformation', 'publicationAndOwnership', 'common:dataSetVersion'],
                event.target.value,
              )
            }
          />
        </div>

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

        {precedingTable && renderPrecedingPicker && (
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
        )}

        <div className='flex flex-col gap-1.5'>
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
        </div>
      </FormSectionCard>
    </div>
  );
}

export function ReferenceViewValue({ value }: { value?: TidasReferenceValue | null }) {
  const { locale } = useAppLocale();
  const lang = getLang(locale);
  const refId = value?.['@refObjectId'];
  if (!refId) return <>-</>;
  const desc = getLangText(value?.['common:shortDescription'], lang);
  const version = value?.['@version'];
  return (
    <div className='flex flex-col gap-0.5'>
      <span>{desc && desc !== '-' ? desc : refId}</span>
      <span className='text-muted-foreground font-mono text-xs'>
        {version ? `${refId} (${version})` : refId}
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
  return (
    <div className='flex flex-col gap-4'>
      <FormSectionCard
        title={<FormattedMessage id='pages.contact.dataEntryBy' defaultMessage='Data entry by' />}
      >
        <dl>
          <ViewFieldRow
            label={
              <FormattedMessage
                id='pages.contact.timeStamp'
                defaultMessage='Time stamp (last saved)'
              />
            }
            value={dataEntryBy['common:timeStamp'] || '-'}
          />
          <ViewFieldRow
            label={
              <FormattedMessage
                id='pages.contact.referenceToDataSetFormat'
                defaultMessage='Data set format(s)'
              />
            }
            value={<ReferenceViewValue value={dataEntryBy['common:referenceToDataSetFormat']} />}
          />
          {showPersonEntering && (
            <ViewFieldRow
              label={
                <FormattedMessage
                  id='pages.flow.view.administrativeInformation.referenceToPersonOrEntityEnteringTheData'
                  defaultMessage='Data entry by:'
                />
              }
              value={
                <ReferenceViewValue
                  value={dataEntryBy['common:referenceToPersonOrEntityEnteringTheData']}
                />
              }
            />
          )}
        </dl>
      </FormSectionCard>

      <FormSectionCard
        title={
          <FormattedMessage
            id='pages.contact.publicationAndOwnership'
            defaultMessage='Publication and ownership'
          />
        }
      >
        <dl>
          <ViewFieldRow
            label={
              <FormattedMessage
                id='pages.contact.dataSetVersion'
                defaultMessage='Data set version'
              />
            }
            value={pub['common:dataSetVersion'] || '-'}
          />
          <ViewFieldRow
            label={
              <FormattedMessage
                id='pages.contact.referenceToOwnershipOfDataSet'
                defaultMessage='Owner of data set'
              />
            }
            value={<ReferenceViewValue value={pub['common:referenceToOwnershipOfDataSet']} />}
          />
          <ViewFieldRow
            label={
              <FormattedMessage
                id='pages.contact.referenceToPrecedingDataSetVersion'
                defaultMessage='Preceding data set version'
              />
            }
            value={<ReferenceViewValue value={pub['common:referenceToPrecedingDataSetVersion']} />}
          />
          <ViewFieldRow
            label={
              <FormattedMessage
                id='pages.contact.permanentDataSetURI'
                defaultMessage='Permanent data set URI'
              />
            }
            value={pub['common:permanentDataSetURI'] || '-'}
          />
        </dl>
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

      <div className='flex flex-col gap-1.5'>
        <Label>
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
          <SelectTrigger aria-label='Approval of overall compliance'>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {COMPLIANCE_OPTIONS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                <FormattedMessage id={opt.id} defaultMessage={opt.defaultMessage} />
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </FormSectionCard>
  );
}

export function ComplianceViewSection({
  compliance,
}: {
  compliance: Record<string, any> | undefined;
}) {
  return (
    <FormSectionCard
      title={
        <FormattedMessage
          id='pages.flow.view.modellingAndValidation.complianceDeclarations'
          defaultMessage='Compliance declarations'
        />
      }
    >
      <dl>
        <ViewFieldRow
          label={
            <FormattedMessage
              id='pages.unitgroup.referenceToComplianceSystem'
              defaultMessage='Compliance system name'
            />
          }
          value={<ReferenceViewValue value={compliance?.['common:referenceToComplianceSystem']} />}
        />
        <ViewFieldRow
          label={
            <FormattedMessage
              id='pages.unitgroup.approvalOfOverallCompliance'
              defaultMessage='Approval of overall compliance'
            />
          }
          value={compliance?.['common:approvalOfOverallCompliance'] || '-'}
        />
      </dl>
    </FormSectionCard>
  );
}
