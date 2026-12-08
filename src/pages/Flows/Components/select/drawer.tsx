import { useSubmittedDatasetSearch } from '@/pages/Utils/useSubmittedDatasetSearch';
import DatasetClassificationFilter from '@/components/DatasetClassificationFilter';
import {
  ResponsiveDataListViewport,
  dataListMetadataText,
  dataListTooltipContent,
  dataListPagination,
  dataListTabProps,
  getDataListToolbar,
  orderDataListColumns,
  responsiveDataListTableProps,
} from '@/components/ResponsiveDataList';
import type { DatasetClassificationFilterValue } from '@/services/general/datasetClassification';
import AllVersionsList from '@/components/AllVersions';
import { renderTableSelectionClearAction } from '@/components/TableSelectionAlert';
import {
  flow_hybrid_search,
  getFlowTableAll,
  getFlowTablePgroongaSearch,
} from '@/services/flows/api';
import { FlowTable } from '@/services/flows/data';
import {
  getContentLanguageAwareTableParams,
  guardLocaleMaterializedTableRequest,
  syncLocaleMaterializedTableRequestEpochs,
  type ContentLanguageAwareTableParams,
  type DataTabKey,
} from '@/services/general/data';
import { useWorkspaceHost } from '@/contexts/workspaceHostContext';
import styles from '@/style/custom.less';
import { CloseOutlined, DatabaseOutlined } from '@ant-design/icons';
import { ActionType, ProColumns, ProTable } from '@ant-design/pro-components';
import { Button, Card, Checkbox, Drawer, Input, Modal, Space, Tooltip } from 'antd';
import type { SearchProps } from 'antd/es/input/Search';
import type { FC, Key, ReactNode } from 'react';
import React, { useEffect, useRef, useState } from 'react';
import { FormattedMessage, useIntl } from 'umi';
import { getAllVersionsColumns } from '../../../Utils';
import FlowsCreate from '../create';
import FlowsDelete from '../delete';
import FlowsEdit from '../edit';
import { flowTypeOptions } from '../optiondata';
import FlowsView from '../view';

type Props = {
  buttonType: string;
  buttonText?: ReactNode;
  lang: string;
  asInput?: boolean;
  onData: (id: string, version: string) => void;
};

const { Search } = Input;

