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
  getSourceDetail,
  getSourceTableAll,
  getSourceTablePgroongaSearch,
  getSourceTableUuidMentionSearch,
  source_hybrid_search,
} from '@/services/sources/api';
import type { SourceTable } from '@/services/sources/data';
import { genSourceFromData } from '@/services/sources/util';

export interface SourcePickerDialogProps {
  open: boolean;
  onClose: () => void;
  onSelect: (ref: TidasReferenceValue) => void;
}

export function SourcePickerDialog({ open, onClose, onSelect }: SourcePickerDialogProps) {
  const columns = useMemo<ColumnDef<SourceTable, unknown>[]>(
    () => [
      {
        accessorKey: 'shortName',
        header: () => <FormattedMessage id='pages.table.title.name' defaultMessage='Name' />,
      },
      {
        accessorKey: 'publicationType',
        header: () => (
          <FormattedMessage id='pages.source.publicationType' defaultMessage='Publication type' />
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
      all: () => getSourceTableAll(params, q.sort, q.lang, q.dataSource, []),
      pgroonga: (kw) => getSourceTablePgroongaSearch(params, q.lang, q.dataSource, kw, {}),
      hybrid: (kw) => source_hybrid_search(params, q.lang, q.dataSource, kw, {}),
      uuidMention: (uuid) => getSourceTableUuidMentionSearch(params, q.lang, q.dataSource, uuid),
    });
  }, []);

  const handleConfirm = async (row: SourceTable) => {
    const detail = await getSourceDetail(row.id, row.version);
    const parsed = genSourceFromData(detail?.data?.json?.sourceDataSet ?? {});
    const shortName = parsed.sourceInformation?.dataSetInformation?.['common:shortName'];
    onSelect(
      buildReferenceValue('sources', row.id, detail?.data?.version ?? row.version, shortName),
    );
  };

  return (
    <DatasetPickerDialog
      open={open}
      onClose={onClose}
      title={
        <FormattedMessage id='pages.source.drawer.title.select' defaultMessage='Select Source' />
      }
      columns={columns}
      fetchRows={fetchRows}
      onConfirm={(row) => void handleConfirm(row)}
    />
  );
}
