import { ValidationField } from '@/features/datasets/shared/ValidationField';
import { useEffect, useState } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';

import { useAppLocale } from '@/app/providers/AppIntlProvider';
import { FileAssetUploader } from '@/components/shared/FileAssetUploader';
import { MultiLangField } from '@/components/shared/MultiLangField';
import { ReferencePickerField } from '@/components/shared/ReferencePickerField';
import { TaxonomyCascader, type TaxonomyNode } from '@/components/shared/TaxonomyCascader';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { ContactPickerDialog } from '@/features/datasets/contacts/ContactPickerDialog';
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
  PUBLICATION_TYPE_OPTIONS,
  taxonomySelectionToFormClass,
} from '@/features/datasets/shared/datasetOptions';
import { useDatasetFormController } from '@/features/datasets/shared/useDatasetFormController';
import { normalizeSourceSdkValidationDetails } from '@/pages/Sources/sdkValidation';
import { initVersion } from '@/services/general/data';
import { formatDateTime, getLang } from '@/services/general/util';
import {
  createSource,
  createSourceVersion,
  getSourceDetail,
  updateSource,
} from '@/services/sources/api';
import { genSourceFromData, genSourceJsonOrdered } from '@/services/sources/util';

import { SourcePickerDialog } from './SourcePickerDialog';

