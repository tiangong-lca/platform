import { ValidationField, ValidationRow } from '@/features/datasets/shared/ValidationField';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';

import { useAppLocale } from '@/app/providers/AppIntlProvider';
import { MultiLangField } from '@/components/shared/MultiLangField';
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
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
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
import {
  buildUnitgroupUnitsValidationDetails,
  normalizeUnitgroupSdkValidationDetails,
} from '@/pages/Unitgroups/sdkValidation';
import { initVersion } from '@/services/general/data';
import { formatDateTime, getLang, getLangList, getLangText } from '@/services/general/util';
import {
  createUnitGroup,
  createUnitGroupVersion,
  getUnitGroupDetail,
  updateUnitGroup,
} from '@/services/unitgroups/api';
import type { UnitItem } from '@/services/unitgroups/data';
import { genUnitGroupFromData, genUnitGroupJsonOrdered } from '@/services/unitgroups/util';

import { UnitgroupPickerDialog } from './UnitgroupPickerDialog';

export interface UnitgroupFormSheetProps {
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

const createEmptyUnitgroupForm = () => ({
  unitGroupInformation: { dataSetInformation: {} },
  modellingAndValidation: { complianceDeclarations: { compliance: {} } },
  administrativeInformation: {
    dataEntryBy: { 'common:timeStamp': formatDateTime(new Date()) },
    publicationAndOwnership: { 'common:dataSetVersion': initVersion },
  },
  units: { unit: [] },
});

function nextUnitInternalId(units: UnitItem[]): string {
  const maxId = units.reduce((acc, item) => Math.max(acc, Number(item['@dataSetInternalID'])), -1);
  return String(maxId + 1);
}

export function UnitgroupFormSheet({ state, onClose, onSaved }: UnitgroupFormSheetProps) {
  const intl = useIntl();
  const { locale } = useAppLocale();
  const lang = getLang(locale);
  const [taxonomyOptions, setTaxonomyOptions] = useState<TaxonomyNode[]>([]);
  const [unitModalOpen, setUnitModalOpen] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [unitDraft, setUnitDraft] = useState<UnitItem>({});

  const ctrl = useDatasetFormController({
    state,
    defaultTab: 'unitGroupInformation',
    table: 'unitgroups',
    datasetType: 'unit group data set',
    importKey: 'unitGroupDataSet',
    createEmpty: createEmptyUnitgroupForm,
    parseFromRaw: (raw) => genUnitGroupFromData(raw) as Record<string, any>,
    buildOrderedJson: genUnitGroupJsonOrdered,
    loadDetail: getUnitGroupDetail,
    createRecord: createUnitGroup,
    updateRecord: updateUnitGroup,
    createVersionRecord: createUnitGroupVersion,
    normalizeSdkDetails: normalizeUnitgroupSdkValidationDetails,
    getExtraSdkDetails: (data) => buildUnitgroupUnitsValidationDetails(data.units),
    defaultRefSeeds: DEFAULT_REFS,
    onSaved,
  });

  useEffect(() => {
    let active = true;
    void loadClassificationTaxonomy('UnitGroup', lang).then((nodes) => {
      if (active) setTaxonomyOptions(nodes);
    });
    return () => {
      active = false;
    };
  }, [lang]);

  const dataInfo = ctrl.formData.unitGroupInformation.dataSetInformation;
  const classSelection = formClassToTaxonomySelection(
    dataInfo.classificationInformation?.['common:classification']?.['common:class'],
    taxonomyOptions,
  );
  const unitList: UnitItem[] = Array.isArray(ctrl.formData.units?.unit)
    ? ctrl.formData.units.unit
    : [];

  const setUnits = (nextUnits: UnitItem[]) => ctrl.updateField(['units', 'unit'], nextUnits);

  const openAddUnit = () => {
    setEditingIndex(null);
    setUnitDraft({
      '@dataSetInternalID': nextUnitInternalId(unitList),
      name: '',
      meanValue: '1',
      generalComment: [],
      quantitativeReference: unitList.length === 0,
    });
    setUnitModalOpen(true);
  };

  const openEditUnit = (index: number) => {
    const target = unitList[index];
    setEditingIndex(index);
    setUnitDraft({ ...target, generalComment: getLangList(target.generalComment) });
    setUnitModalOpen(true);
  };

  const saveUnitDraft = () => {
    const isRef = Boolean(unitDraft.quantitativeReference);
    const baseList = isRef
      ? unitList.map((item) => ({ ...item, quantitativeReference: false }))
      : [...unitList];
    const normalized: UnitItem = {
      ...unitDraft,
      '@dataSetInternalID': unitDraft['@dataSetInternalID']!,
      quantitativeReference: isRef,
    };
    setUnits(
      editingIndex === null
        ? [...baseList, normalized]
        : baseList.map((item, idx) => (idx === editingIndex ? normalized : item)),
    );
    setUnitModalOpen(false);
  };

  const titleByAction = {
    create: (
      <FormattedMessage
        id='pages.unitgroup.drawer.title.create'
        defaultMessage='Create Unit group'
      />
    ),
    edit: (
      <FormattedMessage id='pages.unitgroup.drawer.title.edit' defaultMessage='Edit Unit group' />
    ),
    copy: (
      <FormattedMessage id='pages.unitgroup.drawer.title.copy' defaultMessage='Copy Unit group' />
    ),
    createVersion: (
      <FormattedMessage
        id='pages.unitgroup.drawer.title.createVersion'
        defaultMessage='Create version'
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
        onCheckData={ctrl.handleCheckData}
        onSubmitReview={state?.action === 'edit' ? ctrl.handleSubmitReview : undefined}
        onSave={ctrl.handleSave}
        tabs={[
          {
            id: 'unitGroupInformation',
            label: (
              <FormattedMessage
                id='pages.unitgroup.unitGroupInformation'
                defaultMessage='Unit group information'
              />
            ),
            hasError: ctrl.errorTabs.includes('unitGroupInformation'),
            content: (
              <FormSectionCard
                title={
                  <FormattedMessage
                    id='pages.unitgroup.unitGroupInformation'
                    defaultMessage='Unit group information'
                  />
                }
              >
                <FormGrid>
                  <ValidationField className={FIELD_SPAN.md} name='name'>
                    <MultiLangField
                      required
                      idPrefix='unitgroup-name'
                      label={intl.formatMessage({
                        id: 'pages.unitgroup.name',
                        defaultMessage: 'Name of unit group',
                      })}
                      value={dataInfo['common:name']}
                      onChange={(next) =>
                        ctrl.updateField(
                          ['unitGroupInformation', 'dataSetInformation', 'common:name'],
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
                        id='pages.unitgroup.classification'
                        defaultMessage='Classification'
                      />
                    </Label>
                    <TaxonomyCascader
                      options={taxonomyOptions}
                      value={classSelection}
                      onChange={(next) =>
                        ctrl.updateField(
                          [
                            'unitGroupInformation',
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
                      multiline
                      idPrefix='unitgroup-comment'
                      label={intl.formatMessage({
                        id: 'pages.unitgroup.generalComment',
                        defaultMessage: 'General comment',
                      })}
                      value={dataInfo['common:generalComment']}
                      onChange={(next) =>
                        ctrl.updateField(
                          ['unitGroupInformation', 'dataSetInformation', 'common:generalComment'],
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
                id='pages.unitgroup.modellingAndValidation'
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
                id='pages.unitgroup.administrativeInformation'
                defaultMessage='Administrative information'
              />
            ),
            hasError: ctrl.errorTabs.includes('administrativeInformation'),
            content: (
              <AdminInfoFormSection
                admin={ctrl.formData.administrativeInformation}
                onUpdate={ctrl.updateField}
                precedingTable='unitgroups'
                renderPrecedingPicker={({ open: pOpen, onClose: pClose, onSelect }) => (
                  <UnitgroupPickerDialog open={pOpen} onClose={pClose} onSelect={onSelect} />
                )}
                versionDisabled={state?.action === 'edit'}
              />
            ),
          },
          {
            id: 'units',
            label: <FormattedMessage id='pages.unitgroup.units' defaultMessage='Units' />,
            hasError: ctrl.errorTabs.includes('units'),
            content: (
              <FormSectionCard
                title={<FormattedMessage id='pages.unitgroup.units' defaultMessage='Units' />}
                actions={
                  <Button size='xs' onClick={openAddUnit}>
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
                            id='pages.unitgroup.unitName'
                            defaultMessage='Name of unit'
                          />
                        </TableHead>
                        <TableHead>
                          <FormattedMessage
                            id='pages.unitgroup.unit.meanValue'
                            defaultMessage='Mean value (of unit)'
                          />
                        </TableHead>
                        <TableHead>
                          <FormattedMessage
                            id='pages.unitgroup.unit.generalComment'
                            defaultMessage='Comment'
                          />
                        </TableHead>
                        <TableHead>
                          <FormattedMessage
                            id='pages.unitgroup.unit.quantitativeReference'
                            defaultMessage='Quantitative reference'
                          />
                        </TableHead>
                        <TableHead className='text-right'>
                          <FormattedMessage
                            id='pages.table.title.option'
                            defaultMessage='Actions'
                          />
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {unitList.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={6} className='text-muted-foreground h-16 text-center'>
                            <FormattedMessage
                              id='pages.table.empty'
                              defaultMessage='No records found'
                            />
                          </TableCell>
                        </TableRow>
                      ) : (
                        unitList.map((item, idx) => (
                          <ValidationRow
                            name={'unit[#' + item['@dataSetInternalID'] + ']'}
                            index={idx}
                            key={item['@dataSetInternalID']}
                          >
                            <TableCell>
                              <Badge variant='outline' className='font-mono text-xs'>
                                {item['@dataSetInternalID']}
                              </Badge>
                            </TableCell>
                            <TableCell className='font-medium'>{item.name || '-'}</TableCell>
                            <TableCell className='font-mono text-xs'>
                              {item.meanValue || '-'}
                            </TableCell>
                            <TableCell className='max-w-xs truncate text-xs'>
                              {getLangText(item.generalComment, lang)}
                            </TableCell>
                            <TableCell>
                              <Switch
                                checked={Boolean(item.quantitativeReference)}
                                onCheckedChange={(checked) =>
                                  setUnits(
                                    unitList.map((u, uIdx) => ({
                                      ...u,
                                      quantitativeReference: uIdx === idx ? checked : false,
                                    })),
                                  )
                                }
                                aria-label={`${intl.formatMessage({
                                  id: 'pages.unitgroup.unit.quantitativeReference',
                                  defaultMessage: 'Quantitative reference',
                                })} ${item.name || item['@dataSetInternalID']}`}
                              />
                            </TableCell>
                            <TableCell className='text-right'>
                              <div className='flex items-center justify-end gap-1'>
                                <Button
                                  data-validation-edit
                                  variant='ghost'
                                  size='icon-sm'
                                  onClick={() => openEditUnit(idx)}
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
                                    setUnits(unitList.filter((_, uIdx) => uIdx !== idx))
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

      <Dialog open={unitModalOpen} onOpenChange={setUnitModalOpen}>
        <DialogContent className='sm:max-w-lg'>
          <DialogHeader>
            <DialogTitle>
              {editingIndex === null ? (
                <FormattedMessage
                  id='pages.unitgroup.unit.drawer.title.create'
                  defaultMessage='Create Unit'
                />
              ) : (
                <FormattedMessage
                  id='pages.unitgroup.unit.drawer.title.edit'
                  defaultMessage='Edit Unit'
                />
              )}
            </DialogTitle>
          </DialogHeader>

          <div className='flex flex-col gap-4'>
            <div className='grid gap-3 sm:grid-cols-2'>
              <div className='flex flex-col gap-1.5'>
                <Label htmlFor='unit-name'>
                  <FormattedMessage id='pages.unitgroup.unitName' defaultMessage='Name of unit' />
                </Label>
                <Input
                  id='unit-name'
                  value={unitDraft.name ?? ''}
                  onChange={(event) =>
                    setUnitDraft((prev) => ({ ...prev, name: event.target.value }))
                  }
                />
              </div>
              <div className='flex flex-col gap-1.5'>
                <Label htmlFor='unit-mean-value'>
                  <FormattedMessage
                    id='pages.unitgroup.unit.meanValue'
                    defaultMessage='Mean value (of unit)'
                  />
                </Label>
                <Input
                  id='unit-mean-value'
                  value={unitDraft.meanValue ?? ''}
                  onChange={(event) =>
                    setUnitDraft((prev) => ({ ...prev, meanValue: event.target.value }))
                  }
                />
              </div>
            </div>

            <MultiLangField
              idPrefix='unit-comment'
              label={intl.formatMessage({
                id: 'pages.unitgroup.unit.generalComment',
                defaultMessage: 'Comment',
              })}
              value={unitDraft.generalComment as any}
              onChange={(next) => setUnitDraft((prev) => ({ ...prev, generalComment: next }))}
            />

            <div className='flex items-center justify-between'>
              <Label htmlFor='unit-qref'>
                <FormattedMessage
                  id='pages.unitgroup.unit.quantitativeReference'
                  defaultMessage='Quantitative reference'
                />
              </Label>
              <Switch
                id='unit-qref'
                checked={Boolean(unitDraft.quantitativeReference)}
                onCheckedChange={(checked) =>
                  setUnitDraft((prev) => ({ ...prev, quantitativeReference: checked }))
                }
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant='outline' onClick={() => setUnitModalOpen(false)}>
              <FormattedMessage id='pages.button.cancel' defaultMessage='Cancel' />
            </Button>
            <Button onClick={saveUnitDraft}>
              <FormattedMessage id='pages.button.confirm' defaultMessage='Confirm' />
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
