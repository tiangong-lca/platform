import type { ColumnDef } from '@tanstack/react-table';
import { useCallback, useMemo } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';

import type { TidasReferenceValue } from '@/components/shared/ReferencePickerField';
import { formatMetadataValue, TruncatedCell } from '@/components/shared/TruncatedCell';
import { Badge } from '@/components/ui/badge';
import {
  DatasetPickerDialog,
  type DatasetPickerQueryParams,
} from '@/features/datasets/shared/DatasetPickerDialog';
import { dispatchDatasetSearch, formatDateCell } from '@/features/datasets/shared/datasetFormUtils';
import {
  buildReferenceValue,
  FLOW_TYPE_OPTIONS,
  formatLocalizedOption,
} from '@/features/datasets/shared/datasetOptions';
import {
  flow_hybrid_search,
  getFlowDetail,
  getFlowTableAll,
  getFlowTablePgroongaSearch,
  getFlowTableUuidMentionSearch,
} from '@/services/flows/api';
import type { FlowTable } from '@/services/flows/data';
import { genFlowNameJson } from '@/services/flows/util';

export interface FlowPickerDialogProps {
  open: boolean;
  onClose: () => void;
  onSelect: (ref: TidasReferenceValue) => void;
}

export function FlowPickerDialog({ open, onClose, onSelect }: FlowPickerDialogProps) {
  const intl = useIntl();
  const columns = useMemo<ColumnDef<FlowTable, unknown>[]>(
    () => [
      {
        accessorKey: 'name',
        cell: ({ row }) => (
          <TruncatedCell
            text={row.original.name}
            description={row.original.synonyms}
            className='font-medium'
          />
        ),
      },
      {
        accessorKey: 'locationOfSupply',
        cell: ({ row }) => (
          <TruncatedCell
            text={formatMetadataValue(row.original.locationOfSupply)}
            fallback='—'
            as='span'
            className='text-foreground/85 text-sm'
          />
        ),
      },
      {
        accessorKey: 'flowType',
        cell: ({ row }) => (
          <TruncatedCell
            text={formatLocalizedOption(FLOW_TYPE_OPTIONS, row.original.flowType, intl)}
            fallback='—'
            as='span'
            className='text-foreground/85 text-sm'
          />
        ),
      },
      {
        accessorKey: 'version',
        header: () => <FormattedMessage id='pages.table.title.version' defaultMessage='Version' />,
        cell: ({ row }) => (
          <Badge variant='outline' className='font-mono text-[0.8125rem]'>
            {row.original.version}
          </Badge>
        ),
      },
      {
        accessorKey: 'CASNumber',
        meta: { widthRem: 8.5 },
        header: () => <FormattedMessage id='pages.flow.CASNumber' defaultMessage='CAS Number' />,
        cell: ({ row }) => (
          <TruncatedCell
            text={formatMetadataValue(row.original.CASNumber)}
            fallback='—'
            as='span'
            className='text-foreground/85 font-mono text-[0.8125rem]'
          />
        ),
      },
      {
        accessorKey: 'modifiedAt',
        header: () => (
          <FormattedMessage id='pages.table.title.modifiedAt' defaultMessage='Updated at' />
        ),
        cell: ({ row }) => (
          <TruncatedCell
            text={formatDateCell(row.original.modifiedAt)}
            fallback='—'
            as='span'
            className='text-muted-foreground text-[0.8125rem] tabular-nums'
          />
        ),
      },
    ],
    [intl],
  );

  const fetchRows = useCallback((q: DatasetPickerQueryParams) => {
    const params = { current: q.page, pageSize: q.pageSize };
    return dispatchDatasetSearch(q.searchMode, q.keyword, {
      all: () => getFlowTableAll(params, q.sort, q.lang, q.dataSource, []),
      pgroonga: (kw) => getFlowTablePgroongaSearch(params, q.lang, q.dataSource, kw, {}),
      hybrid: (kw) => flow_hybrid_search(params, q.lang, q.dataSource, kw, {}),
      uuidMention: (uuid) => getFlowTableUuidMentionSearch(params, q.lang, q.dataSource, uuid),
    });
  }, []);

  const handleConfirm = async (row: FlowTable) => {
    const detail = await getFlowDetail(row.id, row.version);
    const rawName = detail?.data?.json?.flowDataSet?.flowInformation?.dataSetInformation?.name;
    const shortDesc = rawName ? genFlowNameJson(rawName) : undefined;
    onSelect(buildReferenceValue('flows', row.id, detail?.data?.version ?? row.version, shortDesc));
  };

  return (
    <DatasetPickerDialog
      open={open}
      onClose={onClose}
      title={<FormattedMessage id='pages.flow.drawer.title.select' defaultMessage='Select Flow' />}
      defaultDataType={<FormattedMessage id='menu.tgdata.flows' defaultMessage='Flows' />}
      columns={columns}
      fetchRows={fetchRows}
      onConfirm={(row) => void handleConfirm(row)}
    />
  );
}
