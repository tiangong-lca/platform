import type { ColumnDef } from '@tanstack/react-table';
import { useCallback, useMemo } from 'react';
import { FormattedMessage } from 'react-intl';

import { formatMetadataValue, TruncatedCell } from '@/components/shared/TruncatedCell';
import { Badge } from '@/components/ui/badge';
import {
  DatasetListWorkbench,
  type DatasetWorkbenchFetchParams,
} from '@/features/datasets/shared/DatasetListWorkbench';
import {
  dispatchDatasetSearch,
  formatCellText,
  formatDateCell,
} from '@/features/datasets/shared/datasetFormUtils';
import { ALL_VERSIONS_COLUMNS_SQL } from '@/features/datasets/shared/datasetOptions';
import {
  contact_hybrid_search,
  deleteContact,
  getContactDetail,
  getContactTableAll,
  getContactTablePgroongaSearch,
  getContactTableUuidMentionSearch,
} from '@/services/contacts/api';
import type { ContactTable } from '@/services/contacts/data';
import { getOpenDataCatalogArgs } from '@/services/openDataCatalog/types';

import { ContactFormSheet } from './ContactFormSheet';
import { ContactViewSheet } from './ContactViewSheet';

export function ContactsPage() {
  const columns = useMemo<ColumnDef<ContactTable, unknown>[]>(
    () => [
      {
        accessorKey: 'shortName',
        cell: ({ row }) => (
          <TruncatedCell
            text={formatCellText(row.original.shortName)}
            description={row.original.name}
            className='font-medium'
          />
        ),
      },
      {
        accessorKey: 'email',
        meta: { widthRem: 14.5 },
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
        id: 'version',
        accessorKey: 'version',
        header: () => <FormattedMessage id='pages.table.title.version' defaultMessage='Version' />,
        cell: ({ row }) => (
          <Badge variant='outline' className='font-mono text-[0.8125rem]'>
            {row.original.version}
          </Badge>
        ),
      },
      {
        id: 'modifiedAt',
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
    [],
  );

  const fetchRows = useCallback((q: DatasetWorkbenchFetchParams) => {
    const params = { current: q.page, pageSize: q.pageSize, classification: q.classification };
    const openDataArgs = getOpenDataCatalogArgs(q.dataSource);
    const tidArg: string | [] = q.tid || [];
    return dispatchDatasetSearch(q.searchMode, q.keyword, {
      all: () =>
        getContactTableAll(
          params,
          q.sort,
          q.lang,
          q.dataSource,
          tidArg,
          q.stateCode,
          ...openDataArgs,
        ),
      pgroonga: (kw) =>
        getContactTablePgroongaSearch(
          params,
          q.lang,
          q.dataSource,
          kw,
          {},
          q.stateCode,
          tidArg,
          ...openDataArgs,
        ),
      hybrid: (kw) =>
        contact_hybrid_search(
          params,
          q.lang,
          q.dataSource,
          kw,
          {},
          q.stateCode,
          tidArg,
          ...openDataArgs,
        ),
      uuidMention: (uuid) =>
        getContactTableUuidMentionSearch(
          params,
          q.lang,
          q.dataSource,
          uuid,
          q.stateCode,
          tidArg,
          ...openDataArgs,
        ),
    });
  }, []);

  return (
    <DatasetListWorkbench<ContactTable>
      tableName='contacts'
      rootRefType='contact data set'
      classificationCategory='Contact'
      allVersionsColumnsSql={ALL_VERSIONS_COLUMNS_SQL.contacts}
      domainTitle={<FormattedMessage id='menu.tgdata.contacts' defaultMessage='Contacts' />}
      columns={columns}
      fetchRows={fetchRows}
      loadDetailForContribute={(id, version) =>
        getContactDetail(id, version).then((r) => r?.data?.json)
      }
      deleteDataset={deleteContact}
      renderFormSheet={({ state, onClose, onSaved }) => (
        <ContactFormSheet state={state} onClose={onClose} onSaved={onSaved} />
      )}
      renderViewSheet={({ target, onClose }) => (
        <ContactViewSheet target={target} onClose={onClose} />
      )}
    />
  );
}
