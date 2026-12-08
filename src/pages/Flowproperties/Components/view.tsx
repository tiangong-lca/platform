import type { EntityRendererProps } from '@/components/EntityWorkspace/WorkspaceEntityRenderer';
import { WorkspaceFormContainer } from '@/components/WorkspaceForm';
import { useWorkspaceHost, useWorkspaceSurface } from '@/contexts/workspaceHostContext';
import { extractEntitySummary, makeEntityKey } from '@/services/workspace/entityCache';
import { workspaceActions } from '@/services/workspace/workspaceStore';
import { formatDatasetTabLabel } from '@/pages/Utils/validation/tabMessages';
import { firstTidasRepeated } from '@/services/general/tidasRepeatedFields';
import LangTextItemDescription from '@/components/LangTextItem/description';
import LevelTextItemDescription from '@/components/LevelTextItem/description';
import ContactSelectDescription from '@/pages/Contacts/Components/select/description';
import SourcesDescription from '@/pages/Sources/Components/select/description';
import UnitGroupDescription from '@/pages/Unitgroups/Components/select/description';
import { getClassificationValues } from '@/pages/Utils';
import { getFlowpropertyDetail } from '@/services/flowproperties/api';
import {
  FlowPropertyDataSetObjectKeys,
  FlowpropertyDetailResponse,
  FlowpropertyReference,
  FormFlowProperty,
} from '@/services/flowproperties/data';
import { genFlowpropertyFromData } from '@/services/flowproperties/util';
import type { ReferenceItem } from '@/services/general/data';
import { listToJson } from '@/services/general/util';
import { CloseOutlined, ProfileOutlined } from '@ant-design/icons';
import { ActionType } from '@ant-design/pro-components';
import { Button, Card, Descriptions, Divider, Drawer, Space, Spin, Tooltip } from 'antd';
import type { FC } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FormattedMessage, useIntl, useModel } from 'umi';
import { complianceOptions } from './optiondata';
import FlowpropertiesSelectDescription from './select/description';
type Props = {
  id: string;
  version: string;
  actionRef?: React.RefObject<ActionType | undefined>;
  buttonType: string;
  tooltipTitle?: string;
  lang: string;
  autoOpen?: boolean;
  onDrawerClose?: () => void;
};

const getComplianceLabel = (value: string) => {
  const option = complianceOptions.find((opt) => opt.value === value);
  return option ? option.label : '-';
};

const FlowpropertyViewer: FC<
  Props & {
    workspace?: EntityRendererProps;
    workspaceIntl?: ReturnType<typeof useIntl>;
    currentUserId?: string;
  }
