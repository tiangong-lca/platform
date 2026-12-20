import { ValidationField, ValidationRow } from '@/features/datasets/shared/ValidationField';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';

import { useAppLocale } from '@/app/providers/AppIntlProvider';
import { MultiLangField } from '@/components/shared/MultiLangField';
import { ReferencePickerField } from '@/components/shared/ReferencePickerField';
import { TaxonomyCascader, type TaxonomyNode } from '@/components/shared/TaxonomyCascader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { FlowpropertyPickerDialog } from '@/features/datasets/flowproperties/FlowpropertyPickerDialog';
import { AISuggestionDialog } from '@/features/datasets/shared/AISuggestionDialog';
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
import { setIn } from '@/features/datasets/shared/datasetFormUtils';
import {
  DATA_DERIVATION_OPTIONS,
  FLOW_TYPE_OPTIONS,
  formClassToTaxonomySelection,
  loadClassificationTaxonomy,
  loadLocationOptions,
  taxonomySelectionToFormClass,
  UNCERTAINTY_DISTRIBUTION_OPTIONS,
  type LocationOption,
} from '@/features/datasets/shared/datasetOptions';
import { useDatasetFormController } from '@/features/datasets/shared/useDatasetFormController';
import { SourcePickerDialog } from '@/features/datasets/sources/SourcePickerDialog';
import {
  buildFlowPropertiesValidationDetails,
  normalizeFlowSdkValidationDetails,
} from '@/pages/Flows/sdkValidation';
import { clearClassificationSelection } from '@/services/classifications/serialization';
import { createFlows, createFlowsVersion, getFlowDetail, updateFlows } from '@/services/flows/api';
import type { FlowPropertyData } from '@/services/flows/data';
import { genFlowFromData, genFlowJsonOrdered } from '@/services/flows/util';
import { initVersion } from '@/services/general/data';
import { formatDateTime, getLang, getLangList, getLangText } from '@/services/general/util';

import { FlowPickerDialog } from './FlowPickerDialog';

