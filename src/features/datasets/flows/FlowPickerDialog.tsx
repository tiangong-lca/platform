import type { ColumnDef } from '@tanstack/react-table';
import { useCallback, useMemo } from 'react';
import { FormattedMessage } from 'react-intl';

import type { TidasReferenceValue } from '@/components/shared/ReferencePickerField';
import { Badge } from '@/components/ui/badge';
import {
  DatasetPickerDialog,
  type DatasetPickerQueryParams,
} from '@/features/datasets/shared/DatasetPickerDialog';
import { dispatchDatasetSearch } from '@/features/datasets/shared/datasetFormUtils';
import { buildReferenceValue } from '@/features/datasets/shared/datasetOptions';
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
  const columns = useMemo<ColumnDef<FlowTable, unknown>[]>(
    () => [
      {
        accessorKey: 'name',
        header: () => <FormattedMessage id='pages.table.title.name' defaultMessage='Name' />,
      },
      {
        accessorKey: 'flowType',
        header: () => <FormattedMessage id='pages.flow.flowType' defaultMessage='Flow type' />,
      },
      {
        accessorKey: 'locationOfSupply',
        header: () => (
          <FormattedMessage id='pages.flow.locationOfSupply' defaultMessage='Location of supply' />
        ),
      },
      {
        accessorKey: 'version',
        header: () => <FormattedMessage id='pages.table.title.version' defaultMessage='Version' />,
        cell: ({ row }) => (
          <Badge variant='outline' className='font-mono text-xs'>
            {row.original.version}
          </Badge>
        ),
      },
    ],
    [],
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
      columns={columns}
      fetchRows={fetchRows}
      onConfirm={(row) => void handleConfirm(row)}
    />
  );
}
