import type { EditorValidation } from '../shared/useValidationReport';
import { ValidationField } from '@/features/datasets/shared/ValidationField';
import { useEffect, useState } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';

import { MultiLangField, type MultiLangEntry } from '@/components/shared/MultiLangField';
import {
  ReferencePickerField,
  type TidasReferenceValue,
} from '@/components/shared/ReferencePickerField';
import { TaxonomyCascader, type TaxonomyNode } from '@/components/shared/TaxonomyCascader';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { getLang, getLangList, jsonToList } from '@/services/general/util';
import type { LifeCycleModelEditorFormState } from '@/services/lifeCycleModels/data';
import { ContactPickerDialog } from '../contacts/ContactPickerDialog';
import {
  ProcessComplianceFormSection,
  ProcessComplianceViewSection,
  ValidationReviewFormSection,
  ValidationReviewViewSection,
} from '../processes/ProcessReviewComplianceTabs';
import { ReferenceViewValue } from '../shared/AdminAndComplianceSections';
import {
  DatasetFormShell,
  DatasetViewShell,
  FIELD_SPAN,
  FormGrid,
  FormSectionCard,
  ViewFieldList,
  ViewFieldRow,
  type DatasetTabSpec,
} from '../shared/DatasetFormShell';
import { setIn } from '../shared/datasetFormUtils';
import {
  formClassToTaxonomySelection,
  formatClassificationValues,
  loadClassificationTaxonomy,
  refreshReferenceToLatest,
  taxonomySelectionToFormClass,
  type LocalizedOption,
} from '../shared/datasetOptions';
import { SourcePickerDialog } from '../sources/SourcePickerDialog';
import {
  LIFECYCLE_MODEL_COPYRIGHT_OPTIONS,
  LIFECYCLE_MODEL_LICENSE_OPTIONS,
} from './lifecycleModelGraphUtils';

function getIn(source: unknown, path: readonly string[]): unknown {
  let cursor: unknown = source;
  for (const key of path) {
    if (!cursor || typeof cursor !== 'object') return undefined;
    cursor = (cursor as Record<string, unknown>)[key];
  }
  return cursor;
}

function toMultiLangEntries(value: unknown): MultiLangEntry[] {
  return getLangList(value) as MultiLangEntry[];
}

function findOptionLabel(
  options: readonly LocalizedOption[],
  value: string | undefined,
  intl: ReturnType<typeof useIntl>,
): string {
  if (!value) return '-';
  const match = options.find((opt) => opt.value === value);
  return match ? intl.formatMessage({ id: match.id, defaultMessage: match.defaultMessage }) : value;
}

export interface ModelMetadataEditSheetProps {
  open: boolean;
  onClose: () => void;
  value: LifeCycleModelEditorFormState;
  onChange: (next: LifeCycleModelEditorFormState) => void;
  activeTab: string;
  onTabChange: (tab: string) => void;
  validation?: EditorValidation;
  errorTabs?: readonly string[];
  versionReadOnly?: boolean;
}

