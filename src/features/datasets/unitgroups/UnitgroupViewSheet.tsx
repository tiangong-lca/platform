import { useDatasetTaxonomy } from '../shared/DatasetReferences';
import { DatasetText, useDatasetReading, type ReadingChoice } from '../shared/DatasetReading';
import { useEffect, useState } from 'react';
import { FormattedMessage } from 'react-intl';

import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  AdminInfoViewSection,
  ComplianceViewSection,
} from '@/features/datasets/shared/AdminAndComplianceSections';
import {
  DatasetViewShell,
  FormSectionCard,
  ViewFieldGrid,
} from '@/features/datasets/shared/DatasetFormShell';
import {
  formClassToTaxonomySelection,
  formatClassificationValues,
} from '@/features/datasets/shared/datasetOptions';
import { getUnitGroupDetail } from '@/services/unitgroups/api';
import type { UnitItem } from '@/services/unitgroups/data';
import { genUnitGroupFromData } from '@/services/unitgroups/util';

export interface UnitgroupViewSheetProps {
  target: { id: string; version: string } | null;
  onClose: () => void;
  onEdit?: (tab: string, reading: ReadingChoice) => void;
}

export function UnitgroupViewSheet({ target, onClose, onEdit }: UnitgroupViewSheetProps) {
  const [activeTab, setActiveTab] = useState('unitGroupInformation');
  const targetKey = target ? `${target.id}:${target.version}` : null;
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const loading = Boolean(targetKey) && loadedKey !== targetKey;
  const [detail, setDetail] = useState<Record<string, any> | null>(null);

  useEffect(() => {
    if (!target) {
      setLoadedKey(null);
      setDetail(null);
      return;
    }
    const key = `${target.id}:${target.version}`;
    let active = true;
    setActiveTab('unitGroupInformation');
    void getUnitGroupDetail(target.id, target.version)
      .then((res) => {
        if (active) {
          setDetail(
            genUnitGroupFromData(res?.data?.json?.unitGroupDataSet ?? {}) as Record<string, any>,
          );
        }
      })
      .finally(() => {
        if (active) setLoadedKey(key);
      });
    return () => {
      active = false;
    };
  }, [target]);

  const dataInfo = detail?.unitGroupInformation?.dataSetInformation ?? {};
  const reading = useDatasetReading(detail);
  const taxonomy = useDatasetTaxonomy('UnitGroup', reading.lang);
  const classValues = formClassToTaxonomySelection(
    dataInfo.classificationInformation?.['common:classification']?.['common:class'],
    taxonomy ?? [],
  ).labels;
  const units: UnitItem[] = Array.isArray(detail?.units?.unit) ? detail.units.unit : [];

  return (
    <DatasetViewShell
      reading={reading}
      nameValue={dataInfo['common:name']}
      open={Boolean(target)}
      onEdit={onEdit}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={
        <FormattedMessage id='pages.unitgroup.drawer.title.view' defaultMessage='View Unit group' />
      }
      id={target?.id}
      version={target?.version}
      tableName='unitgroups'
      activeTab={activeTab}
      onTabChange={setActiveTab}
      loading={loading}
      tabs={[
        {
          id: 'unitGroupInformation',
          label: (
            <FormattedMessage
              id='pages.unitgroup.unitGroupInformation'
              defaultMessage='Unit group information'
            />
          ),
          content: (
            <FormSectionCard
              title={
                <FormattedMessage
                  id='pages.unitgroup.unitGroupInformation'
                  defaultMessage='Unit group information'
                />
              }
            >
              <ViewFieldGrid
                items={[
                  {
                    key: 'name',
                    label: (
                      <FormattedMessage
                        id='pages.unitgroup.name'
                        defaultMessage='Name of unit group'
                      />
                    ),
                    translation: { value: dataInfo['common:name'] },
                    alwaysShow: true,
                  },
                  {
                    key: 'classification',
                    label: (
                      <FormattedMessage
                        id='pages.unitgroup.classification'
                        defaultMessage='Classification'
                      />
                    ),
                    value: formatClassificationValues(classValues),
                  },
                  {
                    key: 'comment',
                    label: (
                      <FormattedMessage
                        id='pages.unitgroup.generalComment'
                        defaultMessage='General comment'
                      />
                    ),
                    translation: { value: dataInfo['common:generalComment'] },
                    span: 'full',
                  },
                ]}
              />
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
          content: (
            <ComplianceViewSection
              compliance={detail?.modellingAndValidation?.complianceDeclarations?.compliance}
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
          content: <AdminInfoViewSection admin={detail?.administrativeInformation} />,
        },
        {
          id: 'units',
          label: <FormattedMessage id='pages.unitgroup.units' defaultMessage='Units' />,
          content: (
            <FormSectionCard
              title={<FormattedMessage id='pages.unitgroup.units' defaultMessage='Units' />}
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
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {units.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className='text-muted-foreground h-16 text-center'>
                          <FormattedMessage
                            id='pages.table.empty'
                            defaultMessage='No records found'
                          />
                        </TableCell>
                      </TableRow>
                    ) : (
                      units.map((unit) => (
                        <TableRow key={unit['@dataSetInternalID']}>
                          <TableCell className='text-muted-foreground text-sm tabular-nums'>
                            {unit['@dataSetInternalID']}
                          </TableCell>
                          <TableCell className='font-medium'>{unit.name}</TableCell>
                          <TableCell className='text-sm tabular-nums'>{unit.meanValue}</TableCell>
                          <TableCell className='text-muted-foreground text-sm'>
                            <DatasetText value={unit.generalComment} />
                          </TableCell>
                          <TableCell>
                            {unit.quantitativeReference ? (
                              <Badge variant='default'>
                                <FormattedMessage
                                  id='pages.unitgroup.unit.selected'
                                  defaultMessage='Selected'
                                />
                              </Badge>
                            ) : (
                              '-'
                            )}
                          </TableCell>
                        </TableRow>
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
  );
}