export interface SourceFormSheetProps {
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

const createEmptySourceForm = () => ({
  sourceInformation: { dataSetInformation: {} },
  administrativeInformation: {
    dataEntryBy: { 'common:timeStamp': formatDateTime(new Date()) },
    publicationAndOwnership: { 'common:dataSetVersion': initVersion },
  },
});

export function SourceFormSheet({ state, onClose, onSaved }: SourceFormSheetProps) {
  const intl = useIntl();
  const { locale } = useAppLocale();
  const lang = getLang(locale);
  const [taxonomyOptions, setTaxonomyOptions] = useState<TaxonomyNode[]>([]);

  const ctrl = useDatasetFormController({
    state,
    defaultTab: 'sourceInformation',
    table: 'sources',
    datasetType: 'source data set',
    importKey: 'sourceDataSet',
    createEmpty: createEmptySourceForm,
    parseFromRaw: (raw) => genSourceFromData(raw) as Record<string, any>,
    buildOrderedJson: genSourceJsonOrdered,
    loadDetail: getSourceDetail,
    createRecord: createSource,
    updateRecord: updateSource,
    createVersionRecord: createSourceVersion,
    normalizeSdkDetails: normalizeSourceSdkValidationDetails,
    defaultRefSeeds: DEFAULT_REFS,
    onSaved,
  });

  useEffect(() => {
    let active = true;
    void loadClassificationTaxonomy('Source', lang).then((nodes) => {
      if (active) setTaxonomyOptions(nodes);
    });
    return () => {
      active = false;
    };
  }, [lang]);

  const dataInfo = ctrl.formData.sourceInformation.dataSetInformation;
  const classSelection = formClassToTaxonomySelection(
    dataInfo.classificationInformation?.['common:classification']?.['common:class'],
    taxonomyOptions,
  );
  const digitalFiles = Array.isArray(dataInfo.referenceToDigitalFile)
    ? dataInfo.referenceToDigitalFile
    : [];

  const titleByAction = {
    create: (
      <FormattedMessage id='pages.source.drawer.title.create' defaultMessage='Create Source' />
    ),
    edit: <FormattedMessage id='pages.source.drawer.title.edit' defaultMessage='Edit Source' />,
    copy: <FormattedMessage id='pages.source.drawer.title.copy' defaultMessage='Copy Source' />,
    createVersion: (
      <FormattedMessage
        id='pages.source.drawer.title.createVersion'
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
          id: 'sourceInformation',
          label: (
            <FormattedMessage
              id='pages.source.edit.sourceInformation'
              defaultMessage='Source information'
            />
          ),
          hasError: ctrl.errorTabs.includes('sourceInformation'),
          content: (
            <div className='space-y-4'>
              <FormSectionCard
                title={
                  <FormattedMessage id='pages.detail.basic' defaultMessage='Basic information' />
                }
              >
                <FormGrid>
                  <ValidationField name='shortName' className={FIELD_SPAN.full}>
                    <MultiLangField
                      required
                      idPrefix='source-short-name'
                      label={intl.formatMessage({
                        id: 'pages.source.edit.sourceInformation.shortName',
                        defaultMessage: 'Short name of source',
                      })}
                      value={dataInfo['common:shortName']}
                      onChange={(next) =>
                        ctrl.updateField(
                          ['sourceInformation', 'dataSetInformation', 'common:shortName'],
                          next,
                        )
                      }
                    />
                  </ValidationField>
                  <ValidationField
                    name='classification'
                    className={`${FIELD_SPAN.wide} flex flex-col gap-1.5`}
                  >
                    <Label>
                      <FormattedMessage
                        id='pages.source.edit.sourceInformation.classification'
                        defaultMessage='Classification'
                      />
                    </Label>
                    <TaxonomyCascader
                      options={taxonomyOptions}
                      value={classSelection}
                      onChange={(next) =>
                        ctrl.updateField(
                          [
                            'sourceInformation',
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
                  <ValidationField
                    name='publicationType'
                    className={`${FIELD_SPAN.third} flex flex-col gap-1.5`}
                  >
                    <Label htmlFor='source-pub-type'>
                      <FormattedMessage
                        id='pages.source.edit.sourceInformation.publicationType'
                        defaultMessage='Publication type'
                      />
                    </Label>
                    <Select
                      value={dataInfo.publicationType ?? ''}
                      onValueChange={(next) =>
                        ctrl.updateField(
                          ['sourceInformation', 'dataSetInformation', 'publicationType'],
                          next,
                        )
                      }
                    >
                      <SelectTrigger
                        id='source-pub-type'
                        aria-label={intl.formatMessage({
                          id: 'pages.source.edit.sourceInformation.publicationType',
                          defaultMessage: 'Publication type',
                        })}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {PUBLICATION_TYPE_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            <FormattedMessage id={opt.id} defaultMessage={opt.defaultMessage} />
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </ValidationField>
                  <ValidationField
                    name='sourceCitation'
                    className={`${FIELD_SPAN.full} flex flex-col gap-1.5`}
                  >
                    <Label htmlFor='source-citation'>
                      <FormattedMessage
                        id='pages.source.edit.sourceInformation.sourceCitation'
                        defaultMessage='Source citation'
                      />
                    </Label>
                    <Textarea
                      id='source-citation'
                      value={dataInfo.sourceCitation ?? ''}
                      onChange={(event) =>
                        ctrl.updateField(
                          ['sourceInformation', 'dataSetInformation', 'sourceCitation'],
                          event.target.value,
                        )
                      }
                    />
                  </ValidationField>
                  <ValidationField name='sourceDescriptionOrComment' className={FIELD_SPAN.full}>
                    <MultiLangField
                      multiline
                      idPrefix='source-comment'
                      label={intl.formatMessage({
                        id: 'pages.source.edit.sourceInformation.sourceDescriptionOrComment',
                        defaultMessage: 'Source description or comment',
                      })}
                      value={dataInfo.sourceDescriptionOrComment}
                      onChange={(next) =>
                        ctrl.updateField(
                          ['sourceInformation', 'dataSetInformation', 'sourceDescriptionOrComment'],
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
                    id='pages.detail.filesAndReferences'
                    defaultMessage='Files and references'
                  />
                }
              >
                <FormGrid>
                  <ValidationField
                    name='referenceToDigitalFile'
                    className={`${FIELD_SPAN.full} flex flex-col gap-1.5`}
                  >
                    <Label>
                      <FormattedMessage
                        id='pages.source.edit.sourceInformation.referenceToDigitalFile'
                        defaultMessage='Link to digital file'
                      />
                    </Label>
                    <FileAssetUploader
                      value={digitalFiles}
                      onChange={(next) =>
                        ctrl.updateField(
                          ['sourceInformation', 'dataSetInformation', 'referenceToDigitalFile'],
                          next,
                        )
                      }
                    />
                  </ValidationField>
                  <ValidationField name='referenceToContact' className={FIELD_SPAN.md}>
                    <ReferencePickerField
                      label={intl.formatMessage({
                        id: 'pages.source.edit.sourceInformation.referenceToContact',
                        defaultMessage: 'Belongs to:',
                      })}
                      value={dataInfo.referenceToContact}
                      onChange={(next) =>
                        ctrl.updateField(
                          ['sourceInformation', 'dataSetInformation', 'referenceToContact'],
                          next ?? {},
                        )
                      }
                      onUpdateLatest={() =>
                        ctrl.updateReferenceToLatest(
                          'contacts',
                          ['sourceInformation', 'dataSetInformation', 'referenceToContact'],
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
                        id: 'pages.source.edit.sourceInformation.referenceToLogo',
                        defaultMessage: 'Logo of organisation or source',
                      })}
                      value={dataInfo.referenceToLogo}
                      onChange={(next) =>
                        ctrl.updateField(
                          ['sourceInformation', 'dataSetInformation', 'referenceToLogo'],
                          next ?? {},
                        )
                      }
                      onUpdateLatest={() =>
                        ctrl.updateReferenceToLatest(
                          'sources',
                          ['sourceInformation', 'dataSetInformation', 'referenceToLogo'],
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
              id='pages.source.edit.administrativeInformation'
              defaultMessage='Administrative information'
            />
          ),
          hasError: ctrl.errorTabs.includes('administrativeInformation'),
          content: (
            <AdminInfoFormSection
              admin={ctrl.formData.administrativeInformation}
              onUpdate={ctrl.updateField}
              precedingTable='sources'
              renderPrecedingPicker={({ open: pOpen, onClose: pClose, onSelect }) => (
                <SourcePickerDialog open={pOpen} onClose={pClose} onSelect={onSelect} />
              )}
              versionDisabled={state?.action === 'edit'}
            />
          ),
        },
      ]}
    />
  );
}
