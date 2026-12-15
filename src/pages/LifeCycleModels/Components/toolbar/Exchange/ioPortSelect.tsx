import {
  ResponsiveDataListViewport,
  dataListMetadataText,
  dataListTooltipContent,
  dataListPagination,
  orderDataListColumns,
  responsiveDataListTableProps,
} from '@/components/ResponsiveDataList';
import QuantitativeReferenceIcon from '@/components/QuantitativeReferenceIcon';
import ProcessExchangeView from '@/pages/Processes/Components/Exchange/view';
// import ReferenceUnit from '@/pages/Unitgroups/Components/Unit/reference';
import AlignedNumber from '@/components/AlignedNumber';
import { renderTableSelectionClearAction } from '@/components/TableSelectionAlert';
import { flowTypeOptions, myFlowTypeOptions } from '@/pages/Flows/Components/optiondata';
import {
  ContentLanguageAwareTableParams,
  getContentLanguageAwareTableParams,
} from '@/services/general/data';
import { getLangText, getUnitData } from '@/services/general/util';
import type {
  LifeCycleModelGraphNode,
  LifeCycleModelSelectedPortPayload,
} from '@/services/lifeCycleModels/data';
import { getProcessDetail, getProcessExchange } from '@/services/processes/api';
import type { ProcessDetailResponse, ProcessExchangeTable } from '@/services/processes/data';
import { genProcessExchangeTableData, genProcessFromData } from '@/services/processes/util';
import styles from '@/style/custom.less';
import { CloseOutlined } from '@ant-design/icons';
import { ActionType, ProColumns, ProTable } from '@ant-design/pro-components';
import { Button, Drawer, Space, Tooltip } from 'antd';
import type { FC, Key } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FormattedMessage } from 'umi';
import {
  resolveExchangePorts,
  selectedExchangePortIds,
  withExchangePortKeys,
  type ExchangePort,
} from '../utils/exchangePorts';

export const getFolwypeOfDataSetOptions = (value: string) => {
  const option = [...myFlowTypeOptions, ...flowTypeOptions].find((opt) => opt.value === value);
  return option ? option.label : '-';
};
type Props = {
  node: LifeCycleModelGraphNode;
  lang: string;
  direction: string;
  drawerVisible: boolean;
  onData: (data: LifeCycleModelSelectedPortPayload) => void;
  onDrawerVisible: (option: boolean) => void;
};

