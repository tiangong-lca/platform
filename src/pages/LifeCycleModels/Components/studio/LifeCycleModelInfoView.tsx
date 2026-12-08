import { WorkspaceFormContainer } from '@/components/WorkspaceForm';
import { mapTidasRepeated } from '@/services/general/tidasRepeatedFields';
import LangTextItemDescription from '@/components/LangTextItem/description';
import LevelTextItemDescription from '@/components/LevelTextItem/description';
import ContactSelectDescription from '@/pages/Contacts/Components/select/description';
import ComplianceItemView from '@/pages/Processes/Components/Compliance/view';
import ReviewItemView from '@/pages/Processes/Components/Review/view';
import SourceSelectDescription from '@/pages/Sources/Components/select/description';
import { getClassificationValues } from '@/pages/Utils';
import type { LifeCycleModelFormState } from '@/services/lifeCycleModels/data';
import { Card, Descriptions, Divider, Space } from 'antd';
import type { FC } from 'react';
import { FormattedMessage } from 'umi';
import { copyrightOptions, licenseTypeOptions } from '../optiondata';

export type LifeCycleModelInfoSection =
  | 'lifeCycleModelInformation'
  | 'modellingAndValidation'
  | 'administrativeInformation'
  | 'validation'
  | 'complianceDeclarations';
type Props = { lang: string; data: LifeCycleModelFormState; activeSection: string };

const getLicenseTypeOptions = (value: string) => {
  const option = licenseTypeOptions.find((opt) => opt.value === value);
  return option ? option.label : '-';
};

const getCopyrightOptions = (value: string) => {
  const option = copyrightOptions.find((opt) => opt.value === value);
  return option ? option.label : '-';
};

