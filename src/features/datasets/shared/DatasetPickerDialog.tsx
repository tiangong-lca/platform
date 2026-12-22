import type { ColumnDef } from '@tanstack/react-table';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';

import { useAppLocale } from '@/app/providers/AppIntlProvider';
import { DataTable, type DataTableSortState } from '@/components/shared/DataTable';
import { normalizeDataListColumns } from '@/components/shared/dataListColumns';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  getReferenceLookupUuid,
  showInvalidReferenceLookupUuidMessage,
  type DatasetSearchMode,
} from '@/pages/Utils/referenceLookup';
import { useDatasetPage } from '@/components/shared/useDatasetPage';
import { useSubmittedDatasetSearch } from '@/pages/Utils/useSubmittedDatasetSearch';
import type { DataTabKey } from '@/services/general/data';
import { getLang } from '@/services/general/util';

export interface DatasetPickerQueryParams {
  page: number;
  pageSize: number;
  sort: DataTableSortState;
  dataSource: DataTabKey;
  lang: string;
  keyword: string;
  searchMode: DatasetSearchMode;
}

export interface DatasetPickerDialogProps<TRow extends { id: string; version: string }> {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  columns: ColumnDef<TRow, unknown>[];
  rowContext?: (item: TRow, rows: TRow[]) => string;
  defaultDataType?: ReactNode;
  fetchRows: (
    params: DatasetPickerQueryParams,
  ) => Promise<{ data?: TRow[]; total?: number; success?: boolean }>;
  onConfirm: (row: TRow) => void;
  defaultScope?: DataTabKey;
}

const SCOPE_TABS: readonly { key: DataTabKey; id: string; defaultMessage: string }[] = [
  { key: 'tg', id: 'menu.tgdata', defaultMessage: 'Open Data' },
  { key: 'co', id: 'menu.codata', defaultMessage: 'Commercial Data' },
  { key: 'my', id: 'menu.mydata', defaultMessage: 'My Data' },
  { key: 'te', id: 'menu.tedata', defaultMessage: 'Team Data' },
];

export function DatasetPickerDialog<TRow extends { id: string; version: string }>({
  open,
  onClose,
  title,
  columns,
  rowContext,
  defaultDataType,
  fetchRows,
  onConfirm,
  defaultScope = 'tg',
}: DatasetPickerDialogProps<TRow>) {
  const intl = useIntl();
  const { locale } = useAppLocale();
  const lang = getLang(locale);

  const [scope, setScope] = useState<DataTabKey>(defaultScope);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [sort, setSort] = useState<DataTableSortState>({});
  const {
    draftMode: searchMode,
    setDraftMode: setSearchMode,
    submitted,
    submitSearch,
  } = useSubmittedDatasetSearch('normal', scope);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [selectedRows, setSelectedRows] = useState<TRow[]>([]);

  const fetchPage = useCallback(
    () =>
      fetchRows({
        page,
        pageSize,
        sort,
        dataSource: scope,
        lang,
        keyword: submitted.keyword,
        searchMode: submitted.mode,
      }),
    [fetchRows, submitted, lang, page, pageSize, scope, sort],
  );
  const { rows, total, loading, failed, reload } = useDatasetPage(fetchPage, open);

  const handleSearch = (nextKeyword: string) => {
    if (searchMode === 'reference' && !getReferenceLookupUuid(nextKeyword)) {
      showInvalidReferenceLookupUuidMessage(intl);
      return;
    }
    setPage(1);
    submitSearch(nextKeyword);
    setSelectedKeys([]);
    setSelectedRows([]);
  };

  const handleScopeChange = (nextScope: string) => {
    setScope(nextScope as DataTabKey);
    setPage(1);
    setSelectedKeys([]);
    setSelectedRows([]);
  };

  const handleConfirm = () => {
    if (selectedRows[0]) {
      onConfirm(selectedRows[0]);
      setSelectedKeys([]);
      setSelectedRows([]);
      onClose();
    }
  };

  const normalizedColumns = useMemo(
    () =>
      normalizeDataListColumns(columns, {
        page,
        pageSize,
        defaultDataType,
        context: rowContext && ((item) => rowContext(item, rows)),
        omitEmptyFlowColumns:
          !!rowContext &&
          rows.length > 0 &&
          rows.every(
            (item) =>
              !('locationOfSupply' in item) ||
              !item.locationOfSupply ||
              item.locationOfSupply === '-',
          ),
      }),
    [columns, defaultDataType, page, pageSize, rowContext, rows],
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent className='flex max-h-[85vh] flex-col sm:max-w-5xl'>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>

        <Tabs value={scope} onValueChange={handleScopeChange}>
          <TabsList>
            {SCOPE_TABS.map((tab) => (
              <TabsTrigger key={tab.key} value={tab.key}>
                <FormattedMessage id={tab.id} defaultMessage={tab.defaultMessage} />
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <div className='flex min-h-0 flex-1 flex-col'>
          <DataTable
            className='min-h-0'
            columns={normalizedColumns}
            tableLayout='fixed'
            data={rows}
            total={total}
            page={page}
            pageSize={pageSize}
            loading={loading}
            sort={sort}
            sortableColumns={['version']}
            onSortChange={(nextSort) => {
              setSort(nextSort);
              setPage(1);
            }}
            onPageChange={(nextPage, nextSize) => {
              setPage(nextPage);
              setPageSize(nextSize);
            }}
            searchValue={submitted.keyword}
            searchAddonStart={
              <Select
                value={searchMode}
                onValueChange={(val) => setSearchMode(val as DatasetSearchMode)}
              >
                <SelectTrigger
                  className='h-9 w-36 shrink-0 sm:w-40'
                  aria-label={intl.formatMessage({
                    id: 'pages.search.mode',
                    defaultMessage: 'Search mode',
                  })}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value='normal'>
                    <FormattedMessage
                      id='pages.search.fullText'
                      defaultMessage='Full-text search'
                    />
                  </SelectItem>
                  <SelectItem value='smart'>
                    <FormattedMessage id='pages.search.openAI' defaultMessage='AI Recommendation' />
                  </SelectItem>
                  <SelectItem value='reference'>
                    <FormattedMessage
                      id='pages.search.referenceLookup'
                      defaultMessage='Reference Lookup'
                    />
                  </SelectItem>
                </SelectContent>
              </Select>
            }
            onSearch={handleSearch}
            onRefresh={reload}
            failed={failed}
            pageSizeOptions={[20, 50, 100]}
            selectable='single'
            describeRow={rowContext && ((row) => rowContext(row, rows))}
            selectedRowKeys={selectedKeys}
            onSelectionChange={(keys, picked) => {
              setSelectedKeys(keys);
              setSelectedRows(picked);
            }}
            getRowId={(row) => `${row.id}:${row.version}`}
          />
        </div>

        <DialogFooter>
          <Button variant='outline' onClick={onClose}>
            <FormattedMessage id='pages.button.cancel' defaultMessage='Cancel' />
          </Button>
          <Button disabled={loading || failed || selectedRows.length === 0} onClick={handleConfirm}>
            <FormattedMessage id='pages.button.confirm' defaultMessage='Confirm' />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