const IoPortSelect: FC<Props> = ({
  node,
  lang,
  direction,
  drawerVisible,
  onData,
  onDrawerVisible,
}) => {
  const [selectedRowKeys, setSelectedRowKeys] = useState<Key[]>([]);
  const [exchangePorts, setExchangePorts] = useState<ExchangePort[]>();
  const exchangeDataSource = useMemo(
    () => exchangePorts?.map(({ exchange }) => exchange) ?? [],
    [exchangePorts],
  );

  const [dataLoading, setDataLoading] = useState(false);
  const actionRefSelect = useRef<ActionType>(undefined);
  const detailRequestEpochRef = useRef(0);
  const detailRequestSnapshotRef = useRef<{
    processId: string;
    processVersion: string;
    direction: string;
  } | null>(null);
  const exchangeRequestEpochRef = useRef(0);
  const exchangeTableParams = useMemo(() => getContentLanguageAwareTableParams(lang), [lang]);
  const currentContentLanguageRef = useRef(exchangeTableParams.contentLanguage);
  currentContentLanguageRef.current = exchangeTableParams.contentLanguage;
  const processId = node?.data?.id ?? '';
  const processVersion = node?.data?.version ?? '';
  const processPortItems = node?.ports?.items;
  const currentDetailRequestSnapshot = detailRequestSnapshotRef.current;
  if (
    currentDetailRequestSnapshot === null ||
    currentDetailRequestSnapshot.processId !== processId ||
    currentDetailRequestSnapshot.processVersion !== processVersion ||
    currentDetailRequestSnapshot.direction !== direction
  ) {
    detailRequestSnapshotRef.current = { processId, processVersion, direction };
  }
  const tableAlertOptionRender = renderTableSelectionClearAction(
    <FormattedMessage id='pages.searchTable.clearSelection' defaultMessage='Clear selection' />,
  );

  const processExchangeColumns: ProColumns<ProcessExchangeTable>[] = [
    {
      title: <FormattedMessage id='pages.table.title.index' defaultMessage='Index' />,
      dataIndex: 'index',
      valueType: 'index',
      search: false,
    },
    {
      title: <FormattedMessage id='processExchange.referenceToFlowDataSet' defaultMessage='Flow' />,
      dataIndex: 'referenceToFlowDataSet',
      sorter: false,
      search: false,
      render: (_, row) => [
        <Tooltip
          key={0}
          placement='topLeft'
          title={dataListTooltipContent(row.referenceToFlowDataSet, row.generalComment)}
        >
          {row.referenceToFlowDataSet}
        </Tooltip>,
      ],
    },
    {
      title: <FormattedMessage id='processExchange.typeOfDataSet' defaultMessage='Flow type' />,
      dataIndex: 'typeOfDataSet',
      sorter: false,
      search: false,
      render: (_, row) => {
        return dataListMetadataText(getFolwypeOfDataSetOptions(row.typeOfDataSet ?? ''));
      },
    },
    {
      title: <FormattedMessage id='pages.table.title.version' defaultMessage='Version' />,
      dataIndex: 'referenceToFlowDataSetVersion',
      sorter: false,
      search: false,
    },
    {
      title: <FormattedMessage id='processExchange.meanAmount' defaultMessage='Mean amount' />,
      dataIndex: 'meanAmount',
      sorter: false,
      search: false,
      render: (_, row) => {
        return [<AlignedNumber key={0} value={row.meanAmount} />];
      },
    },
    {
      title: (
        <FormattedMessage id='processExchange.resultingAmount' defaultMessage='Resulting amount' />
      ),
      dataIndex: 'resultingAmount',
      sorter: false,
      search: false,
      render: (_, row) => {
        return [<AlignedNumber key={0} value={row.resultingAmount} />];
      },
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
          //   id={row.referenceToFlowDataSetId}
          //   version={row.referenceToFlowDataSetVersion}
          //   idType={'flow'}
          //   lang={lang}
          // />,
          <span key={1}>
            {getLangText(row.refUnitRes?.name, lang)} (
            <Tooltip
              placement='topLeft'
              title={getLangText(row.refUnitRes?.refUnitGeneralComment, lang)}
            >
              {row.refUnitRes?.refUnitName}
            </Tooltip>
            )
          </span>,
        ];
      },
    },

    {
      title: (
        <FormattedMessage
          id='processExchange.dataDerivationTypeStatus'
          defaultMessage='Data derivation type / status'
        />
      ),
      dataIndex: 'dataDerivationTypeStatus',
      sorter: false,
      search: false,
    },
    {
      title: (
        <FormattedMessage
          id='processExchange.quantitativeReference'
          defaultMessage='Quantitative reference'
        />
      ),
      dataIndex: 'quantitativeReference',
      sorter: false,
      search: false,
      render: (_, row) => {
        return (
          <QuantitativeReferenceIcon
            tooltipTitle={row.functionalUnitOrOther}
            value={row.quantitativeReference}
          />
        );
      },
    },
    {
      title: <FormattedMessage id='pages.table.title.option' defaultMessage='Actions' />,
      dataIndex: 'option',
      search: false,
      render: (_, row) => {
        return [
          <Space size={'small'} key={0}>
            <ProcessExchangeView
              id={row.dataSetInternalID}
              data={exchangeDataSource}
              lang={lang}
              // dataSource={'tg'}
              buttonType={'icon'}
            />
          </Space>,
        ];
      },
    },
  ];

  const onSelectChange = (newSelectedRowKeys: React.Key[]) => {
    setSelectedRowKeys(newSelectedRowKeys);
  };

  const onDrawerClose = () => {
    onDrawerVisible(false);
  };

  useEffect(() => {
    if (!drawerVisible) return;

    const requestEpoch = detailRequestEpochRef.current + 1;
    const requestSnapshot = detailRequestSnapshotRef.current!;
    detailRequestEpochRef.current = requestEpoch;
    exchangeRequestEpochRef.current += 1;
    setDataLoading(true);
    setExchangePorts(undefined);
    setSelectedRowKeys([]);

    void getProcessDetail(requestSnapshot.processId, requestSnapshot.processVersion).then(
      (result: ProcessDetailResponse) => {
        if (
          detailRequestEpochRef.current !== requestEpoch ||
          detailRequestSnapshotRef.current !== requestSnapshot
        ) {
          return;
        }

        if (!result.data?.json?.processDataSet) {
          setDataLoading(false);
          return;
        }

        const ports = resolveExchangePorts(
          genProcessFromData(result.data.json.processDataSet)?.exchanges?.exchange ?? [],
          processPortItems,
        );
        setExchangePorts(ports);
        setSelectedRowKeys(selectedExchangePortIds(ports, requestSnapshot.direction));
      },
    );

    return () => {
      detailRequestEpochRef.current += 1;
      exchangeRequestEpochRef.current += 1;
    };
  }, [direction, drawerVisible, processId, processPortItems, processVersion]);

  // Wait until ProTable has the new request closure before triggering reload.
  useEffect(() => {
    if (exchangePorts) actionRefSelect.current?.reload();
  }, [exchangePorts]);

  useEffect(() => {
    if (drawerVisible) {
      setDataLoading(true);
    }
  }, [drawerVisible, exchangeTableParams.contentLanguage]);

  const displayColumns = orderDataListColumns<ProcessExchangeTable>(
    processExchangeColumns.map((column) => {
      if (column.dataIndex === 'referenceToFlowDataSet') return { ...column, dataIndex: 'name' };
      if (column.dataIndex === 'referenceToFlowDataSetVersion')
        return {
          ...column,
          dataIndex: 'version',
          render: (_, row) => row.referenceToFlowDataSetVersion,
        };
      return column;
    }),
    { dataType: <FormattedMessage id='menu.tgdata.flows' defaultMessage='Flows' /> },
  );
  return (
    <>
      <Drawer
        destroyOnHidden
        getContainer={() => document.body}
        title={
          <FormattedMessage
            id='pages.flow.model.drawer.title.edge.port.select'
            defaultMessage='Select flow port'
          />
        }
        size='90%'
        closable={false}
        extra={<Button icon={<CloseOutlined />} style={{ border: 0 }} onClick={onDrawerClose} />}
        mask={{ closable: false }}
        open={drawerVisible}
        onClose={onDrawerClose}
        footer={
          <Space size={'middle'} className={styles.footer_right}>
            <Button onClick={onDrawerClose}>
              <FormattedMessage id='pages.button.cancel' defaultMessage='Cancel' />
            </Button>
            <Button
              disabled={!exchangePorts}
              onClick={() => {
                const selected = new Set(selectedRowKeys);
                const selectedRowData = exchangePorts!
                  .filter(
                    ({ id, exchange }) =>
                      exchange?.exchangeDirection?.toUpperCase() === direction.toUpperCase() &&
                      selected.has(id),
                  )
                  .map(({ exchange, id }) => ({ ...exchange, portId: id }));

                onData({ selectedRowData });
                onDrawerClose();
              }}
              type='primary'
            >
              <FormattedMessage id='pages.button.submit' defaultMessage='Submit' />
            </Button>
          </Space>
        }
      >
        <ResponsiveDataListViewport columns={displayColumns}>
          {({ scroll }) => (
            <ProTable<ProcessExchangeTable, ContentLanguageAwareTableParams>
              {...responsiveDataListTableProps}
              scroll={scroll}
              rowKey='key'
              actionRef={actionRefSelect}
              params={exchangeTableParams}
              loading={dataLoading}
              search={false}
              pagination={dataListPagination}
              request={async (params) => {
                const requestEpoch = exchangeRequestEpochRef.current + 1;
                exchangeRequestEpochRef.current = requestEpoch;
                const detailSnapshot = detailRequestSnapshotRef.current;
                const contentLanguage =
                  params.contentLanguage ?? exchangeTableParams.contentLanguage;

                try {
                  const res = await getProcessExchange(
                    withExchangePortKeys(
                      genProcessExchangeTableData(exchangeDataSource, contentLanguage),
                      exchangePorts,
                    ),
                    direction,
                    params,
                  );
                  const unitRes = await getUnitData('flow', res?.data);

                  if (
                    exchangeRequestEpochRef.current !== requestEpoch ||
                    detailRequestSnapshotRef.current !== detailSnapshot ||
                    currentContentLanguageRef.current !== contentLanguage
                  ) {
                    return {
                      ...res,
                      data: [],
                      success: false,
                    };
                  }

                  return {
                    ...res,
                    data: (unitRes ?? []) as ProcessExchangeTable[],
                    success: true,
                  };
                } finally {
                  if (
                    exchangeRequestEpochRef.current === requestEpoch &&
                    detailRequestSnapshotRef.current === detailSnapshot &&
                    currentContentLanguageRef.current === contentLanguage
                  ) {
                    setDataLoading(false);
                  }
                }
              }}
              columns={displayColumns}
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
      </Drawer>
    </>
  );
};

export default IoPortSelect;
