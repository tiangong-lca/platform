import type { ColumnDef } from '@tanstack/react-table';
import { useCallback, useMemo } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';

import type { TidasReferenceValue } from '@/components/shared/ReferencePickerField';
import { Badge } from '@/components/ui/badge';
import {
  DatasetPickerDialog,
  type DatasetPickerQueryParams,
} from '@/features/datasets/shared/DatasetPickerDialog';
import { dispatchDatasetSearch } from '@/features/datasets/shared/datasetFormUtils';
import { buildReferenceValue } from '@/features/datasets/shared/datasetOptions';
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
        header: () => <FormattedMessage id='pages.table.title.name' defaultMessage='Name' />,
      },
      {
        accessorKey: 'classification',
        header: () => (
          <FormattedMessage id='pages.table.title.classification' defaultMessage='Classification' />
        ),
      },
      {
        accessorKey: 'location',
        header: () => (
          <FormattedMessage
            id='pages.process.view.processInformation.location'
            defaultMessage='Location'
          />
        ),
      },
      {
        accessorKey: 'referenceYear',
        header: () => (
          <FormattedMessage
            id='pages.process.view.processInformation.referenceYear'
            defaultMessage='Reference year'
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
      columns={columns}
      fetchRows={fetchRows}
      onConfirm={(row) => void handleConfirm(row)}
      defaultScope={defaultScope}
    />
  );
}
