import type { ColumnDef } from '@tanstack/react-table';
import { useCallback, useMemo } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';

import type { TidasReferenceValue } from '@/components/shared/ReferencePickerField';
import { TruncatedCell } from '@/components/shared/TruncatedCell';
import {
  DatasetPickerDialog,
  type DatasetPickerQueryParams,
} from '@/features/datasets/shared/DatasetPickerDialog';
import { dispatchDatasetSearch, formatDateCell } from '@/features/datasets/shared/datasetFormUtils';
import {
  buildReferenceValue,
  formatLocalizedOption,
  PUBLICATION_TYPE_OPTIONS,
} from '@/features/datasets/shared/datasetOptions';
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
  const intl = useIntl();
  const columns = useMemo<ColumnDef<SourceTable, unknown>[]>(
    () => [
      {
        accessorKey: 'shortName',
        cell: ({ row }) => <TruncatedCell text={row.original.shortName} className='font-medium' />,
      },
      {
        accessorKey: 'publicationType',
        meta: { widthRem: 10, maxWidthRem: 20, growWeight: 1.8 },
        header: () => (
          <FormattedMessage id='pages.source.publicationType' defaultMessage='Publication type' />
        ),
        cell: ({ row }) => (
          <TruncatedCell
            text={formatLocalizedOption(
              PUBLICATION_TYPE_OPTIONS,
              row.original.publicationType,
              intl,
            )}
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
    [intl],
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
      defaultDataType={<FormattedMessage id='menu.tgdata.sources' defaultMessage='Sources' />}
      columns={columns}
      fetchRows={fetchRows}
      onConfirm={(row) => void handleConfirm(row)}
    />
  );
}
