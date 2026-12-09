import { useEffect, useState } from 'react';
import { FormattedMessage } from 'react-intl';

import { useAppLocale } from '@/app/providers/AppIntlProvider';
import { hasMultiLangContent, MultiLangDisplay } from '@/components/shared/MultiLangField';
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
import { formatClassificationValues } from '@/features/datasets/shared/datasetOptions';
import { getLang, getLangText } from '@/services/general/util';
import { getUnitGroupDetail } from '@/services/unitgroups/api';
import type { UnitItem } from '@/services/unitgroups/data';
import { genUnitGroupFromData } from '@/services/unitgroups/util';

export interface UnitgroupViewSheetProps {
  target: { id: string; version: string } | null;
  onClose: () => void;
}

export function UnitgroupViewSheet({ target, onClose }: UnitgroupViewSheetProps) {
  const { locale } = useAppLocale();
  const lang = getLang(locale);
  const [activeTab, setActiveTab] = useState('unitGroupInformation');
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState<Record<string, any> | null>(null);

  useEffect(() => {
    if (!target) return;
    let active = true;
    setActiveTab('unitGroupInformation');
    setLoading(true);
    void getUnitGroupDetail(target.id, target.version)
      .then((res) => {
        if (active) {
          setDetail(
            genUnitGroupFromData(res?.data?.json?.unitGroupDataSet ?? {}) as Record<string, any>,
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [target]);

  const dataInfo = detail?.unitGroupInformation?.dataSetInformation ?? {};
  const classValues =
    dataInfo.classificationInformation?.['common:classification']?.['common:class']?.value;
  const units: UnitItem[] = Array.isArray(detail?.units?.unit) ? detail.units.unit : [];

  return (
    <DatasetViewShell
      open={Boolean(target)}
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
                    key: 'id',
                    label: <FormattedMessage id='pages.unitgroup.id' defaultMessage='ID' />,
                    value: (
                      <span className='font-mono text-xs'>
                        {dataInfo['common:UUID'] || target?.id}
                      </span>
                    ),
                    alwaysShow: true,
                    span: 'md',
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
                    key: 'name',
                    label: (
                      <FormattedMessage
                        id='pages.unitgroup.name'
                        defaultMessage='Name of unit group'
                      />
                    ),
                    value: <MultiLangDisplay value={dataInfo['common:name']} />,
                    isEmpty: !hasMultiLangContent(dataInfo['common:name']),
                    alwaysShow: true,
                    span: 'full',
                  },
                  {
                    key: 'comment',
                    label: (
                      <FormattedMessage
                        id='pages.unitgroup.generalComment'
                        defaultMessage='General comment'
                      />
                    ),
                    value: <MultiLangDisplay value={dataInfo['common:generalComment']} />,
                    isEmpty: !hasMultiLangContent(dataInfo['common:generalComment']),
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
                          <TableCell className='font-mono text-xs'>
                            {unit['@dataSetInternalID']}
                          </TableCell>
                          <TableCell className='font-medium'>{unit.name}</TableCell>
                          <TableCell className='font-mono text-xs'>{unit.meanValue}</TableCell>
                          <TableCell className='text-xs'>
                            {getLangText(unit.generalComment, lang)}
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
