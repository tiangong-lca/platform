import { formatDatasetClassifications } from '../shared/DatasetClassification';
import { useDatasetTaxonomy, useDatasetLocations } from '../shared/DatasetReferences';
import { DatasetText, useDatasetReading, type ReadingChoice } from '../shared/DatasetReading';
import { useEffect, useState } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';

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
  ReferenceViewValue,
} from '@/features/datasets/shared/AdminAndComplianceSections';
import {
  DatasetViewShell,
  FormSectionCard,
  ViewFieldGroups,
} from '@/features/datasets/shared/DatasetFormShell';
import {
  FLOW_TYPE_OPTIONS,
  formClassToTaxonomySelection,
  formatClassificationValues,
  formatLocalizedOption,
} from '@/features/datasets/shared/datasetOptions';
import { getFlowDetail } from '@/services/flows/api';
import type { FlowPropertyData } from '@/services/flows/data';
import { genFlowFromData } from '@/services/flows/util';

export interface FlowViewSheetProps {
  target: { id: string; version: string } | null;
  onClose: () => void;
  onEdit?: (tab: string, reading: ReadingChoice) => void;
}

export function FlowViewSheet({ target, onClose, onEdit }: FlowViewSheetProps) {
  const intl = useIntl();

  const [activeTab, setActiveTab] = useState('flowInformation');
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
    setActiveTab('flowInformation');
    void getFlowDetail(target.id, target.version)
      .then((res) => {
        if (active) {
          const raw = res?.data?.json?.flowDataSet;
          setDetail(raw ? (genFlowFromData(raw) as Record<string, any>) : null);
        }
      })
      .finally(() => {
        if (active) setLoadedKey(key);
      });
    return () => {
      active = false;
    };
  }, [target]);

  const dataInfo = detail?.flowInformation?.dataSetInformation ?? {};
  const geography = detail?.flowInformation?.geography ?? {};
  const technology = detail?.flowInformation?.technology ?? {};
  const flowType = detail?.modellingAndValidation?.LCIMethod?.typeOfDataSet;
  const elementary = flowType === 'Elementary flow';
  const reading = useDatasetReading(detail);
  const taxonomy = useDatasetTaxonomy('Flow', reading.lang, elementary) ?? [];
  const locations = useDatasetLocations(reading.lang) ?? [];
  const classText = elementary
    ? formatClassificationValues(
        formClassToTaxonomySelection(
          dataInfo.classificationInformation?.['common:elementaryFlowCategorization']?.[
            'common:category'
          ],
          taxonomy,
        ).labels,
      )
    : formatDatasetClassifications(
        dataInfo.classificationInformation?.['common:classification'],
        'Flow',
        taxonomy,
      );
  const rawProps = detail?.flowProperties?.flowProperty;
  const flowProps: FlowPropertyData[] = Array.isArray(rawProps) ? rawProps : [];

  return (
    <DatasetViewShell
      reading={reading}
      nameParts={[
        dataInfo.name?.baseName,
        dataInfo.name?.treatmentStandardsRoutes,
        dataInfo.name?.mixAndLocationTypes,
        dataInfo.name?.flowProperties,
      ]}
      sheetWidthClass='sm:max-w-4xl'
      open={Boolean(target)}
      onEdit={onEdit}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={<FormattedMessage id='pages.flow.drawer.title.view' defaultMessage='View Flow' />}
      id={target?.id}
      version={target?.version}
      tableName='flows'
      activeTab={activeTab}
      onTabChange={setActiveTab}
      loading={loading}
      tabs={[
        {
          id: 'flowInformation',
          label: (
            <FormattedMessage
              id='pages.flow.view.flowInformation'
              defaultMessage='Flow information'
            />
          ),
          content: (
            <ViewFieldGroups
              groups={[
                {
                  title: intl.formatMessage({
                    id: 'pages.flow.view.flowInformation.name',
                    defaultMessage: 'Name',
                  }),
                  items: [
                    {
                      key: 'baseName',
                      label: (
                        <FormattedMessage
                          id='pages.flow.view.flowInformation.baseName'
                          defaultMessage='Base name'
                        />
                      ),
                      translation: { value: dataInfo.name?.baseName },
                      alwaysShow: true,
                      span: 'full',
                    },
                    {
                      key: 'treatment',
                      label: (
                        <FormattedMessage
                          id='pages.flow.view.flowInformation.treatmentStandardsRoutes'
                          defaultMessage='Treatment, standards, routes'
                        />
                      ),
                      translation: { value: dataInfo.name?.treatmentStandardsRoutes },
                    },
                    {
                      key: 'mix',
                      label: (
                        <FormattedMessage
                          id='pages.flow.view.flowInformation.mixAndLocationTypes'
                          defaultMessage='Mix and location types'
                        />
                      ),
                      translation: { value: dataInfo.name?.mixAndLocationTypes },
                    },
                    {
                      key: 'flowProperties',
                      label: (
                        <FormattedMessage
                          id='pages.flow.view.flowInformation.flowProperties'
                          defaultMessage='Quantitative flow properties'
                        />
                      ),
                      translation: { value: dataInfo.name?.flowProperties },
                      span: 'full',
                    },
                  ],
                },
                {
                  title: intl.formatMessage({
                    id: 'pages.flow.view.flowInformation.classificationInformation',
                    defaultMessage: 'Category and classification information',
                  }),
                  items: [
                    {
                      key: 'classification',
                      label: (
                        <FormattedMessage
                          id='pages.flow.view.flowInformation.classification'
                          defaultMessage='Classification'
                        />
                      ),
                      value: classText,
                      span: 'full',
                    },
                    {
                      key: 'flowType',
                      label: (
                        <FormattedMessage
                          id='pages.flow.view.modellingAndValidation.typeOfDataSet'
                          defaultMessage='Type of flow'
                        />
                      ),
                      value: formatLocalizedOption(FLOW_TYPE_OPTIONS, flowType, reading.options),
                      alwaysShow: true,
                      span: 'third',
                    },
                    {
                      key: 'synonyms',
                      label: (
                        <FormattedMessage
                          id='pages.flow.view.flowInformation.synonyms'
                          defaultMessage='Synonyms'
                        />
                      ),
                      translation: { value: dataInfo['common:synonyms'] },
                      span: 'wide',
                    },
                    {
                      key: 'cas',
                      label: (
                        <FormattedMessage
                          id='pages.flow.view.flowInformation.CASNumber'
                          defaultMessage='CAS Number'
                        />
                      ),
                      value: dataInfo.CASNumber || '-',
                      span: 'xs',
                    },
                    {
                      key: 'formula',
                      label: (
                        <FormattedMessage
                          id='pages.flow.view.flowInformation.sumFormula'
                          defaultMessage='Sum formula'
                        />
                      ),
                      value: dataInfo.sumFormula || '-',
                      span: 'xs',
                    },
                    {
                      key: 'ecNumber',
                      label: (
                        <FormattedMessage
                          id='pages.flow.view.flowInformation.ECNumber'
                          defaultMessage='EC Number'
                        />
                      ),
                      value: dataInfo['common:other']?.['ecn:ECNumber'],
                      span: 'sm',
                    },
                    {
                      key: 'location',
                      label: (
                        <FormattedMessage
                          id='pages.flow.view.flowInformation.locationOfSupply'
                          defaultMessage='Location of supply'
                        />
                      ),
                      value:
                        locations.find((loc) => loc.value === geography.locationOfSupply)?.label ||
                        geography.locationOfSupply ||
                        '-',
                    },
                    {
                      key: 'techSpec',
                      label: (
                        <FormattedMessage
                          id='pages.flow.view.flowInformation.referenceToTechnicalSpecification'
                          defaultMessage='Technical specification'
                        />
                      ),
                      value: (
                        <ReferenceViewValue value={technology.referenceToTechnicalSpecification} />
                      ),
                      isEmpty: !technology.referenceToTechnicalSpecification?.['@refObjectId'],
                    },
                    {
                      key: 'comment',
                      label: (
                        <FormattedMessage
                          id='pages.flow.view.flowInformation.generalComment'
                          defaultMessage='General comment on data set'
                        />
                      ),
                      translation: { value: dataInfo['common:generalComment'] },
                      span: 'full',
                    },
                    {
                      key: 'applicability',
                      label: (
                        <FormattedMessage
                          id='pages.flow.view.flowInformation.technologicalApplicability'
                          defaultMessage='Technical purpose of product or waste'
                        />
                      ),
                      translation: { value: technology.technologicalApplicability },
                      span: 'full',
                    },
                  ],
                },
              ]}
            />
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
              id='pages.flow.view.administrativeInformation'
              defaultMessage='Administrative information'
            />
          ),
          content: (
            <AdminInfoViewSection admin={detail?.administrativeInformation} showPersonEntering />
          ),
        },
        {
          id: 'flowProperties',
          label: (
            <FormattedMessage id='pages.flow.view.flowProperties' defaultMessage='Flow property' />
          ),
          content: (
            <FormSectionCard
              title={
                <FormattedMessage
                  id='pages.flow.view.flowProperties'
                  defaultMessage='Flow property'
                />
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
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {flowProps.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={4} className='text-muted-foreground h-16 text-center'>
                          <FormattedMessage
                            id='pages.table.empty'
                            defaultMessage='No records found'
                          />
                        </TableCell>
                      </TableRow>
                    ) : (
                      flowProps.map((item) => (
                        <TableRow key={item['@dataSetInternalID']}>
                          <TableCell className='text-muted-foreground text-sm tabular-nums'>
                            {item['@dataSetInternalID']}
                          </TableCell>
                          <TableCell className='font-medium'>
                            <DatasetText
                              value={
                                item.referenceToFlowPropertyDataSet?.['common:shortDescription']
                              }
                            />
                          </TableCell>
                          <TableCell className='text-sm tabular-nums'>{item.meanValue}</TableCell>
                          <TableCell>
                            {item.quantitativeReference ? (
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
