import type { EntityRendererProps } from '@/components/EntityWorkspace/WorkspaceEntityRenderer';
import { WorkspaceFormContainer } from '@/components/WorkspaceForm';
import { useWorkspaceHost, useWorkspaceSurface } from '@/contexts/workspaceHostContext';
import { extractEntitySummary, makeEntityKey } from '@/services/workspace/entityCache';
import { workspaceActions } from '@/services/workspace/workspaceStore';
import { formatDatasetTabLabel } from '@/pages/Utils/validation/tabMessages';
import { firstTidasRepeated } from '@/services/general/tidasRepeatedFields';
import { toSuperscript } from '@/components/AlignedNumber';
import LangTextItemDescription from '@/components/LangTextItem/description';
import LevelTextItemDescription from '@/components/LevelTextItem/description';
import QuantitativeReferenceIcon from '@/components/QuantitativeReferenceIcon';
import ContactSelectDescription from '@/pages/Contacts/Components/select/description';
import SourceSelectDescription from '@/pages/Sources/Components/select/description';
import UnitGroupDescription from '@/pages/Unitgroups/Components/select/description';
import { getClassificationValues } from '@/pages/Utils';
import { ListPagination } from '@/services/general/data';
import { jsonToList } from '@/services/general/util';
import { getUnitGroupDetail } from '@/services/unitgroups/api';
import {
  UnitGroupDetailResponse,
  UnitGroupFormState,
  UnitItem,
  UnitTable,
} from '@/services/unitgroups/data';
import { genUnitGroupFromData, genUnitTableData } from '@/services/unitgroups/util';
import { CloseOutlined, ProfileOutlined } from '@ant-design/icons';
import { ActionType, ProColumns, ProTable } from '@ant-design/pro-components';
import { Button, Card, Descriptions, Divider, Drawer, Space, Spin, Tooltip } from 'antd';
import type { FC } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FormattedMessage, useIntl, useModel } from 'umi';
import UnitView from './Unit/view';
import { complianceOptions } from './optiondata';

type Props = {
  id: string;
  version: string;
  lang: string;
  buttonType: string;
  tooltipTitle?: string;
  actionRef?: React.RefObject<ActionType | undefined>;
  autoOpen?: boolean;
  onDrawerClose?: () => void;
};

const getComplianceLabel = (value: string) => {
  const option = complianceOptions.find((opt) => opt.value === value);
  return option ? option.label : '-';
};

