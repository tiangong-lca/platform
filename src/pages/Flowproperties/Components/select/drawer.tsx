import DatasetClassificationFilter from '@/components/DatasetClassificationFilter';
import { useSubmittedDatasetSearch } from '@/pages/Utils/useSubmittedDatasetSearch';
import {
  ResponsiveDataListViewport,
  dataListTooltipContent,
  dataListPagination,
  dataListTabProps,
  getDataListToolbar,
  orderDataListColumns,
  responsiveDataListTableProps,
} from '@/components/ResponsiveDataList';
import type { DatasetClassificationFilterValue } from '@/services/general/datasetClassification';
// import ReferenceUnit from '@/pages/Unitgroups/Components/Unit/reference';
import AllVersionsList from '@/components/AllVersions';
import { renderTableSelectionClearAction } from '@/components/TableSelectionAlert';
import { flowproperty_hybrid_search, getFlowpropertyTableAll } from '@/services/flowproperties/api';
import { FlowpropertyTable } from '@/services/flowproperties/data';
import {
  getContentLanguageAwareTableParams,
  guardLocaleMaterializedTableRequest,
  syncLocaleMaterializedTableRequestEpochs,
  type ContentLanguageAwareTableParams,
  type DataTabKey,
} from '@/services/general/data';
import { useWorkspaceHost } from '@/contexts/workspaceHostContext';
import { getLangText, getUnitData } from '@/services/general/util';
import styles from '@/style/custom.less';
import { CloseOutlined, DatabaseOutlined } from '@ant-design/icons';
import { ActionType, ProColumns, ProTable } from '@ant-design/pro-components';
import { Button, Card, Drawer, Input, Modal, Space, Tooltip } from 'antd';
import { SearchProps } from 'antd/es/input/Search';
import type { FC, Key, ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { FormattedMessage, useIntl } from 'umi';
import { getAllVersionsColumns } from '../../../Utils';
import FlowpropertyView from '../view';

type Props = {
  buttonType: string;
  lang: string;
  onData: (rowKey: string, version: string) => void;
  buttonText?: ReactNode;
};

const { Search } = Input;

const FlowpropertiesSelectDrawer: FC<Props> = ({ buttonType, lang, onData, buttonText }) => {
  const { mounted: workspaceMounted } = useWorkspaceHost();
  const [tgKeyWord, setTgKeyWord] = useState<string>('');
  const tgSearch = useSubmittedDatasetSearch('smart');
  const [coKeyWord, setCoKeyWord] = useState<string>('');
  const coSearch = useSubmittedDatasetSearch('smart');
  const [myKeyWord, setMyKeyWord] = useState<string>('');
  const mySearch = useSubmittedDatasetSearch('smart');
  const [teKeyWord, setTeKeyWord] = useState<string>('');
  const teSearch = useSubmittedDatasetSearch('smart');
  const [drawerVisible, setDrawerVisible] = useState(false);
  const [selectedRowKeys, setSelectedRowKeys] = useState<Key[]>([]);
  const [activeTabKey, setActiveTabKey] = useState<DataTabKey>('tg');
  const tgActionRefSelect = useRef<ActionType | undefined>(undefined);
  const coActionRefSelect = useRef<ActionType | undefined>(undefined);
  const myActionRefSelect = useRef<ActionType | undefined>(undefined);
  const teActionRefSelect = useRef<ActionType | undefined>(undefined);

  const intl = useIntl();
  const [classification, setClassification] = useState<DatasetClassificationFilterValue[]>([]);
  const contentLanguageAwareTableParams = getContentLanguageAwareTableParams(lang);
  const currentContentLanguageRef = useRef(contentLanguageAwareTableParams.contentLanguage);
  const tgRequestEpochRef = useRef(0);
  const coRequestEpochRef = useRef(0);
  const teRequestEpochRef = useRef(0);
  const myRequestEpochRef = useRef(0);
  syncLocaleMaterializedTableRequestEpochs(
    currentContentLanguageRef,
    contentLanguageAwareTableParams.contentLanguage,
    [tgRequestEpochRef, coRequestEpochRef, teRequestEpochRef, myRequestEpochRef],
  );
  const onClassificationChange = (value: DatasetClassificationFilterValue[]) => {
    tgRequestEpochRef.current += 1;
    coRequestEpochRef.current += 1;
    teRequestEpochRef.current += 1;
    myRequestEpochRef.current += 1;
    setClassification(value);
    setSelectedRowKeys([]);
    tgActionRefSelect.current?.setPageInfo?.({ current: 1 });
    coActionRefSelect.current?.setPageInfo?.({ current: 1 });
    myActionRefSelect.current?.setPageInfo?.({ current: 1 });
    teActionRefSelect.current?.setPageInfo?.({ current: 1 });
  };

  const tableAlertOptionRender = renderTableSelectionClearAction(
    <FormattedMessage id='pages.searchTable.clearSelection' defaultMessage='Clear selection' />,
  );
  const flowpropertyAllVersionsSearchColumn = `
    id,
    json->flowPropertyDataSet->flowPropertiesInformation->dataSetInformation->"common:name",
    json->flowPropertyDataSet->flowPropertiesInformation->dataSetInformation->classificationInformation->"common:classification"->"common:class",
    json->flowPropertyDataSet->flowPropertiesInformation->dataSetInformation->"common:generalComment",
    json->flowPropertyDataSet->flowPropertiesInformation->quantitativeReference->referenceToReferenceUnitGroup->>"@refObjectId",
    json->flowPropertyDataSet->flowPropertiesInformation->quantitativeReference->referenceToReferenceUnitGroup->"common:shortDescription",
    version,
    modified_at,
    team_id,
    state_code
  `;

  const onSelect = () => {
    setDrawerVisible(true);
  };

  const onSelectChange = (newSelectedRowKeys: React.Key[]) => {
    setSelectedRowKeys(newSelectedRowKeys);
  };

  const onSelectVersion = (row: FlowpropertyTable) => {
    if (!row.id || !row.version) {
      return;
    }

    onData(row.id, row.version);
    setDrawerVisible(false);
  };

  const renderVersionSelectActions = (row: FlowpropertyTable) => {
    return [
      <Space size={'small'} key={0}>
        <FlowpropertyView lang={lang} buttonType={'icon'} id={row.id} version={row.version} />
      </Space>,
    ];
  };

  const onTabChange = async (key: string) => {
    setSelectedRowKeys([]);
    const tabKey = key as DataTabKey;
    await setActiveTabKey(tabKey);
    if (tabKey === 'tg') {
      await tgActionRefSelect.current?.setPageInfo?.({ current: 1 });
      tgActionRefSelect.current?.reload();
    }
    if (tabKey === 'co') {
      coActionRefSelect.current?.setPageInfo?.({ current: 1 });
      coActionRefSelect.current?.reload();
    }
    if (tabKey === 'my') {
      myActionRefSelect.current?.setPageInfo?.({ current: 1 });
      myActionRefSelect.current?.reload();
    }
    if (tabKey === 'te') {
      teActionRefSelect.current?.setPageInfo?.({ current: 1 });
      teActionRefSelect.current?.reload();
    }
  };

  const onTgSearch: SearchProps['onSearch'] = (value) => {
    tgSearch.submitSearch(value);
    tgRequestEpochRef.current += 1;
    setSelectedRowKeys([]);
    setTgKeyWord(value);
    tgActionRefSelect.current?.setPageInfo?.({ current: 1 });
    tgActionRefSelect.current?.reload();
  };

  const onCoSearch: SearchProps['onSearch'] = (value) => {
    coSearch.submitSearch(value);
    coRequestEpochRef.current += 1;
    setSelectedRowKeys([]);
    setCoKeyWord(value);
    coActionRefSelect.current?.setPageInfo?.({ current: 1 });
    coActionRefSelect.current?.reload();
  };

  const onTeSearch: SearchProps['onSearch'] = (value) => {
    teSearch.submitSearch(value);
    teRequestEpochRef.current += 1;
    setSelectedRowKeys([]);
    setTeKeyWord(value);
    teActionRefSelect.current?.setPageInfo?.({ current: 1 });
    teActionRefSelect.current?.reload();
  };

  const onMySearch: SearchProps['onSearch'] = (value) => {
    mySearch.submitSearch(value);
    myRequestEpochRef.current += 1;
    setSelectedRowKeys([]);
    setMyKeyWord(value);
    myActionRefSelect.current?.setPageInfo?.({ current: 1 });
    myActionRefSelect.current?.reload();
  };

  const handleTgKeyWordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setTgKeyWord(e.target.value);
  };

  const handleCoKeyWordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setCoKeyWord(e.target.value);
  };

  const handleMyKeyWordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setMyKeyWord(e.target.value);
  };

  const handleTeKeyWordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setTeKeyWord(e.target.value);
  };

  const FlowpropertyColumns: ProColumns<FlowpropertyTable>[] = [
    {
      title: <FormattedMessage id='pages.table.title.index' defaultMessage='Index' />,
      dataIndex: 'index',
      valueType: 'index',
      search: false,
    },
    {
      title: <FormattedMessage id='pages.table.title.name' defaultMessage='Name' />,
      dataIndex: 'name',
      sorter: false,
      search: false,
      render: (_, row) => [
        <Tooltip
          key={0}
          placement='topLeft'
          title={dataListTooltipContent(row.name, row.generalComment)}
        >
          {row.name}
        </Tooltip>,
      ],
    },
    {
      title: (
        <FormattedMessage id='pages.table.title.classification' defaultMessage='Classification' />
      ),
      dataIndex: 'classification',
      sorter: false,
      search: false,
    },
    {
      title: (
        <FormattedMessage
          id='pages.flowproperty.referenceToReferenceUnitGroup'
          defaultMessage='Reference unit'
        />
      ),
      dataIndex: 'refUnitGroup',
      sorter: false,
      search: false,
      render: (_, row) => {
        return [
          // <ReferenceUnit
          //   key={0}
          //   id={row.refUnitGroupId}
          //   version={row.version}
          //   idType={'unitgroup'}
          //   lang={lang}
          // />,
          <span key={1}>
            {getLangText(row.refUnitRes?.name, lang)} (
            <Tooltip
              placement='topLeft'
              title={getLangText(row.refUnitRes?.refUnitGeneralComment, lang)}
            >
              {row.refUnitRes?.refUnitName as ReactNode}
            </Tooltip>
            )
          </span>,
        ];
      },
    },
    {
      title: <FormattedMessage id='pages.table.title.version' defaultMessage='Version' />,
      dataIndex: 'version',
      sorter: false,
      search: false,
      render: (_, row) => {
        return (
          <Space size='small'>
            {row.version}
            <AllVersionsList
              lang={lang}
              dataSource={activeTabKey}
              stateCode={activeTabKey === 'my' ? 0 : undefined}
              searchTableName='flowproperties'
              columns={getAllVersionsColumns(FlowpropertyColumns, 4)}
              searchColume={flowpropertyAllVersionsSearchColumn}
              id={row.id}
              operationRender={(versionRow) =>
                renderVersionSelectActions(versionRow as FlowpropertyTable)
              }
              operationColumnWidth={88}
              onSelectVersion={(versionRow) => onSelectVersion(versionRow as FlowpropertyTable)}
            />
          </Space>
        );
      },
    },
    {
      title: <FormattedMessage id='pages.table.title.createdAt' defaultMessage='Created at' />,
      dataIndex: 'created_at',
      valueType: 'dateTime',
      sorter: false,
      search: false,
    },
    {
      title: <FormattedMessage id='pages.table.title.option' defaultMessage='Actions' />,
      dataIndex: 'option',
      search: false,
      render: (_, row) => renderVersionSelectActions(row),
    },
  ];

  const tabList = [
    {
      key: 'tg',
      tab: <FormattedMessage id='pages.tab.title.tgdata' defaultMessage='TianGong Data' />,
    },
    { key: 'co', tab: <FormattedMessage id='pages.tab.title.co' defaultMessage='Business Data' /> },
    { key: 'my', tab: <FormattedMessage id='pages.tab.title.mydata' defaultMessage='My Data' /> },
    { key: 'te', tab: <FormattedMessage id='pages.tab.title.tedata' defaultMessage='Team Data' /> },
  ];

  const databaseList: Record<DataTabKey, ReactNode> = {
    tg: (
      <>
        <ResponsiveDataListViewport columns={FlowpropertyColumns}>
          {({ scroll }) => (
            <ProTable<FlowpropertyTable, ContentLanguageAwareTableParams>
              {...responsiveDataListTableProps}
              rowKey={(row) => `${row.id}:${row.version}`}
              scroll={scroll}
              toolbar={getDataListToolbar({
                search: (
                  <Search
                    name={'tg'}
                    placeholder={intl.formatMessage({ id: 'pages.search.keyWord' })}
                    value={tgKeyWord}
                    onChange={handleTgKeyWordChange}
                    onSearch={onTgSearch}
                    enterButton
                  />
                ),
                filter: (
                  <Space wrap>
                    <DatasetClassificationFilter
                      datasetKind='flowproperty'
                      lang={lang}
                      value={classification}
                      onChange={onClassificationChange}
                    />
                  </Space>
                ),
              })}
              className='responsive-data-list-table tg-dataset-selector-table'
              actionRef={tgActionRefSelect}
              params={{ ...contentLanguageAwareTableParams, classification }}
              search={false}
              pagination={dataListPagination}
              request={async (
                params: ContentLanguageAwareTableParams & {
                  pageSize?: number;
                  current?: number;
                },
                sort,
              ) => {
                return guardLocaleMaterializedTableRequest(
                  params.contentLanguage,
                  () => currentContentLanguageRef.current,
                  tgRequestEpochRef,
                  async () => {
                    const submittedKeyword = tgSearch.submittedRef.current.keyword;
                    if (submittedKeyword.length > 0) {
                      return flowproperty_hybrid_search(
                        params,
                        params.contentLanguage,
                        'tg',
                        submittedKeyword,
                        {},
                      ).then((res) => {
                        return getUnitData('unitgroup', res?.data).then((unitRes) => {
                          return {
                            ...res,
                            data: unitRes as FlowpropertyTable[],
                          };
                        });
                      });
                    }
                    return getFlowpropertyTableAll(
                      params,
                      sort,
                      params.contentLanguage,
                      'tg',
                      [],
                    ).then((res) => {
                      return getUnitData('unitgroup', res?.data).then((unitRes) => {
                        return {
                          ...res,
                          data: unitRes as FlowpropertyTable[],
                        };
                      });
                    });
                  },
                );
              }}
              columns={orderDataListColumns(FlowpropertyColumns, {
                dataType: (
                  <FormattedMessage
                    id='menu.tgdata.flowproperties'
                    defaultMessage='Flow Properties'
                  />
                ),
              })}
              tableAlertOptionRender={tableAlertOptionRender}
              rowSelection={{
                type: 'radio',
                alwaysShowAlert: true,
                selectedRowKeys,
                onChange: onSelectChange,
              }}
            />
          )}
        </ResponsiveDataListViewport>
      </>
    ),
    co: (
      <>
        <ResponsiveDataListViewport columns={FlowpropertyColumns}>
          {({ scroll }) => (
            <ProTable<FlowpropertyTable, ContentLanguageAwareTableParams>
              {...responsiveDataListTableProps}
              rowKey={(row) => `${row.id}:${row.version}`}
              scroll={scroll}
              toolbar={getDataListToolbar({
                search: (
                  <Search
                    name={'co'}
                    placeholder={intl.formatMessage({ id: 'pages.search.keyWord' })}
                    value={coKeyWord}
                    onChange={handleCoKeyWordChange}
                    onSearch={onCoSearch}
                    enterButton
                  />
                ),
                filter: (
                  <Space wrap>
                    <DatasetClassificationFilter
                      datasetKind='flowproperty'
                      lang={lang}
                      value={classification}
                      onChange={onClassificationChange}
                    />
                  </Space>
                ),
              })}
              className='responsive-data-list-table tg-dataset-selector-table'
              actionRef={coActionRefSelect}
              params={{ ...contentLanguageAwareTableParams, classification }}
              search={false}
              pagination={dataListPagination}
              request={async (
                params: ContentLanguageAwareTableParams & {
                  pageSize?: number;
                  current?: number;
                },
                sort,
              ) => {
                return guardLocaleMaterializedTableRequest(
                  params.contentLanguage,
                  () => currentContentLanguageRef.current,
                  coRequestEpochRef,
                  async () => {
                    const submittedKeyword = coSearch.submittedRef.current.keyword;
                    if (submittedKeyword.length > 0) {
                      return flowproperty_hybrid_search(
                        params,
                        params.contentLanguage,
                        'co',
                        submittedKeyword,
                        {},
                      ).then((res) => {
                        return getUnitData('unitgroup', res?.data).then((unitRes) => {
                          return {
                            ...res,
                            data: unitRes as FlowpropertyTable[],
                          };
                        });
                      });
                    }
                    return getFlowpropertyTableAll(
                      params,
                      sort,
                      params.contentLanguage,
                      'co',
                      [],
                    ).then((res) => {
                      return getUnitData('unitgroup', res?.data).then((unitRes) => {
                        return {
                          ...res,
                          data: unitRes as FlowpropertyTable[],
                        };
                      });
                    });
                  },
                );
              }}
              columns={orderDataListColumns(FlowpropertyColumns, {
                dataType: (
                  <FormattedMessage
                    id='menu.tgdata.flowproperties'
                    defaultMessage='Flow Properties'
                  />
                ),
              })}
              tableAlertOptionRender={tableAlertOptionRender}
              rowSelection={{
                type: 'radio',
                alwaysShowAlert: true,
                selectedRowKeys,
                onChange: onSelectChange,
              }}
            />
          )}
        </ResponsiveDataListViewport>
      </>
    ),
    te: (
      <>
        <ResponsiveDataListViewport columns={FlowpropertyColumns}>
          {({ scroll }) => (
            <ProTable<FlowpropertyTable, ContentLanguageAwareTableParams>
              {...responsiveDataListTableProps}
              rowKey={(row) => `${row.id}:${row.version}`}
              scroll={scroll}
              toolbar={getDataListToolbar({
                search: (
                  <Search
                    name={'te'}
                    placeholder={intl.formatMessage({ id: 'pages.search.keyWord' })}
                    value={teKeyWord}
                    onChange={handleTeKeyWordChange}
                    onSearch={onTeSearch}
                    enterButton
                  />
                ),
                filter: (
                  <Space wrap>
                    <DatasetClassificationFilter
                      datasetKind='flowproperty'
                      lang={lang}
                      value={classification}
                      onChange={onClassificationChange}
                    />
                  </Space>
                ),
              })}
              className='responsive-data-list-table tg-dataset-selector-table'
              actionRef={teActionRefSelect}
              params={{ ...contentLanguageAwareTableParams, classification }}
              search={false}
              pagination={dataListPagination}
              request={async (
                params: ContentLanguageAwareTableParams & {
                  pageSize?: number;
                  current?: number;
                },
                sort,
              ) => {
                return guardLocaleMaterializedTableRequest(
                  params.contentLanguage,
                  () => currentContentLanguageRef.current,
                  teRequestEpochRef,
                  async () => {
                    const submittedKeyword = teSearch.submittedRef.current.keyword;
                    if (submittedKeyword.length > 0) {
                      return flowproperty_hybrid_search(
                        params,
                        params.contentLanguage,
                        'te',
                        submittedKeyword,
                        {},
                      ).then((res) => {
                        return getUnitData('unitgroup', res?.data).then((unitRes) => {
                          return {
                            ...res,
                            data: unitRes as FlowpropertyTable[],
                          };
                        });
                      });
                    }
                    return getFlowpropertyTableAll(
                      params,
                      sort,
                      params.contentLanguage,
                      'te',
                      [],
                    ).then((res) => {
                      return getUnitData('unitgroup', res?.data).then((unitRes) => {
                        return {
                          ...res,
                          data: unitRes as FlowpropertyTable[],
                        };
                      });
                    });
                  },
                );
              }}
              columns={orderDataListColumns(FlowpropertyColumns, {
                dataType: (
                  <FormattedMessage
                    id='menu.tgdata.flowproperties'
                    defaultMessage='Flow Properties'
                  />
                ),
              })}
              tableAlertOptionRender={tableAlertOptionRender}
              rowSelection={{
                type: 'radio',
                alwaysShowAlert: true,
                selectedRowKeys,
                onChange: onSelectChange,
              }}
            />
          )}
        </ResponsiveDataListViewport>
      </>
    ),
    my: (
      <>
        <ResponsiveDataListViewport columns={FlowpropertyColumns}>
          {({ scroll }) => (
            <ProTable<FlowpropertyTable, ContentLanguageAwareTableParams>
              {...responsiveDataListTableProps}
              rowKey={(row) => `${row.id}:${row.version}`}
              scroll={scroll}
              toolbar={getDataListToolbar({
                search: (
                  <Search
                    name={'my'}
                    placeholder={intl.formatMessage({ id: 'pages.search.keyWord' })}
                    value={myKeyWord}
                    onChange={handleMyKeyWordChange}
                    onSearch={onMySearch}
                    enterButton
                  />
                ),
                filter: (
                  <Space wrap>
                    <DatasetClassificationFilter
                      datasetKind='flowproperty'
                      lang={lang}
                      value={classification}
                      onChange={onClassificationChange}
                    />
                  </Space>
                ),
              })}
              className='responsive-data-list-table tg-dataset-selector-table'
              actionRef={myActionRefSelect}
              params={{ ...contentLanguageAwareTableParams, classification }}
              search={false}
              pagination={dataListPagination}
              request={async (
                params: ContentLanguageAwareTableParams & {
                  pageSize?: number;
                  current?: number;
                },
                sort,
              ) => {
                return guardLocaleMaterializedTableRequest(
                  params.contentLanguage,
                  () => currentContentLanguageRef.current,
                  myRequestEpochRef,
                  async () => {
                    const submittedKeyword = mySearch.submittedRef.current.keyword;
                    if (submittedKeyword.length > 0) {
                      return flowproperty_hybrid_search(
                        params,
                        params.contentLanguage,
                        'my',
                        submittedKeyword,
                        {},
                        0,
                      ).then((res) => {
                        return getUnitData('unitgroup', res?.data).then((unitRes) => {
                          return {
                            ...res,
                            data: unitRes as FlowpropertyTable[],
                          };
                        });
                      });
                    }
                    return getFlowpropertyTableAll(
                      params,
                      sort,
                      params.contentLanguage,
                      'my',
                      [],
                      0,
                    ).then((res) => {
                      return getUnitData('unitgroup', res?.data).then((unitRes) => {
                        return {
                          ...res,
                          data: unitRes as FlowpropertyTable[],
                        };
                      });
                    });
                  },
                );
              }}
              columns={orderDataListColumns(FlowpropertyColumns, {
                dataType: (
                  <FormattedMessage
                    id='menu.tgdata.flowproperties'
                    defaultMessage='Flow Properties'
                  />
                ),
              })}
              tableAlertOptionRender={tableAlertOptionRender}
              rowSelection={{
                type: 'radio',
                alwaysShowAlert: true,
                selectedRowKeys,
                onChange: onSelectChange,
              }}
            />
          )}
        </ResponsiveDataListViewport>
      </>
    ),
  };

  useEffect(() => {
    if (!drawerVisible) return;
    setSelectedRowKeys([]);
  }, [drawerVisible]);

  const selectorTitle = (
    <FormattedMessage
      id='pages.flowproperty.drawer.title.select'
      defaultMessage='Select Flow property'
    />
  );
  const selectorFooter = (
    <Space size={'middle'} className={styles.footer_right}>
      <Button onClick={() => setDrawerVisible(false)}>
        {' '}
        <FormattedMessage id='pages.button.cancel' defaultMessage='Cancel' />
      </Button>
      <Button
        onClick={() => {
          const keys = selectedRowKeys?.[0]?.toString().split(':');
          if (keys && keys.length) {
            onData(keys[0], keys[1]);
          }
          setDrawerVisible(false);
        }}
        type='primary'
      >
        <FormattedMessage id='pages.button.submit' defaultMessage='Submit' />
      </Button>
    </Space>
  );
  const selectorBody = (
    <Card
      style={{ width: '100%' }}
      tabList={tabList}
      tabProps={dataListTabProps}
      styles={{ body: { padding: 0 } }}
      activeTabKey={activeTabKey}
      onTabChange={onTabChange}
    >
      {databaseList[activeTabKey]}
    </Card>
  );

  return (
    <>
      {buttonType === 'icon' ? (
        <Tooltip title={<FormattedMessage id='pages.button.select' defaultMessage='Select' />}>
          <Button shape='circle' icon={<DatabaseOutlined />} size='small' onClick={onSelect} />
        </Tooltip>
      ) : (
        <Button onClick={onSelect}>
          {buttonText ?? <FormattedMessage id='pages.button.select' defaultMessage='Select' />}
        </Button>
      )}

      {workspaceMounted ? (
        <Modal
          getContainer={() => document.body}
          title={selectorTitle}
          centered
          width={980}
          destroyOnHidden
          styles={{ body: { maxHeight: '72vh', overflowY: 'auto', paddingTop: 12 } }}
          mask={{ closable: false }}
          open={drawerVisible}
          onCancel={() => setDrawerVisible(false)}
          footer={selectorFooter}
        >
          {selectorBody}
        </Modal>
      ) : (
        <Drawer
          getContainer={() => document.body}
          title={selectorTitle}
          size='90%'
          closable={false}
          extra={
            <Button
              icon={<CloseOutlined />}
              style={{ border: 0 }}
              onClick={() => setDrawerVisible(false)}
            />
          }
          mask={{ closable: false }}
          open={drawerVisible}
          onClose={() => setDrawerVisible(false)}
          footer={selectorFooter}
        >
          {selectorBody}
        </Drawer>
      )}
    </>
  );
};

export default FlowpropertiesSelectDrawer;