export interface FlowFormSheetProps {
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

const createEmptyFlowForm = () => ({
  flowInformation: {
    dataSetInformation: { name: {}, classificationInformation: {}, 'common:other': {} },
    geography: {},
    technology: {},
  },
  modellingAndValidation: {
    LCIMethod: { typeOfDataSet: 'Product flow' },
    complianceDeclarations: { compliance: {} },
  },
  administrativeInformation: {
    dataEntryBy: { 'common:timeStamp': formatDateTime(new Date()) },
    publicationAndOwnership: { 'common:dataSetVersion': initVersion },
  },
  flowProperties: { flowProperty: [] },
});

function nextFlowPropertyInternalId(items: FlowPropertyData[]): string {
  const maxId = items.reduce((acc, item) => Math.max(acc, Number(item['@dataSetInternalID'])), -1);
  return String(maxId + 1);
}

export function FlowFormSheet({ state, onClose, onSaved }: FlowFormSheetProps) {
  const intl = useIntl();
  const { locale } = useAppLocale();
  const lang = getLang(locale);
  const [taxonomyOptions, setTaxonomyOptions] = useState<TaxonomyNode[]>([]);
  const [locationOptions, setLocationOptions] = useState<LocationOption[]>([]);
  const [propModalOpen, setPropModalOpen] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [propDraft, setPropDraft] = useState<FlowPropertyData>({});

  const ctrl = useDatasetFormController({
    state,
    defaultTab: 'flowInformation',
    table: 'flows',
    datasetType: 'flow data set',
    importKey: 'flowDataSet',
    createEmpty: createEmptyFlowForm,
    parseFromRaw: (raw) => genFlowFromData(raw) as Record<string, any>,
    buildOrderedJson: genFlowJsonOrdered,
    loadDetail: getFlowDetail,
    createRecord: createFlows,
    updateRecord: updateFlows,
    createVersionRecord: createFlowsVersion,
    normalizeSdkDetails: normalizeFlowSdkValidationDetails,
    getExtraSdkDetails: (data) => buildFlowPropertiesValidationDetails(data.flowProperties),
    defaultRefSeeds: DEFAULT_REFS,
    onSaved,
  });

  const flowType = ctrl.formData.modellingAndValidation?.LCIMethod?.typeOfDataSet ?? 'Product flow';
  const isElementary = flowType === 'Elementary flow';

  useEffect(() => {
    let active = true;
    void loadClassificationTaxonomy('Flow', lang, isElementary).then((nodes) => {
      if (active) setTaxonomyOptions(nodes);
    });
    return () => {
      active = false;
    };
  }, [isElementary, lang]);

  useEffect(() => {
    let active = true;
    void loadLocationOptions(lang).then((locs) => {
      if (active) setLocationOptions(locs);
    });
    return () => {
      active = false;
    };
  }, [lang]);

  const handleFlowTypeChange = (nextType: string) => {
    ctrl.setFormData((prev) => {
      let next = setIn(prev, ['modellingAndValidation', 'LCIMethod', 'typeOfDataSet'], nextType);
      const classInfo = next.flowInformation?.dataSetInformation?.classificationInformation;
      if (classInfo) {
        next = setIn(next, ['flowInformation', 'dataSetInformation', 'classificationInformation'], {
          'common:classification': clearClassificationSelection(
            classInfo['common:classification'],
            'common:class',
          ),
          'common:elementaryFlowCategorization': clearClassificationSelection(
            classInfo['common:elementaryFlowCategorization'],
            'common:category',
          ),
        });
      }
      return next;
    });
  };

  const dataInfo = ctrl.formData.flowInformation.dataSetInformation;
  const geography = ctrl.formData.flowInformation?.geography ?? {};
  const technology = ctrl.formData.flowInformation?.technology ?? {};
  const rawClassField = isElementary
    ? dataInfo.classificationInformation?.['common:elementaryFlowCategorization']?.[
        'common:category'
      ]
    : dataInfo.classificationInformation?.['common:classification']?.['common:class'];
  const classSelection = formClassToTaxonomySelection(rawClassField, taxonomyOptions);

  const rawProps = ctrl.formData.flowProperties?.flowProperty;
  const flowPropList: FlowPropertyData[] = Array.isArray(rawProps) ? rawProps : [];

  const setFlowProps = (nextList: FlowPropertyData[]) =>
    ctrl.updateField(['flowProperties', 'flowProperty'], nextList);

  const openAddProp = () => {
    setEditingIndex(null);
    setPropDraft({
      '@dataSetInternalID': nextFlowPropertyInternalId(flowPropList),
      meanValue: '1',
      quantitativeReference: flowPropList.length === 0,
      generalComment: [],
    });
    setPropModalOpen(true);
  };

  const openEditProp = (index: number) => {
    const target = flowPropList[index];
    setEditingIndex(index);
    setPropDraft({
      ...target,
      generalComment: getLangList(target['common:generalComment'] ?? target.generalComment),
    });
    setPropModalOpen(true);
  };

  const savePropDraft = () => {
    const isRef = Boolean(propDraft.quantitativeReference);
    const baseList = isRef
      ? flowPropList.map((item) => ({ ...item, quantitativeReference: false }))
      : [...flowPropList];
    const normalized: FlowPropertyData = {
      ...propDraft,
      '@dataSetInternalID': propDraft['@dataSetInternalID']!,
      quantitativeReference: isRef,
    };
    setFlowProps(
      editingIndex === null
        ? [...baseList, normalized]
        : baseList.map((item, idx) => (idx === editingIndex ? normalized : item)),
    );
    setPropModalOpen(false);
  };

  const titleByAction = {
    create: <FormattedMessage id='pages.flow.drawer.title.create' defaultMessage='Create Flow' />,
    edit: <FormattedMessage id='pages.flow.drawer.title.edit' defaultMessage='Edit Flow' />,
    copy: <FormattedMessage id='pages.flow.drawer.title.copy' defaultMessage='Copy Flow' />,
    createVersion: (
      <FormattedMessage
        id='pages.flow.drawer.title.createVersion'
        defaultMessage='Create Version'
      />
    ),
  };

  return (
    <>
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
        nameParts={[
          dataInfo.name?.baseName,
          dataInfo.name?.treatmentStandardsRoutes,
          dataInfo.name?.mixAndLocationTypes,
          dataInfo.name?.flowProperties,
        ]}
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
        sheetWidthClass='sm:max-w-4xl'
        headerActions={
          <AISuggestionDialog
            type='flow'
            originJson={genFlowJsonOrdered(ctrl.datasetId, ctrl.formData)}
            onApply={(merged) => {
              if (merged.flowDataSet) {
                ctrl.setFormData(genFlowFromData(merged.flowDataSet) as Record<string, any>);
              }
            }}
          />
        }
        onCheckData={ctrl.handleCheckData}
        onSubmitReview={state?.action === 'edit' ? ctrl.handleSubmitReview : undefined}
        onSave={ctrl.handleSave}
        tabs={[
          {
            id: 'flowInformation',
            label: (
              <FormattedMessage
                id='pages.flow.view.flowInformation'
                defaultMessage='Flow information'
              />
            ),
            hasError: ctrl.errorTabs.includes('flowInformation'),
            content: (
              <div className='flex flex-col gap-4'>
                <FormSectionCard
                  title={
                    <FormattedMessage
                      id='pages.flow.view.flowInformation.name'
                      defaultMessage='Name'
                    />
                  }
                >
                  <FormGrid>
                    <ValidationField className={FIELD_SPAN.full} name='baseName'>
                      <MultiLangField
                        required
                        idPrefix='flow-base-name'
                        label={intl.formatMessage({
                          id: 'pages.flow.view.flowInformation.baseName',
                          defaultMessage: 'Base name',
                        })}
                        value={dataInfo.name?.baseName}
                        onChange={(next) =>
                          ctrl.updateField(
                            ['flowInformation', 'dataSetInformation', 'name', 'baseName'],
                            next,
                          )
                        }
                      />
                    </ValidationField>
                    <ValidationField className={FIELD_SPAN.md} name='treatmentStandardsRoutes'>
                      <MultiLangField
                        idPrefix='flow-treatment'
                        label={intl.formatMessage({
                          id: 'pages.flow.view.flowInformation.treatmentStandardsRoutes',
                          defaultMessage: 'Treatment, standards, routes',
                        })}
                        value={dataInfo.name?.treatmentStandardsRoutes}
                        onChange={(next) =>
                          ctrl.updateField(
                            [
                              'flowInformation',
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
                        idPrefix='flow-mix'
                        label={intl.formatMessage({
                          id: 'pages.flow.view.flowInformation.mixAndLocationTypes',
                          defaultMessage: 'Mix and location types',
                        })}
                        value={dataInfo.name?.mixAndLocationTypes}
                        onChange={(next) =>
                          ctrl.updateField(
                            [
                              'flowInformation',
                              'dataSetInformation',
                              'name',
                              'mixAndLocationTypes',
                            ],
                            next,
                          )
                        }
                      />
                    </ValidationField>
                    <ValidationField className={FIELD_SPAN.full} name='flowProperties'>
                      <MultiLangField
                        idPrefix='flow-quant-props'
                        label={intl.formatMessage({
                          id: 'pages.flow.view.flowInformation.flowProperties',
                          defaultMessage: 'Quantitative flow properties',
                        })}
                        value={dataInfo.name?.flowProperties}
                        onChange={(next) =>
                          ctrl.updateField(
                            ['flowInformation', 'dataSetInformation', 'name', 'flowProperties'],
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
                      id='pages.flow.view.flowInformation.classificationInformation'
                      defaultMessage='Category and classification information'
                    />
                  }
                >
                  <FormGrid>
                    <ValidationField
                      name='classification'
                      className={`${FIELD_SPAN.full} flex flex-col gap-1.5`}
                    >
                      <Label>
                        <FormattedMessage
                          id='pages.flow.view.flowInformation.classification'
                          defaultMessage='Classification'
                        />
                      </Label>
                      <TaxonomyCascader
                        options={taxonomyOptions}
                        value={classSelection}
                        onChange={(next) =>
                          ctrl.updateField(
                            isElementary
                              ? [
                                  'flowInformation',
                                  'dataSetInformation',
                                  'classificationInformation',
                                  'common:elementaryFlowCategorization',
                                  'common:category',
                                ]
                              : [
                                  'flowInformation',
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
                      name='typeOfDataSet'
                      className={`${FIELD_SPAN.third} flex flex-col gap-1.5`}
                    >
                      <Label htmlFor='flow-type-select'>
                        <FormattedMessage
                          id='pages.flow.view.modellingAndValidation.typeOfDataSet'
                          defaultMessage='Type of flow'
                        />
                        <span className='text-destructive ml-0.5'>*</span>
                      </Label>
                      <Select value={flowType} onValueChange={handleFlowTypeChange}>
                        <SelectTrigger
                          id='flow-type-select'
                          aria-label={intl.formatMessage({
                            id: 'pages.flow.view.modellingAndValidation.typeOfDataSet',
                            defaultMessage: 'Type of flow',
                          })}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {FLOW_TYPE_OPTIONS.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value}>
                              <FormattedMessage id={opt.id} defaultMessage={opt.defaultMessage} />
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </ValidationField>
                    <ValidationField className={FIELD_SPAN.wide} name='synonyms'>
                      <MultiLangField
                        idPrefix='flow-synonyms'
                        label={intl.formatMessage({
                          id: 'pages.flow.view.flowInformation.synonyms',
                          defaultMessage: 'Synonyms',
                        })}
                        value={dataInfo['common:synonyms']}
                        onChange={(next) =>
                          ctrl.updateField(
                            ['flowInformation', 'dataSetInformation', 'common:synonyms'],
                            next,
                          )
                        }
                      />
                    </ValidationField>

                    <ValidationField
                      name='CASNumber'
                      className={`${FIELD_SPAN.xs} flex flex-col gap-1.5`}
                    >
                      <Label htmlFor='flow-cas'>
                        <FormattedMessage
                          id='pages.flow.view.flowInformation.CASNumber'
                          defaultMessage='CAS Number'
                        />
                      </Label>
                      <Input
                        id='flow-cas'
                        spellCheck={false}
                        value={dataInfo.CASNumber ?? ''}
                        onChange={(event) =>
                          ctrl.updateField(
                            ['flowInformation', 'dataSetInformation', 'CASNumber'],
                            event.target.value,
                          )
                        }
                      />
                    </ValidationField>
                    <ValidationField
                      name='sumFormula'
                      className={`${FIELD_SPAN.xs} flex flex-col gap-1.5`}
                    >
                      <Label htmlFor='flow-sum-formula'>
                        <FormattedMessage
                          id='pages.flow.view.flowInformation.sumFormula'
                          defaultMessage='Sum formula'
                        />
                      </Label>
                      <Input
                        id='flow-sum-formula'
                        spellCheck={false}
                        value={dataInfo.sumFormula ?? ''}
                        onChange={(event) =>
                          ctrl.updateField(
                            ['flowInformation', 'dataSetInformation', 'sumFormula'],
                            event.target.value,
                          )
                        }
                      />
                    </ValidationField>
                    <ValidationField
                      name='ECNumber'
                      className={`${FIELD_SPAN.sm} flex flex-col gap-1.5`}
                    >
                      <Label htmlFor='flow-ec-number'>
                        <FormattedMessage
                          id='pages.flow.view.flowInformation.ECNumber'
                          defaultMessage='EC Number'
                        />
                      </Label>
                      <Input
                        id='flow-ec-number'
                        spellCheck={false}
                        value={dataInfo['common:other']?.['ecn:ECNumber'] ?? ''}
                        onChange={(event) =>
                          ctrl.updateField(
                            [
                              'flowInformation',
                              'dataSetInformation',
                              'common:other',
                              'ecn:ECNumber',
                            ],
                            event.target.value,
                          )
                        }
                      />
                    </ValidationField>

                    <ValidationField
                      name='locationOfSupply'
                      className={`${FIELD_SPAN.md} flex flex-col gap-1.5`}
                    >
                      <Label htmlFor='flow-location-select'>
                        <FormattedMessage
                          id='pages.flow.view.flowInformation.locationOfSupply'
                          defaultMessage='Location of supply'
                        />
                      </Label>
                      <Select
                        value={geography.locationOfSupply ?? ''}
                        onValueChange={(next) =>
                          ctrl.updateField(
                            ['flowInformation', 'geography', 'locationOfSupply'],
                            next,
                          )
                        }
                      >
                        <SelectTrigger
                          id='flow-location-select'
                          aria-label={intl.formatMessage({
                            id: 'pages.flow.view.flowInformation.locationOfSupply',
                            defaultMessage: 'Location of supply',
                          })}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {locationOptions.map((loc) => (
                            <SelectItem key={loc.value} value={loc.value}>
                              {loc.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </ValidationField>

                    <ValidationField
                      name='referenceToTechnicalSpecification'
                      className={FIELD_SPAN.md}
                    >
                      <ReferencePickerField
                        label={intl.formatMessage({
                          id: 'pages.flow.view.flowInformation.referenceToTechnicalSpecification',
                          defaultMessage: 'Technical specification',
                        })}
                        value={technology.referenceToTechnicalSpecification}
                        onChange={(next) =>
                          ctrl.updateField(
                            ['flowInformation', 'technology', 'referenceToTechnicalSpecification'],
                            next ?? {},
                          )
                        }
                        onUpdateLatest={() =>
                          ctrl.updateReferenceToLatest(
                            'sources',
                            ['flowInformation', 'technology', 'referenceToTechnicalSpecification'],
                            technology.referenceToTechnicalSpecification,
                          )
                        }
                        renderPicker={({ open: pOpen, onClose: pClose, onSelect }) => (
                          <SourcePickerDialog open={pOpen} onClose={pClose} onSelect={onSelect} />
                        )}
                      />
                    </ValidationField>

                    <ValidationField name='generalComment' className={FIELD_SPAN.full}>
                      <MultiLangField
                        multiline
                        idPrefix='flow-comment'
                        label={intl.formatMessage({
                          id: 'pages.flow.view.flowInformation.generalComment',
                          defaultMessage: 'General comment on data set',
                        })}
                        value={dataInfo['common:generalComment']}
                        onChange={(next) =>
                          ctrl.updateField(
                            ['flowInformation', 'dataSetInformation', 'common:generalComment'],
                            next,
                          )
                        }
                      />
                    </ValidationField>

                    <ValidationField name='technologicalApplicability' className={FIELD_SPAN.full}>
                      <MultiLangField
                        multiline
                        idPrefix='flow-tech-applicability'
                        label={intl.formatMessage({
                          id: 'pages.flow.view.flowInformation.technologicalApplicability',
                          defaultMessage: 'Technical purpose of product or waste',
                        })}
                        value={technology.technologicalApplicability}
                        onChange={(next) =>
                          ctrl.updateField(
                            ['flowInformation', 'technology', 'technologicalApplicability'],
                            next,
                          )
                        }
                      />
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
                id='pages.flow.view.modellingAndValidation'
                defaultMessage='Modelling and validation'
              />
            ),
            hasError: ctrl.errorTabs.includes('modellingAndValidation'),
            content: (
              <ComplianceFormSection
                compliance={
                  ctrl.formData.modellingAndValidation?.complianceDeclarations?.compliance
                }
                onUpdate={ctrl.updateField}
              />
            ),
          },
          {
            id: 'administrativeInformation',
            label: (
              <FormattedMessage
                id='pages.flow.view.administrativeInformation'
                defaultMessage='Administrative information'
              />
            ),
            hasError: ctrl.errorTabs.includes('administrativeInformation'),
            content: (
              <AdminInfoFormSection
                admin={ctrl.formData.administrativeInformation}
                onUpdate={ctrl.updateField}
                showPersonEntering
                precedingTable='flows'
                renderPrecedingPicker={({ open: pOpen, onClose: pClose, onSelect }) => (
                  <FlowPickerDialog open={pOpen} onClose={pClose} onSelect={onSelect} />
                )}
                versionDisabled={state?.action === 'edit'}
              />
            ),
          },
          {
            id: 'flowProperties',
            label: (
              <FormattedMessage
                id='pages.flow.view.flowProperties'
                defaultMessage='Flow property'
              />
            ),
            hasError: ctrl.errorTabs.includes('flowProperties'),
            content: (
              <FormSectionCard
                title={
                  <FormattedMessage
                    id='pages.flow.view.flowProperties'
                    defaultMessage='Flow property'
                  />
                }
                actions={
                  <Button size='xs' onClick={openAddProp}>
                    <Plus className='size-3.5' />
                    <FormattedMessage id='pages.button.add' defaultMessage='Add' />
                  </Button>
                }
              >
                <div className='border-border overflow-hidden rounded-lg border'>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>#</TableHead>
                        <TableHead>
                          <FormattedMessage
                            id='pages.flow.view.flowProperties.referenceToFlowPropertyDataSet'
                            defaultMessage='Flow property'
                          />
                        </TableHead>
                        <TableHead>
                          <FormattedMessage
                            id='pages.flow.view.flowProperties.meanValue'
                            defaultMessage='Mean value (of flow property)'
                          />
                        </TableHead>
                        <TableHead>
                          <FormattedMessage
                            id='pages.unitgroup.unit.quantitativeReference'
                            defaultMessage='Quantitative reference'
                          />
                        </TableHead>
                        <TableHead className='bg-background sticky right-0 text-right'>
                          <FormattedMessage
                            id='pages.table.title.option'
                            defaultMessage='Actions'
                          />
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {flowPropList.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={5} className='text-muted-foreground h-16 text-center'>
                            <FormattedMessage
                              id='pages.table.empty'
                              defaultMessage='No records found'
                            />
                          </TableCell>
                        </TableRow>
                      ) : (
                        flowPropList.map((item, idx) => (
                          <ValidationRow
                            name={'flowProperty[#' + item['@dataSetInternalID'] + ']'}
                            index={idx}
                            key={item['@dataSetInternalID']}
                          >
                            <TableCell>
                              <Badge variant='outline' className='font-mono text-xs'>
                                {item['@dataSetInternalID']}
                              </Badge>
                            </TableCell>
                            <TableCell className='min-w-32 font-medium'>
                              {getLangText(
                                item.referenceToFlowPropertyDataSet?.['common:shortDescription'],
                                lang,
                              )}
                            </TableCell>
                            <TableCell className='font-mono text-xs'>
                              {item.meanValue || '-'}
                            </TableCell>
                            <TableCell>
                              <Switch
                                checked={Boolean(item.quantitativeReference)}
                                onCheckedChange={(checked) =>
                                  setFlowProps(
                                    flowPropList.map((fp, fpIdx) => ({
                                      ...fp,
                                      quantitativeReference: fpIdx === idx ? checked : false,
                                    })),
                                  )
                                }
                                aria-label={`${intl.formatMessage({
                                  id: 'pages.unitgroup.unit.quantitativeReference',
                                  defaultMessage: 'Quantitative reference',
                                })} ${item['@dataSetInternalID']}`}
                              />
                            </TableCell>
                            <TableCell className='bg-background sticky right-0 text-right'>
                              <div className='flex items-center justify-end gap-1'>
                                <Button
                                  data-validation-edit
                                  variant='ghost'
                                  size='icon-sm'
                                  onClick={() => openEditProp(idx)}
                                  aria-label={intl.formatMessage({
                                    id: 'pages.button.edit',
                                    defaultMessage: 'Edit',
                                  })}
                                >
                                  <Pencil className='size-3.5' />
                                </Button>
                                <Button
                                  variant='ghost'
                                  size='icon-sm'
                                  onClick={() =>
                                    setFlowProps(flowPropList.filter((_, fpIdx) => fpIdx !== idx))
                                  }
                                  aria-label={intl.formatMessage({
                                    id: 'pages.button.delete',
                                    defaultMessage: 'Delete',
                                  })}
                                >
                                  <Trash2 className='text-destructive size-3.5' />
                                </Button>
                              </div>
                            </TableCell>
                          </ValidationRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </FormSectionCard>
            ),
          },
        ]}
      />

      <Dialog open={propModalOpen} onOpenChange={setPropModalOpen}>
        <DialogContent className='max-h-[85vh] overflow-y-auto sm:max-w-xl'>
          <DialogHeader>
            <DialogTitle>
              <FormattedMessage
                id='pages.flow.view.flowProperties.referenceToFlowPropertyDataSet'
                defaultMessage='Flow property'
              />
            </DialogTitle>
          </DialogHeader>

          <div className='flex flex-col gap-4'>
            <ReferencePickerField
              required
              label={intl.formatMessage({
                id: 'pages.flow.view.flowProperties.referenceToFlowPropertyDataSet',
                defaultMessage: 'Flow property',
              })}
              value={propDraft.referenceToFlowPropertyDataSet}
              onChange={(next) =>
                setPropDraft((prev) => ({
                  ...prev,
                  referenceToFlowPropertyDataSet:
                    (next as FlowPropertyData['referenceToFlowPropertyDataSet']) ?? undefined,
                }))
              }
              renderPicker={({ open: pOpen, onClose: pClose, onSelect }) => (
                <FlowpropertyPickerDialog open={pOpen} onClose={pClose} onSelect={onSelect} />
              )}
            />

            <div className='grid gap-3 sm:grid-cols-3'>
              <div className='flex flex-col gap-1.5'>
                <Label htmlFor='fp-mean'>
                  <FormattedMessage
                    id='pages.flow.view.flowProperties.meanValue'
                    defaultMessage='Mean value (of flow property)'
                  />
                </Label>
                <Input
                  id='fp-mean'
                  value={propDraft.meanValue ?? ''}
                  onChange={(event) =>
                    setPropDraft((prev) => ({ ...prev, meanValue: event.target.value }))
                  }
                />
              </div>
              <div className='flex flex-col gap-1.5'>
                <Label htmlFor='fp-min'>
                  <FormattedMessage
                    id='pages.flow.view.flowProperties.minimumValue'
                    defaultMessage='Minimum value'
                  />
                </Label>
                <Input
                  id='fp-min'
                  value={propDraft.minimumValue ?? ''}
                  onChange={(event) =>
                    setPropDraft((prev) => ({ ...prev, minimumValue: event.target.value }))
                  }
                />
              </div>
              <div className='flex flex-col gap-1.5'>
                <Label htmlFor='fp-max'>
                  <FormattedMessage
                    id='pages.flow.view.flowProperties.maximumValue'
                    defaultMessage='Maximum value'
                  />
                </Label>
                <Input
                  id='fp-max'
                  value={propDraft.maximumValue ?? ''}
                  onChange={(event) =>
                    setPropDraft((prev) => ({ ...prev, maximumValue: event.target.value }))
                  }
                />
              </div>
            </div>

            <div className='grid gap-3 sm:grid-cols-2'>
              <div className='flex flex-col gap-1.5'>
                <Label>
                  <FormattedMessage
                    id='pages.flow.view.flowProperties.uncertaintyDistributionType'
                    defaultMessage='Uncertainty distribution type'
                  />
                </Label>
                <Select
                  value={propDraft.uncertaintyDistributionType ?? ''}
                  onValueChange={(next) =>
                    setPropDraft((prev) => ({ ...prev, uncertaintyDistributionType: next }))
                  }
                >
                  <SelectTrigger
                    aria-label={intl.formatMessage({
                      id: 'pages.flow.view.flowProperties.uncertaintyDistributionType',
                      defaultMessage: 'Uncertainty distribution type',
                    })}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {UNCERTAINTY_DISTRIBUTION_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        <FormattedMessage id={opt.id} defaultMessage={opt.defaultMessage} />
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className='flex flex-col gap-1.5'>
                <Label htmlFor='fp-rsd'>
                  <FormattedMessage
                    id='pages.flow.view.flowProperties.relativeStandardDeviation95In'
                    defaultMessage='Relative standard deviation (95%) in %'
                  />
                </Label>
                <Input
                  id='fp-rsd'
                  value={String(propDraft.relativeStandardDeviation95In ?? '')}
                  onChange={(event) =>
                    setPropDraft((prev) => ({
                      ...prev,
                      relativeStandardDeviation95In: event.target.value,
                    }))
                  }
                />
              </div>
            </div>

            <div className='flex flex-col gap-1.5'>
              <Label>
                <FormattedMessage
                  id='pages.flow.view.flowProperties.dataDerivationType'
                  defaultMessage='Data derivation type/status'
                />
              </Label>
              <Select
                value={propDraft.dataDerivationTypeStatus ?? ''}
                onValueChange={(next) =>
                  setPropDraft((prev) => ({ ...prev, dataDerivationTypeStatus: next }))
                }
              >
                <SelectTrigger
                  aria-label={intl.formatMessage({
                    id: 'pages.flow.view.flowProperties.dataDerivationType',
                    defaultMessage: 'Data derivation type/status',
                  })}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DATA_DERIVATION_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      <FormattedMessage id={opt.id} defaultMessage={opt.defaultMessage} />
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <MultiLangField
              idPrefix='fp-prop-comment'
              label={intl.formatMessage({
                id: 'pages.flow.view.flowProperties.generalComment',
                defaultMessage: 'Comment',
              })}
              value={propDraft.generalComment as any}
              onChange={(next) => setPropDraft((prev) => ({ ...prev, generalComment: next }))}
            />

            <div className='flex items-center justify-between'>
              <Label htmlFor='fp-prop-qref'>
                <FormattedMessage
                  id='pages.unitgroup.unit.quantitativeReference'
                  defaultMessage='Quantitative reference'
                />
              </Label>
              <Switch
                id='fp-prop-qref'
                checked={Boolean(propDraft.quantitativeReference)}
                onCheckedChange={(checked) =>
                  setPropDraft((prev) => ({ ...prev, quantitativeReference: checked }))
                }
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant='outline' onClick={() => setPropModalOpen(false)}>
              <FormattedMessage id='pages.button.cancel' defaultMessage='Cancel' />
            </Button>
            <Button onClick={savePropDraft}>
              <FormattedMessage id='pages.button.confirm' defaultMessage='Confirm' />
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
