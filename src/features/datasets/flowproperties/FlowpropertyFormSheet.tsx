import { ValidationField } from '@/features/datasets/shared/ValidationField';
import { useEffect, useState } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';

import { useAppLocale } from '@/app/providers/AppIntlProvider';
import { MultiLangField } from '@/components/shared/MultiLangField';
import { ReferencePickerField } from '@/components/shared/ReferencePickerField';
import { TaxonomyCascader, type TaxonomyNode } from '@/components/shared/TaxonomyCascader';
import { Label } from '@/components/ui/label';
import {
  AdminInfoFormSection,
  ComplianceFormSection,
} from '@/features/datasets/shared/AdminAndComplianceSections';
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
import { UnitgroupPickerDialog } from '@/features/datasets/unitgroups/UnitgroupPickerDialog';
import { normalizeFlowpropertySdkValidationDetails } from '@/pages/Flowproperties/sdkValidation';
import {
  createFlowproperties,
  createFlowpropertiesVersion,
  getFlowpropertyDetail,
  updateFlowproperties,
} from '@/services/flowproperties/api';
import {
  genFlowpropertyFromData,
  genFlowpropertyJsonOrdered,
} from '@/services/flowproperties/util';
import { initVersion } from '@/services/general/data';
import { formatDateTime, getLang } from '@/services/general/util';

import { FlowpropertyPickerDialog } from './FlowpropertyPickerDialog';

export interface FlowpropertyFormSheetProps {
  state: DatasetFormOpenState | null;
  onClose: () => void;
  onSaved: () => void;
}

const DEFAULT_REFS = [
  {
    sourceKey: 'ilcdFormat',
    path: ['administrativeInformation', 'dataEntryBy', 'common:referenceToDataSetFormat'],
  },
  {
    sourceKey: 'complianceNonProcess',
    path: [
      'modellingAndValidation',
      'complianceDeclarations',
      'compliance',
      'common:referenceToComplianceSystem',
    ],
  },
] as const;

const createEmptyFlowpropertyForm = () => ({
  flowPropertiesInformation: { dataSetInformation: {}, quantitativeReference: {} },
  modellingAndValidation: {
    dataSourcesTreatmentAndRepresentativeness: {},
    complianceDeclarations: { compliance: {} },
  },
  administrativeInformation: {
    dataEntryBy: { 'common:timeStamp': formatDateTime(new Date()) },
    publicationAndOwnership: { 'common:dataSetVersion': initVersion },
  },
});

