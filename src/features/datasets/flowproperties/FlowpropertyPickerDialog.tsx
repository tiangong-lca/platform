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
  flowproperty_hybrid_search,
  getFlowpropertyDetail,
  getFlowpropertyTableAll,
  getFlowpropertyTablePgroongaSearch,
  getFlowpropertyTableUuidMentionSearch,
} from '@/services/flowproperties/api';
import type { FlowpropertyTable } from '@/services/flowproperties/data';
import { genFlowpropertyFromData } from '@/services/flowproperties/util';

export interface FlowpropertyPickerDialogProps {
  open: boolean;
  onClose: () => void;
  onSelect: (ref: TidasReferenceValue) => void;
}

export function FlowpropertyPickerDialog({
  open,
  onClose,
  onSelect,
}: FlowpropertyPickerDialogProps) {
  const columns = useMemo<ColumnDef<FlowpropertyTable, unknown>[]>(
    () => [
      {
        accessorKey: 'name',
        header: () => <FormattedMessage id='pages.table.title.name' defaultMessage='Name' />,
      },
      {
        accessorKey: 'refUnitGroup',
        header: () => (
          <FormattedMessage
            id='pages.flowproperty.referenceToReferenceUnitGroup'
            defaultMessage='Reference unit'
          />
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
      all: () => getFlowpropertyTableAll(params, q.sort, q.lang, q.dataSource, []),
      pgroonga: (kw) => getFlowpropertyTablePgroongaSearch(params, q.lang, q.dataSource, kw, {}),
      hybrid: (kw) => flowproperty_hybrid_search(params, q.lang, q.dataSource, kw, {}),
      uuidMention: (uuid) =>
        getFlowpropertyTableUuidMentionSearch(params, q.lang, q.dataSource, uuid),
    });
  }, []);

  const handleConfirm = async (row: FlowpropertyTable) => {
    const detail = await getFlowpropertyDetail(row.id, row.version);
    const parsed = genFlowpropertyFromData(detail?.data?.json?.flowPropertyDataSet ?? {});
    const name = parsed.flowPropertiesInformation?.dataSetInformation?.['common:name'];
    onSelect(
      buildReferenceValue('flowproperties', row.id, detail?.data?.version ?? row.version, name),
    );
  };

  return (
    <DatasetPickerDialog
      open={open}
      onClose={onClose}
      title={
        <FormattedMessage
          id='pages.flowproperty.drawer.title.select'
          defaultMessage='Select Flow property'
        />
      }
      columns={columns}
      fetchRows={fetchRows}
      onConfirm={(row) => void handleConfirm(row)}
    />
  );
}
