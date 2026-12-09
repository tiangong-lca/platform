import { useEffect, useState } from 'react';
import { FormattedMessage } from 'react-intl';

import { hasMultiLangContent, MultiLangDisplay } from '@/components/shared/MultiLangField';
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
import { formatClassificationValues } from '@/features/datasets/shared/datasetOptions';
import { getFlowpropertyDetail } from '@/services/flowproperties/api';
import { genFlowpropertyFromData } from '@/services/flowproperties/util';

export interface FlowpropertyViewSheetProps {
  target: { id: string; version: string } | null;
  onClose: () => void;
}

export function FlowpropertyViewSheet({ target, onClose }: FlowpropertyViewSheetProps) {
  const [activeTab, setActiveTab] = useState('flowPropertiesInformation');
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState<Record<string, any> | null>(null);

  useEffect(() => {
    if (!target) return;
    let active = true;
    setActiveTab('flowPropertiesInformation');
    setLoading(true);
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
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [target]);

  const dataInfo = detail?.flowPropertiesInformation?.dataSetInformation ?? {};
  const quantRef = detail?.flowPropertiesInformation?.quantitativeReference ?? {};
  const classValues =
    dataInfo.classificationInformation?.['common:classification']?.['common:class']?.value;

  return (
    <DatasetViewShell
      open={Boolean(target)}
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
                    key: 'id',
                    label: (
                      <FormattedMessage
                        id='pages.FlowProperties.view.flowPropertiesInformation.id'
                        defaultMessage='ID'
                      />
                    ),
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
                        id='pages.FlowProperties.view.flowPropertiesInformation.classification'
                        defaultMessage='Classification'
                      />
                    ),
                    value: formatClassificationValues(classValues),
                  },
                  {
                    key: 'name',
                    label: (
                      <FormattedMessage
                        id='pages.FlowProperties.view.flowPropertiesInformation.name'
                        defaultMessage='Name of flow property'
                      />
                    ),
                    value: <MultiLangDisplay value={dataInfo['common:name']} />,
                    isEmpty: !hasMultiLangContent(dataInfo['common:name']),
                    alwaysShow: true,
                    span: 'full',
                  },
                  {
                    key: 'synonyms',
                    label: (
                      <FormattedMessage
                        id='pages.FlowProperties.view.flowPropertiesInformation.synonyms'
                        defaultMessage='Synonyms'
                      />
                    ),
                    value: <MultiLangDisplay value={dataInfo['common:synonyms']} />,
                    isEmpty: !hasMultiLangContent(dataInfo['common:synonyms']),
                    span: 'full',
                  },
                  {
                    key: 'comment',
                    label: (
                      <FormattedMessage
                        id='pages.FlowProperties.view.flowPropertiesInformation.generalComment'
                        defaultMessage='General comment on data set'
                      />
                    ),
                    value: <MultiLangDisplay value={dataInfo['common:generalComment']} />,
                    isEmpty: !hasMultiLangContent(dataInfo['common:generalComment']),
                    span: 'full',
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