export function FlowpropertyFormSheet({ state, onClose, onSaved }: FlowpropertyFormSheetProps) {
  const intl = useIntl();
  const { locale } = useAppLocale();
  const lang = getLang(locale);
  const [taxonomyOptions, setTaxonomyOptions] = useState<TaxonomyNode[]>([]);

  const ctrl = useDatasetFormController({
    state,
    defaultTab: 'flowPropertiesInformation',
    table: 'flowproperties',
    datasetType: 'flow property data set',
    importKey: 'flowPropertyDataSet',
    createEmpty: createEmptyFlowpropertyForm,
    parseFromRaw: (raw) => genFlowpropertyFromData(raw) as Record<string, any>,
    buildOrderedJson: genFlowpropertyJsonOrdered,
    loadDetail: getFlowpropertyDetail,
    createRecord: createFlowproperties,
    updateRecord: updateFlowproperties,
    createVersionRecord: createFlowpropertiesVersion,
    normalizeSdkDetails: normalizeFlowpropertySdkValidationDetails,
    defaultRefSeeds: DEFAULT_REFS,
    onSaved,
  });

  useEffect(() => {
    let active = true;
    void loadClassificationTaxonomy('FlowProperty', lang).then((nodes) => {
      if (active) setTaxonomyOptions(nodes);
    });
    return () => {
      active = false;
    };
  }, [lang]);

  const dataInfo = ctrl.formData.flowPropertiesInformation.dataSetInformation;
  const quantRef = ctrl.formData.flowPropertiesInformation.quantitativeReference ?? {};
  const dataSourceRef =
    ctrl.formData.modellingAndValidation?.dataSourcesTreatmentAndRepresentativeness
      ?.referenceToDataSource;
  const classSelection = formClassToTaxonomySelection(
    dataInfo.classificationInformation?.['common:classification']?.['common:class'],
    taxonomyOptions,
  );

  const titleByAction = {
    create: (
      <FormattedMessage
        id='pages.flowproperty.drawer.title.create'
        defaultMessage='Create Flow property'
      />
    ),
    edit: (
      <FormattedMessage
        id='pages.flowproperty.drawer.title.edit'
        defaultMessage='Edit Flow property'
      />
    ),
    copy: (
      <FormattedMessage
        id='pages.flowproperty.drawer.title.copy'
        defaultMessage='Copy Flow property'
      />
    ),
    createVersion: (
      <FormattedMessage
        id='pages.flowproperty.drawer.title.createVersion'
        defaultMessage='Create version'
      />
    ),
  };

  return (
    <DatasetFormShell
      languageState={state}
      open={Boolean(state)}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={state ? titleByAction[state.action] : ''}
      id={ctrl.datasetId}
      version={ctrl.currentVersion}
      nameValue={dataInfo['common:name']}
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
      validation={ctrl.validation}
      onCheckData={ctrl.handleCheckData}
      onSubmitReview={state?.action === 'edit' ? ctrl.handleSubmitReview : undefined}
      onSave={ctrl.handleSave}
      tabs={[
        {
          id: 'flowPropertiesInformation',
          label: (
            <FormattedMessage
              id='pages.FlowProperties.view.flowPropertiesInformation'
              defaultMessage='Flow property information'
            />
          ),
          hasError: ctrl.errorTabs.includes('flowPropertiesInformation'),
          content: (
            <FormSectionCard
              title={
                <FormattedMessage
                  id='pages.FlowProperties.view.flowPropertiesInformation.dataSetInformation'
                  defaultMessage='Data set information'
                />
              }
            >
              <FormGrid>
                <ValidationField name='name' className={FIELD_SPAN.full}>
                  <MultiLangField
                    required
                    idPrefix='fp-name'
                    label={intl.formatMessage({
                      id: 'pages.FlowProperties.view.flowPropertiesInformation.name',
                      defaultMessage: 'Name of flow property',
                    })}
                    value={dataInfo['common:name']}
                    onChange={(next) =>
                      ctrl.updateField(
                        ['flowPropertiesInformation', 'dataSetInformation', 'common:name'],
                        next,
                      )
                    }
                  />
                </ValidationField>

                <ValidationField name='synonyms' className={FIELD_SPAN.full}>
                  <MultiLangField
                    idPrefix='fp-synonyms'
                    label={intl.formatMessage({
                      id: 'pages.FlowProperties.view.flowPropertiesInformation.synonyms',
                      defaultMessage: 'Synonyms',
                    })}
                    value={dataInfo['common:synonyms']}
                    onChange={(next) =>
                      ctrl.updateField(
                        ['flowPropertiesInformation', 'dataSetInformation', 'common:synonyms'],
                        next,
                      )
                    }
                  />
                </ValidationField>

                <ValidationField
                  name='classification'
                  className={`${FIELD_SPAN.md} flex flex-col gap-1.5`}
                >
                  <Label>
                    <FormattedMessage
                      id='pages.FlowProperties.view.flowPropertiesInformation.classification'
                      defaultMessage='Classification'
                    />
                  </Label>
                  <TaxonomyCascader
                    options={taxonomyOptions}
                    value={classSelection}
                    onChange={(next) =>
                      ctrl.updateField(
                        [
                          'flowPropertiesInformation',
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

                <ValidationField name='referenceToReferenceUnitGroup' className={FIELD_SPAN.md}>
                  <ReferencePickerField
                    required
                    label={intl.formatMessage({
                      id: 'pages.FlowProperties.view.flowPropertiesInformation.referenceToReferenceUnitGroup',
                      defaultMessage: 'Reference unit',
                    })}
                    value={quantRef.referenceToReferenceUnitGroup}
                    onChange={(next) =>
                      ctrl.updateField(
                        [
                          'flowPropertiesInformation',
                          'quantitativeReference',
                          'referenceToReferenceUnitGroup',
                        ],
                        next ?? {},
                      )
                    }
                    onUpdateLatest={() =>
                      ctrl.updateReferenceToLatest(
                        'unitgroups',
                        [
                          'flowPropertiesInformation',
                          'quantitativeReference',
                          'referenceToReferenceUnitGroup',
                        ],
                        quantRef.referenceToReferenceUnitGroup,
                      )
                    }
                    renderPicker={({ open: pOpen, onClose: pClose, onSelect }) => (
                      <UnitgroupPickerDialog open={pOpen} onClose={pClose} onSelect={onSelect} />
                    )}
                  />
                </ValidationField>

                <ValidationField name='generalComment' className={FIELD_SPAN.full}>
                  <MultiLangField
                    multiline
                    idPrefix='fp-comment'
                    label={intl.formatMessage({
                      id: 'pages.FlowProperties.view.flowPropertiesInformation.generalComment',
                      defaultMessage: 'General comment on data set',
                    })}
                    value={dataInfo['common:generalComment']}
                    onChange={(next) =>
                      ctrl.updateField(
                        [
                          'flowPropertiesInformation',
                          'dataSetInformation',
                          'common:generalComment',
                        ],
                        next,
                      )
                    }
                  />
                </ValidationField>
              </FormGrid>
            </FormSectionCard>
          ),
        },
        {
          id: 'modellingAndValidation',
          label: (
            <FormattedMessage
              id='pages.FlowProperties.view.modellingAndValidation'
              defaultMessage='Modelling and validation'
            />
          ),
          hasError: ctrl.errorTabs.includes('modellingAndValidation'),
          content: (
            <div className='flex flex-col gap-4'>
              <FormSectionCard
                title={
                  <FormattedMessage
                    id='pages.FlowProperties.view.modellingAndValidation.referenceToDataSource'
                    defaultMessage='Data source'
                  />
                }
              >
                <ValidationField name='referenceToDataSource'>
                  <ReferencePickerField
                    label={intl.formatMessage({
                      id: 'pages.FlowProperties.view.modellingAndValidation.referenceToDataSource',
                      defaultMessage: 'Data source',
                    })}
                    value={dataSourceRef}
                    onChange={(next) =>
                      ctrl.updateField(
                        [
                          'modellingAndValidation',
                          'dataSourcesTreatmentAndRepresentativeness',
                          'referenceToDataSource',
                        ],
                        next ?? {},
                      )
                    }
                    onUpdateLatest={() =>
                      ctrl.updateReferenceToLatest(
                        'sources',
                        [
                          'modellingAndValidation',
                          'dataSourcesTreatmentAndRepresentativeness',
                          'referenceToDataSource',
                        ],
                        dataSourceRef,
                      )
                    }
                    renderPicker={({ open: pOpen, onClose: pClose, onSelect }) => (
                      <SourcePickerDialog open={pOpen} onClose={pClose} onSelect={onSelect} />
                    )}
                  />
                </ValidationField>
              </FormSectionCard>

              <ComplianceFormSection
                compliance={
                  ctrl.formData.modellingAndValidation?.complianceDeclarations?.compliance
                }
                onUpdate={ctrl.updateField}
              />
            </div>
          ),
        },
        {
          id: 'administrativeInformation',
          label: (
            <FormattedMessage
              id='pages.FlowProperties.view.administrativeInformation'
              defaultMessage='Administrative information'
            />
          ),
          hasError: ctrl.errorTabs.includes('administrativeInformation'),
          content: (
            <AdminInfoFormSection
              admin={ctrl.formData.administrativeInformation}
              onUpdate={ctrl.updateField}
              precedingTable='flowproperties'
              renderPrecedingPicker={({ open: pOpen, onClose: pClose, onSelect }) => (
                <FlowpropertyPickerDialog open={pOpen} onClose={pClose} onSelect={onSelect} />
              )}
              versionDisabled={state?.action === 'edit'}
            />
          ),
        },
      ]}
    />
  );
}
