import type { ColumnDef } from '@tanstack/react-table';
import { useCallback, useMemo } from 'react';
import { FormattedMessage } from 'react-intl';

import type { TidasReferenceValue } from '@/components/shared/ReferencePickerField';
import { formatMetadataValue, TruncatedCell } from '@/components/shared/TruncatedCell';
import {
  DatasetPickerDialog,
  type DatasetPickerQueryParams,
} from '@/features/datasets/shared/DatasetPickerDialog';
import { dispatchDatasetSearch, formatDateCell } from '@/features/datasets/shared/datasetFormUtils';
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
        cell: ({ row }) => (
          <TruncatedCell
            text={row.original.name}
            description={row.original.generalComment}
            className='font-medium'
          />
        ),
      },
      {
        accessorKey: 'refUnitGroup',
        meta: { widthRem: 11, maxWidthRem: 24, growWeight: 2.2 },
        header: () => (
          <FormattedMessage
            id='pages.flowproperty.referenceToReferenceUnitGroup'
            defaultMessage='Reference unit'
          />
        ),
        cell: ({ row }) => (
          <TruncatedCell
            text={formatMetadataValue(row.original.refUnitGroup)}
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
          <TruncatedCell
            as='span'
            text={row.original.version}
            className='text-foreground/85 text-sm tabular-nums'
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
            className='text-foreground/70 text-sm tabular-nums'
          />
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
      defaultDataType={
        <FormattedMessage id='menu.tgdata.flowproperties' defaultMessage='Flow Properties' />
      }
      columns={columns}
      fetchRows={fetchRows}
      onConfirm={(row) => void handleConfirm(row)}
    />
  );
}
