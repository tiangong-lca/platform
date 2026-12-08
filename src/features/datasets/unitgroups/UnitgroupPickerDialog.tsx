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
  getUnitGroupDetail,
  getUnitGroupTableAll,
  getUnitGroupTablePgroongaSearch,
  getUnitGroupTableUuidMentionSearch,
  unitgroup_hybrid_search,
} from '@/services/unitgroups/api';
import type { UnitGroupTable } from '@/services/unitgroups/data';
import { genUnitGroupFromData } from '@/services/unitgroups/util';

export interface UnitgroupPickerDialogProps {
  open: boolean;
  onClose: () => void;
  onSelect: (ref: TidasReferenceValue) => void;
}

export function UnitgroupPickerDialog({ open, onClose, onSelect }: UnitgroupPickerDialogProps) {
  const columns = useMemo<ColumnDef<UnitGroupTable, unknown>[]>(
    () => [
      {
        accessorKey: 'name',
        header: () => <FormattedMessage id='pages.table.title.name' defaultMessage='Name' />,
      },
      {
        accessorKey: 'refUnitName',
        header: () => (
          <FormattedMessage
            id='pages.unitgroup.unit.quantitativeReference'
            defaultMessage='Quantitative reference'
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
      all: () => getUnitGroupTableAll(params, q.sort, q.lang, q.dataSource, []),
      pgroonga: (kw) => getUnitGroupTablePgroongaSearch(params, q.lang, q.dataSource, kw, {}),
      hybrid: (kw) => unitgroup_hybrid_search(params, q.lang, q.dataSource, kw, {}),
      uuidMention: (uuid) => getUnitGroupTableUuidMentionSearch(params, q.lang, q.dataSource, uuid),
    });
  }, []);

  const handleConfirm = async (row: UnitGroupTable) => {
    const detail = await getUnitGroupDetail(row.id, row.version);
    const parsed = genUnitGroupFromData(detail?.data?.json?.unitGroupDataSet ?? {});
    const name = parsed.unitGroupInformation?.dataSetInformation?.['common:name'];
    onSelect(buildReferenceValue('unitgroups', row.id, detail?.data?.version ?? row.version, name));
  };

  return (
    <DatasetPickerDialog
      open={open}
      onClose={onClose}
      title={
        <FormattedMessage
          id='pages.unitgroup.drawer.title.select'
          defaultMessage='Select Unit groups'
        />
      }
      columns={columns}
      fetchRows={fetchRows}
      onConfirm={(row) => void handleConfirm(row)}
    />
  );
}
