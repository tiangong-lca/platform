import { ValidationField } from '@/features/datasets/shared/ValidationField';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import { toast } from 'sonner';

import { MultiLangField } from '@/components/shared/MultiLangField';
import {
  ReferencePickerField,
  type TidasReferenceValue,
} from '@/components/shared/ReferencePickerField';
import { TaxonomyCascader } from '@/components/shared/TaxonomyCascader';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import {
  buildProcessExchangesRequiredValidationDetails,
  buildProcessQuantitativeReferenceValidationDetails,
  normalizeProcessSdkValidationDetails,
} from '@/pages/Processes/sdkValidation';
import { initVersion } from '@/services/general/data';
import { getLang, getLangList, jsonToList } from '@/services/general/util';
import type { LCIAResultTable } from '@/services/lciaMethods/data';
import { serializeStaticLciaReport } from '@/services/lciaMethods/evidence';
import { LCIAResultCalculationWithEvidence } from '@/services/lciaMethods/util';
import {
  canRetainAllocationDraft,
  collectAllocationProblems,
} from '@/services/processes/allocation';
import {
  buildAnnualSupplyVolumeMultiLang,
  deriveAnnualSupplyVolumeSuffix,
  getAnnualSupplyVolumeDisplayNumericText,
  getAnnualSupplyVolumeLanguages,
} from '@/services/processes/annualSupplyOrProductionVolume';
import {
  createProcess,
  createProcessVersion,
  getProcessDetail,
  updateProcess,
} from '@/services/processes/api';
import type {
  ProcessComplianceItem,
  ProcessExchangeData,
  ProcessReviewItem,
} from '@/services/processes/data';
import { genProcessFromData, genProcessJsonOrdered } from '@/services/processes/util';
import { ContactPickerDialog } from '../contacts/ContactPickerDialog';
import { AISuggestionDialog } from '../shared/AISuggestionDialog';
import {
  DatasetFormShell,
  FIELD_SPAN,
  FormGrid,
  FormSectionCard,
  type DatasetTabSpec,
} from '../shared/DatasetFormShell';
import type { DatasetFormOpenState } from '../shared/DatasetListWorkbench';
import {
  formClassToTaxonomySelection,
  taxonomySelectionToFormClass,
  type LocalizedOption,
} from '../shared/datasetOptions';
import { useDatasetFormController, type DefaultRefSeed } from '../shared/useDatasetFormController';
import { SourcePickerDialog } from '../sources/SourcePickerDialog';
import { ProcessReferenceValue, useProcessReferences } from './processPresentation';
import { ProcessExchangeEditor } from './ProcessExchangeEditor';
import { ProcessSourceReferencesField } from './ProcessSourceReferencesField';
import { ProcessVariableParametersForm } from './ProcessVariableParameters';
import { ProcessLciaResultsTab } from './ProcessLciaResultsTab';
import {
  ProcessComplianceFormSection,
  ValidationReviewFormSection,
} from './ProcessReviewComplianceTabs';
import {
  COMPLETENESS_VALUE_OPTIONS,
  LCI_METHOD_APPROACH_OPTIONS,
  LCI_METHOD_PRINCIPLE_OPTIONS,
  LICENSE_TYPE_OPTIONS,
  PROCESS_TYPE_OF_DATASET_OPTIONS,
  PROCESS_WORKFLOW_PUBLICATION_OPTIONS,
} from './processOptions';

const PROCESS_DEFAULT_REFS: readonly DefaultRefSeed[] = [
  {
    sourceKey: 'ilcdFormat',
    path: ['administrativeInformation', 'dataEntryBy', 'common:referenceToDataSetFormat'],
  },
];

function createEmptyProcessForm(): Record<string, any> {
  return {
    processInformation: {
      dataSetInformation: {
        name: {
          baseName: [],
          treatmentStandardsRoutes: [],
          mixAndLocationTypes: [],
          functionalUnitFlowProperties: [],
        },
        'common:synonyms': [],
        classificationInformation: { 'common:classification': { 'common:class': undefined } },
        'common:generalComment': [],
      },
      time: { 'common:timeRepresentativenessDescription': [] },
      geography: {
        locationOfOperationSupplyOrProduction: {
          '@location': '',
          descriptionOfRestrictions: [],
        },
      },
      technology: {
        technologyDescriptionAndIncludedProcesses: [],
        technologicalApplicability: [],
      },
      mathematicalRelations: {
        modelDescription: [],
      },
    },
    modellingAndValidation: {
      LCIMethodAndAllocation: {
        deviationsFromLCIMethodPrinciple: [],
        deviationsFromLCIMethodApproaches: [],
        modellingConstants: [],
        deviationsFromModellingConstants: [],
      },
      dataSourcesTreatmentAndRepresentativeness: {
        dataCutOffAndCompletenessPrinciples: [],
        deviationsFromCutOffAndCompletenessPrinciples: [],
        dataSelectionAndCombinationPrinciples: [],
        deviationsFromSelectionAndCombinationPrinciples: [],
        dataTreatmentAndExtrapolationsPrinciples: [],
        deviationsFromTreatmentAndExtrapolationPrinciples: [],
        referenceToDataSource: [],
        annualSupplyOrProductionVolume: [],
        samplingProcedure: [],
        dataCollectionPeriod: [],
        uncertaintyAdjustments: [],
        useAdviceForDataSet: [],
      },
      completeness: {
        completenessOtherProblemField: [],
      },
      validation: { review: [] },
      complianceDeclarations: { compliance: [] },
    },
    administrativeInformation: {
      'common:commissionerAndGoal': {
        'common:project': [],
        'common:intendedApplications': [],
      },
      dataGenerator: {},
      dataEntryBy: {},
      publicationAndOwnership: {
        'common:dataSetVersion': initVersion,
        'common:copyright': false,
        'common:accessRestrictions': [],
      },
    },
    exchanges: { exchange: [] },
    LCIAResults: { LCIAResult: [] },
  };
}

function ProcessSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly LocalizedOption[];
  onChange: (next: string) => void;
}) {
  const intl = useIntl();
  return (
    <div className='space-y-1.5'>
      <Label>{label}</Label>
      <Select
        value={value || '__empty__'}
        onValueChange={(next) => onChange(next === '__empty__' ? '' : next)}
      >
        <SelectTrigger className='h-9' aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value='__empty__'>-</SelectItem>
          {options.map((opt) => (
            <SelectItem key={opt.value} value={opt.value}>
              {intl.formatMessage({ id: opt.id, defaultMessage: opt.defaultMessage })}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export interface ProcessFormSheetProps {
  state: DatasetFormOpenState | null;
  presentation?: 'sheet' | 'page';
  hideReviewAction?: boolean;
  onClose: () => void;
  onSaved: () => void;
}

export function ProcessFormSheet({
  state,
  presentation = 'sheet',
  hideReviewAction = false,
  onClose,
  onSaved,
}: ProcessFormSheetProps) {
  const intl = useIntl();
  const lang = getLang(intl.locale);
  const [recalculating, setRecalculating] = useState(false);
  const { locations, taxonomyOptions, classificationPending, locationPending } =
    useProcessReferences(lang);
  const originalExchangesRef = useRef<ProcessExchangeData[] | undefined>(undefined);
  const ctrl = useDatasetFormController({
    state,
    defaultTab: 'processInformation',
    table: 'processes',
    datasetType: 'process data set',
    importKey: 'processDataSet',
    createEmpty: createEmptyProcessForm,
    parseFromRaw: (raw) => {
      const parsed = genProcessFromData(raw);
      originalExchangesRef.current = jsonToList(
        parsed.exchanges?.exchange,
      ) as ProcessExchangeData[];
      return parsed;
    },
    buildOrderedJson: genProcessJsonOrdered,
    loadDetail: (id, version) => getProcessDetail(id, version, { fallbackToLatest: false }),
    createRecord: (id, data) => createProcess(id, data),
    updateRecord: async (id, version, data) => {
      const currentExchanges = jsonToList(data.exchanges?.exchange) as ProcessExchangeData[];
      const problems = collectAllocationProblems(currentExchanges);
      const allocationDraft =
        problems.length > 0 &&
        canRetainAllocationDraft(originalExchangesRef.current, currentExchanges);
      const result = await updateProcess(
        id,
        version,
        data,
        undefined,
        allocationDraft ? { allocationDraft: true } : undefined,
      );
      if (allocationDraft && !result?.error) {
        toast.warning(
          intl.formatMessage({
            id: 'pages.process.allocation.draftRetained',
            defaultMessage:
              'Saved as a draft with existing allocation issues. Repair these before validation, review or calculation.',
          }),
        );
      }
      return result;
    },
    createVersionRecord: (id, sourceVersion, data) => createProcessVersion(id, sourceVersion, data),
    normalizeSdkDetails: (issues, orderedJson) =>
      normalizeProcessSdkValidationDetails(issues as never[], orderedJson),
    getExtraSdkDetails: (formData) => [
      ...buildProcessExchangesRequiredValidationDetails(formData),
      ...buildProcessQuantitativeReferenceValidationDetails(formData),
    ],
    defaultRefSeeds: PROCESS_DEFAULT_REFS,
    onSaved,
  });

  const autoCheckKey =
    state?.required && state.action === 'edit' ? `${state.id}:${state.version}` : '';
  const autoChecked = useRef('');
  const [autoCheckState, setAutoCheckState] = useState('pending');
  useEffect(() => {
    if (!autoCheckKey) {
      autoChecked.current = '';
      return;
    }
    if (!ctrl.ready || autoChecked.current === autoCheckKey) return;
    autoChecked.current = autoCheckKey;
    let active = true;
    setAutoCheckState('pending');
    void ctrl.handleCheckData().finally(() => {
      if (active) setAutoCheckState('settled');
    });
    return () => {
      active = false;
    };
    // The exact record and readiness own automatic checks, independent of locale changes.
  }, [autoCheckKey, ctrl.ready]);

  const info = ctrl.formData.processInformation;
  const dataInfo = info.dataSetInformation;
  const mod = ctrl.formData.modellingAndValidation ?? {};
  const lci = mod.LCIMethodAndAllocation ?? {};
  const ds = mod.dataSourcesTreatmentAndRepresentativeness ?? {};
  const admin = ctrl.formData.administrativeInformation;
  const comm = admin['common:commissionerAndGoal'] ?? {};
  const entry = admin.dataEntryBy;
  const pub = admin.publicationAndOwnership ?? {};
  const exchanges = jsonToList(ctrl.formData.exchanges?.exchange) as ProcessExchangeData[];
  const lciaResults = jsonToList(ctrl.formData.LCIAResults?.LCIAResult) as LCIAResultTable[];
  const dataSourcesList = jsonToList(ds.referenceToDataSource) as TidasReferenceValue[];

  const annualVolumeNumeric = getAnnualSupplyVolumeDisplayNumericText(
    ds.annualSupplyOrProductionVolume,
    lang,
  );
  const annualVolumeSuffix = useMemo(
    () => deriveAnnualSupplyVolumeSuffix({ exchangeDataSource: exchanges, lang }),
    [exchanges, lang],
  );

  const handleRecalculateLcia = async () => {
    setRecalculating(true);
    try {
      const calc = await LCIAResultCalculationWithEvidence(exchanges);
      ctrl.setFormData((prev) => ({
        ...prev,
        LCIAResults: {
          LCIAResult: calc.results,
          'common:other': serializeStaticLciaReport(calc.report),
        },
      }));
    } finally {
      setRecalculating(false);
    }
  };

  const renderMultiLang = (
    label: string,
    value: unknown,
    path: readonly string[],
    opts?: { multiline?: boolean; required?: boolean },
  ) => (
    <MultiLangField
      fieldKey={path.join('.')}
      label={label}
      value={getLangList(value)}
      onChange={(next) => ctrl.updateField(path, next)}
      multiline={opts?.multiline}
      required={opts?.required}
    />
  );

  const renderSelect = (
    label: string,
    value: unknown,
    path: readonly string[],
    options: readonly LocalizedOption[],
  ) => (
    <ProcessSelect
      label={label}
      value={typeof value === 'string' ? value : ''}
      options={options}
      onChange={(next) => ctrl.updateField(path, next)}
    />
  );

  const renderContactRef = (
    label: string,
    path: readonly string[],
    value: TidasReferenceValue | undefined,
  ) => (
    <ReferencePickerField
      label={label}
      value={value}
      onChange={(next) => ctrl.updateField(path, next ?? undefined)}
      onUpdateLatest={() => ctrl.updateReferenceToLatest('contacts', path, value)}
      renderPicker={({ open, onClose: closePicker, onSelect }) => (
        <ContactPickerDialog open={open} onClose={closePicker} onSelect={onSelect} />
      )}
    />
  );

  const renderSourceRef = (
    label: string,
    path: readonly string[],
    value: TidasReferenceValue | undefined,
  ) => (
    <ReferencePickerField
      label={label}
      value={value}
      onChange={(next) => ctrl.updateField(path, next ?? undefined)}
      onUpdateLatest={() => ctrl.updateReferenceToLatest('sources', path, value)}
      renderPicker={({ open, onClose: closePicker, onSelect }) => (
        <SourcePickerDialog open={open} onClose={closePicker} onSelect={onSelect} />
      )}
    />
  );

  const titleByAction = {
    create: intl.formatMessage({
      id: 'pages.process.drawer.title.create',
      defaultMessage: 'Create process',
    }),
    edit: intl.formatMessage({
      id: 'pages.process.drawer.title.edit',
      defaultMessage: 'Edit process',
    }),
    copy: intl.formatMessage({
      id: 'pages.process.drawer.title.copy',
      defaultMessage: 'Copy process',
    }),
    createVersion: intl.formatMessage({
      id: 'pages.process.drawer.title.createVersion',
      defaultMessage: 'Create Version',
    }),
  };

  const tabs: DatasetTabSpec[] = [
    {
      id: 'processInformation',
      label: intl.formatMessage({
        id: 'pages.process.view.processInformation',
        defaultMessage: 'Process information',
      }),
      hasError: ctrl.errorTabs.includes('processInformation'),
      content: (
        <div className='space-y-4'>
          <FormSectionCard
            title={intl.formatMessage({
              id: 'pages.detail.processName',
              defaultMessage: 'Process name',
            })}
          >
            <FormGrid>
              <ValidationField name='baseName' className={FIELD_SPAN.full}>
                {renderMultiLang(
                  intl.formatMessage({
                    id: 'pages.process.view.processInformation.baseName',
                    defaultMessage: 'Base name',
                  }),
                  dataInfo.name?.baseName,
                  ['processInformation', 'dataSetInformation', 'name', 'baseName'],
                  { required: true },
                )}
              </ValidationField>
              <ValidationField name='treatmentStandardsRoutes' className={FIELD_SPAN.md}>
                {renderMultiLang(
                  intl.formatMessage({
                    id: 'pages.process.view.processInformation.treatmentStandardsRoutes',
                    defaultMessage: 'Treatment, standards, routes',
                  }),
                  dataInfo.name?.treatmentStandardsRoutes,
                  ['processInformation', 'dataSetInformation', 'name', 'treatmentStandardsRoutes'],
                  { required: true },
                )}
              </ValidationField>
              <ValidationField name='mixAndLocationTypes' className={FIELD_SPAN.md}>
                {renderMultiLang(
                  intl.formatMessage({
                    id: 'pages.process.view.processInformation.mixAndLocationTypes',
                    defaultMessage: 'Mix and location types',
                  }),
                  dataInfo.name?.mixAndLocationTypes,
                  ['processInformation', 'dataSetInformation', 'name', 'mixAndLocationTypes'],
                  { required: true },
                )}
              </ValidationField>
              <ValidationField name='functionalUnitFlowProperties' className={FIELD_SPAN.full}>
                {renderMultiLang(
                  intl.formatMessage({
                    id: 'pages.process.view.processInformation.functionalUnitFlowProperties',
                    defaultMessage: 'Quantitative product or process properties',
                  }),
                  dataInfo.name?.functionalUnitFlowProperties,
                  [
                    'processInformation',
                    'dataSetInformation',
                    'name',
                    'functionalUnitFlowProperties',
                  ],
                )}
              </ValidationField>
            </FormGrid>
          </FormSectionCard>
          <FormSectionCard
            title={intl.formatMessage({
              id: 'pages.detail.classificationIdentity',
              defaultMessage: 'Classification and identifiers',
            })}
          >
            <FormGrid>
              <ValidationField
                name='classification'
                className={`${FIELD_SPAN.full} flex flex-col gap-1.5`}
              >
                <Label>
                  {intl.formatMessage({
                    id: 'pages.process.view.processInformation.classification',
                    defaultMessage: 'Classification',
                  })}
                </Label>
                <div
                  role='group'
                  aria-label={intl.formatMessage({
                    id: 'pages.contact.classification',
                    defaultMessage: 'Classification',
                  })}
                >
                  <ProcessReferenceValue
                    kind='classification'
                    lang={lang}
                    pending={classificationPending}
                  >
                    <TaxonomyCascader
                      options={taxonomyOptions}
                      value={formClassToTaxonomySelection(
                        dataInfo.classificationInformation?.['common:classification']?.[
                          'common:class'
                        ],
                        taxonomyOptions,
                      )}
                      onChange={(sel) =>
                        ctrl.updateField(
                          [
                            'processInformation',
                            'dataSetInformation',
                            'classificationInformation',
                            'common:classification',
                            'common:class',
                          ],
                          taxonomySelectionToFormClass(sel),
                        )
                      }
                    />
                  </ProcessReferenceValue>
                </div>
              </ValidationField>
              <ValidationField
                name='synonyms'
                data-testid='process-synonyms-card'
                className={FIELD_SPAN.wide}
              >
                {renderMultiLang(
                  intl.formatMessage({
                    id: 'pages.process.view.processInformation.synonyms',
                    defaultMessage: 'Synonyms',
                  }),
                  dataInfo['common:synonyms'],
                  ['processInformation', 'dataSetInformation', 'common:synonyms'],
                )}
              </ValidationField>
              <ValidationField
                name='identifierOfSubDataSet'
                className={`${FIELD_SPAN.third} flex flex-col gap-1.5`}
              >
                <Label htmlFor='process-sub-id'>
                  {intl.formatMessage({
                    id: 'pages.process.view.processInformation.identifierOfSubDataSet',
                    defaultMessage: 'Identifier of sub-data set',
                  })}
                </Label>
                <Input
                  id='process-sub-id'
                  spellCheck={false}
                  value={dataInfo.identifierOfSubDataSet ?? ''}
                  onChange={(e) =>
                    ctrl.updateField(
                      ['processInformation', 'dataSetInformation', 'identifierOfSubDataSet'],
                      e.target.value,
                    )
                  }
                />
              </ValidationField>
            </FormGrid>
          </FormSectionCard>
          <FormSectionCard
            title={intl.formatMessage({
              id: 'pages.detail.timeAndGeography',
              defaultMessage: 'Time and geography',
            })}
          >
            <FormGrid>
              <ValidationField
                name='referenceYear'
                className={`${FIELD_SPAN.year} flex flex-col gap-1.5`}
              >
                <Label htmlFor='process-ref-year'>
                  {intl.formatMessage({
                    id: 'pages.process.view.processInformation.referenceYear',
                    defaultMessage: 'Reference year',
                  })}
                </Label>
                <Input
                  id='process-ref-year'
                  inputMode='numeric'
                  value={String(info.time?.['common:referenceYear'] ?? '')}
                  onChange={(e) =>
                    ctrl.updateField(
                      ['processInformation', 'time', 'common:referenceYear'],
                      e.target.value,
                    )
                  }
                />
              </ValidationField>
              <ValidationField
                name='dataSetValidUntil'
                className={`${FIELD_SPAN.year} flex flex-col gap-1.5`}
              >
                <Label htmlFor='process-valid-until'>
                  {intl.formatMessage({
                    id: 'pages.process.view.processInformation.dataSetValidUntil',
                    defaultMessage: 'Data set valid until:',
                  })}
                </Label>
                <Input
                  id='process-valid-until'
                  inputMode='numeric'
                  value={String(info.time?.['common:dataSetValidUntil'] ?? '')}
                  onChange={(e) =>
                    ctrl.updateField(
                      ['processInformation', 'time', 'common:dataSetValidUntil'],
                      e.target.value,
                    )
                  }
                />
              </ValidationField>
              <ValidationField
                name='location'
                className={`${FIELD_SPAN.location} flex flex-col gap-1.5`}
              >
                <Label htmlFor='process-location-select'>
                  {intl.formatMessage({
                    id: 'pages.process.view.processInformation.location',
                    defaultMessage: 'Location',
                  })}
                </Label>
                <ProcessReferenceValue kind='location' lang={lang} pending={locationPending}>
                  <Select
                    value={
                      typeof info.geography?.locationOfOperationSupplyOrProduction?.[
                        '@location'
                      ] === 'string'
                        ? info.geography.locationOfOperationSupplyOrProduction['@location'] ||
                          '__empty__'
                        : '__empty__'
                    }
                    onValueChange={(next) =>
                      ctrl.updateField(
                        [
                          'processInformation',
                          'geography',
                          'locationOfOperationSupplyOrProduction',
                          '@location',
                        ],
                        next === '__empty__' ? '' : next,
                      )
                    }
                  >
                    <SelectTrigger
                      id='process-location-select'
                      aria-label={intl.formatMessage({
                        id: 'pages.process.view.processInformation.location',
                        defaultMessage: 'Location',
                      })}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value='__empty__'>-</SelectItem>
                      {locations.map((loc) => (
                        <SelectItem key={loc.value} value={loc.value}>
                          {loc.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </ProcessReferenceValue>
              </ValidationField>
              <ValidationField name='timeRepresentativenessDescription' className={FIELD_SPAN.full}>
                {renderMultiLang(
                  intl.formatMessage({
                    id: 'pages.process.view.processInformation.timeRepresentativenessDescription',
                    defaultMessage: 'Time representativeness description',
                  }),
                  info.time?.['common:timeRepresentativenessDescription'],
                  ['processInformation', 'time', 'common:timeRepresentativenessDescription'],
                  { multiline: true },
                )}
              </ValidationField>
              <ValidationField name='descriptionOfRestrictions' className={FIELD_SPAN.full}>
                {renderMultiLang(
                  intl.formatMessage({
                    id: 'pages.process.view.processInformation.descriptionOfRestrictions',
                    defaultMessage: 'Geographical representativeness description',
                  }),
                  info.geography?.locationOfOperationSupplyOrProduction?.descriptionOfRestrictions,
                  [
                    'processInformation',
                    'geography',
                    'locationOfOperationSupplyOrProduction',
                    'descriptionOfRestrictions',
                  ],
                  { multiline: true },
                )}
              </ValidationField>
            </FormGrid>
          </FormSectionCard>
          <FormSectionCard
            title={intl.formatMessage({
              id: 'pages.detail.additional',
              defaultMessage: 'Additional information',
            })}
          >
            {' '}
            <FormGrid>
              <ValidationField name='generalComment' className={FIELD_SPAN.full}>
                {renderMultiLang(
                  intl.formatMessage({
                    id: 'pages.process.view.processInformation.generalComment',
                    defaultMessage: 'General comment on data set',
                  }),
                  dataInfo['common:generalComment'],
                  ['processInformation', 'dataSetInformation', 'common:generalComment'],
                  { multiline: true, required: true },
                )}
              </ValidationField>
              <ValidationField name='referenceToExternalDocumentation' className={FIELD_SPAN.full}>
                {renderSourceRef(
                  intl.formatMessage({
                    id: 'pages.process.view.processInformation.referenceToExternalDocumentation',
                    defaultMessage: 'Data set LCA report, background info',
                  }),
                  ['processInformation', 'dataSetInformation', 'referenceToExternalDocumentation'],
                  dataInfo.referenceToExternalDocumentation,
                )}
              </ValidationField>
              <ValidationField
                className={FIELD_SPAN.full}
                name='technologyDescriptionAndIncludedProcesses'
              >
                {renderMultiLang(
                  intl.formatMessage({
                    id: 'pages.process.view.processInformation.technologyDescriptionAndIncludedProcesses',
                    defaultMessage: 'Technology description including background system',
                  }),
                  info.technology?.technologyDescriptionAndIncludedProcesses,
                  ['processInformation', 'technology', 'technologyDescriptionAndIncludedProcesses'],
                  { multiline: true, required: true },
                )}
              </ValidationField>
              <ValidationField className={FIELD_SPAN.full} name='technologicalApplicability'>
                {renderMultiLang(
                  intl.formatMessage({
                    id: 'pages.process.view.processInformation.technologicalApplicability',
                    defaultMessage: 'Technical purpose of product or process',
                  }),
                  info.technology?.technologicalApplicability,
                  ['processInformation', 'technology', 'technologicalApplicability'],
                  { multiline: true },
                )}
              </ValidationField>
              <ValidationField className={FIELD_SPAN.md} name='referenceToTechnologyPictogramme'>
                {renderSourceRef(
                  intl.formatMessage({
                    id: 'pages.process.view.processInformation.referenceToTechnologyPictogramme',
                    defaultMessage: 'Technology pictogram',
                  }),
                  ['processInformation', 'technology', 'referenceToTechnologyPictogramme'],
                  info.technology?.referenceToTechnologyPictogramme,
                )}
              </ValidationField>
              <ValidationField
                className={FIELD_SPAN.md}
                name='referenceToTechnologyFlowDiagrammOrPicture'
              >
                {renderSourceRef(
                  intl.formatMessage({
                    id: 'pages.process.view.processInformation.referenceToTechnologyFlowDiagrammOrPicture',
                    defaultMessage: 'Flow diagram(s) or picture(s)',
                  }),
                  [
                    'processInformation',
                    'technology',
                    'referenceToTechnologyFlowDiagrammOrPicture',
                  ],
                  info.technology?.referenceToTechnologyFlowDiagrammOrPicture,
                )}
              </ValidationField>
            </FormGrid>
          </FormSectionCard>

          <FormSectionCard
            title={intl.formatMessage({
              id: 'pages.process.view.processInformation.mathematicalRelations',
              defaultMessage: 'Mathematical model',
            })}
          >
            <ValidationField name='modelDescription'>
              {renderMultiLang(
                intl.formatMessage({
                  id: 'pages.process.view.processInformation.modelDescription',
                  defaultMessage: 'Model description',
                }),
                info.mathematicalRelations?.modelDescription,
                ['processInformation', 'mathematicalRelations', 'modelDescription'],
                { multiline: true },
              )}
            </ValidationField>
            <ProcessVariableParametersForm
              value={info.mathematicalRelations?.variableParameter}
              disabled={ctrl.saving || ctrl.checking || ctrl.submittingReview}
              onChange={(next) =>
                ctrl.updateField(
                  ['processInformation', 'mathematicalRelations', 'variableParameter'],
                  next,
                )
              }
            />
          </FormSectionCard>
        </div>
      ),
    },
    {
      id: 'modellingAndValidation',
      label: intl.formatMessage({
        id: 'pages.process.view.modellingAndValidation',
        defaultMessage: 'Modelling and validation',
      }),
      hasError: ctrl.errorTabs.includes('modellingAndValidation'),
      content: (
        <div className='space-y-4'>
          <FormSectionCard
            title={intl.formatMessage({
              id: 'pages.process.view.modellingAndValidation.lCIMethodAndAllocation',
              defaultMessage: 'LCI method and allocation',
            })}
          >
            <div className='grid grid-cols-1 gap-4 @xl/section:grid-cols-2'>
              <ValidationField name='typeOfDataSet'>
                {renderSelect(
                  intl.formatMessage({
                    id: 'pages.process.view.modellingAndValidation.typeOfDataSet',
                    defaultMessage: 'Dataset type',
                  }),
                  lci.typeOfDataSet,
                  ['modellingAndValidation', 'LCIMethodAndAllocation', 'typeOfDataSet'],
                  PROCESS_TYPE_OF_DATASET_OPTIONS,
                )}
              </ValidationField>
              <ValidationField name='lCIMethodPrinciple'>
                {renderSelect(
                  intl.formatMessage({
                    id: 'pages.process.view.modellingAndValidation.lCIMethodPrinciple',
                    defaultMessage: 'LCI method principle',
                  }),
                  lci.LCIMethodPrinciple,
                  ['modellingAndValidation', 'LCIMethodAndAllocation', 'LCIMethodPrinciple'],
                  LCI_METHOD_PRINCIPLE_OPTIONS,
                )}
              </ValidationField>
            </div>
            <ValidationField name='lCIMethodApproaches'>
              {renderSelect(
                intl.formatMessage({
                  id: 'pages.process.view.modellingAndValidation.lCIMethodApproaches',
                  defaultMessage: 'LCI method approaches',
                }),
                lci.LCIMethodApproaches,
                ['modellingAndValidation', 'LCIMethodAndAllocation', 'LCIMethodApproaches'],
                LCI_METHOD_APPROACH_OPTIONS,
              )}
            </ValidationField>
            <ValidationField name='deviationsFromLCIMethodPrinciple'>
              {renderMultiLang(
                intl.formatMessage({
                  id: 'pages.process.view.modellingAndValidation.deviationsFromLCIMethodPrinciple',
                  defaultMessage: 'Deviation from LCI method principle / explanations',
                }),
                lci.deviationsFromLCIMethodPrinciple,
                [
                  'modellingAndValidation',
                  'LCIMethodAndAllocation',
                  'deviationsFromLCIMethodPrinciple',
                ],
                { multiline: true },
              )}
            </ValidationField>
            <ValidationField name='modellingConstants'>
              {renderMultiLang(
                intl.formatMessage({
                  id: 'pages.process.view.modellingAndValidation.modellingConstants',
                  defaultMessage: 'Modelling constants',
                }),
                lci.modellingConstants,
                ['modellingAndValidation', 'LCIMethodAndAllocation', 'modellingConstants'],
                { multiline: true },
              )}
            </ValidationField>
            <ValidationField name='referenceToLCAMethodDetails'>
              {renderSourceRef(
                intl.formatMessage({
                  id: 'pages.process.view.modellingAndValidation.referenceToLCAMethodDetails',
                  defaultMessage: 'LCA methodology report',
                }),
                ['modellingAndValidation', 'LCIMethodAndAllocation', 'referenceToLCAMethodDetails'],
                lci.referenceToLCAMethodDetails,
              )}
            </ValidationField>
          </FormSectionCard>

          <FormSectionCard
            title={intl.formatMessage({
              id: 'pages.process.view.modellingAndValidation.dataSourcesTreatmentAndRepresentativeness',
              defaultMessage: 'Data sources, treatment, and representativeness',
            })}
          >
            <ValidationField name='dataCutOffAndCompletenessPrinciples'>
              {renderMultiLang(
                intl.formatMessage({
                  id: 'pages.process.view.modellingAndValidation.dataCutOffAndCompletenessPrinciples',
                  defaultMessage: 'Data cut-off and completeness principles',
                }),
                ds.dataCutOffAndCompletenessPrinciples,
                [
                  'modellingAndValidation',
                  'dataSourcesTreatmentAndRepresentativeness',
                  'dataCutOffAndCompletenessPrinciples',
                ],
                { multiline: true, required: true },
              )}
            </ValidationField>
            <ValidationField name='dataSelectionAndCombinationPrinciples'>
              {renderMultiLang(
                intl.formatMessage({
                  id: 'pages.process.view.modellingAndValidation.dataSelectionAndCombinationPrinciples',
                  defaultMessage: 'Data selection and combination principles',
                }),
                ds.dataSelectionAndCombinationPrinciples,
                [
                  'modellingAndValidation',
                  'dataSourcesTreatmentAndRepresentativeness',
                  'dataSelectionAndCombinationPrinciples',
                ],
                { multiline: true },
              )}
            </ValidationField>
            <ValidationField name='dataTreatmentAndExtrapolationsPrinciples'>
              {renderMultiLang(
                intl.formatMessage({
                  id: 'pages.process.view.modellingAndValidation.dataTreatmentAndExtrapolationsPrinciples',
                  defaultMessage: 'Data treatment and extrapolations principles',
                }),
                ds.dataTreatmentAndExtrapolationsPrinciples,
                [
                  'modellingAndValidation',
                  'dataSourcesTreatmentAndRepresentativeness',
                  'dataTreatmentAndExtrapolationsPrinciples',
                ],
                { multiline: true },
              )}
            </ValidationField>
            <ValidationField name='referenceToDataHandlingPrinciples'>
              {renderSourceRef(
                intl.formatMessage({
                  id: 'pages.process.view.modellingAndValidation.referenceToDataHandlingPrinciples',
                  defaultMessage: 'Data handling report',
                }),
                [
                  'modellingAndValidation',
                  'dataSourcesTreatmentAndRepresentativeness',
                  'referenceToDataHandlingPrinciples',
                ],
                ds.referenceToDataHandlingPrinciples,
              )}
            </ValidationField>
            <ValidationField name='referenceToDataSource'>
              <ProcessSourceReferencesField
                value={dataSourcesList}
                label={intl.formatMessage({
                  id: 'pages.process.view.modellingAndValidation.referenceToDataSource',
                  defaultMessage: 'Data source(s) used for this data set',
                })}
                disabled={ctrl.saving || ctrl.checking || ctrl.submittingReview}
                onChange={(next) =>
                  ctrl.updateField(
                    [
                      'modellingAndValidation',
                      'dataSourcesTreatmentAndRepresentativeness',
                      'referenceToDataSource',
                    ],
                    next,
                  )
                }
              />
            </ValidationField>
            <div className='grid grid-cols-1 gap-4 @xl/section:grid-cols-2'>
              <ValidationField name='percentageSupplyOrProductionCovered' className='space-y-1.5'>
                <Label htmlFor='process-supply-covered'>
                  {intl.formatMessage({
                    id: 'pages.process.view.modellingAndValidation.percentageSupplyOrProductionCovered',
                    defaultMessage: 'Percentage supply or production covered',
                  })}
                </Label>
                <Input
                  id='process-supply-covered'
                  value={
                    typeof ds.percentageSupplyOrProductionCovered === 'string' ||
                    typeof ds.percentageSupplyOrProductionCovered === 'number'
                      ? String(ds.percentageSupplyOrProductionCovered)
                      : ''
                  }
                  onChange={(e) =>
                    ctrl.updateField(
                      [
                        'modellingAndValidation',
                        'dataSourcesTreatmentAndRepresentativeness',
                        'percentageSupplyOrProductionCovered',
                      ],
                      e.target.value,
                    )
                  }
                />
              </ValidationField>
              <ValidationField name='annualSupplyOrProductionVolume' className='space-y-1.5'>
                <Label htmlFor='process-annual-volume'>
                  {intl.formatMessage({
                    id: 'pages.process.view.modellingAndValidation.annualSupplyOrProductionVolume',
                    defaultMessage: 'Annual supply or production volume',
                  })}
                  {annualVolumeSuffix ? ` (${annualVolumeSuffix})` : ''}
                </Label>
                <Input
                  id='process-annual-volume'
                  value={annualVolumeNumeric}
                  onChange={(e) => {
                    const langs = getAnnualSupplyVolumeLanguages(
                      ds.annualSupplyOrProductionVolume,
                      lang,
                    );
                    const nextMultiLang = buildAnnualSupplyVolumeMultiLang(
                      e.target.value,
                      (l) =>
                        deriveAnnualSupplyVolumeSuffix({ exchangeDataSource: exchanges, lang: l }),
                      langs,
                    );
                    ctrl.updateField(
                      [
                        'modellingAndValidation',
                        'dataSourcesTreatmentAndRepresentativeness',
                        'annualSupplyOrProductionVolume',
                      ],
                      nextMultiLang,
                    );
                  }}
                />
              </ValidationField>
            </div>
            <ValidationField name='samplingProcedure'>
              {renderMultiLang(
                intl.formatMessage({
                  id: 'pages.process.view.modellingAndValidation.samplingProcedure',
                  defaultMessage: 'Sampling procedure',
                }),
                ds.samplingProcedure,
                [
                  'modellingAndValidation',
                  'dataSourcesTreatmentAndRepresentativeness',
                  'samplingProcedure',
                ],
                { multiline: true },
              )}
            </ValidationField>
            <ValidationField name='dataCollectionPeriod'>
              {renderMultiLang(
                intl.formatMessage({
                  id: 'pages.process.view.modellingAndValidation.dataCollectionPeriod',
                  defaultMessage: 'Data collection period',
                }),
                ds.dataCollectionPeriod,
                [
                  'modellingAndValidation',
                  'dataSourcesTreatmentAndRepresentativeness',
                  'dataCollectionPeriod',
                ],
              )}
            </ValidationField>
            <ValidationField name='uncertaintyAdjustments'>
              {renderMultiLang(
                intl.formatMessage({
                  id: 'pages.process.view.modellingAndValidation.uncertaintyAdjustments',
                  defaultMessage: 'Uncertainty adjustments',
                }),
                ds.uncertaintyAdjustments,
                [
                  'modellingAndValidation',
                  'dataSourcesTreatmentAndRepresentativeness',
                  'uncertaintyAdjustments',
                ],
                { multiline: true },
              )}
            </ValidationField>
            <ValidationField name='useAdviceForDataSet'>
              {renderMultiLang(
                intl.formatMessage({
                  id: 'pages.process.view.modellingAndValidation.useAdviceForDataSet',
                  defaultMessage: 'Use advice for data set',
                }),
                ds.useAdviceForDataSet,
                [
                  'modellingAndValidation',
                  'dataSourcesTreatmentAndRepresentativeness',
                  'useAdviceForDataSet',
                ],
                { multiline: true },
              )}
            </ValidationField>
          </FormSectionCard>

          <FormSectionCard
            title={intl.formatMessage({
              id: 'pages.process.view.modellingAndValidation.completeness',
              defaultMessage: 'Completeness',
            })}
          >
            <ValidationField name='completeness'>
              {renderSelect(
                intl.formatMessage({
                  id: 'pages.process.view.modellingAndValidation.completeness',
                  defaultMessage: 'Completeness',
                }),
                mod.completeness?.completenessProductModel,
                ['modellingAndValidation', 'completeness', 'completenessProductModel'],
                COMPLETENESS_VALUE_OPTIONS,
              )}
            </ValidationField>
            <ValidationField name='completenessOtherProblemField'>
              {renderMultiLang(
                intl.formatMessage({
                  id: 'pages.process.view.modellingAndValidation.completenessOtherProblemField',
                  defaultMessage: 'Completeness other problem field(s)',
                }),
                mod.completeness?.completenessOtherProblemField,
                ['modellingAndValidation', 'completeness', 'completenessOtherProblemField'],
                { multiline: true },
              )}
            </ValidationField>
          </FormSectionCard>
        </div>
      ),
    },
    {
      id: 'administrativeInformation',
      label: intl.formatMessage({
        id: 'pages.process.view.administrativeInformation',
        defaultMessage: 'Administrative information',
      }),
      hasError: ctrl.errorTabs.includes('administrativeInformation'),
      content: (
        <div className='space-y-4'>
          <FormSectionCard
            title={intl.formatMessage({
              id: 'pages.detail.commission',
              defaultMessage: 'Commission and purpose',
            })}
          >
            <ValidationField name='referenceToCommissioner'>
              {renderContactRef(
                intl.formatMessage({
                  id: 'pages.process.view.administrativeInformation.referenceToCommissioner',
                  defaultMessage: 'Commissioner of data set',
                }),
                [
                  'administrativeInformation',
                  'common:commissionerAndGoal',
                  'common:referenceToCommissioner',
                ],
                comm['common:referenceToCommissioner'],
              )}
            </ValidationField>
            <ValidationField name='project'>
              {renderMultiLang(
                intl.formatMessage({
                  id: 'pages.process.view.administrativeInformation.project',
                  defaultMessage: 'Project',
                }),
                comm['common:project'],
                ['administrativeInformation', 'common:commissionerAndGoal', 'common:project'],
              )}
            </ValidationField>
            <ValidationField name='intendedApplications'>
              {renderMultiLang(
                intl.formatMessage({
                  id: 'pages.process.view.administrativeInformation.intendedApplications',
                  defaultMessage: 'Intended applications',
                }),
                comm['common:intendedApplications'],
                [
                  'administrativeInformation',
                  'common:commissionerAndGoal',
                  'common:intendedApplications',
                ],
                { multiline: true, required: true },
              )}
            </ValidationField>
            <ValidationField name='referenceToPersonOrEntityGeneratingTheDataSet'>
              {renderContactRef(
                intl.formatMessage({
                  id: 'pages.process.view.administrativeInformation.RreferenceToPersonOrEntityGeneratingTheDataSet',
                  defaultMessage: 'Data set generator / modeller',
                }),
                [
                  'administrativeInformation',
                  'dataGenerator',
                  'common:referenceToPersonOrEntityGeneratingTheDataSet',
                ],
                admin.dataGenerator?.['common:referenceToPersonOrEntityGeneratingTheDataSet'],
              )}
            </ValidationField>
          </FormSectionCard>

          <FormSectionCard
            title={intl.formatMessage({
              id: 'pages.process.view.administrativeInformation.dataEntryBy',
              defaultMessage: 'Data entry by',
            })}
          >
            <ValidationField name='referenceToDataSetFormat'>
              {renderSourceRef(
                intl.formatMessage({
                  id: 'pages.process.view.administrativeInformation.referenceToDataSetFormat',
                  defaultMessage: 'Data set format(s)',
                }),
                ['administrativeInformation', 'dataEntryBy', 'common:referenceToDataSetFormat'],
                entry['common:referenceToDataSetFormat'],
              )}
            </ValidationField>
            <ValidationField name='referenceToConvertedOriginalDataSetFrom'>
              {renderSourceRef(
                intl.formatMessage({
                  id: 'pages.process.view.administrativeInformation.referenceToConvertedOriginalDataSetFrom',
                  defaultMessage: 'Converted original data set from:',
                }),
                [
                  'administrativeInformation',
                  'dataEntryBy',
                  'common:referenceToConvertedOriginalDataSetFrom',
                ],
                entry['common:referenceToConvertedOriginalDataSetFrom'],
              )}
            </ValidationField>
            <ValidationField name='referenceToPersonOrEntityEnteringTheData'>
              {renderContactRef(
                intl.formatMessage({
                  id: 'pages.process.view.administrativeInformation.referenceToPersonOrEntityEnteringTheData',
                  defaultMessage: 'Data entry by:',
                }),
                [
                  'administrativeInformation',
                  'dataEntryBy',
                  'common:referenceToPersonOrEntityEnteringTheData',
                ],
                entry['common:referenceToPersonOrEntityEnteringTheData'],
              )}
            </ValidationField>
            <ValidationField name='referenceToDataSetUseApproval'>
              {renderContactRef(
                intl.formatMessage({
                  id: 'pages.process.view.administrativeInformation.referenceToDataSetUseApproval',
                  defaultMessage: 'Official approval of data set by producer/operator:',
                }),
                [
                  'administrativeInformation',
                  'dataEntryBy',
                  'common:referenceToDataSetUseApproval',
                ],
                entry['common:referenceToDataSetUseApproval'],
              )}
            </ValidationField>
          </FormSectionCard>

          <FormSectionCard
            title={intl.formatMessage({
              id: 'pages.process.view.administrativeInformation.publicationAndOwnership',
              defaultMessage: 'Publication and ownership',
            })}
          >
            <div className='grid grid-cols-1 gap-4 @xl/section:grid-cols-2'>
              <ValidationField name='dataSetVersion' className='space-y-1.5'>
                <Label htmlFor='process-version'>
                  {intl.formatMessage({
                    id: 'pages.process.view.administrativeInformation.dataSetVersion',
                    defaultMessage: 'Data set version',
                  })}
                </Label>
                <Input
                  id='process-version'
                  value={
                    typeof pub['common:dataSetVersion'] === 'string'
                      ? pub['common:dataSetVersion']
                      : ''
                  }
                  onChange={(e) =>
                    ctrl.updateField(
                      [
                        'administrativeInformation',
                        'publicationAndOwnership',
                        'common:dataSetVersion',
                      ],
                      e.target.value,
                    )
                  }
                />
              </ValidationField>
              <ValidationField name='workflowAndPublicationStatus'>
                {renderSelect(
                  intl.formatMessage({
                    id: 'pages.process.view.administrativeInformation.workflowAndPublicationStatus',
                    defaultMessage: 'Workflow and publication status',
                  }),
                  pub['common:workflowAndPublicationStatus'],
                  [
                    'administrativeInformation',
                    'publicationAndOwnership',
                    'common:workflowAndPublicationStatus',
                  ],
                  PROCESS_WORKFLOW_PUBLICATION_OPTIONS,
                )}
              </ValidationField>
            </div>

            <div className='grid grid-cols-1 gap-4 @xl/section:grid-cols-2'>
              <ValidationField name='licenseType'>
                {renderSelect(
                  intl.formatMessage({
                    id: 'pages.process.view.administrativeInformation.licenseType',
                    defaultMessage: 'License type',
                  }),
                  pub['common:licenseType'],
                  ['administrativeInformation', 'publicationAndOwnership', 'common:licenseType'],
                  LICENSE_TYPE_OPTIONS,
                )}
              </ValidationField>
              <ValidationField
                name='copyright'
                className='flex items-center justify-between rounded-md border px-3 py-2'
              >
                <Label htmlFor='process-copyright'>
                  {intl.formatMessage({
                    id: 'pages.process.view.administrativeInformation.copyright',
                    defaultMessage: 'Copyright?',
                  })}
                </Label>
                <Switch
                  id='process-copyright'
                  checked={Boolean(pub['common:copyright'])}
                  onCheckedChange={(checked) =>
                    ctrl.updateField(
                      ['administrativeInformation', 'publicationAndOwnership', 'common:copyright'],
                      checked,
                    )
                  }
                />
              </ValidationField>
            </div>

            <ValidationField name='referenceToOwnershipOfDataSet'>
              {renderContactRef(
                intl.formatMessage({
                  id: 'pages.process.view.administrativeInformation.referenceToOwnershipOfDataSet',
                  defaultMessage: 'Owner of data set',
                }),
                [
                  'administrativeInformation',
                  'publicationAndOwnership',
                  'common:referenceToOwnershipOfDataSet',
                ],
                pub['common:referenceToOwnershipOfDataSet'],
              )}
            </ValidationField>
            <ValidationField name='referenceToRegistrationAuthority'>
              {renderContactRef(
                intl.formatMessage({
                  id: 'pages.process.view.administrativeInformation.referenceToRegistrationAuthority',
                  defaultMessage: 'Registration authority',
                }),
                [
                  'administrativeInformation',
                  'publicationAndOwnership',
                  'common:referenceToRegistrationAuthority',
                ],
                pub['common:referenceToRegistrationAuthority'],
              )}
            </ValidationField>
            <ValidationField name='referenceToUnchangedRepublication'>
              {renderSourceRef(
                intl.formatMessage({
                  id: 'pages.process.view.administrativeInformation.referenceToUnchangedRepublication',
                  defaultMessage: 'Unchanged re-publication of:',
                }),
                [
                  'administrativeInformation',
                  'publicationAndOwnership',
                  'common:referenceToUnchangedRepublication',
                ],
                pub['common:referenceToUnchangedRepublication'],
              )}
            </ValidationField>
            <ValidationField name='referenceToEntitiesWithExclusiveAccess'>
              {renderContactRef(
                intl.formatMessage({
                  id: 'pages.process.view.administrativeInformation.referenceToEntitiesWithExclusiveAccess',
                  defaultMessage: 'Entities or persons with exclusive access to this data set',
                }),
                [
                  'administrativeInformation',
                  'publicationAndOwnership',
                  'common:referenceToEntitiesWithExclusiveAccess',
                ],
                pub['common:referenceToEntitiesWithExclusiveAccess'],
              )}
            </ValidationField>
            <ValidationField name='accessRestrictions'>
              {renderMultiLang(
                intl.formatMessage({
                  id: 'pages.process.view.administrativeInformation.accessRestrictions',
                  defaultMessage: 'Access and use restrictions',
                }),
                pub['common:accessRestrictions'],
                [
                  'administrativeInformation',
                  'publicationAndOwnership',
                  'common:accessRestrictions',
                ],
                { multiline: true },
              )}
            </ValidationField>
          </FormSectionCard>
        </div>
      ),
    },
    {
      id: 'exchanges',
      label: intl.formatMessage({
        id: 'pages.process.view.exchanges',
        defaultMessage: 'Inputs and Outputs',
      }),
      hasError: ctrl.errorTabs.includes('exchanges'),
      content: (
        <ProcessExchangeEditor
          exchanges={exchanges}
          lang={lang}
          onChange={(next) => ctrl.updateField(['exchanges', 'exchange'], next)}
        />
      ),
    },
    {
      id: 'validation',
      label: intl.formatMessage({
        id: 'pages.process.validation',
        defaultMessage: 'Validation',
      }),
      hasError: ctrl.errorTabs.includes('validation'),
      content: (
        <ValidationReviewFormSection
          reviews={jsonToList(mod.validation?.review) as ProcessReviewItem[]}
          onChange={(next) =>
            ctrl.updateField(['modellingAndValidation', 'validation', 'review'], next)
          }
        />
      ),
    },
    {
      id: 'complianceDeclarations',
      label: intl.formatMessage({
        id: 'pages.process.complianceDeclarations',
        defaultMessage: 'Compliance declarations',
      }),
      hasError: ctrl.errorTabs.includes('complianceDeclarations'),
      content: (
        <ProcessComplianceFormSection
          compliances={
            jsonToList(mod.complianceDeclarations?.compliance) as ProcessComplianceItem[]
          }
          onChange={(next) =>
            ctrl.updateField(
              ['modellingAndValidation', 'complianceDeclarations', 'compliance'],
              next,
            )
          }
        />
      ),
    },
    {
      id: 'lciaResults',
      label: intl.formatMessage({
        id: 'pages.process.view.lciaresults',
        defaultMessage: 'LCIA Results',
      }),
      content: (
        <ProcessLciaResultsTab
          lciaResults={lciaResults}
          lciaOther={ctrl.formData.LCIAResults?.['common:other']}
          lang={lang}
          onRecalculateStatic={handleRecalculateLcia}
          recalculating={recalculating}
        />
      ),
    },
  ];

  return (
    <DatasetFormShell
      validation={ctrl.validation}
      languageState={state}
      saveLabel={intl.formatMessage({
        id: 'pages.process.saveProcess',
        defaultMessage: 'Save process',
      })}
      open={Boolean(state)}
      presentation={presentation}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={state ? titleByAction[state.action] : ''}
      id={ctrl.datasetId}
      version={ctrl.currentVersion}
      nameParts={[
        dataInfo.name?.baseName,
        dataInfo.name?.treatmentStandardsRoutes,
        dataInfo.name?.mixAndLocationTypes,
        dataInfo.name?.functionalUnitFlowProperties,
      ]}
      tabs={tabs}
      activeTab={ctrl.activeTab}
      onTabChange={ctrl.setActiveTab}
      onSave={() => void ctrl.handleSave()}
      onCheckData={state?.action === 'edit' ? () => void ctrl.handleCheckData() : undefined}
      onSubmitReview={
        !hideReviewAction && state?.action === 'edit'
          ? () => void ctrl.handleSubmitReview()
          : undefined
      }
      loading={ctrl.loading}
      loadError={ctrl.loadError}
      onRetryLoad={ctrl.retryLoad}
      saving={ctrl.saving || recalculating}
      checking={ctrl.checking}
      submittingReview={ctrl.submittingReview}
      dirty={ctrl.dirty}
      draftRecovery={ctrl.recovery}
      onRetainDraft={ctrl.retainDraft}
      onDiscardDraft={ctrl.discardDraft}
      headerActions={
        <>
          {state && (
            <span
              hidden
              data-testid='process-deep-link-state'
              data-route-mode='edit'
              data-detail-ready={String(!ctrl.loading && !ctrl.loadError)}
              data-auto-check-required={state?.required ? 'required' : 'optional'}
              data-auto-check-state={state?.required ? autoCheckState : 'not-required'}
            />
          )}
          <AISuggestionDialog
            type='process'
            originJson={genProcessJsonOrdered(ctrl.datasetId, ctrl.formData)}
            onApply={(mergedJson) => {
              const raw = (mergedJson as Record<string, unknown>).processDataSet;
              if (raw) {
                ctrl.setFormData(genProcessFromData(raw));
              }
            }}
          />
        </>
      }
    />
  );
}