const FlowsSelectDrawer: FC<Props> = ({ buttonType, buttonText, lang, asInput, onData }) => {
  const { mounted: workspaceMounted } = useWorkspaceHost();
  const [tgKeyWord, setTgKeyWord] = useState<string>('');
  const [coKeyWord, setCoKeyWord] = useState<string>('');
  const [myKeyWord, setMyKeyWord] = useState<string>('');
  const [teKeyWord, setTeKeyWord] = useState<string>('');
  const [drawerVisible, setDrawerVisible] = useState(false);
  const [selectedRowKeys, setSelectedRowKeys] = useState<Key[]>([]);
  const [activeTabKey, setActiveTabKey] = useState<DataTabKey>('tg');
  const tgSearch = useSubmittedDatasetSearch();
  const coSearch = useSubmittedDatasetSearch();
  const mySearch = useSubmittedDatasetSearch();
  const teSearch = useSubmittedDatasetSearch();
  // const [tableLoading, setTableLoading] = useState<boolean>(false);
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
  const flowAllVersionsSearchColumn = `
    id,
    json->flowDataSet->flowInformation->dataSetInformation->name,
    json->flowDataSet->flowInformation->dataSetInformation->classificationInformation,
    json->flowDataSet->flowInformation->dataSetInformation->"common:synonyms",
    json->flowDataSet->flowInformation->dataSetInformation->>CASNumber,
    json->flowDataSet->flowInformation->geography->>locationOfSupply,
    json->flowDataSet->modellingAndValidation->LCIMethod->>typeOfDataSet,
    json->flowDataSet->flowProperties->flowProperty->referenceToFlowPropertyDataSet,
    version,
    modified_at,
    state_code,
    team_id
  `;

  const onSelect = () => {
    setDrawerVisible(true);
  };

  const onSelectChange = (newSelectedRowKeys: React.Key[]) => {
    setSelectedRowKeys(newSelectedRowKeys);
  };

  const onSelectVersion = (row: FlowTable) => {
    if (!row.id || !row.version) {
      return;
    }

    onData(row.id, row.version);
    setDrawerVisible(false);
  };

  const renderVersionSelectActions = (row: FlowTable) => {
    if (activeTabKey === 'tg') {
      return [
        <Space size={'small'} key={0}>
          <FlowsView id={row.id} version={row.version} lang={lang} buttonType={'icon'} />
        </Space>,
      ];
    }
    if (activeTabKey === 'my') {
      return [
        <Space size={'small'} key={0}>
          <FlowsView id={row.id} version={row.version} lang={lang} buttonType={'icon'} />
          <FlowsEdit
            id={row.id}
            version={row.version}
            buttonType={'icon'}
            lang={lang}
            actionRef={myActionRefSelect}
          />
          <FlowsDelete
            id={row.id}
            version={row.version}
            buttonType={'icon'}
            actionRef={myActionRefSelect}
            setViewDrawerVisible={() => {}}
          />
        </Space>,
      ];
    }
    return [];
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
      await coActionRefSelect.current?.setPageInfo?.({ current: 1 });
      coActionRefSelect.current?.reload();
    }
    if (tabKey === 'te') {
      await teActionRefSelect.current?.setPageInfo?.({ current: 1 });
      teActionRefSelect.current?.reload();
    }
    if (tabKey === 'my') {
      myActionRefSelect.current?.setPageInfo?.({ current: 1 });
      myActionRefSelect.current?.reload();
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

  const handleTeKeyWordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setTeKeyWord(e.target.value);
  };

  const handleMyKeyWordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setMyKeyWord(e.target.value);
  };

  const FlowsColumns: ProColumns<FlowTable>[] = [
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
      render: (_, row) => {
        return [
          <Tooltip
            key={0}
            placement='topLeft'
            title={dataListTooltipContent(row.name, row.synonyms)}
          >
            {row.name}
          </Tooltip>,
        ];
      },
    },
    {
      title: <FormattedMessage id='pages.flow.flowType' defaultMessage='Flow type' />,
      dataIndex: 'flowType',
      sorter: false,
      search: false,
      filters: flowTypeOptions.map((option) => ({ text: option.label, value: option.value })),
      render: (_, row) => {
        const flowType = flowTypeOptions.find((i) => i.value === row.flowType);
        if (flowType) {
          return dataListMetadataText(flowType.label);
        }
        return dataListMetadataText(row.flowType);
      },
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
      title: <FormattedMessage id='pages.flow.CASNumber' defaultMessage='CAS Number' />,
      dataIndex: 'CASNumber',
      sorter: false,
      search: false,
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
              searchTableName='flows'
              columns={getAllVersionsColumns(FlowsColumns, 5)}
              searchColume={flowAllVersionsSearchColumn}
              id={row.id}
              addVersionComponent={() => <></>}
              operationRender={(versionRow) => renderVersionSelectActions(versionRow as FlowTable)}
              operationColumnWidth={activeTabKey === 'my' ? 184 : 88}
              onSelectVersion={(versionRow) => onSelectVersion(versionRow as FlowTable)}
            />
          </Space>
        );
      },
    },
    // {
    //   title: <FormattedMessage id="pages.table.title.createdAt" defaultMessage="Created At" />,
    //   dataIndex: 'created_at',
    //   valueType: 'dateTime',
    //   sorter: false,
    //   search: false,
    // },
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
        <ResponsiveDataListViewport columns={FlowsColumns}>
          {({ scroll }) => (
            <ProTable<FlowTable, ContentLanguageAwareTableParams>
              {...responsiveDataListTableProps}
              rowKey={(row) => `${row.id}:${row.version}`}
              scroll={scroll}
              toolbar={getDataListToolbar({
                search: (
                  <Search
                    name={'tg'}
                    placeholder={
                      tgSearch.draftMode === 'smart'
                        ? intl.formatMessage({ id: 'pages.search.placeholder' })
                        : intl.formatMessage({ id: 'pages.search.keyWord' })
                    }
                    value={tgKeyWord}
                    onChange={handleTgKeyWordChange}
                    onSearch={onTgSearch}
                    enterButton
                  />
                ),
                filter: (
                  <Space wrap>
                    <Checkbox
                      checked={tgSearch.draftMode === 'smart'}
                      onChange={(e) => {
                        tgSearch.setDraftMode(e.target.checked ? 'smart' : 'normal');
                      }}
                    >
                      <FormattedMessage
                        id='pages.search.openAI'
                        defaultMessage='AI Recommendation'
                      />
                    </Checkbox>
                    <DatasetClassificationFilter
                      datasetKind='flow'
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
              // loading={tableLoading}
              search={false}
              pagination={dataListPagination}
              // dataSource={dataSource}
              request={async (
                params: ContentLanguageAwareTableParams & {
                  pageSize?: number;
                  current?: number;
                },
                sort,
                filter,
              ) =>
                guardLocaleMaterializedTableRequest(
                  params.contentLanguage,
                  () => currentContentLanguageRef.current,
                  tgRequestEpochRef,
                  async () => {
                    const search = tgSearch.submittedRef.current;
                    const flowTypeFilter = filter?.flowType ? filter.flowType.join(',') : '';
                    if (search.keyword.length > 0) {
                      if (search.mode === 'smart') {
                        return flow_hybrid_search(
                          params,
                          params.contentLanguage,
                          'tg',
                          search.keyword,
                          {
                            flowType: flowTypeFilter,
                          },
                        );
                      }
                      return getFlowTablePgroongaSearch(
                        params,
                        params.contentLanguage,
                        'tg',
                        search.keyword,
                        {
                          flowType: flowTypeFilter,
                          asInput: asInput,
                        },
                      );
                    }
                    return getFlowTableAll(params, sort, params.contentLanguage, 'tg', [], {
                      flowType: flowTypeFilter,
                      asInput: asInput,
                    });
                  },
                )
              }
              columns={orderDataListColumns(FlowsColumns, {
                dataType: <FormattedMessage id='menu.tgdata.flows' defaultMessage='Flows' />,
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
        <ResponsiveDataListViewport columns={FlowsColumns}>
          {({ scroll }) => (
            <ProTable<FlowTable, ContentLanguageAwareTableParams>
              {...responsiveDataListTableProps}
              rowKey={(row) => `${row.id}:${row.version}`}
              scroll={scroll}
              toolbar={getDataListToolbar({
                search: (
                  <Search
                    name={'co'}
                    placeholder={
                      coSearch.draftMode === 'smart'
                        ? intl.formatMessage({ id: 'pages.search.placeholder' })
                        : intl.formatMessage({ id: 'pages.search.keyWord' })
                    }
                    value={coKeyWord}
                    onChange={handleCoKeyWordChange}
                    onSearch={onCoSearch}
                    enterButton
                  />
                ),
                filter: (
                  <Space wrap>
                    <Checkbox
                      checked={coSearch.draftMode === 'smart'}
                      onChange={(e) => {
                        coSearch.setDraftMode(e.target.checked ? 'smart' : 'normal');
                      }}
                    >
                      <FormattedMessage
                        id='pages.search.openAI'
                        defaultMessage='AI Recommendation'
                      />
                    </Checkbox>
                    <DatasetClassificationFilter
                      datasetKind='flow'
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
              // loading={tableLoading}
              search={false}
              pagination={dataListPagination}
              // dataSource={dataSource}
              request={async (
                params: ContentLanguageAwareTableParams & {
                  pageSize?: number;
                  current?: number;
                },
                sort,
                filter,
              ) =>
                guardLocaleMaterializedTableRequest(
                  params.contentLanguage,
                  () => currentContentLanguageRef.current,
                  coRequestEpochRef,
                  async () => {
                    const search = coSearch.submittedRef.current;
                    const flowTypeFilter = filter?.flowType ? filter.flowType.join(',') : '';
                    if (search.keyword.length > 0) {
                      if (search.mode === 'smart') {
                        return flow_hybrid_search(
                          params,
                          params.contentLanguage,
                          'co',
                          search.keyword,
                          {
                            flowType: flowTypeFilter,
                          },
                        );
                      }
                      return getFlowTablePgroongaSearch(
                        params,
                        params.contentLanguage,
                        'co',
                        search.keyword,
                        {
                          flowType: flowTypeFilter,
                          asInput: asInput,
                        },
                      );
                    }
                    return getFlowTableAll(params, sort, params.contentLanguage, 'co', [], {
                      flowType: flowTypeFilter,
                      asInput: asInput,
                    });
                  },
                )
              }
              columns={orderDataListColumns(FlowsColumns, {
                dataType: <FormattedMessage id='menu.tgdata.flows' defaultMessage='Flows' />,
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
        <ResponsiveDataListViewport columns={FlowsColumns}>
          {({ scroll }) => (
            <ProTable<FlowTable, ContentLanguageAwareTableParams>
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
                      datasetKind='flow'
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
                filter,
              ) =>
                guardLocaleMaterializedTableRequest(
                  params.contentLanguage,
                  () => currentContentLanguageRef.current,
                  teRequestEpochRef,
                  async () => {
                    const search = teSearch.submittedRef.current;
                    const flowTypeFilter = filter?.flowType ? filter.flowType.join(',') : '';
                    if (search.keyword.length > 0) {
                      return getFlowTablePgroongaSearch(
                        params,
                        params.contentLanguage,
                        'te',
                        search.keyword,
                        {
                          flowType: flowTypeFilter,
                          asInput: asInput,
                        },
                      );
                    }
                    return getFlowTableAll(params, sort, params.contentLanguage, 'te', [], {
                      flowType: flowTypeFilter,
                      asInput: asInput,
                    });
                  },
                )
              }
              columns={orderDataListColumns(FlowsColumns, {
                dataType: <FormattedMessage id='menu.tgdata.flows' defaultMessage='Flows' />,
              })}
              toolBarRender={() => {
                return [
                  <FlowsCreate
                    disableWorkspace={true}
                    key={0}
                    lang={lang}
                    actionRef={teActionRefSelect}
                  />,
                ];
              }}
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
        <ResponsiveDataListViewport columns={FlowsColumns}>
          {({ scroll }) => (
            <ProTable<FlowTable, ContentLanguageAwareTableParams>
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
                      datasetKind='flow'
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
                filter,
              ) =>
                guardLocaleMaterializedTableRequest(
                  params.contentLanguage,
                  () => currentContentLanguageRef.current,
                  myRequestEpochRef,
                  async () => {
                    const search = mySearch.submittedRef.current;
                    const flowTypeFilter = filter?.flowType ? filter.flowType.join(',') : '';
                    if (search.keyword.length > 0) {
                      return getFlowTablePgroongaSearch(
                        params,
                        params.contentLanguage,
                        'my',
                        search.keyword,
                        {
                          flowType: flowTypeFilter,
                          asInput: asInput,
                        },
                      );
                    }
                    return getFlowTableAll(params, sort, params.contentLanguage, 'my', [], {
                      flowType: flowTypeFilter,
                      asInput: asInput,
                    });
                  },
                )
              }
              columns={orderDataListColumns(FlowsColumns, {
                dataType: <FormattedMessage id='menu.tgdata.flows' defaultMessage='Flows' />,
              })}
              toolBarRender={() => {
                return [
                  <FlowsCreate
                    disableWorkspace={true}
                    key={0}
                    lang={lang}
                    actionRef={myActionRefSelect}
                  />,
                ];
              }}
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
    if (activeTabKey === 'tg') {
      tgActionRefSelect.current?.setPageInfo?.({ current: 1 });
      tgActionRefSelect.current?.reload();
    }
    if (activeTabKey === 'my') {
      myActionRefSelect.current?.setPageInfo?.({ current: 1 });
      myActionRefSelect.current?.reload();
    }
  }, [drawerVisible]);

  const selectorTitle = (
    <FormattedMessage id='pages.flow.drawer.title.select' defaultMessage='Select Flow' />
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
        <Tooltip
          title={
            buttonText ?? <FormattedMessage id='pages.button.select' defaultMessage='Select' />
          }
        >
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

export default FlowsSelectDrawer;
