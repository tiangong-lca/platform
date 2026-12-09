import type { ColumnDef } from '@tanstack/react-table';
import { useCallback, useMemo } from 'react';
import { FormattedMessage } from 'react-intl';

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
        header: () => (
          <FormattedMessage id='pages.contact.shortName' defaultMessage='Short name for contact' />
        ),
        cell: ({ row }) => {
          const text = formatCellText(row.original.shortName);
          return (
            <span
              className='block max-w-[130px] truncate font-medium xl:max-w-[170px]'
              title={text}
            >
              {text}
            </span>
          );
        },
      },
      {
        accessorKey: 'name',
        header: () => <FormattedMessage id='pages.table.title.name' defaultMessage='Name' />,
        cell: ({ row }) => {
          const text = formatCellText(row.original.name);
          return (
            <div
              className='line-clamp-2 max-w-[160px] leading-snug xl:max-w-[210px] 2xl:max-w-[320px]'
              title={text}
            >
              {text}
            </div>
          );
        },
      },
      {
        accessorKey: 'classification',
        header: () => (
          <FormattedMessage id='pages.table.title.classification' defaultMessage='Classification' />
        ),
        cell: ({ row }) => {
          const text = formatCellText(row.original.classification);
          return (
            <span
              className='text-muted-foreground line-clamp-2 max-w-[130px] text-xs leading-snug xl:max-w-[170px] 2xl:max-w-[220px]'
              title={text}
            >
              {text}
            </span>
          );
        },
      },
      {
        accessorKey: 'email',
        header: () => <FormattedMessage id='pages.contact.email' defaultMessage='E-mail' />,
        cell: ({ row }) => {
          const text = formatCellText(row.original.email);
          return (
            <span className='block max-w-[150px] truncate text-xs xl:max-w-[190px]' title={text}>
              {text}
            </span>
          );
        },
      },
      {
        id: 'version',
        accessorKey: 'version',
        header: () => <FormattedMessage id='pages.table.title.version' defaultMessage='Version' />,
        cell: ({ row }) => (
          <Badge variant='outline' className='font-mono text-xs'>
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
          <span className='text-muted-foreground text-xs whitespace-nowrap'>
            {formatDateCell(row.original.modifiedAt)}
          </span>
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
