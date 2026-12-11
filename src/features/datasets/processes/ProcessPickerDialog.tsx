import type { ColumnDef } from '@tanstack/react-table';
import { useCallback, useMemo } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';

import type { TidasReferenceValue } from '@/components/shared/ReferencePickerField';
import { formatMetadataValue, TruncatedCell } from '@/components/shared/TruncatedCell';
import { Badge } from '@/components/ui/badge';
import {
  DatasetPickerDialog,
  type DatasetPickerQueryParams,
} from '@/features/datasets/shared/DatasetPickerDialog';
import { dispatchDatasetSearch, formatDateCell } from '@/features/datasets/shared/datasetFormUtils';
import {
  buildReferenceValue,
  formatLocalizedOption,
} from '@/features/datasets/shared/datasetOptions';
import { PROCESS_TYPE_OF_DATASET_OPTIONS } from './processOptions';
import { CANONICAL_CONTENT_LANGUAGE } from '@/services/general/contentLanguageRegistry';
import type { DataTabKey } from '@/services/general/data';
import {
  getProcessDetail,
  getProcessTableAll,
  getProcessTablePgroongaSearch,
  getProcessTableUuidMentionSearch,
  process_hybrid_search,
} from '@/services/processes/api';
import type { ProcessTable } from '@/services/processes/data';
import { genProcessFromData } from '@/services/processes/util';

export interface ProcessPickerDialogProps {
  open: boolean;
  onClose: () => void;
  onSelect: (ref: TidasReferenceValue, row?: ProcessTable) => void;
  defaultScope?: DataTabKey;
}

export function ProcessPickerDialog({
  open,
  onClose,
  onSelect,
  defaultScope = 'tg',
}: ProcessPickerDialogProps) {
  const intl = useIntl();

  const columns = useMemo<ColumnDef<ProcessTable, unknown>[]>(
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
        accessorKey: 'location',
        cell: ({ row }) => (
          <TruncatedCell
            text={formatMetadataValue(row.original.location)}
            fallback='—'
            as='span'
            className='text-foreground/85 text-sm'
          />
        ),
      },
      {
        accessorKey: 'referenceYear',
        cell: ({ row }) => (
          <TruncatedCell
            text={formatMetadataValue(row.original.referenceYear)}
            fallback='—'
            as='span'
            className='text-foreground/85 text-sm tabular-nums'
          />
        ),
      },
      {
        accessorKey: 'typeOfDataSet',
        cell: ({ row }) => (
          <TruncatedCell
            text={
              row.original.typeOfDataSet
                ? formatLocalizedOption(
                    PROCESS_TYPE_OF_DATASET_OPTIONS,
                    row.original.typeOfDataSet,
                    intl,
                  )
                : '—'
            }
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
          <Badge variant='outline' className='font-mono text-[0.8125rem]'>
            {row.original.version}
          </Badge>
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
            className='text-muted-foreground text-[0.8125rem] tabular-nums'
          />
        ),
      },
    ],
    [intl],
  );

  const fetchRows = useCallback(
    async ({
      page,
      pageSize,
      sort,
      dataSource,
      lang,
      keyword,
      searchMode,
    }: DatasetPickerQueryParams) => {
      const params = { current: page, pageSize };
      return dispatchDatasetSearch(searchMode, keyword, {
        all: () => getProcessTableAll(params, sort, lang, dataSource, []),
        pgroonga: (kw) => getProcessTablePgroongaSearch(params, lang, dataSource, kw, {}),
        hybrid: (kw) => process_hybrid_search(params, lang, dataSource, kw, {}),
        uuidMention: (uuid) => getProcessTableUuidMentionSearch(params, lang, dataSource, uuid),
      });
    },
    [],
  );

  const handleConfirm = async (row: ProcessTable) => {
    const detail = await getProcessDetail(row.id, row.version);
    const parsed = detail?.data?.json?.processDataSet
      ? genProcessFromData(detail.data.json.processDataSet)
      : undefined;
    const baseName = parsed?.processInformation?.dataSetInformation?.name?.baseName;
    const shortDesc = baseName ?? [
      { '@xml:lang': CANONICAL_CONTENT_LANGUAGE, '#text': row.name || row.id },
    ];
    onSelect(buildReferenceValue('processes', row.id, row.version, shortDesc), row);
    onClose();
  };

  return (
    <DatasetPickerDialog<ProcessTable>
      open={open}
      onClose={onClose}
      title={intl.formatMessage({ id: 'pages.button.select', defaultMessage: 'Select' })}
      defaultDataType={<FormattedMessage id='menu.tgdata.processes' defaultMessage='Processes' />}
      columns={columns}
      fetchRows={fetchRows}
      onConfirm={(row) => void handleConfirm(row)}
      defaultScope={defaultScope}
    />
  );
}
