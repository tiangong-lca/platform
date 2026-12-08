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
import ProcessCreate from '@/pages/Processes/Components/create';
import ProcessView from '@/pages/Processes/Components/view';
import { getProcesstypeOfDataSetOptions } from '@/pages/Processes/index';
import {
  ContentLanguageAwareTableParams,
  DataTabKey,
  getContentLanguageAwareTableParams,
  guardLocaleMaterializedTableRequest,
  syncLocaleMaterializedTableRequestEpochs,
} from '@/services/general/data';
import {
  getProcessTableAll,
  getProcessTablePgroongaSearch,
  process_hybrid_search,
} from '@/services/processes/api';
import { ProcessTable } from '@/services/processes/data';
import styles from '@/style/custom.less';
import { CloseOutlined, PlusOutlined } from '@ant-design/icons';
import { ActionType, ProColumns, ProTable } from '@ant-design/pro-components';
import { Button, Card, Checkbox, Drawer, Input, Space, Tooltip } from 'antd';
import { SearchProps } from 'antd/es/input/Search';
import type { FC, Key } from 'react';
import React, { useEffect, useRef, useState } from 'react';
import { FormattedMessage, useIntl } from 'umi';
import { getAllVersionsColumns } from '../../../Utils';

type Props = {
  buttonType: string;
  lang: string;
  onData: (processes: { id: string; version: string }[]) => void;
};

const { Search } = Input;

