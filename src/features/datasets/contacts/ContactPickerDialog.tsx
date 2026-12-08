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
        header: () => (
          <FormattedMessage id='pages.contact.shortName' defaultMessage='Short name for contact' />
        ),
      },
      {
        accessorKey: 'name',
        header: () => <FormattedMessage id='pages.table.title.name' defaultMessage='Name' />,
      },
      {
        accessorKey: 'email',
        header: () => <FormattedMessage id='pages.contact.email' defaultMessage='E-mail' />,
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
      columns={columns}
      fetchRows={fetchRows}
      onConfirm={(row) => void handleConfirm(row)}
    />
  );
}