> = ({
  id,
  version,
  buttonType,
  tooltipTitle,
  lang,
  autoOpen = false,
  onDrawerClose,
  workspace,
  workspaceIntl,
  currentUserId,
}) => {
  const { mounted: workspaceMounted } = useWorkspaceHost();
  const workspaceSurface = useWorkspaceSurface();
  const embeddedInWorkspace = Boolean(workspace);
  const workspaceTabKey = workspace?.surface === 'tab' ? workspace.tab.key : undefined;
  const [workspaceSummary, setWorkspaceSummary] = useState<ReturnType<
    typeof extractEntitySummary
  > | null>(null);
  const resolutionEpoch = useRef(0);
  const [drawerVisible, setDrawerVisible] = useState(embeddedInWorkspace);
  const [activeTabKey, setActiveTabKey] = useState<FlowPropertyDataSetObjectKeys>(
    'flowPropertiesInformation',
  );
  const [spinning, setSpinning] = useState(false);
  const [initData, setInitData] = useState<Partial<FormFlowProperty>>({});
  const onTabChange = (key: string) => {
    setActiveTabKey(key as FlowPropertyDataSetObjectKeys);
    if (workspaceTabKey) workspaceActions.setActiveSection(workspaceTabKey, key);
  };

  const tabList = [
    {
      key: 'flowPropertiesInformation',
      tab: (
        <FormattedMessage
          id='pages.FlowProperties.view.flowPropertiesInformation'
          defaultMessage='Flow property information'
        />
      ),
    },
    {
      key: 'modellingAndValidation',
      tab: (
        <FormattedMessage
          id='pages.FlowProperties.view.modellingAndValidation'
          defaultMessage='Modelling and validation'
        />
      ),
    },
    {
      key: 'administrativeInformation',
      tab: (
        <FormattedMessage
          id='pages.FlowProperties.view.administrativeInformation'
          defaultMessage='Administrative information'
        />
      ),
    },
  ];

  const systems =
    initData.flowPropertiesInformation?.dataSetInformation?.classificationInformation?.[
      'common:classification'
    ];
  const classificationValues = getClassificationValues(
    firstTidasRepeated(systems)?.['common:class'],
  );

  const compliance = listToJson(
    initData?.modellingAndValidation?.complianceDeclarations?.compliance,
  ) as {
    'common:referenceToComplianceSystem'?: FlowpropertyReference;
    'common:approvalOfOverallCompliance'?: string;
  };
  const precedingDataSetVersionRef = listToJson(
    initData?.administrativeInformation?.publicationAndOwnership?.[
      'common:referenceToPrecedingDataSetVersion'
    ],
  ) as ReferenceItem;

  const contentList: Partial<Record<FlowPropertyDataSetObjectKeys, React.ReactNode>> = {
    flowPropertiesInformation: (
      <>
        <Descriptions
          bordered
          size={'small'}
          column={1}
          items={[
            {
              key: 0,
              label: (
                <FormattedMessage
                  id='pages.FlowProperties.view.flowPropertiesInformation.id'
                  defaultMessage='ID'
                />
              ),
              styles: {
                label: {
                  width: '100px',
                },
              },
              children:
                initData?.flowPropertiesInformation?.dataSetInformation?.['common:UUID'] ?? '-',
            },
          ]}
        />
        <Divider titlePlacement='start' styles={{ content: { margin: 0 } }} plain>
          <FormattedMessage
            id='pages.FlowProperties.view.flowPropertiesInformation.name'
            defaultMessage='Name of flow property'
          />
        </Divider>
        <LangTextItemDescription
          data={initData?.flowPropertiesInformation?.dataSetInformation?.['common:name']}
        />
        <LangTextItemDescription
          data={initData?.flowPropertiesInformation?.dataSetInformation?.['common:synonyms']}
        />
        <br />
        <Divider titlePlacement='start' styles={{ content: { margin: 0 } }} plain>
          <FormattedMessage
            id='pages.FlowProperties.view.flowPropertiesInformation.generalComment'
            defaultMessage='General comment on data set'
          />
        </Divider>
        <LangTextItemDescription
          data={initData?.flowPropertiesInformation?.dataSetInformation?.['common:generalComment']}
        />

        <br />
        <LevelTextItemDescription
          systems={
            initData?.flowPropertiesInformation?.dataSetInformation?.classificationInformation?.[
              'common:classification'
            ]
          }
          data={classificationValues}
          lang={lang}
          categoryType={'FlowProperty'}
        />
        <br />
        <UnitGroupDescription
          lang={lang}
          title={
            <FormattedMessage
              id='pages.FlowProperties.view.flowPropertiesInformation.referenceToReferenceUnitGroup'
              defaultMessage='Reference unit'
            />
          }
          data={
            initData.flowPropertiesInformation?.quantitativeReference
              ?.referenceToReferenceUnitGroup ?? {}
          }
        />
      </>
    ),
    modellingAndValidation: (
      <>
        <SourcesDescription
          data={
            initData?.modellingAndValidation?.dataSourcesTreatmentAndRepresentativeness
              ?.referenceToDataSource
          }
          title={
            <FormattedMessage
              id='pages.FlowProperties.view.modellingAndValidation.referenceToDataSource'
              defaultMessage='Data source'
            />
          }
          lang={lang}
        />
        <br />
        <SourcesDescription
          data={compliance?.['common:referenceToComplianceSystem']}
          title={
            <FormattedMessage
              id='pages.FlowProperties.view.modellingAndValidation.referenceToComplianceSystem'
              defaultMessage='Compliance system name'
            />
          }
          lang={lang}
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
                  id='pages.FlowProperties.view.modellingAndValidation.approvalOfOverallCompliance'
                  defaultMessage='Approval of overall compliance'
                />
              ),
              styles: {
                label: {
                  width: '240px',
                },
              },
              children: getComplianceLabel(
                compliance?.['common:approvalOfOverallCompliance'] ?? '-',
              ),
            },
          ]}
        />
      </>
    ),
    administrativeInformation: (
      <>
        <Card
          size='small'
          title={
            <FormattedMessage
              id='pages.FlowProperties.view.modellingAndValidation.dataEntryBy'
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
                    id='pages.FlowProperties.view.modellingAndValidation.timeStamp'
                    defaultMessage='Time stamp (last saved)'
                  />
                ),
                styles: {
                  label: {
                    width: '200px',
                  },
                },
                children:
                  initData?.administrativeInformation?.dataEntryBy?.['common:timeStamp'] ?? '-',
              },
            ]}
          />
          <br />
          <SourcesDescription
            data={
              initData?.administrativeInformation?.dataEntryBy?.['common:referenceToDataSetFormat']
            }
            title={
              <FormattedMessage
                id='pages.FlowProperties.view.modellingAndValidation.referenceToDataSetFormat'
                defaultMessage='Data set format(s)'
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
              id='pages.FlowProperties.view.modellingAndValidation.publicationAndOwnership'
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
                    id='pages.FlowProperties.view.modellingAndValidation.dataSetVersion'
                    defaultMessage='Data set version'
                  />
                ),
                styles: {
                  label: {
                    width: '140px',
                  },
                },
                children: (
                  <Space>
                    {initData?.administrativeInformation?.publicationAndOwnership?.[
                      'common:dataSetVersion'
                    ] ?? '-'}
                  </Space>
                ),
              },
            ]}
          />
          <br />
          <FlowpropertiesSelectDescription
            data={precedingDataSetVersionRef}
            lang={lang}
            title={
              <FormattedMessage
                id='pages.FlowProperties.view.administrativeInformation.referenceToPrecedingDataSetVersion'
                defaultMessage='Preceding data set version'
              />
            }
          />
          <br />
          <ContactSelectDescription
            data={
              initData.administrativeInformation?.publicationAndOwnership?.[
                'common:referenceToOwnershipOfDataSet'
              ]
            }
            lang={lang}
            title={
              <FormattedMessage
                id='pages.FlowProperties.view.administrativeInformation.referenceToOwnershipOfDataSet'
                defaultMessage='Owner of data set'
              />
            }
          ></ContactSelectDescription>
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
                    id='pages.FlowProperties.view.administrativeInformation.permanentDataSetURI'
                    defaultMessage='Permanent data set URI'
                  />
                ),
                styles: {
                  label: {
                    width: '220px',
                  },
                },
                children:
                  initData?.administrativeInformation?.publicationAndOwnership?.[
                    'common:permanentDataSetURI'
                  ] ?? '-',
              },
            ]}
          />
        </Card>
      </>
    ),
  };

  const loadDetail = useCallback(() => {
    const epoch = ++resolutionEpoch.current;
    setSpinning(true);
    void getFlowpropertyDetail(id, version)
      .then(async (result: FlowpropertyDetailResponse) => {
        if (epoch !== resolutionEpoch.current) return;
        if (embeddedInWorkspace)
          setWorkspaceSummary(extractEntitySummary('flowproperty', result, lang));
        setInitData(genFlowpropertyFromData(result.data?.json?.flowPropertyDataSet ?? {}));
        setSpinning(false);
      })
      .catch(() => {
        if (epoch === resolutionEpoch.current) setSpinning(false);
      });
  }, [id, version, lang, embeddedInWorkspace]);

  const onView = useCallback(() => {
    if (!embeddedInWorkspace && workspaceMounted) {
      workspaceActions.openEntityFromSurface(workspaceSurface, {
        type: 'flowproperty',
        id,
        version,
        lang,
        mode: 'view',
      });
      return;
    }
    setDrawerVisible(true);
    loadDetail();
  }, [embeddedInWorkspace, workspaceMounted, workspaceSurface, id, version, lang, loadDetail]);

  useEffect(() => {
    if (embeddedInWorkspace) loadDetail();
    return () => {
      resolutionEpoch.current += 1;
    };
  }, [embeddedInWorkspace, loadDetail]);

  const autoOpenedIdentity = useRef<string | null>(null);
  useEffect(() => {
    if (embeddedInWorkspace || !autoOpen || !id || !version) return;
    const identity = `${id}:${version}`;
    if (autoOpenedIdentity.current === identity) return;
    autoOpenedIdentity.current = identity;
    onView();
  }, [autoOpen, id, version, embeddedInWorkspace, onView]);

  const handleClose = () => {
    if (embeddedInWorkspace) return;
    resolutionEpoch.current += 1;
    setDrawerVisible(false);
    onDrawerClose?.();
  };

  const requestedSection = workspace?.tab.activeSection;
  useEffect(() => {
    if (!workspace) return;
    if (
      requestedSection &&
      tabList.some((section) => section.key === requestedSection) &&
      requestedSection !== activeTabKey
    ) {
      onTabChange(requestedSection as FlowPropertyDataSetObjectKeys);
    } else if (workspaceTabKey && !tabList.some((section) => section.key === requestedSection)) {
      workspaceActions.setActiveSection(workspaceTabKey, activeTabKey);
    }
  }, [requestedSection, workspaceTabKey, activeTabKey]);
  const metadataJson = JSON.stringify(
    workspace && workspaceIntl
      ? {
          title: workspaceSummary && workspaceSummary.name !== '-' ? workspaceSummary.name : id,
          sections: tabList.map((section) => ({
            key: section.key,
            label: formatDatasetTabLabel(workspaceIntl, 'flow property data set', section.key),
            issueCount: 0,
          })),
          dependencies: [
            ...new Map(
              (workspaceSummary?.references ?? []).map((ref) => [
                makeEntityKey(ref.type, ref.id, ref.version),
                {
                  entityKey: makeEntityKey(ref.type, ref.id, ref.version),
                  type: ref.type,
                  id: ref.id,
                  version: ref.version,
                  label: ref.label,
                },
              ]),
            ).values(),
          ],
        }
      : null,
  );
  useEffect(() => {
    if (workspaceTabKey) workspaceActions.updateTabMeta(workspaceTabKey, JSON.parse(metadataJson));
  }, [workspaceTabKey, metadataJson]);

  const viewContent = (
    <Spin spinning={spinning}>
      <Card
        style={{ width: '100%' }}
        tabList={embeddedInWorkspace ? undefined : tabList}
        activeTabKey={activeTabKey}
        onTabChange={onTabChange}
      >
        {contentList[activeTabKey]}
      </Card>
    </Spin>
  );

  return (
    <>
      {/* <Button shape="circle" icon={<ProfileOutlined />} size="small" onClick={onView} /> */}
      {!embeddedInWorkspace &&
        !autoOpen &&
        (buttonType === 'icon' ? (
          <Tooltip
            title={
              tooltipTitle ?? <FormattedMessage id='pages.button.view' defaultMessage='View' />
            }
          >
            <Button shape='circle' icon={<ProfileOutlined />} size='small' onClick={onView} />
          </Tooltip>
        ) : (
          <Button onClick={onView}>
            <FormattedMessage id='pages.button.view' defaultMessage='View' />
          </Button>
        ))}

      {embeddedInWorkspace ? (
        <>
          {(workspace?.tab.canEdit === true ||
            (workspace?.tab.canEdit !== false &&
              workspaceSummary?.userId === currentUserId &&
              Boolean(currentUserId) &&
              typeof workspaceSummary?.stateCode === 'number' &&
              workspaceSummary.stateCode < 20)) &&
            !workspace?.tab.disabled && (
              <Button
                size={workspace?.surface === 'peek' ? 'small' : undefined}
                onClick={() =>
                  workspaceActions.openEntity({
                    type: 'flowproperty',
                    id,
                    version,
                    lang,
                    mode: 'edit',
                  })
                }
              >
                <FormattedMessage id='pages.button.edit' defaultMessage='Edit' />
              </Button>
            )}
          <WorkspaceFormContainer>{viewContent}</WorkspaceFormContainer>
        </>
      ) : (
        <Drawer
          classNames={{ section: 'tg-dataset-view-drawer' }}
          getContainer={() => document.body}
          title={
            <FormattedMessage
              id='pages.flowproperty.drawer.title.view'
              defaultMessage='View Flow property'
            />
          }
          size='90%'
          closable={false}
          extra={<Button icon={<CloseOutlined />} style={{ border: 0 }} onClick={handleClose} />}
          mask={{ closable: true }}
          open={drawerVisible}
          onClose={handleClose}
        >
          {viewContent}
        </Drawer>
      )}
    </>
  );
};

const FlowpropertyView: FC<Props> = (props) => <FlowpropertyViewer {...props} />;

export function FlowpropertyViewWorkspace({ tab, surface }: EntityRendererProps) {
  const intl = useIntl();
  const { initialState } = useModel('@@initialState');
  return (
    <FlowpropertyViewer
      id={tab.id}
      version={tab.version}
      lang={tab.lang}
      buttonType='text'
      workspace={{ tab, surface }}
      workspaceIntl={intl}
      currentUserId={initialState?.currentUser?.userid}
    />
  );
}

export default FlowpropertyView;