function ModelMetadataDraft({
  onClose,
  value: initialValue,
  onChange,
  activeTab,
  onTabChange,
  validation,
  errorTabs = [],
  versionReadOnly = false,
}: ModelMetadataEditSheetProps) {
  const intl = useIntl();
  const lang = getLang(intl.locale);
  const [value, setValue] = useState(initialValue);
  const [taxonomyOptions, setTaxonomyOptions] = useState<TaxonomyNode[]>([]);

  useEffect(() => {
    let active = true;
    void loadClassificationTaxonomy('LifeCycleModel', lang).then((nodes) => {
      if (active) setTaxonomyOptions(nodes);
    });
    return () => {
      active = false;
    };
  }, [lang]);

  const updateField = (path: readonly string[], nextValue: unknown) => {
    setValue(
      (previous) =>
        setIn(
          previous as Record<string, unknown>,
          path,
          nextValue,
        ) as LifeCycleModelEditorFormState,
    );
  };

  const renderRefPicker = (
    kind: 'contacts' | 'sources',
    path: readonly string[],
    label: string,
    required = false,
  ) => {
    const current = getIn(value, path) as TidasReferenceValue | undefined;
    return (
      <ReferencePickerField
        label={label}
        required={required}
        value={current}
        onChange={(next) => updateField(path, next)}
        onUpdateLatest={async () => {
          const updated = await refreshReferenceToLatest(kind, current);
          if (updated) updateField(path, updated);
        }}
        renderPicker={({ open: pickerOpen, onClose: closePicker, onSelect }) =>
          kind === 'contacts' ? (
            <ContactPickerDialog open={pickerOpen} onClose={closePicker} onSelect={onSelect} />
          ) : (
            <SourcePickerDialog open={pickerOpen} onClose={closePicker} onSelect={onSelect} />
          )
        }
      />
    );
  };

  const info = value.lifeCycleModelInformation ?? {};
  const dataInfo = info.dataSetInformation ?? {};
  const nameObj = dataInfo.name ?? {};
  const mod = value.modellingAndValidation ?? {};
  const admin = value.administrativeInformation ?? {};
  const comm = admin['common:commissionerAndGoal'] ?? {};
  const entry = admin.dataEntryBy ?? {};
  const pub = admin.publicationAndOwnership ?? {};
  const classSelection = formClassToTaxonomySelection(
    getIn(value, [
      'lifeCycleModelInformation',
      'dataSetInformation',
      'classificationInformation',
      'common:classification',
      'common:class',
    ]) as { id?: string[]; value?: string[] } | undefined,
    taxonomyOptions,
  );

  const tabs: DatasetTabSpec[] = [
    {
      id: 'lifeCycleModelInformation',
      label: (
        <FormattedMessage
          id='pages.lifeCycleModel.view.lifeCycleModelInformation'
          defaultMessage='Life cycle model information'
        />
      ),
      hasError: errorTabs.includes('lifeCycleModelInformation'),
      content: (
        <div className='space-y-4'>
          <FormSectionCard
            title={
              <FormattedMessage id='pages.lifeCycleModel.information.name' defaultMessage='Name' />
            }
          >
            <FormGrid>
              <ValidationField className={FIELD_SPAN.full} name='baseName'>
                <MultiLangField
                  required
                  idPrefix='lcm-base-name'
                  label={intl.formatMessage({
                    id: 'pages.lifeCycleModel.information.baseName',
                    defaultMessage: 'Base name',
                  })}
                  value={toMultiLangEntries(nameObj.baseName)}
                  onChange={(next) =>
                    updateField(
                      ['lifeCycleModelInformation', 'dataSetInformation', 'name', 'baseName'],
                      next,
                    )
                  }
                />
              </ValidationField>
              <ValidationField className={FIELD_SPAN.md} name='treatmentStandardsRoutes'>
                <MultiLangField
                  required
                  idPrefix='lcm-treatment'
                  label={intl.formatMessage({
                    id: 'pages.lifeCycleModel.information.treatmentStandardsRoutes',
                    defaultMessage: 'Treatment, standards, routes',
                  })}
                  value={toMultiLangEntries(nameObj.treatmentStandardsRoutes)}
                  onChange={(next) =>
                    updateField(
                      [
                        'lifeCycleModelInformation',
                        'dataSetInformation',
                        'name',
                        'treatmentStandardsRoutes',
                      ],
                      next,
                    )
                  }
                />
              </ValidationField>
              <ValidationField className={FIELD_SPAN.md} name='mixAndLocationTypes'>
                <MultiLangField
                  required
                  idPrefix='lcm-mix-location'
                  label={intl.formatMessage({
                    id: 'pages.lifeCycleModel.information.mixAndLocationTypes',
                    defaultMessage: 'Mix and location types',
                  })}
                  value={toMultiLangEntries(nameObj.mixAndLocationTypes)}
                  onChange={(next) =>
                    updateField(
                      [
                        'lifeCycleModelInformation',
                        'dataSetInformation',
                        'name',
                        'mixAndLocationTypes',
                      ],
                      next,
                    )
                  }
                />
              </ValidationField>
              <ValidationField className={FIELD_SPAN.full} name='functionalUnitFlowProperties'>
                <MultiLangField
                  idPrefix='lcm-fu-props'
                  label={intl.formatMessage({
                    id: 'pages.lifeCycleModel.information.functionalUnitFlowProperties',
                    defaultMessage: 'Quantitative product or process properties',
                  })}
                  value={toMultiLangEntries(nameObj.functionalUnitFlowProperties)}
                  onChange={(next) =>
                    updateField(
                      [
                        'lifeCycleModelInformation',
                        'dataSetInformation',
                        'name',
                        'functionalUnitFlowProperties',
                      ],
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
                id='pages.detail.classificationDocumentation'
                defaultMessage='Classification and documentation'
              />
            }
          >
            <FormGrid>
              <ValidationField
                className={`${FIELD_SPAN.full} flex flex-col gap-1.5`}
                name='classification'
              >
                <Label>
                  <FormattedMessage
                    id='pages.table.title.classification'
                    defaultMessage='Classification'
                  />
                </Label>
                <TaxonomyCascader
                  options={taxonomyOptions}
                  value={classSelection}
                  onChange={(next) =>
                    updateField(
                      [
                        'lifeCycleModelInformation',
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
              <ValidationField className={FIELD_SPAN.full} name='generalComment'>
                <MultiLangField
                  required
                  multiline
                  idPrefix='lcm-general-comment'
                  label={intl.formatMessage({
                    id: 'pages.lifeCycleModel.information.generalComment',
                    defaultMessage: 'General comment',
                  })}
                  value={toMultiLangEntries(dataInfo['common:generalComment'])}
                  onChange={(next) =>
                    updateField(
                      ['lifeCycleModelInformation', 'dataSetInformation', 'common:generalComment'],
                      next,
                    )
                  }
                />
              </ValidationField>
              <ValidationField className={FIELD_SPAN.md} name='referenceToExternalDocumentation'>
                {renderRefPicker(
                  'sources',
                  [
                    'lifeCycleModelInformation',
                    'dataSetInformation',
                    'referenceToExternalDocumentation',
                  ],
                  intl.formatMessage({
                    id: 'pages.lifeCycleModel.information.referenceToExternalDocumentation',
                    defaultMessage: 'Data set report, background info',
                  }),
                )}
              </ValidationField>
              <ValidationField className={FIELD_SPAN.md} name='referenceToDiagram'>
                {renderRefPicker(
                  'sources',
                  ['lifeCycleModelInformation', 'technology', 'referenceToDiagram'],
                  intl.formatMessage({
                    id: 'pages.lifeCycleModel.information.technology.referenceToDiagram',
                    defaultMessage: 'Life cycle model diagram(s) or screenshot(s)',
                  }),
                )}
              </ValidationField>
            </FormGrid>
          </FormSectionCard>
        </div>
      ),
    },
    {
      id: 'modellingAndValidation',
      label: (
        <FormattedMessage
          id='pages.lifeCycleModel.view.modellingAndValidation'
          defaultMessage='Modelling and validation'
        />
      ),
      hasError: errorTabs.includes('modellingAndValidation'),
      content: (
        <FormSectionCard
          title={
            <FormattedMessage
              id='pages.lifeCycleModel.view.modellingAndValidation'
              defaultMessage='Modelling and validation'
            />
          }
        >
          <ValidationField name='useAdviceForDataSet'>
            <MultiLangField
              multiline
              idPrefix='lcm-use-advice'
              label={intl.formatMessage({
                id: 'pages.lifeCycleModel.modellingAndValidation.useAdviceForDataSet',
                defaultMessage: 'Use advice for data set',
              })}
              value={toMultiLangEntries(mod.dataSourcesTreatmentEtc?.useAdviceForDataSet)}
              onChange={(next) =>
                updateField(
                  ['modellingAndValidation', 'dataSourcesTreatmentEtc', 'useAdviceForDataSet'],
                  next,
                )
              }
            />
          </ValidationField>
        </FormSectionCard>
      ),
    },
    {
      id: 'administrativeInformation',
      label: (
        <FormattedMessage
          id='pages.lifeCycleModel.view.administrativeInformation'
          defaultMessage='Administrative information'
        />
      ),
      hasError: errorTabs.includes('administrativeInformation'),
      content: (
        <div className='space-y-4'>
          <FormSectionCard
            title={
              <FormattedMessage
                id='pages.lifeCycleModel.administrativeInformation.commissionerAndGoal'
                defaultMessage='Commissioner and goal'
              />
            }
          >
            <ValidationField name='referenceToCommissioner'>
              {renderRefPicker(
                'contacts',
                [
                  'administrativeInformation',
                  'common:commissionerAndGoal',
                  'common:referenceToCommissioner',
                ],
                intl.formatMessage({
                  id: 'pages.lifeCycleModel.administrativeInformation.referenceToCommissioner',
                  defaultMessage: 'Commissioner of data set',
                }),
                true,
              )}
            </ValidationField>
            <ValidationField name='project'>
              <MultiLangField
                idPrefix='lcm-project'
                label={intl.formatMessage({
                  id: 'pages.lifeCycleModel.administrativeInformation.project',
                  defaultMessage: 'Project',
                })}
                value={toMultiLangEntries(comm['common:project'])}
                onChange={(next) =>
                  updateField(
                    ['administrativeInformation', 'common:commissionerAndGoal', 'common:project'],
                    next,
                  )
                }
              />
            </ValidationField>
            <ValidationField name='intendedApplications'>
              <MultiLangField
                required
                multiline
                idPrefix='lcm-intended-apps'
                label={intl.formatMessage({
                  id: 'pages.lifeCycleModel.administrativeInformation.intendedApplications',
                  defaultMessage: 'Intended applications',
                })}
                value={toMultiLangEntries(comm['common:intendedApplications'])}
                onChange={(next) =>
                  updateField(
                    [
                      'administrativeInformation',
                      'common:commissionerAndGoal',
                      'common:intendedApplications',
                    ],
                    next,
                  )
                }
              />
            </ValidationField>
          </FormSectionCard>

          <FormSectionCard
            title={
              <FormattedMessage
                id='pages.lifeCycleModel.administrativeInformation.dataEntryBy'
                defaultMessage='Data entry by'
              />
            }
          >
            <ValidationField name='referenceToPersonOrEntityGeneratingTheDataSet'>
              {renderRefPicker(
                'contacts',
                [
                  'administrativeInformation',
                  'dataGenerator',
                  'common:referenceToPersonOrEntityGeneratingTheDataSet',
                ],
                intl.formatMessage({
                  id: 'pages.lifeCycleModel.administrativeInformation.referenceToPersonOrEntityGeneratingTheDataSet',
                  defaultMessage: 'Data set generator / modeller',
                }),
              )}
            </ValidationField>
            <ValidationField name='timeStamp' className='space-y-1.5'>
              <Label htmlFor='lcm-timestamp'>
                <FormattedMessage
                  id='pages.lifeCycleModel.administrativeInformation.timeStamp'
                  defaultMessage='Time stamp (last saved)'
                />
              </Label>
              <Input id='lcm-timestamp' disabled value={String(entry['common:timeStamp'] ?? '')} />
            </ValidationField>
            <ValidationField name='referenceToDataSetFormat'>
              {renderRefPicker(
                'sources',
                ['administrativeInformation', 'dataEntryBy', 'common:referenceToDataSetFormat'],
                intl.formatMessage({
                  id: 'pages.lifeCycleModel.administrativeInformation.referenceToDataSetFormat',
                  defaultMessage: 'Data set format(s)',
                }),
                true,
              )}
            </ValidationField>
            <ValidationField name='referenceToPersonOrEntityEnteringTheData'>
              {renderRefPicker(
                'contacts',
                [
                  'administrativeInformation',
                  'dataEntryBy',
                  'common:referenceToPersonOrEntityEnteringTheData',
                ],
                intl.formatMessage({
                  id: 'pages.lifeCycleModel.administrativeInformation.referenceToPersonOrEntityEnteringTheData',
                  defaultMessage: 'Data entry by:',
                }),
                true,
              )}
            </ValidationField>
          </FormSectionCard>

          <FormSectionCard
            title={
              <FormattedMessage
                id='pages.lifeCycleModel.administrativeInformation.publicationAndOwnership'
                defaultMessage='Publication and ownership'
              />
            }
          >
            <div className='grid grid-cols-1 gap-4 @xl/section:grid-cols-2'>
              <ValidationField name='dataSetVersion' className='space-y-1.5'>
                <Label htmlFor='lcm-version'>
                  <FormattedMessage
                    id='pages.flow.view.administrativeInformation.dataSetVersion'
                    defaultMessage='Data set version'
                  />
                </Label>
                <Input
                  id='lcm-version'
                  disabled={versionReadOnly}
                  value={String(pub['common:dataSetVersion'] ?? '')}
                  onChange={(e) =>
                    updateField(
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
              <ValidationField name='permanentDataSetURI' className='space-y-1.5'>
                <Label htmlFor='lcm-uri'>
                  <FormattedMessage
                    id='pages.flow.view.administrativeInformation.permanentDataSetURI'
                    defaultMessage='Permanent data set URI'
                  />
                </Label>
                <Input
                  id='lcm-uri'
                  disabled
                  value={String(pub['common:permanentDataSetURI'] ?? '')}
                />
              </ValidationField>
            </div>
            <ValidationField name='referenceToOwnershipOfDataSet'>
              {renderRefPicker(
                'contacts',
                [
                  'administrativeInformation',
                  'publicationAndOwnership',
                  'common:referenceToOwnershipOfDataSet',
                ],
                intl.formatMessage({
                  id: 'pages.lifeCycleModel.administrativeInformation.referenceToOwnershipOfDataSet',
                  defaultMessage: 'Owner of data set',
                }),
                true,
              )}
            </ValidationField>
            <div className='grid grid-cols-1 gap-4 @xl/section:grid-cols-2'>
              <ValidationField name='copyright' className='space-y-1.5'>
                <Label>
                  <FormattedMessage
                    id='pages.lifeCycleModel.administrativeInformation.copyright'
                    defaultMessage='Copyright?'
                  />
                </Label>
                <Select
                  value={String(pub['common:copyright'] ?? '') || '__empty__'}
                  onValueChange={(next) =>
                    updateField(
                      ['administrativeInformation', 'publicationAndOwnership', 'common:copyright'],
                      next === '__empty__' ? undefined : next,
                    )
                  }
                >
                  <SelectTrigger
                    aria-label={intl.formatMessage({
                      id: 'pages.lifeCycleModel.administrativeInformation.copyright',
                      defaultMessage: 'Copyright?',
                    })}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value='__empty__'>-</SelectItem>
                    {LIFECYCLE_MODEL_COPYRIGHT_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {intl.formatMessage({ id: opt.id, defaultMessage: opt.defaultMessage })}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </ValidationField>
              <ValidationField name='licenseType' className='space-y-1.5'>
                <Label>
                  <FormattedMessage
                    id='pages.lifeCycleModel.administrativeInformation.licenseType'
                    defaultMessage='License type'
                  />
                </Label>
                <Select
                  value={String(pub['common:licenseType'] ?? '') || '__empty__'}
                  onValueChange={(next) =>
                    updateField(
                      [
                        'administrativeInformation',
                        'publicationAndOwnership',
                        'common:licenseType',
                      ],
                      next === '__empty__' ? undefined : next,
                    )
                  }
                >
                  <SelectTrigger
                    aria-label={intl.formatMessage({
                      id: 'pages.lifeCycleModel.administrativeInformation.licenseType',
                      defaultMessage: 'License type',
                    })}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value='__empty__'>-</SelectItem>
                    {LIFECYCLE_MODEL_LICENSE_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {intl.formatMessage({ id: opt.id, defaultMessage: opt.defaultMessage })}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </ValidationField>
            </div>
            <ValidationField name='referenceToEntitiesWithExclusiveAccess'>
              {renderRefPicker(
                'contacts',
                [
                  'administrativeInformation',
                  'publicationAndOwnership',
                  'common:referenceToEntitiesWithExclusiveAccess',
                ],
                intl.formatMessage({
                  id: 'pages.lifeCycleModel.administrativeInformation.referenceToEntitiesWithExclusiveAccess',
                  defaultMessage: 'Entities or persons with exclusive access to this data set',
                }),
              )}
            </ValidationField>
            <ValidationField name='accessRestrictions'>
              <MultiLangField
                multiline
                idPrefix='lcm-access-restrictions'
                label={intl.formatMessage({
                  id: 'pages.lifeCycleModel.administrativeInformation.accessRestrictions',
                  defaultMessage: 'Access and use restrictions',
                })}
                value={toMultiLangEntries(pub['common:accessRestrictions'])}
                onChange={(next) =>
                  updateField(
                    [
                      'administrativeInformation',
                      'publicationAndOwnership',
                      'common:accessRestrictions',
                    ],
                    next,
                  )
                }
              />
            </ValidationField>
          </FormSectionCard>
        </div>
      ),
    },
    {
      id: 'validation',
      label: <FormattedMessage id='pages.lifeCycleModel.validation' defaultMessage='Validation' />,
      hasError: errorTabs.includes('validation'),
      content: (
        <ValidationReviewFormSection
          reviews={jsonToList(mod.validation?.review) as any}
          onChange={(next) => updateField(['modellingAndValidation', 'validation', 'review'], next)}
        />
      ),
    },
    {
      id: 'complianceDeclarations',
      label: (
        <FormattedMessage
          id='pages.lifeCycleModel.complianceDeclarations'
          defaultMessage='Compliance declarations'
        />
      ),
      hasError: errorTabs.includes('complianceDeclarations'),
      content: (
        <ProcessComplianceFormSection
          compliances={
            jsonToList(
              (mod.complianceDeclarations as { compliance?: unknown } | undefined)?.compliance,
            ) as any
          }
          onChange={(next) =>
            updateField(['modellingAndValidation', 'complianceDeclarations', 'compliance'], next)
          }
        />
      ),
    },
  ];

  return (
    <DatasetFormShell
      validation={validation}
      nameParts={[
        nameObj.baseName,
        nameObj.treatmentStandardsRoutes,
        nameObj.mixAndLocationTypes,
        nameObj.functionalUnitFlowProperties,
      ]}
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={intl.formatMessage({
        id: 'pages.flow.model.drawer.title.info',
        defaultMessage: 'Model base information',
      })}
      id={value.id}
      version={value.version}
      saveLabel={intl.formatMessage({
        id: 'pages.detail.applyModel',
        defaultMessage: 'Apply to model',
      })}
      tabs={tabs}
      activeTab={activeTab}
      onTabChange={onTabChange}
      onSave={() => {
        onChange(value);
        onClose();
      }}
    />
  );
}

export function ModelMetadataEditSheet(props: ModelMetadataEditSheetProps) {
  // Each opening gets a new working copy. Closing discards it, including pending picker updates.
  return props.open ? <ModelMetadataDraft key={props.value.id} {...props} /> : null;
}

export interface ModelMetadataViewSheetProps {
  open: boolean;
  onClose: () => void;
  id: string;
  version: string;
  data: LifeCycleModelEditorFormState | null;
}

export function ModelMetadataViewSheet({
  open,
  onClose,
  id,
  version,
  data,
}: ModelMetadataViewSheetProps) {
  const intl = useIntl();
  const [activeTab, setActiveTab] = useState('lifeCycleModelInformation');

  const info = data?.lifeCycleModelInformation ?? {};
  const dataInfo = info.dataSetInformation ?? {};
  const nameObj = dataInfo.name ?? {};
  const mod = data?.modellingAndValidation ?? {};
  const admin = data?.administrativeInformation ?? {};
  const comm = admin['common:commissionerAndGoal'] ?? {};
  const entry = admin.dataEntryBy ?? {};
  const pub = admin.publicationAndOwnership ?? {};
  const lang = getLang(intl.locale);
  const classValue = (
    getIn(data ?? {}, [
      'lifeCycleModelInformation',
      'dataSetInformation',
      'classificationInformation',
      'common:classification',
      'common:class',
    ]) as { value?: string[] } | undefined
  )?.value;
  const classText = formatClassificationValues(classValue);

  const tabs: DatasetTabSpec[] = [
    {
      id: 'lifeCycleModelInformation',
      label: (
        <FormattedMessage
          id='pages.lifeCycleModel.view.lifeCycleModelInformation'
          defaultMessage='Life cycle model information'
        />
      ),
      content: (
        <div className='space-y-4'>
          <FormSectionCard
            title={
              <FormattedMessage id='pages.lifeCycleModel.information.name' defaultMessage='Name' />
            }
          >
            <ViewFieldList>
              <ViewFieldRow
                span='full'
                label={
                  <FormattedMessage
                    id='pages.lifeCycleModel.information.baseName'
                    defaultMessage='Base name'
                  />
                }
                translation={{ value: nameObj.baseName }}
              />
              <ViewFieldRow
                span='md'
                label={
                  <FormattedMessage
                    id='pages.lifeCycleModel.information.treatmentStandardsRoutes'
                    defaultMessage='Treatment, standards, routes'
                  />
                }
                translation={{ value: nameObj.treatmentStandardsRoutes }}
              />
              <ViewFieldRow
                span='md'
                label={
                  <FormattedMessage
                    id='pages.lifeCycleModel.information.mixAndLocationTypes'
                    defaultMessage='Mix and location types'
                  />
                }
                translation={{ value: nameObj.mixAndLocationTypes }}
              />
              <ViewFieldRow
                span='full'
                label={
                  <FormattedMessage
                    id='pages.lifeCycleModel.information.functionalUnitFlowProperties'
                    defaultMessage='Quantitative product or process properties'
                  />
                }
                translation={{ value: nameObj.functionalUnitFlowProperties }}
              />
            </ViewFieldList>
          </FormSectionCard>
          <FormSectionCard
            title={
              <FormattedMessage
                id='pages.detail.classificationDocumentation'
                defaultMessage='Classification and documentation'
              />
            }
          >
            <ViewFieldList>
              <ViewFieldRow
                span='full'
                label={
                  <FormattedMessage
                    id='pages.table.title.classification'
                    defaultMessage='Classification'
                  />
                }
                value={classText}
              />
              <ViewFieldRow
                span='full'
                label={
                  <FormattedMessage
                    id='pages.lifeCycleModel.information.generalComment'
                    defaultMessage='General comment'
                  />
                }
                translation={{ value: dataInfo['common:generalComment'] }}
              />
              <ViewFieldRow
                span='md'
                label={
                  <FormattedMessage
                    id='pages.lifeCycleModel.information.referenceToExternalDocumentation'
                    defaultMessage='Data set report, background info'
                  />
                }
                value={
                  <ReferenceViewValue
                    value={dataInfo.referenceToExternalDocumentation as TidasReferenceValue}
                  />
                }
              />
              <ViewFieldRow
                span='md'
                label={
                  <FormattedMessage
                    id='pages.lifeCycleModel.information.technology.referenceToDiagram'
                    defaultMessage='Life cycle model diagram(s) or screenshot(s)'
                  />
                }
                value={
                  <ReferenceViewValue
                    value={info.technology?.referenceToDiagram as TidasReferenceValue}
                  />
                }
              />
            </ViewFieldList>
          </FormSectionCard>
        </div>
      ),
    },
    {
      id: 'modellingAndValidation',
      label: (
        <FormattedMessage
          id='pages.lifeCycleModel.view.modellingAndValidation'
          defaultMessage='Modelling and validation'
        />
      ),
      content: (
        <FormSectionCard
          title={
            <FormattedMessage
              id='pages.lifeCycleModel.view.modellingAndValidation'
              defaultMessage='Modelling and validation'
            />
          }
        >
          <ViewFieldList>
            <ViewFieldRow
              span='full'
              label={
                <FormattedMessage
                  id='pages.lifeCycleModel.modellingAndValidation.useAdviceForDataSet'
                  defaultMessage='Use advice for data set'
                />
              }
              translation={{ value: mod.dataSourcesTreatmentEtc?.useAdviceForDataSet }}
            />
          </ViewFieldList>
        </FormSectionCard>
      ),
    },
    {
      id: 'administrativeInformation',
      label: (
        <FormattedMessage
          id='pages.lifeCycleModel.view.administrativeInformation'
          defaultMessage='Administrative information'
        />
      ),
      content: (
        <FormSectionCard
          title={
            <FormattedMessage
              id='pages.lifeCycleModel.view.administrativeInformation'
              defaultMessage='Administrative information'
            />
          }
        >
          <ViewFieldList>
            <ViewFieldRow
              span='full'
              label={
                <FormattedMessage
                  id='pages.lifeCycleModel.administrativeInformation.referenceToCommissioner'
                  defaultMessage='Commissioner of data set'
                />
              }
              value={
                <ReferenceViewValue
                  value={comm['common:referenceToCommissioner'] as TidasReferenceValue}
                />
              }
            />
            <ViewFieldRow
              span='full'
              label={
                <FormattedMessage
                  id='pages.lifeCycleModel.administrativeInformation.project'
                  defaultMessage='Project'
                />
              }
              translation={{ value: comm['common:project'] }}
            />
            <ViewFieldRow
              span='full'
              label={
                <FormattedMessage
                  id='pages.lifeCycleModel.administrativeInformation.intendedApplications'
                  defaultMessage='Intended applications'
                />
              }
              translation={{ value: comm['common:intendedApplications'] }}
            />
            <ViewFieldRow
              span='md'
              label={
                <FormattedMessage
                  id='pages.lifeCycleModel.administrativeInformation.timeStamp'
                  defaultMessage='Time stamp (last saved)'
                />
              }
              value={String(entry['common:timeStamp'] ?? '-')}
            />
            <ViewFieldRow
              span='md'
              label={
                <FormattedMessage
                  id='pages.flow.view.administrativeInformation.dataSetVersion'
                  defaultMessage='Data set version'
                />
              }
              value={String(pub['common:dataSetVersion'] ?? version)}
            />
            <ViewFieldRow
              span='md'
              label={
                <FormattedMessage
                  id='pages.lifeCycleModel.administrativeInformation.copyright'
                  defaultMessage='Copyright?'
                />
              }
              value={findOptionLabel(
                LIFECYCLE_MODEL_COPYRIGHT_OPTIONS,
                pub['common:copyright'] as string | undefined,
                intl,
              )}
            />
            <ViewFieldRow
              span='md'
              label={
                <FormattedMessage
                  id='pages.lifeCycleModel.administrativeInformation.licenseType'
                  defaultMessage='License type'
                />
              }
              value={findOptionLabel(
                LIFECYCLE_MODEL_LICENSE_OPTIONS,
                pub['common:licenseType'] as string | undefined,
                intl,
              )}
            />
            <ViewFieldRow
              span='full'
              label={
                <FormattedMessage
                  id='pages.lifeCycleModel.administrativeInformation.accessRestrictions'
                  defaultMessage='Access and use restrictions'
                />
              }
              translation={{ value: pub['common:accessRestrictions'] }}
            />
          </ViewFieldList>
        </FormSectionCard>
      ),
    },
    {
      id: 'validation',
      label: (
        <FormattedMessage id='pages.lifeCycleModel.view.validation' defaultMessage='Validation' />
      ),
      content: <ValidationReviewViewSection reviews={mod.validation?.review as any} lang={lang} />,
    },
    {
      id: 'complianceDeclarations',
      label: (
        <FormattedMessage
          id='pages.lifeCycleModel.view.complianceDeclarations'
          defaultMessage='Compliance declarations'
        />
      ),
      content: (
        <ProcessComplianceViewSection
          compliances={
            (mod.complianceDeclarations as { compliance?: unknown } | undefined)?.compliance as any
          }
        />
      ),
    },
  ];

  return (
    <DatasetViewShell
      record={data}
      nameParts={[
        nameObj.baseName,
        nameObj.treatmentStandardsRoutes,
        nameObj.mixAndLocationTypes,
        nameObj.functionalUnitFlowProperties,
      ]}
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={intl.formatMessage({
        id: 'pages.flow.model.drawer.title.info',
        defaultMessage: 'Model base information',
      })}
      tableName='lifecyclemodels'
      id={id}
      version={version}
      tabs={tabs}
      activeTab={activeTab}
      onTabChange={setActiveTab}
    />
  );
}
