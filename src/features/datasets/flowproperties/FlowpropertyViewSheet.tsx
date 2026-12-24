import { useDatasetTaxonomy } from '../shared/DatasetReferences';
import { useDatasetReading, type ReadingChoice } from '../shared/DatasetReading';
import { useEffect, useState } from 'react';
import { FormattedMessage } from 'react-intl';

import {
  AdminInfoViewSection,
  ComplianceViewSection,
  ReferenceViewValue,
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
import { getFlowpropertyDetail } from '@/services/flowproperties/api';
import { genFlowpropertyFromData } from '@/services/flowproperties/util';

export interface FlowpropertyViewSheetProps {
  target: { id: string; version: string } | null;
  onClose: () => void;
  onEdit?: (tab: string, reading: ReadingChoice) => void;
}

export function FlowpropertyViewSheet({ target, onClose, onEdit }: FlowpropertyViewSheetProps) {
  const [activeTab, setActiveTab] = useState('flowPropertiesInformation');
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
    setActiveTab('flowPropertiesInformation');
    void getFlowpropertyDetail(target.id, target.version)
      .then((res) => {
        if (active) {
          setDetail(
            genFlowpropertyFromData(res?.data?.json?.flowPropertyDataSet ?? {}) as Record<
              string,
              any
            >,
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

  const dataInfo = detail?.flowPropertiesInformation?.dataSetInformation ?? {};
  const quantRef = detail?.flowPropertiesInformation?.quantitativeReference ?? {};
  const reading = useDatasetReading(detail);
  const taxonomy = useDatasetTaxonomy('FlowProperty', reading.lang);
  const classValues = formClassToTaxonomySelection(
    dataInfo.classificationInformation?.['common:classification']?.['common:class'],
    taxonomy ?? [],
  ).labels;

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
        <FormattedMessage
          id='pages.flowproperty.drawer.title.view'
          defaultMessage='View Flow property'
        />
      }
      id={target?.id}
      version={target?.version}
      tableName='flowproperties'
      activeTab={activeTab}
      onTabChange={setActiveTab}
      loading={loading}
      tabs={[
        {
          id: 'flowPropertiesInformation',
          label: (
            <FormattedMessage
              id='pages.FlowProperties.view.flowPropertiesInformation'
              defaultMessage='Flow property information'
            />
          ),
          content: (
            <FormSectionCard
              title={
                <FormattedMessage
                  id='pages.FlowProperties.view.flowPropertiesInformation.dataSetInformation'
                  defaultMessage='Data set information'
                />
              }
            >
              <ViewFieldGrid
                items={[
                  {
                    key: 'name',
                    label: (
                      <FormattedMessage
                        id='pages.FlowProperties.view.flowPropertiesInformation.name'
                        defaultMessage='Name of flow property'
                      />
                    ),
                    translation: { value: dataInfo['common:name'] },
                    alwaysShow: true,
                  },
                  {
                    key: 'synonyms',
                    label: (
                      <FormattedMessage
                        id='pages.FlowProperties.view.flowPropertiesInformation.synonyms'
                        defaultMessage='Synonyms'
                      />
                    ),
                    translation: { value: dataInfo['common:synonyms'] },
                  },
                  {
                    key: 'classification',
                    label: (
                      <FormattedMessage
                        id='pages.FlowProperties.view.flowPropertiesInformation.classification'
                        defaultMessage='Classification'
                      />
                    ),
                    value: formatClassificationValues(classValues),
                  },
                  {
                    key: 'refUnit',
                    label: (
                      <FormattedMessage
                        id='pages.FlowProperties.view.flowPropertiesInformation.referenceToReferenceUnitGroup'
                        defaultMessage='Reference unit'
                      />
                    ),
                    value: <ReferenceViewValue value={quantRef.referenceToReferenceUnitGroup} />,
                    isEmpty: !quantRef.referenceToReferenceUnitGroup?.['@refObjectId'],
                    alwaysShow: true,
                  },
                  {
                    key: 'comment',
                    label: (
                      <FormattedMessage
                        id='pages.FlowProperties.view.flowPropertiesInformation.generalComment'
                        defaultMessage='General comment on data set'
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
              id='pages.FlowProperties.view.modellingAndValidation'
              defaultMessage='Modelling and validation'
            />
          ),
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
                <ViewFieldGrid
                  items={[
                    {
                      key: 'dataSource',
                      label: (
                        <FormattedMessage
                          id='pages.FlowProperties.view.modellingAndValidation.referenceToDataSource'
                          defaultMessage='Data source'
                        />
                      ),
                      value: (
                        <ReferenceViewValue
                          value={
                            detail?.modellingAndValidation
                              ?.dataSourcesTreatmentAndRepresentativeness?.referenceToDataSource
                          }
                        />
                      ),
                      isEmpty:
                        !detail?.modellingAndValidation?.dataSourcesTreatmentAndRepresentativeness
                          ?.referenceToDataSource?.['@refObjectId'],
                      alwaysShow: true,
                      span: 'full',
                    },
                  ]}
                />
              </FormSectionCard>
              <ComplianceViewSection
                compliance={detail?.modellingAndValidation?.complianceDeclarations?.compliance}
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
          content: <AdminInfoViewSection admin={detail?.administrativeInformation} />,
        },
      ]}
    />
  );
}
