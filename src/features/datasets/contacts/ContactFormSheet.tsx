import { ValidationField } from '@/features/datasets/shared/ValidationField';
import { useEffect, useState } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';

import { useAppLocale } from '@/app/providers/AppIntlProvider';
import { MultiLangField } from '@/components/shared/MultiLangField';
import { ReferencePickerField } from '@/components/shared/ReferencePickerField';
import { TaxonomyCascader, type TaxonomyNode } from '@/components/shared/TaxonomyCascader';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AdminInfoFormSection } from '@/features/datasets/shared/AdminAndComplianceSections';
import {
  DatasetFormShell,
  FIELD_SPAN,
  FormGrid,
  FormSectionCard,
} from '@/features/datasets/shared/DatasetFormShell';
import type { DatasetFormOpenState } from '@/features/datasets/shared/DatasetListWorkbench';
import {
  formClassToTaxonomySelection,
  loadClassificationTaxonomy,
  taxonomySelectionToFormClass,
} from '@/features/datasets/shared/datasetOptions';
import { useDatasetFormController } from '@/features/datasets/shared/useDatasetFormController';
import { SourcePickerDialog } from '@/features/datasets/sources/SourcePickerDialog';
import { normalizeContactSdkValidationDetails } from '@/pages/Contacts/sdkValidation';
import {
  createContact,
  createContactVersion,
  getContactDetail,
  updateContact,
} from '@/services/contacts/api';
import { genContactFromData, genContactJsonOrdered } from '@/services/contacts/util';
import { initVersion } from '@/services/general/data';
import { formatDateTime, getLang } from '@/services/general/util';

import { ContactSyncAction } from './ContactSyncAction';
import { ContactPickerDialog } from './ContactPickerDialog';

export interface ContactFormSheetProps {
  state: DatasetFormOpenState | null;
  onClose: () => void;
  onSaved: () => void;
}

const DEFAULT_REFS = [
  {
    sourceKey: 'ilcdFormat',
    path: ['administrativeInformation', 'dataEntryBy', 'common:referenceToDataSetFormat'],
  },
] as const;

const createEmptyContactForm = () => ({
  contactInformation: { dataSetInformation: {} },
  administrativeInformation: {
    dataEntryBy: { 'common:timeStamp': formatDateTime(new Date()) },
    publicationAndOwnership: { 'common:dataSetVersion': initVersion },
  },
});

