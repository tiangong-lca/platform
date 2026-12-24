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
  contact_hybrid_search,
  getContactDetail,
  getContactTableAll,
  getContactTablePgroongaSearch,
  getContactTableUuidMentionSearch,
} from '@/services/contacts/api';
import type { ContactTable } from '@/services/contacts/data';
import { genContactFromData } from '@/services/contacts/util';

export interface ContactPickerDialogProps {
  open: boolean;
  onClose: () => void;
  onSelect: (ref: TidasReferenceValue) => void;
}

export function ContactPickerDialog({ open, onClose, onSelect }: ContactPickerDialogProps) {
  const columns = useMemo<ColumnDef<ContactTable, unknown>[]>(
    () => [
      {
        accessorKey: 'shortName',
        cell: ({ row }) => (
          <TruncatedCell
            text={row.original.shortName}
            description={row.original.name}
            className='font-medium'
          />
        ),
      },
      {
        accessorKey: 'email',
        meta: { widthRem: 13, maxWidthRem: 28, growWeight: 2.5 },
        header: () => <FormattedMessage id='pages.contact.email' defaultMessage='E-mail' />,
        cell: ({ row }) => (
          <TruncatedCell
            text={formatMetadataValue(row.original.email)}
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
      all: () => getContactTableAll(params, q.sort, q.lang, q.dataSource, []),
      pgroonga: (kw) => getContactTablePgroongaSearch(params, q.lang, q.dataSource, kw, {}),
      hybrid: (kw) => contact_hybrid_search(params, q.lang, q.dataSource, kw, {}),
      uuidMention: (uuid) => getContactTableUuidMentionSearch(params, q.lang, q.dataSource, uuid),
    });
  }, []);

  const handleConfirm = async (row: ContactTable) => {
    const detail = await getContactDetail(row.id, row.version);
    const parsed = genContactFromData(detail?.data?.json?.contactDataSet);
    const shortName = parsed?.contactInformation?.dataSetInformation?.['common:shortName'];
    onSelect(
      buildReferenceValue('contacts', row.id, detail?.data?.version ?? row.version, shortName),
    );
  };

  return (
    <DatasetPickerDialog
      open={open}
      onClose={onClose}
      title={
        <FormattedMessage id='pages.contact.drawer.title.select' defaultMessage='Select Contact' />
      }
      defaultDataType={<FormattedMessage id='menu.tgdata.contacts' defaultMessage='Contacts' />}
      columns={columns}
      fetchRows={fetchRows}
      onConfirm={(row) => void handleConfirm(row)}
    />
  );
}