export const LifeCycleModelInfoView: FC<Props> = ({ lang, data, activeSection }) => {
  const classification =
    data.lifeCycleModelInformation?.dataSetInformation?.classificationInformation?.[
      'common:classification'
    ];
  const classificationValues =
    getClassificationValues(
      Array.isArray(classification)
        ? classification[0]?.['common:class']
        : classification?.['common:class'],
    ) ?? [];
  const tabContent: Record<string, React.ReactNode> = {
    lifeCycleModelInformation: (
      <>
        <Descriptions
          bordered
          size={'small'}
          column={1}
          items={[
            {
              key: 0,
              label: (
                <FormattedMessage id='pages.source.view.sourceInformation.id' defaultMessage='ID' />
              ),
              styles: { label: { width: '100px' } },
              children: data.lifeCycleModelInformation?.dataSetInformation?.['common:UUID'] ?? '-',
            },
          ]}
        />
        <br />
        <Card
          size='small'
          title={
            <FormattedMessage id='pages.lifeCycleModel.information.name' defaultMessage='Name' />
          }
        >
          <Divider styles={{ content: { margin: 0 } }} titlePlacement='start' plain>
            <FormattedMessage
              id='pages.lifeCycleModel.information.baseName'
              defaultMessage='Base name'
            />
          </Divider>
          <LangTextItemDescription
            data={data.lifeCycleModelInformation?.dataSetInformation?.name?.baseName ?? '-'}
          />
          <br />
          <Divider styles={{ content: { margin: 0 } }} titlePlacement='start' plain>
            <FormattedMessage
              id='pages.lifeCycleModel.information.treatmentStandardsRoutes'
              defaultMessage='Treatment, standards, routes'
            />
          </Divider>
          <LangTextItemDescription
            data={
              data.lifeCycleModelInformation?.dataSetInformation?.name?.treatmentStandardsRoutes ??
              '-'
            }
          />
          <br />
          <Divider styles={{ content: { margin: 0 } }} titlePlacement='start' plain>
            <FormattedMessage
              id='pages.lifeCycleModel.information.mixAndLocationTypes'
              defaultMessage='Mix and location types'
            />
          </Divider>
          <LangTextItemDescription
            data={
              data.lifeCycleModelInformation?.dataSetInformation?.name?.mixAndLocationTypes ?? '-'
            }
          />
          <br />
          <Divider styles={{ content: { margin: 0 } }} titlePlacement='start' plain>
            <FormattedMessage
              id='pages.lifeCycleModel.information.functionalUnitFlowProperties'
              defaultMessage='Quantitative product or process properties'
            />
          </Divider>
          <LangTextItemDescription
            data={
              data.lifeCycleModelInformation?.dataSetInformation?.name
                ?.functionalUnitFlowProperties ?? '-'
            }
          />
        </Card>
        <br />
        <Descriptions bordered size={'small'} column={1}></Descriptions>

        <LevelTextItemDescription
          systems={
            data?.lifeCycleModelInformation?.dataSetInformation?.classificationInformation?.[
              'common:classification'
            ]
          }
          data={classificationValues}
          lang={lang}
          categoryType={'LifeCycleModel'}
        />
        <br />
        <Divider styles={{ content: { margin: 0 } }} titlePlacement='start' plain>
          <FormattedMessage
            id='pages.lifeCycleModel.information.generalComment'
            defaultMessage='General comment'
          />
        </Divider>
        <LangTextItemDescription
          data={
            data.lifeCycleModelInformation?.dataSetInformation?.['common:generalComment'] ?? '-'
          }
        />
        <br />
        <SourceSelectDescription
          title={
            <FormattedMessage
              id='pages.lifeCycleModel.information.referenceToExternalDocumentation'
              defaultMessage='Data set report, background info'
            />
          }
          data={
            data.lifeCycleModelInformation?.dataSetInformation?.referenceToExternalDocumentation ??
            {}
          }
          lang={lang}
        />
        <br />
        <SourceSelectDescription
          title={
            <FormattedMessage
              id='pages.lifeCycleModel.information.technology.referenceToDiagram'
              defaultMessage='Life cycle model diagram(s) or screenshot(s)'
            />
          }
          data={data.lifeCycleModelInformation?.technology?.referenceToDiagram ?? {}}
          lang={lang}
        />
        <br />
      </>
    ),
    modellingAndValidation: (
      <>
        <Divider styles={{ content: { margin: 0 } }} titlePlacement='start' plain>
          <FormattedMessage
            id='pages.lifeCycleModel.modellingAndValidation.useAdviceForDataSet'
            defaultMessage='Use advice for data set'
          />
        </Divider>
        <LangTextItemDescription
          data={data.modellingAndValidation?.dataSourcesTreatmentEtc?.useAdviceForDataSet ?? '-'}
        />
        <br />
      </>
    ),
    administrativeInformation: (
      <>
        <Card
          size='small'
          title={
            <FormattedMessage
              id='pages.lifeCycleModel.administrativeInformation.commissionerAndGoal'
              defaultMessage='Commissioner and goal'
            />
          }
        >
          <ContactSelectDescription
            title={
              <FormattedMessage
                id='pages.lifeCycleModel.administrativeInformation.referenceToCommissioner'
                defaultMessage='Commissioner of data set'
              />
            }
            lang={lang}
            data={
              data.administrativeInformation?.['common:commissionerAndGoal']?.[
                'common:referenceToCommissioner'
              ]
            }
          />
          <br />
          <Divider styles={{ content: { margin: 0 } }} titlePlacement='start' plain>
            <FormattedMessage
              id='pages.lifeCycleModel.administrativeInformation.project'
              defaultMessage='Project'
            />
          </Divider>
          <LangTextItemDescription
            data={
              data.administrativeInformation?.['common:commissionerAndGoal']?.['common:project']
            }
          />
          <br />
          <Divider styles={{ content: { margin: 0 } }} titlePlacement='start' plain>
            <FormattedMessage
              id='pages.lifeCycleModel.administrativeInformation.intendedApplications'
              defaultMessage='Intended applications'
            />
          </Divider>
          <LangTextItemDescription
            data={
              data.administrativeInformation?.['common:commissionerAndGoal']?.[
                'common:intendedApplications'
              ]
            }
          />
        </Card>
        <br />
        <ContactSelectDescription
          title={
            <FormattedMessage
              id='pages.lifeCycleModel.administrativeInformation.referenceToPersonOrEntityGeneratingTheDataSet'
              defaultMessage='Data set generator / modeller'
            />
          }
          lang={lang}
          data={
            data.administrativeInformation?.dataGenerator?.[
              'common:referenceToPersonOrEntityGeneratingTheDataSet'
            ]
          }
        />
        <br />
        <Card
          size='small'
          title={
            <FormattedMessage
              id='pages.lifeCycleModel.administrativeInformation.dataEntryBy'
              defaultMessage='Data entry by'
            />
          }
        >
          <Descriptions
            bordered
            size={'small'}
            column={1}
            items={[
              {
                key: 0,
                label: (
                  <FormattedMessage
                    id='pages.lifeCycleModel.administrativeInformation.timeStamp'
                    defaultMessage='Time stamp (last saved)'
                  />
                ),
                styles: { label: { width: '200px' } },
                children: data?.administrativeInformation?.dataEntryBy?.['common:timeStamp'] ?? '-',
              },
            ]}
          />
          <br />
          <SourceSelectDescription
            data={data?.administrativeInformation?.dataEntryBy?.['common:referenceToDataSetFormat']}
            title={
              <FormattedMessage
                id='pages.lifeCycleModel.administrativeInformation.referenceToDataSetFormat'
                defaultMessage='Data set format(s)'
              />
            }
            lang={lang}
          />
          <br />
          <ContactSelectDescription
            data={
              data?.administrativeInformation?.dataEntryBy?.[
                'common:referenceToPersonOrEntityEnteringTheData'
              ]
            }
            title={
              <FormattedMessage
                id='pages.lifeCycleModel.administrativeInformation.referenceToPersonOrEntityEnteringTheData'
                defaultMessage='Data entry by:'
              />
            }
            lang={lang}
          />
        </Card>
        <br />
        <Card
          size='small'
          title={
            <FormattedMessage
              id='pages.lifeCycleModel.administrativeInformation.publicationAndOwnership'
              defaultMessage='Publication and ownership'
            />
          }
        >
          <Descriptions
            bordered
            size={'small'}
            column={1}
            items={[
              {
                key: 0,
                label: (
                  <FormattedMessage
                    id='pages.flow.view.administrativeInformation.dataSetVersion'
                    defaultMessage='Data set version'
                  />
                ),
                styles: { label: { width: '180px' } },
                children: (
                  <Space>
                    {data.administrativeInformation?.publicationAndOwnership?.[
                      'common:dataSetVersion'
                    ] ?? '-'}
                  </Space>
                ),
              },
            ]}
          />

          <br />
          <Descriptions
            bordered
            size={'small'}
            column={1}
            items={[
              {
                key: 0,
                label: (
                  <FormattedMessage
                    id='pages.lifeCycleModel.administrativeInformation.permanentDataSetURI'
                    defaultMessage='Permanent data set URI'
                  />
                ),
                styles: { label: { width: '220px' } },
                children:
                  data.administrativeInformation?.publicationAndOwnership?.[
                    'common:permanentDataSetURI'
                  ] ?? '-',
              },
            ]}
          />
          <br />
          <ContactSelectDescription
            title={
              <FormattedMessage
                id='pages.lifeCycleModel.administrativeInformation.referenceToOwnershipOfDataSet'
                defaultMessage='Owner of data set'
              />
            }
            lang={lang}
            data={
              data.administrativeInformation?.publicationAndOwnership?.[
                'common:referenceToOwnershipOfDataSet'
              ]
            }
          />
          <br />
          <Descriptions
            bordered
            size={'small'}
            column={1}
            items={[
              {
                key: 0,
                label: (
                  <FormattedMessage
                    id='pages.lifeCycleModel.administrativeInformation.copyright'
                    defaultMessage='Copyright?'
                  />
                ),
                styles: { label: { width: '180px' } },
                children: getCopyrightOptions(
                  data.administrativeInformation?.publicationAndOwnership?.['common:copyright'] ??
                    '-',
                ),
              },
            ]}
          />
          <br />

          <br />
          <ContactSelectDescription
            title={
              <FormattedMessage
                id='pages.lifeCycleModel.administrativeInformation.referenceToEntitiesWithExclusiveAccess'
                defaultMessage='Entities or persons with exclusive access to this data set'
              />
            }
            lang={lang}
            data={
              data.administrativeInformation?.publicationAndOwnership?.[
                'common:referenceToEntitiesWithExclusiveAccess'
              ]
            }
          />
          <br />
          <Descriptions
            bordered
            size={'small'}
            column={1}
            items={[
              {
                key: 0,
                label: (
                  <FormattedMessage
                    id='pages.lifeCycleModel.administrativeInformation.licenseType'
                    defaultMessage='License type'
                  />
                ),
                styles: { label: { width: '180px' } },
                children: getLicenseTypeOptions(
                  data.administrativeInformation?.publicationAndOwnership?.['common:licenseType'] ??
                    '-',
                ),
              },
            ]}
          />
          <br />
          <Divider styles={{ content: { margin: 0 } }} titlePlacement='start' plain>
            <FormattedMessage
              id='pages.lifeCycleModel.administrativeInformation.accessRestrictions'
              defaultMessage='Access and use restrictions'
            />
          </Divider>
          <LangTextItemDescription
            data={
              data.administrativeInformation?.['publicationAndOwnership']?.[
                'common:accessRestrictions'
              ]
            }
          />
        </Card>
      </>
    ),
    validation: <ReviewItemView data={data?.modellingAndValidation?.validation?.review ?? []} />,
    complianceDeclarations: mapTidasRepeated(
      data?.modellingAndValidation?.complianceDeclarations,
      (item, index) => <ComplianceItemView key={index} data={item?.compliance ?? []} />,
    ),
  };

  return (
    <WorkspaceFormContainer>
      {tabContent[activeSection] ?? tabContent.lifeCycleModelInformation}
    </WorkspaceFormContainer>
  );
};
export default LifeCycleModelInfoView;