const ModelToolbarAdd: FC<Props> = ({ buttonType, lang, onData }) => {
  const [tgKeyWord, setTgKeyWord] = useState('');
  const [myKeyWord, setMyKeyWord] = useState('');
  const [teKeyWord, setTeKeyWord] = useState('');
  const [coKeyWord, setCoKeyWord] = useState('');
  const tgSearch = useSubmittedDatasetSearch();
  const coSearch = useSubmittedDatasetSearch();
  const mySearch = useSubmittedDatasetSearch();
  const teSearch = useSubmittedDatasetSearch();

  const [drawerVisible, setDrawerVisible] = useState(false);
  const [selectedRowKeys, setSelectedRowKeys] = useState<Key[]>([]);
  const [activeTabKey, setActiveTabKey] = useState<DataTabKey>('tg');
  const tgActionRefSelect = useRef<ActionType>(undefined);
  const myActionRefSelect = useRef<ActionType>(undefined);
  const teActionRefSelect = useRef<ActionType>(undefined);
  const coActionRefSelect = useRef<ActionType>(undefined);

  const intl = useIntl();
  const [classification, setClassification] = useState<DatasetClassificationFilterValue[]>([]);
  const contentLanguageParams = getContentLanguageAwareTableParams(lang);
  const currentContentLanguageRef = useRef(contentLanguageParams.contentLanguage);
  const tgRequestEpochRef = useRef(0);
  const coRequestEpochRef = useRef(0);
  const myRequestEpochRef = useRef(0);
  const teRequestEpochRef = useRef(0);
  syncLocaleMaterializedTableRequestEpochs(
    currentContentLanguageRef,
    contentLanguageParams.contentLanguage,
    [tgRequestEpochRef, coRequestEpochRef, myRequestEpochRef, teRequestEpochRef],
  );
  const onClassificationChange = (value: DatasetClassificationFilterValue[]) => {
    tgRequestEpochRef.current += 1;
    coRequestEpochRef.current += 1;
    myRequestEpochRef.current += 1;
    teRequestEpochRef.current += 1;
    setClassification(value);
    setSelectedRowKeys([]);
    tgActionRefSelect.current?.setPageInfo?.({ current: 1 });
    myActionRefSelect.current?.setPageInfo?.({ current: 1 });
    teActionRefSelect.current?.setPageInfo?.({ current: 1 });
    coActionRefSelect.current?.setPageInfo?.({ current: 1 });
  };

  const tableAlertOptionRender = renderTableSelectionClearAction(
    <FormattedMessage id='pages.searchTable.clearSelection' defaultMessage='Clear selection' />,
  );
  const processAllVersionsSearchColumn = `
    id,
    json->processDataSet->processInformation->dataSetInformation->name,
    json->processDataSet->processInformation->dataSetInformation->classificationInformation->"common:classification"->"common:class",
    json->processDataSet->processInformation->dataSetInformation->"common:generalComment",
    json->processDataSet->processInformation->time->>"common:referenceYear",
    json->processDataSet->modellingAndValidation->LCIMethodAndAllocation->typeOfDataSet,
    json->processDataSet->processInformation->geography->locationOfOperationSupplyOrProduction->>"@location",
    version,
    modified_at,
    state_code,
    team_id,
    model_id
  `;

  const onSelect = () => {
    setDrawerVisible(true);
  };

  const onSelectChange = (newSelectedRowKeys: React.Key[]) => {
    setSelectedRowKeys(newSelectedRowKeys);
  };

  const onSelectVersion = (row: ProcessTable) => {
    if (!row.id || !row.version) {
      return;
    }

    const rowKey = `${row.id}:${row.version}`;
    setSelectedRowKeys((prevSelectedRowKeys) => [
      ...prevSelectedRowKeys.filter((key) => key.toString().split(':')[0] !== row.id),
      rowKey,
    ]);
  };

  const renderVersionSelectActions = (row: ProcessTable) => {
    return [
      <Space size={'small'} key={0}>
        <ProcessView
          id={row.id}
          version={row.version}
          buttonType={'icon'}
          lang={lang}
          disabled={false}
        />
      </Space>,
    ];
  };

  const onTabChange = async (key: string) => {
    setSelectedRowKeys([]);
    await setActiveTabKey(key as DataTabKey);
    if (key === 'tg') {
      await tgActionRefSelect.current?.setPageInfo?.({ current: 1 });
      tgActionRefSelect.current?.reload();
    }
    if (key === 'co') {
      await coActionRefSelect.current?.setPageInfo?.({ current: 1 });
      coActionRefSelect.current?.reload();
    }
    if (key === 'my') {
      myActionRefSelect.current?.setPageInfo?.({ current: 1 });
      myActionRefSelect.current?.reload();
    }
    if (key === 'te') {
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

  const onMySearch: SearchProps['onSearch'] = (value) => {
    mySearch.submitSearch(value);
    myRequestEpochRef.current += 1;
    setSelectedRowKeys([]);
    setMyKeyWord(value);
    myActionRefSelect.current?.setPageInfo?.({ current: 1 });
    myActionRefSelect.current?.reload();
  };

  const onTeSearch: SearchProps['onSearch'] = (value) => {
    teSearch.submitSearch(value);
    teRequestEpochRef.current += 1;
    setSelectedRowKeys([]);
    setTeKeyWord(value);
    teActionRefSelect.current?.setPageInfo?.({ current: 1 });
    teActionRefSelect.current?.reload();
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

  const processColumns: ProColumns<ProcessTable>[] = [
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
            title={dataListTooltipContent(row.name, row.generalComment)}
          >
            {row.name}
          </Tooltip>,
        ];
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
      title: (
        <FormattedMessage
          id='pages.process.view.modellingAndValidation.typeOfDataSet'
          defaultMessage='Dataset type'
        />
      ),
      dataIndex: 'typeOfDataSet',
      sorter: false,
      search: false,
      render: (_, row) => {
        return dataListMetadataText(getProcesstypeOfDataSetOptions(row.typeOfDataSet));
      },
    },
    {
      title: <FormattedMessage id='pages.process.referenceYear' defaultMessage='Reference year' />,
      dataIndex: 'referenceYear',
      sorter: false,
      search: false,
    },
    {
      title: <FormattedMessage id='pages.process.location' defaultMessage='Location' />,
      dataIndex: 'location',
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
              searchTableName='processes'
              columns={getAllVersionsColumns(processColumns, 6)}
              searchColume={processAllVersionsSearchColumn}
              id={row.id}
              addVersionComponent={() => <></>}
              operationRender={(versionRow) =>
                renderVersionSelectActions(versionRow as ProcessTable)
              }
              operationColumnWidth={88}
              onSelectVersion={(versionRow) => onSelectVersion(versionRow as ProcessTable)}
            />
          </Space>
        );
      },
    },
    {
      title: <FormattedMessage id='pages.table.title.modifiedAt' defaultMessage='Updated at' />,
      dataIndex: 'modifiedAt',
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

  const databaseList: Record<DataTabKey, React.ReactNode> = {
    tg: (
      <>
        <ResponsiveDataListViewport columns={processColumns}>
          {({ scroll }) => (
            <ProTable<ProcessTable, ContentLanguageAwareTableParams>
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
                      datasetKind='process'
                      lang={lang}
                      value={classification}
                      onChange={onClassificationChange}
                    />
                  </Space>
                ),
              })}
              actionRef={tgActionRefSelect}
              params={{ ...contentLanguageParams, classification }}
              search={false}
              pagination={dataListPagination}
              request={async (
                params: ContentLanguageAwareTableParams & {
                  pageSize?: number;
                  current?: number;
                },
                sort,
              ) => {
                const {
                  contentLanguage = contentLanguageParams.contentLanguage,
                  ...requestParams
                } = params;
                return guardLocaleMaterializedTableRequest(
                  contentLanguage,
                  () => currentContentLanguageRef.current,
                  tgRequestEpochRef,
                  async () => {
                    const search = tgSearch.submittedRef.current;
                    let result;
                    if (search.keyword.length > 0) {
                      if (search.mode === 'smart') {
                        return process_hybrid_search(
                          requestParams,
                          contentLanguage,
                          'tg',
                          search.keyword,
                          {},
                        );
                      }
                      result = await getProcessTablePgroongaSearch(
                        requestParams,
                        contentLanguage,
                        'tg',
                        search.keyword,
                        {},
                      );
                    } else {
                      result = await getProcessTableAll(
                        requestParams,
                        sort,
                        contentLanguage,
                        'tg',
                        [],
                      );
                    }
                    return result || { data: [], success: false };
                  },
                );
              }}
              columns={orderDataListColumns(processColumns, {
                dataType: (
                  <FormattedMessage id='menu.tgdata.processes' defaultMessage='Processes' />
                ),
              })}
              tableAlertOptionRender={tableAlertOptionRender}
              rowSelection={{
                alwaysShowAlert: true,
                preserveSelectedRowKeys: true,
                selectedRowKeys: selectedRowKeys,
                onChange: onSelectChange,
              }}
            />
          )}
        </ResponsiveDataListViewport>
      </>
    ),
    co: (
      <>
        <ResponsiveDataListViewport columns={processColumns}>
          {({ scroll }) => (
            <ProTable<ProcessTable, ContentLanguageAwareTableParams>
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
                      datasetKind='process'
                      lang={lang}
                      value={classification}
                      onChange={onClassificationChange}
                    />
                  </Space>
                ),
              })}
              actionRef={coActionRefSelect}
              params={{ ...contentLanguageParams, classification }}
              search={false}
              pagination={dataListPagination}
              request={async (
                params: ContentLanguageAwareTableParams & {
                  pageSize?: number;
                  current?: number;
                },
                sort,
              ) => {
                const {
                  contentLanguage = contentLanguageParams.contentLanguage,
                  ...requestParams
                } = params;
                return guardLocaleMaterializedTableRequest(
                  contentLanguage,
                  () => currentContentLanguageRef.current,
                  coRequestEpochRef,
                  async () => {
                    const search = coSearch.submittedRef.current;
                    let result;
                    if (search.keyword.length > 0) {
                      if (search.mode === 'smart') {
                        return process_hybrid_search(
                          requestParams,
                          contentLanguage,
                          'co',
                          search.keyword,
                          {},
                        );
                      }
                      result = await getProcessTablePgroongaSearch(
                        requestParams,
                        contentLanguage,
                        'co',
                        search.keyword,
                        {},
                      );
                    } else {
                      result = await getProcessTableAll(
                        requestParams,
                        sort,
                        contentLanguage,
                        'co',
                        [],
                      );
                    }
                    return result || { data: [], success: false };
                  },
                );
              }}
              columns={orderDataListColumns(processColumns, {
                dataType: (
                  <FormattedMessage id='menu.tgdata.processes' defaultMessage='Processes' />
                ),
              })}
              tableAlertOptionRender={tableAlertOptionRender}
              rowSelection={{
                alwaysShowAlert: true,
                preserveSelectedRowKeys: true,
                selectedRowKeys: selectedRowKeys,
                onChange: onSelectChange,
              }}
            />
          )}
        </ResponsiveDataListViewport>
      </>
    ),
    my: (
      <>
        <ResponsiveDataListViewport columns={processColumns}>
          {({ scroll }) => (
            <ProTable<ProcessTable, ContentLanguageAwareTableParams>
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
                    <Checkbox
                      checked={mySearch.draftMode === 'smart'}
                      onChange={(e) => {
                        mySearch.setDraftMode(e.target.checked ? 'smart' : 'normal');
                      }}
                    >
                      <FormattedMessage
                        id='pages.search.openAI'
                        defaultMessage='AI Recommendation'
                      />
                    </Checkbox>
                    <DatasetClassificationFilter
                      datasetKind='process'
                      lang={lang}
                      value={classification}
                      onChange={onClassificationChange}
                    />
                  </Space>
                ),
              })}
              actionRef={myActionRefSelect}
              params={{ ...contentLanguageParams, classification }}
              search={false}
              pagination={dataListPagination}
              toolBarRender={() => {
                return [
                  <ProcessCreate
                    disableWorkspace={true}
                    key={0}
                    lang={lang}
                    actionRef={myActionRefSelect}
                  />,
                ];
              }}
              request={async (
                params: ContentLanguageAwareTableParams & {
                  pageSize?: number;
                  current?: number;
                },
                sort,
              ) => {
                const {
                  contentLanguage = contentLanguageParams.contentLanguage,
                  ...requestParams
                } = params;
                return guardLocaleMaterializedTableRequest(
                  contentLanguage,
                  () => currentContentLanguageRef.current,
                  myRequestEpochRef,
                  async () => {
                    const search = mySearch.submittedRef.current;
                    let result;
                    if (search.keyword.length > 0) {
                      if (search.mode === 'smart') {
                        return process_hybrid_search(
                          requestParams,
                          contentLanguage,
                          'my',
                          search.keyword,
                          {},
                        );
                      }
                      result = await getProcessTablePgroongaSearch(
                        requestParams,
                        contentLanguage,
                        'my',
                        search.keyword,
                        {},
                      );
                    } else {
                      result = await getProcessTableAll(
                        requestParams,
                        sort,
                        contentLanguage,
                        'my',
                        [],
                      );
                    }
                    return result || { data: [], success: false };
                  },
                );
              }}
              columns={orderDataListColumns(processColumns, {
                dataType: (
                  <FormattedMessage id='menu.tgdata.processes' defaultMessage='Processes' />
                ),
              })}
              tableAlertOptionRender={tableAlertOptionRender}
              rowSelection={{
                alwaysShowAlert: true,
                preserveSelectedRowKeys: true,
                selectedRowKeys: selectedRowKeys,
                onChange: onSelectChange,
              }}
            />
          )}
        </ResponsiveDataListViewport>
      </>
    ),
    te: (
      <>
        <ResponsiveDataListViewport columns={processColumns}>
          {({ scroll }) => (
            <ProTable<ProcessTable, ContentLanguageAwareTableParams>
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
                    <Checkbox
                      checked={teSearch.draftMode === 'smart'}
                      onChange={(e) => {
                        teSearch.setDraftMode(e.target.checked ? 'smart' : 'normal');
                      }}
                    >
                      <FormattedMessage
                        id='pages.search.openAI'
                        defaultMessage='AI Recommendation'
                      />
                    </Checkbox>
                    <DatasetClassificationFilter
                      datasetKind='process'
                      lang={lang}
                      value={classification}
                      onChange={onClassificationChange}
                    />
                  </Space>
                ),
              })}
              actionRef={teActionRefSelect}
              params={{ ...contentLanguageParams, classification }}
              search={false}
              pagination={dataListPagination}
              request={async (
                params: ContentLanguageAwareTableParams & {
                  pageSize?: number;
                  current?: number;
                },
                sort,
              ) => {
                const {
                  contentLanguage = contentLanguageParams.contentLanguage,
                  ...requestParams
                } = params;
                return guardLocaleMaterializedTableRequest(
                  contentLanguage,
                  () => currentContentLanguageRef.current,
                  teRequestEpochRef,
                  async () => {
                    const search = teSearch.submittedRef.current;
                    let result;
                    if (search.keyword.length > 0) {
                      if (search.mode === 'smart') {
                        return process_hybrid_search(
                          requestParams,
                          contentLanguage,
                          'te',
                          search.keyword,
                          {},
                        );
                      }
                      result = await getProcessTablePgroongaSearch(
                        requestParams,
                        contentLanguage,
                        'te',
                        search.keyword,
                        {},
                      );
                    } else {
                      result = await getProcessTableAll(
                        requestParams,
                        sort,
                        contentLanguage,
                        'te',
                        [],
                      );
                    }
                    return result || { data: [], success: false };
                  },
                );
              }}
              columns={orderDataListColumns(processColumns, {
                dataType: (
                  <FormattedMessage id='menu.tgdata.processes' defaultMessage='Processes' />
                ),
              })}
              tableAlertOptionRender={tableAlertOptionRender}
              rowSelection={{
                alwaysShowAlert: true,
                preserveSelectedRowKeys: true,
                selectedRowKeys: selectedRowKeys,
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

  return (
    <>
      {buttonType === 'icon' ? (
        <Tooltip
          title={<FormattedMessage id='pages.button.model.add' defaultMessage='Add node' />}
          placement='left'
        >
          <Button
            type='primary'
            icon={<PlusOutlined />}
            size='small'
            style={{ boxShadow: 'none' }}
            onClick={onSelect}
          />
        </Tooltip>
      ) : (
        <Button onClick={onSelect}>
          <FormattedMessage id='pages.button.model.add' defaultMessage='Add node' />
        </Button>
      )}

      <Drawer
        getContainer={() => document.body}
        title={
          <FormattedMessage
            id='pages.process.drawer.title.addProcess'
            defaultMessage='Add process'
          />
        }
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
        footer={
          <Space size={'middle'} className={styles.footer_right}>
            <Button onClick={() => setDrawerVisible(false)}>
              <FormattedMessage id='pages.button.cancel' defaultMessage='Cancel' />
            </Button>
            <Button
              onClick={() => {
                const keys = selectedRowKeys as string[];
                const selectedRowSplit = keys.map((key) => {
                  const [id, version] = key.split(':');
                  return { id, version };
                });
                onData(selectedRowSplit);
                setDrawerVisible(false);
              }}
              type='primary'
            >
              <FormattedMessage id='pages.button.submit' defaultMessage='Submit' />
            </Button>
          </Space>
        }
      >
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
      </Drawer>
    </>
  );
};

export default ModelToolbarAdd;