const UnitGroupViewer: FC<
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
  // const [footerButtons, setFooterButtons] = useState<JSX.Element>();
  const [spinning, setSpinning] = useState(false);
  const [initData, setInitData] = useState<UnitGroupFormState>({} as UnitGroupFormState);
  const [unitDataSource, setUnitDataSource] = useState<UnitItem[]>([]);

  const [activeTabKey, setActiveTabKey] = useState<string>('unitGroupInformation');
  const onTabChange = (key: string) => {
    setActiveTabKey(key);
    if (workspaceTabKey) workspaceActions.setActiveSection(workspaceTabKey, key);
  };

  const rowsRef = useRef(unitDataSource);
  rowsRef.current = unitDataSource;
  useEffect(() => {
    if (!embeddedInWorkspace || !workspaceTabKey) return;
    return workspaceActions.registerController(workspaceTabKey, {
      save: async () => false,
      getUnits: () => rowsRef.current,
      getUnit: (internalId) =>
        rowsRef.current.find((row) => String(row['@dataSetInternalID']) === internalId),
      getUnitGroupContext: () => ({ lang, disabled: true }),
    });
  }, [embeddedInWorkspace, workspaceTabKey, lang]);

  const unitColumns: ProColumns<UnitTable>[] = [
    {
      title: (
        <FormattedMessage id='pages.table.title.index' defaultMessage='Index'></FormattedMessage>
      ),
      valueType: 'index',
      search: false,
    },
    // {
    //   title: <FormattedMessage id="pages.unitgroup.unit.dataSetInternalID" defaultMessage="DataSet Internal ID"></FormattedMessage>,
    //   dataIndex: 'dataSetInternalID',
    //   search: false,
    // },
    {
      title: (
        <FormattedMessage id='pages.table.title.name' defaultMessage='Name'></FormattedMessage>
      ),
      dataIndex: 'name',
      search: false,
      render: (_, row) => {
        return [<span key={0}>{toSuperscript(row.name)}</span>];
      },
    },
    {
      title: (
        <FormattedMessage
          id='pages.unitgroup.unit.generalComment'
          defaultMessage='Comment'
        ></FormattedMessage>
      ),
      dataIndex: 'generalComment',
      search: false,
    },
    {
      title: (
        <FormattedMessage
          id='pages.unitgroup.unit.meanValue'
          defaultMessage='Mean value (of unit)'
        ></FormattedMessage>
      ),
      dataIndex: 'meanValue',
      search: false,
    },
    {
      title: (
        <FormattedMessage
          id='pages.unitgroup.unit.quantitativeReference'
          defaultMessage='Quantitative reference'
        />
      ),
      dataIndex: 'quantitativeReference',
      sorter: false,
      search: false,
      render: (_, row) => {
        return <QuantitativeReferenceIcon value={row.quantitativeReference} />;
      },
    },
    {
      title: <FormattedMessage id='pages.table.title.option' defaultMessage='Actions' />,
      dataIndex: 'option',
      search: false,
      render: (_, row) => {
        return embeddedInWorkspace && workspaceTabKey ? (
          <Button
            shape='circle'
            size='small'
            icon={<ProfileOutlined />}
            aria-label={workspaceIntl?.formatMessage({
              id: 'pages.button.view',
              defaultMessage: 'View',
            })}
            onClick={() =>
              workspaceActions.openPeek({
                kind: 'unit',
                unitGroupTabKey: workspaceTabKey,
                internalId: row.dataSetInternalID,
                mode: 'view',
                label: row.name || `#${row.dataSetInternalID}`,
              })
            }
          />
        ) : (
          <UnitView key={0} id={row.dataSetInternalID} data={unitDataSource} buttonType={'icon'} />
        );

        // if (dataSource === 'my') {
        //   return [
        // <Space size={'small'} key={0}>
        //   <ProcessExchangeView
        //     id={row.dataSetInternalID}
        //     data={exchangeDataSource}
        //     dataSource={'my'}
        //     buttonType={'icon'}
        //     lang={lang}
        //     actionRef={actionRefExchangeTable}
        //   />
        //   <ProcessEdit
        //     id={row.id}
        //     lang={lang}
        //     buttonType={'icon'}
        //     actionRef={actionRef}
        //     setViewDrawerVisible={() => { }}
        //   />
        //   <ProcessDelete
        //     id={row.id}
        //     buttonType={'icon'}
        //     actionRef={actionRef}
        //     setViewDrawerVisible={() => { }}
        //   />
        // </Space>,
        //   ];
        // }
        // return [
        //   <Space size={'small'} key={0}>
        //     <ProcessExchangeView
        //       id={row.dataSetInternalID}
        //       data={exchangeDataSource}
        //       lang={lang}
        //       dataSource={'tg'}
        //       buttonType={'icon'}
        //       actionRef={actionRefExchangeTable}
        //     />
        //   </Space>,
        // ];
      },
    },
  ];

  const tabList = [
    {
      key: 'unitGroupInformation',
      tab: (
        <FormattedMessage
          id='pages.unitgroup.unitGroupInformation'
          defaultMessage='Unit group information'
        />
      ),
    },
    {
      key: 'modellingAndValidation',
      tab: (
        <FormattedMessage
          id='pages.unitgroup.modellingAndValidation'
          defaultMessage='Modelling and validation'
        />
      ),
    },
    {
      key: 'administrativeInformation',
      tab: (
        <FormattedMessage
          id='pages.unitgroup.administrativeInformation'
          defaultMessage='Administrative information'
        />
      ),
    },
    { key: 'units', tab: <FormattedMessage id='pages.unitgroup.units' defaultMessage='Units' /> },
  ];

  const systems =
    initData.unitGroupInformation?.dataSetInformation?.classificationInformation?.[
      'common:classification'
    ];
  const classificationValues = getClassificationValues(
    firstTidasRepeated(systems)?.['common:class'],
  );
  const complianceRecord = initData.modellingAndValidation?.complianceDeclarations?.compliance as
    Record<string, unknown> | undefined;

  const contentList: Record<string, React.ReactNode> = {
    unitGroupInformation: (
      <>
        <Descriptions
          bordered
          size={'small'}
          column={1}
          items={[
            {
              key: 0,
              label: <FormattedMessage id='pages.unitgroup.id' defaultMessage='ID' />,
              styles: {
                label: {
                  width: '100px',
                },
              },
              children: initData.unitGroupInformation?.dataSetInformation?.['common:UUID'] ?? '-',
            },
          ]}
        />
        <Divider titlePlacement='start' styles={{ content: { margin: 0 } }} plain>
          <FormattedMessage id='pages.unitgroup.name' defaultMessage='Name of unit group' />
        </Divider>
        <LangTextItemDescription
          data={initData.unitGroupInformation?.dataSetInformation?.['common:name'] ?? {}}
        />
        <br />
        <LevelTextItemDescription
          systems={
            initData?.unitGroupInformation?.dataSetInformation?.classificationInformation?.[
              'common:classification'
            ]
          }
          data={classificationValues}
          lang={lang}
          categoryType={'UnitGroup'}
        />
        <Divider titlePlacement='start' styles={{ content: { margin: 0 } }} plain>
          <FormattedMessage
            id='pages.unitgroup.unitGroupInformation.generalComment'
            defaultMessage='General comment'
          />
        </Divider>
        <LangTextItemDescription
          data={initData.unitGroupInformation?.dataSetInformation?.['common:generalComment']}
        />
      </>
    ),
    modellingAndValidation: (
      <>
        <SourceSelectDescription
          title={
            <FormattedMessage
              id='pages.unitgroup.referenceToComplianceSystem'
              defaultMessage='Compliance system name'
            />
          }
          data={
            (complianceRecord?.['common:referenceToComplianceSystem'] as
              Record<string, unknown> | undefined) ?? {}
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
                  id='pages.unitgroup.approvalOfOverallCompliance'
                  defaultMessage='Approval of overall compliance'
                />
              ),
              styles: {
                label: {
                  width: '240px',
                },
              },
              children: getComplianceLabel(
                (complianceRecord?.['common:approvalOfOverallCompliance'] as string | undefined) ??
                  '-',
              ),
            },
          ]}
        />
      </>
    ),
    administrativeInformation: (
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
                  id='pages.unitgroup.timeStamp'
                  defaultMessage='Time stamp (last saved)'
                />
              ),
              styles: {
                label: {
                  width: '200px',
                },
              },
              children:
                initData.administrativeInformation?.dataEntryBy?.['common:timeStamp'] ?? '-',
            },
          ]}
        />
        <br />
        <SourceSelectDescription
          title={
            <FormattedMessage
              id='pages.unitgroup.referenceToDataSetFormat'
              defaultMessage='Data set format(s)'
            />
          }
          data={
            initData.administrativeInformation?.dataEntryBy?.['common:referenceToDataSetFormat'] ??
            {}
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
                  id='pages.unitgroup.dataSetVersion'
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
                  {initData.administrativeInformation?.publicationAndOwnership?.[
                    'common:dataSetVersion'
                  ] ?? '-'}
                </Space>
              ),
            },
          ]}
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
              id='pages.unitgroup.referenceToOwnershipOfDataSet'
              defaultMessage='Owner of data set'
            />
          }
        ></ContactSelectDescription>
        <br />
        <UnitGroupDescription
          lang={lang}
          title={
            <FormattedMessage
              id='pages.unitgroup.referenceToPrecedingDataSetVersion'
              defaultMessage='Preceding data set version'
            />
          }
          data={
            initData.administrativeInformation?.publicationAndOwnership?.[
              'common:referenceToPrecedingDataSetVersion'
            ] ?? {}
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
                  id='pages.unitgroup.permanentDataSetURI'
                  defaultMessage='Permanent data set URI'
                />
              ),
              styles: {
                label: {
                  width: '220px',
                },
              },
              children:
                initData.administrativeInformation?.publicationAndOwnership?.[
                  'common:permanentDataSetURI'
                ] ?? '-',
            },
          ]}
        />
      </>
    ),
    units: (
      <>
        <ProTable<UnitTable, ListPagination>
          search={false}
          pagination={{
            showSizeChanger: false,
            pageSize: 10000,
          }}
          toolBarRender={() => {
            return [];
          }}
          dataSource={genUnitTableData(unitDataSource, lang)}
          columns={unitColumns}
        />
      </>
    ),
  };

  const loadDetail = useCallback(() => {
    const epoch = ++resolutionEpoch.current;
    setSpinning(true);
    void getUnitGroupDetail(id, version)
      .then(async (result: UnitGroupDetailResponse) => {
        if (epoch !== resolutionEpoch.current) return;
        if (embeddedInWorkspace)
          setWorkspaceSummary(extractEntitySummary('unitgroup', result, lang));
        const parsedData = genUnitGroupFromData(result.data?.json?.unitGroupDataSet ?? {});
        setInitData({ ...parsedData });
        const parsedUnits = parsedData?.units?.unit;
        setUnitDataSource(jsonToList(parsedUnits) as UnitItem[]);
        setSpinning(false);
      })
      .catch(() => {
        if (epoch === resolutionEpoch.current) setSpinning(false);
      });
  }, [id, version, lang, embeddedInWorkspace]);

  const onView = useCallback(() => {
    if (!embeddedInWorkspace && workspaceMounted) {
      workspaceActions.openEntityFromSurface(workspaceSurface, {
        type: 'unitgroup',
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
      onTabChange(requestedSection as string);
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
            label: formatDatasetTabLabel(workspaceIntl, 'unit group data set', section.key),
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
      {!embeddedInWorkspace &&
        !autoOpen &&
        (buttonType === 'icon' ? (
          <Tooltip
            title={
              tooltipTitle ?? (
                <FormattedMessage id='pages.button.view' defaultMessage='View'></FormattedMessage>
              )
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
                    type: 'unitgroup',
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
          <WorkspaceFormContainer wide={activeTabKey === 'units'}>
            {viewContent}
          </WorkspaceFormContainer>
        </>
      ) : (
        <Drawer
          getContainer={() => document.body}
          title={
            <FormattedMessage
              id='pages.unitgroup.drawer.title.view'
              defaultMessage='View Unit group'
            ></FormattedMessage>
          }
          size='90%'
          closable={false}
          extra={
            <Button icon={<CloseOutlined />} style={{ border: 0 }} onClick={handleClose}></Button>
          }
          // footer={
          //   <Space size={'middle'} className={styles.footer_right}>
          //     {footerButtons}
          //   </Space>
          // }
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

const ContactView: FC<Props> = (props) => <UnitGroupViewer {...props} />;

export function UnitGroupViewWorkspace({ tab, surface }: EntityRendererProps) {
  const intl = useIntl();
  const { initialState } = useModel('@@initialState');
  return (
    <UnitGroupViewer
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

export default ContactView;