export function ContactFormSheet({ state, onClose, onSaved }: ContactFormSheetProps) {
  const intl = useIntl();
  const { locale } = useAppLocale();
  const lang = getLang(locale);
  const [taxonomyOptions, setTaxonomyOptions] = useState<TaxonomyNode[]>([]);

  const ctrl = useDatasetFormController({
    state,
    defaultTab: 'contactInformation',
    table: 'contacts',
    datasetType: 'contact data set',
    importKey: 'contactDataSet',
    createEmpty: createEmptyContactForm,
    parseFromRaw: (raw) => genContactFromData(raw) as Record<string, any> | undefined,
    buildOrderedJson: genContactJsonOrdered,
    loadDetail: getContactDetail,
    createRecord: createContact,
    updateRecord: updateContact,
    createVersionRecord: createContactVersion,
    normalizeSdkDetails: normalizeContactSdkValidationDetails,
    defaultRefSeeds: DEFAULT_REFS,
    onSaved,
  });

  useEffect(() => {
    let active = true;
    void loadClassificationTaxonomy('Contact', lang).then((nodes) => {
      if (active) setTaxonomyOptions(nodes);
    });
    return () => {
      active = false;
    };
  }, [lang]);

  const dataInfo = ctrl.formData.contactInformation.dataSetInformation;
  const classSelection = formClassToTaxonomySelection(
    dataInfo.classificationInformation?.['common:classification']?.['common:class'],
    taxonomyOptions,
  );

  const titleByAction = {
    create: (
      <FormattedMessage id='pages.contact.drawer.title.create' defaultMessage='Create Contact' />
    ),
    edit: <FormattedMessage id='pages.contact.drawer.title.edit' defaultMessage='Edit Contact' />,
    copy: <FormattedMessage id='pages.contact.drawer.title.copy' defaultMessage='Copy Contact' />,
    createVersion: (
      <FormattedMessage
        id='pages.contact.drawer.title.createVersion'
        defaultMessage='Create Version'
      />
    ),
  };

  return (
    <DatasetFormShell
      validation={ctrl.validation}
      languageState={state}
      open={Boolean(state)}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={state ? titleByAction[state.action] : ''}
      headerActions={
        state?.action === 'edit' &&
        ctrl.ready &&
        ctrl.editSource?.stateCode === 0 &&
        ctrl.editSource.userId ? (
          <ContactSyncAction
            key={`${state.id}@${state.version}`}
            id={state.id!}
            version={state.version!}
            ownerId={ctrl.editSource.userId}
            disabled={ctrl.saving || ctrl.checking || ctrl.submittingReview}
            save={ctrl.handleSave}
          />
        ) : undefined
      }
      id={ctrl.datasetId}
      version={ctrl.currentVersion}
      nameValue={dataInfo['common:shortName']}
      activeTab={ctrl.activeTab}
      onTabChange={ctrl.setActiveTab}
      loading={ctrl.loading}
      loadError={ctrl.loadError}
      onRetryLoad={ctrl.retryLoad}
      saving={ctrl.saving}
      checking={ctrl.checking}
      submittingReview={ctrl.submittingReview}
      dirty={ctrl.dirty}
      draftRecovery={ctrl.recovery}
      onRetainDraft={ctrl.retainDraft}
      onDiscardDraft={ctrl.discardDraft}
      onCheckData={ctrl.handleCheckData}
      onSubmitReview={state?.action === 'edit' ? ctrl.handleSubmitReview : undefined}
      onSave={ctrl.handleSave}
      tabs={[
        {
          id: 'contactInformation',
          label: (
            <FormattedMessage
              id='pages.contact.contactInformation'
              defaultMessage='Contact information'
            />
          ),
          hasError: ctrl.errorTabs.includes('contactInformation'),
          content: (
            <div className='space-y-4'>
              <FormSectionCard
                title={
                  <FormattedMessage id='pages.detail.basic' defaultMessage='Basic information' />
                }
              >
                <FormGrid>
                  <ValidationField name='shortName' className={FIELD_SPAN.third}>
                    <MultiLangField
                      required
                      idPrefix='contact-short-name'
                      label={intl.formatMessage({
                        id: 'pages.contact.shortName',
                        defaultMessage: 'Short name for contact',
                      })}
                      value={dataInfo['common:shortName']}
                      onChange={(next) =>
                        ctrl.updateField(
                          ['contactInformation', 'dataSetInformation', 'common:shortName'],
                          next,
                        )
                      }
                    />
                  </ValidationField>
                  <ValidationField name='name' className={FIELD_SPAN.wide}>
                    <MultiLangField
                      required
                      idPrefix='contact-name'
                      label={intl.formatMessage({
                        id: 'pages.contact.name',
                        defaultMessage: 'Name of contact',
                      })}
                      value={dataInfo['common:name']}
                      onChange={(next) =>
                        ctrl.updateField(
                          ['contactInformation', 'dataSetInformation', 'common:name'],
                          next,
                        )
                      }
                    />
                  </ValidationField>
                  <ValidationField
                    name='classification'
                    className={`${FIELD_SPAN.full} flex flex-col gap-1.5`}
                  >
                    <Label>
                      <FormattedMessage
                        id='pages.contact.classification'
                        defaultMessage='Classification'
                      />
                    </Label>
                    <TaxonomyCascader
                      options={taxonomyOptions}
                      value={classSelection}
                      onChange={(next) =>
                        ctrl.updateField(
                          [
                            'contactInformation',
                            'dataSetInformation',
                            'classificationInformation',
                            'common:classification',
                            'common:class',
                          ],
                          taxonomySelectionToFormClass(next),
                        )
                      }
                    />
                  </ValidationField>
                </FormGrid>
              </FormSectionCard>
              <FormSectionCard
                title={
                  <FormattedMessage
                    id='pages.detail.contactMethods'
                    defaultMessage='Contact details'
                  />
                }
              >
                <FormGrid>
                  <ValidationField
                    name='email'
                    className={`${FIELD_SPAN.md} flex flex-col gap-1.5`}
                  >
                    <Label htmlFor='contact-email'>
                      <FormattedMessage id='pages.contact.email' defaultMessage='E-mail' />
                    </Label>
                    <Input
                      id='contact-email'
                      type='email'
                      autoComplete='email'
                      spellCheck={false}
                      value={dataInfo.email ?? ''}
                      onChange={(event) =>
                        ctrl.updateField(
                          ['contactInformation', 'dataSetInformation', 'email'],
                          event.target.value,
                        )
                      }
                    />
                  </ValidationField>
                  <ValidationField name='centralContactPoint' className={FIELD_SPAN.md}>
                    <MultiLangField
                      idPrefix='contact-central-point'
                      label={intl.formatMessage({
                        id: 'pages.contact.centralContactPoint',
                        defaultMessage: 'Central contact point',
                      })}
                      value={dataInfo.centralContactPoint}
                      onChange={(next) =>
                        ctrl.updateField(
                          ['contactInformation', 'dataSetInformation', 'centralContactPoint'],
                          next,
                        )
                      }
                    />
                  </ValidationField>
                  <ValidationField
                    name='telephone'
                    className={`${FIELD_SPAN.xs} flex flex-col gap-1.5`}
                  >
                    <Label htmlFor='contact-telephone'>
                      <FormattedMessage id='pages.contact.telephone' defaultMessage='Telephone' />
                    </Label>
                    <Input
                      id='contact-telephone'
                      type='tel'
                      autoComplete='tel'
                      value={dataInfo.telephone ?? ''}
                      onChange={(event) =>
                        ctrl.updateField(
                          ['contactInformation', 'dataSetInformation', 'telephone'],
                          event.target.value,
                        )
                      }
                    />
                  </ValidationField>
                  <ValidationField
                    name='telefax'
                    className={`${FIELD_SPAN.xs} flex flex-col gap-1.5`}
                  >
                    <Label htmlFor='contact-telefax'>
                      <FormattedMessage id='pages.contact.telefax' defaultMessage='Telefax' />
                    </Label>
                    <Input
                      id='contact-telefax'
                      type='tel'
                      value={dataInfo.telefax ?? ''}
                      onChange={(event) =>
                        ctrl.updateField(
                          ['contactInformation', 'dataSetInformation', 'telefax'],
                          event.target.value,
                        )
                      }
                    />
                  </ValidationField>
                  <ValidationField
                    name='WWWAddress'
                    className={`${FIELD_SPAN.sm} flex flex-col gap-1.5`}
                  >
                    <Label htmlFor='contact-www'>
                      <FormattedMessage
                        id='pages.contact.WWWAddress'
                        defaultMessage='WWW-Address'
                      />
                    </Label>
                    <Input
                      id='contact-www'
                      type='url'
                      spellCheck={false}
                      value={dataInfo.WWWAddress ?? ''}
                      onChange={(event) =>
                        ctrl.updateField(
                          ['contactInformation', 'dataSetInformation', 'WWWAddress'],
                          event.target.value,
                        )
                      }
                    />
                  </ValidationField>
                  <ValidationField name='contactAddress' className={FIELD_SPAN.full}>
                    <MultiLangField
                      multiline
                      idPrefix='contact-address'
                      label={intl.formatMessage({
                        id: 'pages.contact.contactAddress',
                        defaultMessage: 'Contact address',
                      })}
                      value={dataInfo.contactAddress}
                      onChange={(next) =>
                        ctrl.updateField(
                          ['contactInformation', 'dataSetInformation', 'contactAddress'],
                          next,
                        )
                      }
                    />
                  </ValidationField>
                </FormGrid>
              </FormSectionCard>
              <FormSectionCard
                title={
                  <FormattedMessage
                    id='pages.detail.additional'
                    defaultMessage='Additional information'
                  />
                }
              >
                <FormGrid>
                  <ValidationField name='contactDescriptionOrComment' className={FIELD_SPAN.full}>
                    <MultiLangField
                      multiline
                      idPrefix='contact-comment'
                      label={intl.formatMessage({
                        id: 'pages.contact.contactDescriptionOrComment',
                        defaultMessage: 'Contact description or comment',
                      })}
                      value={dataInfo.contactDescriptionOrComment}
                      onChange={(next) =>
                        ctrl.updateField(
                          [
                            'contactInformation',
                            'dataSetInformation',
                            'contactDescriptionOrComment',
                          ],
                          next,
                        )
                      }
                    />
                  </ValidationField>
                  <ValidationField name='referenceToContact' className={FIELD_SPAN.md}>
                    <ReferencePickerField
                      label={intl.formatMessage({
                        id: 'pages.contact.referenceToContact',
                        defaultMessage: 'Belongs to:',
                      })}
                      value={dataInfo.referenceToContact}
                      onChange={(next) =>
                        ctrl.updateField(
                          ['contactInformation', 'dataSetInformation', 'referenceToContact'],
                          next ?? {},
                        )
                      }
                      onUpdateLatest={() =>
                        ctrl.updateReferenceToLatest(
                          'contacts',
                          ['contactInformation', 'dataSetInformation', 'referenceToContact'],
                          dataInfo.referenceToContact,
                        )
                      }
                      renderPicker={({ open: pOpen, onClose: pClose, onSelect }) => (
                        <ContactPickerDialog open={pOpen} onClose={pClose} onSelect={onSelect} />
                      )}
                    />
                  </ValidationField>
                  <ValidationField name='referenceToLogo' className={FIELD_SPAN.md}>
                    <ReferencePickerField
                      label={intl.formatMessage({
                        id: 'pages.contact.referenceToLogo',
                        defaultMessage: 'Logo of organisation or source',
                      })}
                      value={dataInfo.referenceToLogo}
                      onChange={(next) =>
                        ctrl.updateField(
                          ['contactInformation', 'dataSetInformation', 'referenceToLogo'],
                          next ?? {},
                        )
                      }
                      onUpdateLatest={() =>
                        ctrl.updateReferenceToLatest(
                          'sources',
                          ['contactInformation', 'dataSetInformation', 'referenceToLogo'],
                          dataInfo.referenceToLogo,
                        )
                      }
                      renderPicker={({ open: pOpen, onClose: pClose, onSelect }) => (
                        <SourcePickerDialog open={pOpen} onClose={pClose} onSelect={onSelect} />
                      )}
                    />
                  </ValidationField>
                </FormGrid>
              </FormSectionCard>
            </div>
          ),
        },
        {
          id: 'administrativeInformation',
          label: (
            <FormattedMessage
              id='pages.contact.administrativeInformation'
              defaultMessage='Administrative information'
            />
          ),
          hasError: ctrl.errorTabs.includes('administrativeInformation'),
          content: (
            <AdminInfoFormSection
              admin={ctrl.formData.administrativeInformation}
              onUpdate={ctrl.updateField}
              precedingTable='contacts'
              renderPrecedingPicker={({ open: pOpen, onClose: pClose, onSelect }) => (
                <ContactPickerDialog open={pOpen} onClose={pClose} onSelect={onSelect} />
              )}
              versionDisabled={state?.action === 'edit'}
            />
          ),
        },
      ]}
    />
  );
}
