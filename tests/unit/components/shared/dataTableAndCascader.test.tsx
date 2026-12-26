import { deferred } from './deferred';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ColumnDef } from '@tanstack/react-table';
import { describe, expect, it, vi } from 'vitest';

import { AppIntlProvider } from '@/app/providers/AppIntlProvider';
import { AllVersionsSheet } from '@/components/shared/AllVersionsSheet';
import { DataTable, nextSortOrder } from '@/components/shared/DataTable';
import {
  DATA_LIST_COLUMN_WIDTHS,
  getDataListColumnId,
  normalizeDataListColumns,
} from '@/components/shared/dataListColumns';
import {
  buildCascaderColumns,
  flattenTaxonomyPaths,
  TaxonomyCascader,
  type TaxonomyNode,
} from '@/components/shared/TaxonomyCascader';
import {
  formatMetadataValue,
  isTextElementTruncated,
  TruncatedCell,
} from '@/components/shared/TruncatedCell';
import { TooltipProvider } from '@/components/ui/tooltip';

type SampleRow = { id: string; name: string };

const columns: ColumnDef<SampleRow, unknown>[] = [
  { id: 'name', accessorKey: 'name', header: 'Name' },
];

function wrap(ui: React.ReactElement) {
  return render(<AppIntlProvider initialLocale='en-US'>{ui}</AppIntlProvider>);
}

describe('DataTable, AllVersionsSheet, and TaxonomyCascader', () => {
  it('distinguishes errored loads from an empty catalog and offers retry', async () => {
    const user = userEvent.setup();
    const onRefresh = vi.fn();
    wrap(
      <DataTable
        columns={columns}
        data={[{ id: '1', name: 'obsolete' }]}
        total={0}
        page={1}
        pageSize={50}
        failed
        onRefresh={onRefresh}
        onPageChange={vi.fn()}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load results');
    expect(screen.queryByText('obsolete')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it('cycles sort orders and supports DataTable search, sorting, pagination, selection, loading, and empty states', async () => {
    const user = userEvent.setup();
    expect(nextSortOrder(undefined)).toBe('ascend');
    expect(nextSortOrder('ascend')).toBe('descend');
    expect(nextSortOrder('descend')).toBeNull();

    const onPageChange = vi.fn();
    const onSortChange = vi.fn();
    const onSearch = vi.fn();
    const onRefresh = vi.fn();
    const onSelectionChange = vi.fn();

    const rows: SampleRow[] = [
      { id: 'r1', name: 'Steel' },
      { id: 'r2', name: 'Aluminum' },
    ];

    const view = wrap(
      <DataTable
        columns={columns}
        data={rows}
        total={25}
        page={2}
        pageSize={10}
        sort={{ name: 'ascend' }}
        sortableColumns={['name']}
        onSortChange={onSortChange}
        onPageChange={onPageChange}
        onSearch={onSearch}
        searchPlaceholder='Find datasets'
        onRefresh={onRefresh}
        selectable='multiple'
        selectedRowKeys={['r1']}
        onSelectionChange={onSelectionChange}
        getRowId={(row) => row.id}
        toolbarStart={<span>Filter</span>}
        toolbarEnd={<span>Create</span>}
      />,
    );

    // Search via typing, Enter, and Clear button
    const searchInput = screen.getByRole('textbox', { name: 'Search' });
    await user.type(searchInput, 'steel{Enter}');
    expect(onSearch).toHaveBeenCalledWith('steel');
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(searchInput).toHaveValue('');
    await user.type(searchInput, '{Enter}');
    expect(onSearch).toHaveBeenCalledWith('');

    // Refresh
    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(onRefresh).toHaveBeenCalledTimes(1);

    // Sort click (ascend -> descend)
    await user.click(screen.getByRole('button', { name: 'Name' }));
    expect(onSortChange).toHaveBeenCalledWith({ name: 'descend' });

    // Toggle individual row and select all visible
    await user.click(screen.getByRole('checkbox', { name: 'Select row r1' }));
    expect(onSelectionChange).toHaveBeenLastCalledWith([], []);
    await user.click(screen.getByRole('checkbox', { name: 'Select row r2' }));
    expect(onSelectionChange).toHaveBeenLastCalledWith(['r1', 'r2'], rows);
    await user.click(screen.getByRole('checkbox', { name: 'Select' }));
    expect(onSelectionChange).toHaveBeenLastCalledWith(['r1', 'r2'], rows);

    // Pagination prev, next, and page-size change
    await user.click(screen.getByRole('button', { name: 'Previous page' }));
    expect(onPageChange).toHaveBeenCalledWith(1, 10);
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(onPageChange).toHaveBeenCalledWith(3, 10);
    await user.click(screen.getByRole('combobox', { name: 'Results per page' }));
    await user.click(screen.getByRole('option', { name: '20 / page' }));
    expect(onPageChange).toHaveBeenCalledWith(1, 20);

    // Rerender with descend -> null sort, allSelected -> unselect all, single selection, loading, and empty
    view.rerender(
      <AppIntlProvider initialLocale='en-US'>
        <DataTable
          columns={columns}
          data={rows}
          total={25}
          page={1}
          pageSize={10}
          sort={{ name: 'descend' }}
          sortableColumns={['name']}
          onSortChange={onSortChange}
          onPageChange={onPageChange}
          selectable='multiple'
          selectedRowKeys={['r1', 'r2']}
          onSelectionChange={onSelectionChange}
          getRowId={(row) => row.id}
        />
      </AppIntlProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'Name' }));
    expect(onSortChange).toHaveBeenCalledWith({});
    await user.click(screen.getByRole('checkbox', { name: 'Select' }));
    expect(onSelectionChange).toHaveBeenLastCalledWith([], []);

    // Single selection mode (fresh mount tests default getRowId index fallback, select & deselect)
    view.unmount();
    const singleView = wrap(
      <DataTable
        columns={columns}
        data={[...rows]}
        total={2}
        page={1}
        pageSize={10}
        onPageChange={onPageChange}
        selectable='single'
        selectedRowKeys={[]}
        onSelectionChange={onSelectionChange}
      />,
    );
    await user.click(screen.getByRole('checkbox', { name: 'Select row 0' }));
    expect(onSelectionChange).toHaveBeenLastCalledWith(['0'], [rows[0]]);

    singleView.rerender(
      <AppIntlProvider initialLocale='en-US'>
        <DataTable
          columns={columns}
          data={[...rows]}
          total={2}
          page={1}
          pageSize={10}
          onPageChange={onPageChange}
          selectable='single'
          selectedRowKeys={['0']}
          onSelectionChange={onSelectionChange}
        />
      </AppIntlProvider>,
    );
    await user.click(screen.getByRole('checkbox', { name: 'Select row 0' }));
    expect(onSelectionChange).toHaveBeenLastCalledWith([], []);

    // Loading state + empty state + no-op selection without handler
    singleView.rerender(
      <AppIntlProvider initialLocale='en-US'>
        <DataTable
          columns={columns}
          data={[]}
          total={0}
          page={1}
          pageSize={10}
          loading
          onRefresh={onRefresh}
          selectable='multiple'
          onPageChange={onPageChange}
        />
      </AppIntlProvider>,
    );
    await user.click(screen.getByRole('checkbox', { name: 'Select' }));

    singleView.rerender(
      <AppIntlProvider initialLocale='en-US'>
        <DataTable
          columns={columns}
          data={[...rows]}
          total={2}
          page={1}
          pageSize={10}
          selectable='single'
          onPageChange={onPageChange}
        />
      </AppIntlProvider>,
    );
    await user.click(screen.getByRole('checkbox', { name: 'Select row 0' }));

    singleView.rerender(
      <AppIntlProvider initialLocale='en-US'>
        <DataTable
          columns={columns}
          data={[]}
          total={0}
          page={1}
          pageSize={10}
          selectable='multiple'
          emptyText='No datasets'
          onPageChange={onPageChange}
        />
      </AppIntlProvider>,
    );
    expect(screen.getByText('No datasets')).toBeInTheDocument();

    singleView.rerender(
      <AppIntlProvider initialLocale='en-US'>
        <DataTable
          columns={columns}
          data={[]}
          total={0}
          page={1}
          pageSize={10}
          onPageChange={onPageChange}
        />
      </AppIntlProvider>,
    );
    expect(screen.getByText('No records found')).toBeInTheDocument();

    // Row click ignores interactive controls and triggers on data cells
    const onRowClick = vi.fn();
    singleView.rerender(
      <AppIntlProvider initialLocale='en-US'>
        <DataTable
          columns={columns}
          data={[...rows]}
          total={2}
          page={1}
          pageSize={10}
          selectable='single'
          onSelectionChange={onSelectionChange}
          onRowClick={onRowClick}
          onPageChange={onPageChange}
        />
      </AppIntlProvider>,
    );
    await user.click(screen.getByText('Steel'));
    expect(onRowClick).toHaveBeenCalledWith(rows[0]);
    onRowClick.mockClear();
    await user.click(screen.getByRole('checkbox', { name: 'Select row 0' }));
    expect(onRowClick).not.toHaveBeenCalled();

    // Unsorted column header + unsorted icon + default search placeholder
    singleView.rerender(
      <AppIntlProvider initialLocale='en-US'>
        <DataTable
          columns={columns}
          data={[...rows]}
          total={2}
          page={1}
          pageSize={10}
          onSearch={onSearch}
          sortableColumns={['name']}
          onSortChange={onSortChange}
          onPageChange={onPageChange}
        />
      </AppIntlProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'Name' }));
    expect(onSortChange).toHaveBeenCalledWith({ name: 'ascend' });
  });

  it('loads and renders versions in AllVersionsSheet including empty and unmount states', async () => {
    const loadVersions = vi.fn().mockResolvedValueOnce({
      data: [
        {
          id: 'd1',
          version: '01.00.000',
          name: 'Steel',
          location: 'CN',
          referenceYear: '2025',
          dataType: 'Unit process',
          modifiedAt: '2026-01-01',
        },
        { id: 'd1', version: '01.00.001' },
      ],
    });

    const view = wrap(
      <AllVersionsSheet
        open
        onOpenChange={vi.fn()}
        datasetId='d1'
        title='Steel'
        defaultDataType='Processes'
        loadVersions={loadVersions}
        renderActions={(item) => <span>{`Open ${item.version}`}</span>}
      />,
    );

    expect(await screen.findByText('01.00.000')).toBeInTheDocument();
    expect(screen.getByText('Unit process')).toBeInTheDocument();
    expect(screen.getByText('Processes')).toBeInTheDocument();
    expect(screen.getByText('Open 01.00.000')).toBeInTheDocument();

    // Without defaultDataType fallback and with optional columns hidden
    const loadNoDefault = vi
      .fn()
      .mockResolvedValueOnce({ data: [{ id: 'd3', version: '02.00.000', name: 'Iron' }] });
    view.rerender(
      <AppIntlProvider initialLocale='en-US'>
        <AllVersionsSheet open onOpenChange={vi.fn()} datasetId='d3' loadVersions={loadNoDefault} />
      </AppIntlProvider>,
    );
    expect(await screen.findByText('02.00.000')).toBeInTheDocument();

    const loadHiddenOptional = vi
      .fn()
      .mockResolvedValueOnce({ data: [{ id: 'd4', version: '03.00.000', name: 'Model A' }] });
    view.rerender(
      <AppIntlProvider initialLocale='en-US'>
        <AllVersionsSheet
          open
          onOpenChange={vi.fn()}
          datasetId='d4'
          showLocation={false}
          showReferenceYear={false}
          showDataType={false}
          loadVersions={loadHiddenOptional}
        />
      </AppIntlProvider>,
    );
    expect(await screen.findByText('03.00.000')).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Location' })).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Reference year' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('columnheader', { name: 'Type of data set' }),
    ).not.toBeInTheDocument();

    // Empty versions without title or renderActions
    const loadEmpty = vi.fn().mockResolvedValueOnce({ data: [] });
    view.rerender(
      <AppIntlProvider initialLocale='en-US'>
        <AllVersionsSheet open onOpenChange={vi.fn()} datasetId='d2' loadVersions={loadEmpty} />
      </AppIntlProvider>,
    );
    await waitFor(() => expect(loadEmpty).toHaveBeenCalledWith('d2', 1, 50));
    expect(await screen.findByText('No records found')).toBeInTheDocument();

    // Closed sheet does not load, and unmounting during pending request is safe
    let resolvePending!: (rows: Array<{ id: string; version: string }>) => void;
    const loadPending = vi.fn().mockReturnValue(
      new Promise((resolve) => {
        resolvePending = resolve;
      }),
    );
    const closed = wrap(
      <AllVersionsSheet
        open={false}
        onOpenChange={vi.fn()}
        datasetId='d3'
        loadVersions={loadPending}
      />,
    );
    expect(loadPending).not.toHaveBeenCalled();
    closed.rerender(
      <AppIntlProvider initialLocale='en-US'>
        <AllVersionsSheet open onOpenChange={vi.fn()} datasetId='d3' loadVersions={loadPending} />
      </AppIntlProvider>,
    );
    closed.unmount();
    resolvePending([{ id: 'd3', version: '01.00.000' }]);
    await Promise.resolve();
  });

  it('pages through 137 versions, retries a failure, and keeps the newest version hint', async () => {
    const user = userEvent.setup();
    const load = vi
      .fn()
      .mockResolvedValueOnce({ data: [{ id: 'd', version: '01.00.136' }], total: 137 })
      .mockResolvedValueOnce({ data: [{ id: 'd', version: '01.00.086' }], total: 137 })
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce({ data: [{ id: 'd', version: '01.00.000' }], total: 137 });
    wrap(
      <AllVersionsSheet
        open
        onOpenChange={vi.fn()}
        datasetId='d'
        loadVersions={load}
        renderActions={(item, hint) => (
          <span>
            {item.id} to {hint}
          </span>
        )}
      />,
    );
    expect(await screen.findByText('01.00.136')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(await screen.findByText('01.00.086')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('01.00.000')).toBeInTheDocument();
    expect(screen.getByText('d to 01.00.137')).toBeInTheDocument();
    expect(load).toHaveBeenLastCalledWith('d', 3, 50);
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
  });

  it('keeps pagination outside the scrolling versions table and starts each dataset on page one', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const load = vi.fn(async (id: string, page: number) => ({
      data: [{ id, version: page === 1 ? (id === 'a' ? '01.00.099' : '02.00.099') : '01.00.001' }],
      total: 100,
    }));
    const sheet = (datasetId: string, open = true) => (
      <AppIntlProvider initialLocale='en-US'>
        <AllVersionsSheet
          open={open}
          datasetId={datasetId}
          onOpenChange={onOpenChange}
          loadVersions={load}
          renderActions={(_, next) => <span>{next}</span>}
        />
      </AppIntlProvider>
    );
    const { rerender } = render(sheet('a'));
    await screen.findByText('01.00.100');
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveClass('flex-col', 'gap-0', 'p-0', 'sm:max-w-5xl');
    const [header, body, footer] = Array.from(dialog.children);
    expect(header).toHaveClass('shrink-0', 'border-b');
    expect(header).toContainElement(screen.getByRole('button', { name: 'Close' }));
    expect(body).toHaveClass('flex-1', 'min-h-0', 'overflow-hidden');
    expect(body.firstElementChild).toHaveClass('border', 'flex-1', 'overflow-hidden');
    expect(body).toContainElement(screen.getByRole('table'));
    expect(footer).toHaveClass('shrink-0', 'border-t', 'py-3');
    expect(footer).toContainElement(screen.getByRole('button', { name: 'Next page' }));
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    await screen.findByText('01.00.001');
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    rerender(sheet('a', false));
    rerender(sheet('a'));
    await screen.findByText('01.00.100');
    expect(load).toHaveBeenLastCalledWith('a', 1, 50);
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    await screen.findByText('01.00.001');
    rerender(sheet('b'));
    await screen.findByText('02.00.100');
    expect(load).toHaveBeenLastCalledWith('b', 1, 50);
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    await screen.findByText('01.00.001');
    expect(screen.getByText('02.00.100')).toBeInTheDocument();
  });

  it('supports TaxonomyCascader multi-level drill-down, search, pending apply, clear, and tooltip', async () => {
    const user = userEvent.setup();
    const tree: TaxonomyNode[] = [
      {
        id: 'cat-1',
        value: 'energy',
        label: 'Energy',
        children: [
          { id: 'cat-1-1', value: 'solar', label: 'Solar' },
          { value: 'wind', label: 'Wind' },
        ],
      },
      { value: 'materials', label: 'Materials' },
    ];

    expect(flattenTaxonomyPaths(tree)).toHaveLength(4);
    expect(buildCascaderColumns(tree, ['energy'])).toHaveLength(2);
    expect(buildCascaderColumns(tree, ['materials'])).toHaveLength(1);

    const onChange = vi.fn();
    const view = wrap(<TaxonomyCascader options={tree} onChange={onChange} />);

    // Open, pick node without explicit id (Materials), then drill down Energy -> Solar, Confirm
    await user.click(screen.getByRole('button', { name: 'Select' }));
    await user.click(screen.getByRole('button', { name: 'Materials' }));
    await user.click(screen.getByRole('button', { name: 'Energy' }));
    await user.click(screen.getByRole('button', { name: 'Solar' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    expect(onChange).toHaveBeenCalledWith({
      ids: ['cat-1', 'cat-1-1'],
      values: ['energy', 'solar'],
      labels: ['Energy', 'Solar'],
    });

    // Also render with custom placeholder & selected search hit
    const customPlaceholderView = wrap(
      <TaxonomyCascader options={tree} placeholder='Choose category' onChange={onChange} />,
    );
    expect(screen.getByRole('button', { name: 'Choose category' })).toBeInTheDocument();
    customPlaceholderView.unmount();

    // Re-render with selected value (shows tooltip trigger), search filter (no hit & hit), apply, then clear
    view.rerender(
      <AppIntlProvider initialLocale='en-US'>
        <TaxonomyCascader
          options={tree}
          value={{
            ids: ['cat-1', 'cat-1-1'],
            values: ['energy', 'solar'],
            labels: ['Energy', 'Solar'],
          }}
          onChange={onChange}
        />
      </AppIntlProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Energy / Solar' }));
    const search = screen.getByPlaceholderText('Search');
    await user.type(search, 'zzznomatch');
    expect(screen.getAllByText('No records found').length).toBeGreaterThanOrEqual(1);

    await user.clear(search);
    await user.type(search, 'energy');
    await user.click(screen.getByRole('button', { name: 'Energy / Wind' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(onChange).toHaveBeenLastCalledWith({
      ids: ['cat-1', 'wind'],
      values: ['energy', 'wind'],
      labels: ['Energy', 'Wind'],
    });

    await user.click(screen.getByRole('button', { name: 'Energy / Solar' }));
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(onChange).toHaveBeenLastCalledWith({ ids: [], values: [], labels: [] });
  });

  it('supports keyboard staging and accessible full-name tooltips without applying a classification', async () => {
    const user = userEvent.setup();
    const change = vi.fn();
    wrap(
      <TaxonomyCascader
        options={[
          {
            value: 'parent',
            label: 'Parent category',
            children: [{ value: 'leaf', label: 'Full category name' }],
          },
        ]}
        onChange={change}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Select' }));
    const search = screen.getByPlaceholderText('Search');
    await user.type(search, 'Full category name');
    await user.keyboard('{ArrowDown}');
    expect(
      screen.getByRole('button', { name: 'Parent category / Full category name' }),
    ).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(change).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(change).toHaveBeenCalledWith({
      ids: ['parent', 'leaf'],
      values: ['parent', 'leaf'],
      labels: ['Parent category', 'Full category name'],
    });
    await user.click(screen.getByRole('button', { name: 'Select' }));
    await user.type(screen.getByPlaceholderText('Search'), 'no-such-result');
    await user.keyboard('{ArrowDown}');
    expect(screen.getByPlaceholderText('Search')).toHaveFocus();
    await user.keyboard('x');
  });

  it('stages list-filter Clear until Confirm and restores the committed path on dismissal', async () => {
    const user = userEvent.setup();
    const change = vi.fn();
    wrap(
      <TaxonomyCascader
        clearRequiresConfirmation
        options={[{ value: 'energy', label: 'Energy' }]}
        value={{ ids: ['energy'], values: ['energy'], labels: ['Energy'] }}
        onChange={change}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Energy' }));
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(change).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Energy' }));
    expect(screen.getAllByRole('button', { name: 'Energy' })).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(change).toHaveBeenCalledWith({ ids: [], values: [], labels: [] });
  });

  it('covers TruncatedCell overflow-aware tooltip, fallbacks, and DataTable column meta classes', async () => {
    const user = userEvent.setup();

    expect(isTextElementTruncated(null)).toBe(false);
    const mockEl = document.createElement('div');
    Object.defineProperty(mockEl, 'clientWidth', { value: 100, configurable: true });
    Object.defineProperty(mockEl, 'scrollWidth', { value: 100, configurable: true });
    Object.defineProperty(mockEl, 'clientHeight', { value: 20, configurable: true });
    Object.defineProperty(mockEl, 'scrollHeight', { value: 20, configurable: true });
    expect(isTextElementTruncated(mockEl)).toBe(false);
    Object.defineProperty(mockEl, 'scrollWidth', { value: 150, configurable: true });
    expect(isTextElementTruncated(mockEl)).toBe(true);
    Object.defineProperty(mockEl, 'scrollWidth', { value: 100, configurable: true });
    Object.defineProperty(mockEl, 'scrollHeight', { value: 44, configurable: true });
    expect(isTextElementTruncated(mockEl)).toBe(true);

    // 1. Standalone without outer TooltipProvider, fallback text, lines=2, as='span'
    const { unmount } = render(<TruncatedCell text='   ' lines={2} as='span' />);
    const fallbackEl = screen.getByText('-');
    expect(fallbackEl.tagName).toBe('SPAN');
    expect(fallbackEl.className).toContain('line-clamp-2');
    unmount();

    // 2. Inside shared TooltipProvider: truncated opens tooltip, non-truncated stays silent
    wrap(
      <TooltipProvider delayDuration={0}>
        <div>
          <TruncatedCell text='Short text' lines={1} />
          <TruncatedCell
            text='Very long process name that overflows its cell container'
            lines={1}
          />
          <DataTable
            columns={[
              {
                id: 'name',
                accessorKey: 'name',
                meta: { headerClassName: 'w-[60%]', cellClassName: 'max-w-0' },
                header: 'Name',
              },
            ]}
            tableClassName='min-w-[680px]'
            data={[{ id: 'r1', name: 'Row 1' }]}
            total={1}
            page={1}
            pageSize={10}
            onPageChange={vi.fn()}
          />
        </div>
      </TooltipProvider>,
    );

    const shortCell = screen.getByText('Short text');
    Object.defineProperty(shortCell, 'clientWidth', { value: 200, configurable: true });
    Object.defineProperty(shortCell, 'scrollWidth', { value: 100, configurable: true });
    Object.defineProperty(shortCell, 'clientHeight', { value: 20, configurable: true });
    Object.defineProperty(shortCell, 'scrollHeight', { value: 20, configurable: true });
    await user.hover(shortCell);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

    const longCell = screen.getByText('Very long process name that overflows its cell container');
    Object.defineProperty(longCell, 'clientWidth', { value: 120, configurable: true });
    Object.defineProperty(longCell, 'scrollWidth', { value: 360, configurable: true });
    Object.defineProperty(longCell, 'clientHeight', { value: 20, configurable: true });
    Object.defineProperty(longCell, 'scrollHeight', { value: 20, configurable: true });

    await user.hover(longCell);
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'Very long process name that overflows its cell container',
    );
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('tooltip')).not.toBeInTheDocument());

    const table = screen.getByRole('table');
    expect(table.className).toContain('min-w-[680px]');
    expect(screen.getByText('Name').closest('th')?.className).toContain('w-[60%]');
    expect(screen.getByText('Row 1').closest('td')?.className).toContain('max-w-0');

    // 3. formatMetadataValue, TruncatedCell description & children branches
    expect(formatMetadataValue(undefined)).toBe('—');
    expect(formatMetadataValue(null)).toBe('—');
    expect(formatMetadataValue('')).toBe('—');
    expect(formatMetadataValue('-')).toBe('—');
    expect(formatMetadataValue('—')).toBe('—');
    expect(formatMetadataValue('undefined')).toBe('—');
    expect(formatMetadataValue(2025)).toBe('2025');

    const descView = wrap(
      <TooltipProvider delayDuration={0}>
        <div>
          <TruncatedCell text='TG' description='TianGong Full Name' />
          <TruncatedCell as='span'>
            <span>Overflowed child label</span>
          </TruncatedCell>
          <TruncatedCell as='span' fallback='—'>
            <span />
          </TruncatedCell>
        </div>
      </TooltipProvider>,
    );
    await user.hover(screen.getByText('TG'));
    const descTooltip = await screen.findByRole('tooltip');
    expect(descTooltip).toHaveTextContent('TG');
    expect(descTooltip).toHaveTextContent('TianGong Full Name');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('tooltip')).not.toBeInTheDocument());

    const childTrigger = screen.getByText('Overflowed child label').parentElement!;
    Object.defineProperty(childTrigger, 'clientWidth', { value: 40, configurable: true });
    Object.defineProperty(childTrigger, 'scrollWidth', { value: 180, configurable: true });
    await user.hover(childTrigger);
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Overflowed child label');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('tooltip')).not.toBeInTheDocument());

    const emptyChildTrigger = descView.container.querySelectorAll(
      '[data-slot="truncated-cell"]',
    )[2]!;
    Object.defineProperty(emptyChildTrigger, 'clientWidth', { value: 10, configurable: true });
    Object.defineProperty(emptyChildTrigger, 'scrollWidth', { value: 100, configurable: true });
    await user.hover(emptyChildTrigger);
    expect(await screen.findByRole('tooltip')).toHaveTextContent('—');
    await user.keyboard('{Escape}');
    descView.unmount();
  });

  it('covers DataTable fixed layout and normalizeDataListColumns canonical ordering and defaults', () => {
    expect(getDataListColumnId({ header: 'Anonymous' })).toBe('');
    expect(getDataListColumnId({ accessorKey: 'name', header: 'Name' })).toBe('name');
    expect(getDataListColumnId({ id: 'custom', header: 'Custom' })).toBe('custom');

    type MixedRow = {
      id: string;
      name?: string;
      location?: string;
      referenceYear?: number;
      typeOfDataSet?: string;
      version?: string;
      cas?: string;
      modifiedAt?: string;
    };

    // Default synthesis (no base columns supplied, optional base columns omitted, classification stripped, custom business + date + actions)
    const synthesized = normalizeDataListColumns<MixedRow>(
      [
        { accessorKey: 'classification', header: 'Classification' },
        { accessorKey: 'cas', header: 'CAS' },
        { id: 'customWide', meta: { widthRem: 12.5 }, header: 'Wide', cell: () => 'W' },
        { accessorKey: 'modifiedAt', header: 'Updated at' },
        { id: 'option', header: 'Actions', cell: () => 'Act' },
      ],
      { page: 2, pageSize: 20, defaultDataType: 'Models' },
    );
    expect(synthesized.map((col) => getDataListColumnId(col))).toEqual([
      'index',
      'name',
      'version',
      'cas',
      'customWide',
      'modifiedAt',
      'option',
    ]);
    expect((synthesized[0].meta as { widthRem?: number }).widthRem).toBe(
      DATA_LIST_COLUMN_WIDTHS.index,
    );
    expect((synthesized[1].meta as { widthRem?: number }).widthRem).toBeUndefined();
    expect((synthesized[3].meta as { widthRem?: number }).widthRem).toBe(
      DATA_LIST_COLUMN_WIDTHS.business,
    );
    expect((synthesized[4].meta as { widthRem?: number }).widthRem).toBe(12.5);
    expect((synthesized[5].meta as { widthRem?: number }).widthRem).toBe(
      DATA_LIST_COLUMN_WIDTHS.dateTime,
    );
    expect((synthesized[6].meta as { widthRem?: number }).widthRem).toBe(
      DATA_LIST_COLUMN_WIDTHS.actions,
    );

    const declaredOptional = normalizeDataListColumns<MixedRow>(
      [
        { accessorKey: 'classification', header: 'Classification' },
        { accessorKey: 'location' },
        { accessorKey: 'referenceYear' },
        { accessorKey: 'typeOfDataSet' },
        { accessorKey: 'cas', header: 'CAS' },
        { id: 'customWide', meta: { widthRem: 12.5 }, header: 'Wide', cell: () => 'W' },
        { accessorKey: 'modifiedAt', header: 'Updated at' },
        { id: 'option', header: 'Actions', cell: () => 'Act' },
      ],
      { page: 2, pageSize: 20, defaultDataType: 'Models' },
    );
    expect(declaredOptional.map((col) => getDataListColumnId(col))).toEqual([
      'index',
      'name',
      'location',
      'referenceYear',
      'typeOfDataSet',
      'version',
      'cas',
      'customWide',
      'modifiedAt',
      'option',
    ]);

    const fixedView = wrap(
      <DataTable
        columns={declaredOptional}
        tableLayout='fixed'
        selectable='multiple'
        sortableColumns={['name']}
        onSortChange={vi.fn()}
        data={[
          {
            id: '1',
            name: 'Steel production',
            location: 'CN',
            referenceYear: 2024,
            typeOfDataSet: 'Unit process',
            version: '01.00.000',
            cas: '7439-89-6',
            modifiedAt: '2026-01-01',
          },
          {
            id: '2',
            name: '-',
            location: 'undefined',
            typeOfDataSet: '',
            version: '',
          },
        ]}
        total={22}
        page={2}
        pageSize={20}
        onPageChange={vi.fn()}
      />,
    );

    expect(screen.getByText('21')).toBeInTheDocument();
    expect(screen.getByText('22')).toBeInTheDocument();
    expect(screen.getByText('Steel production')).toBeInTheDocument();
    expect(screen.getByText('Unit process')).toBeInTheDocument();
    expect(screen.getByText('Models')).toBeInTheDocument();
    expect(fixedView.container.querySelector('table')?.className).toContain('table-fixed');
    expect(fixedView.container.querySelectorAll('colgroup col').length).toBe(
      declaredOptional.length + 1,
    );
    fixedView.unmount();

    // Declared empty dataType with no defaultDataType renders fallback dash
    const noDefaultType = normalizeDataListColumns<MixedRow>([{ accessorKey: 'typeOfDataSet' }]);
    const noDefaultView = wrap(
      <DataTable
        columns={noDefaultType}
        tableLayout='fixed'
        data={[{ id: '1', name: 'Row A', version: '01.01.000' }]}
        total={1}
        page={1}
        pageSize={20}
        onPageChange={vi.fn()}
      />,
    );
    expect(screen.getByText('Row A')).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
    noDefaultView.unmount();

    // Explicit base columns + default options (no defaultDataType)
    const explicit = normalizeDataListColumns<MixedRow>([
      { id: 'index', header: 'No.', cell: ({ row }) => <span>{`#${row.index + 1}`}</span> },
      { accessorKey: 'name', header: 'Name', cell: ({ row }) => <span>{row.original.name}</span> },
      {
        accessorKey: 'version',
        header: 'Ver',
        cell: ({ row }) => <span>{row.original.version}</span>,
      },
      { id: 'actions', meta: { widthRem: 7.5 }, header: 'Act', cell: () => <span>Go</span> },
    ]);
    const explicitView = wrap(
      <DataTable
        columns={[...explicit, { id: 'plainFluid', header: 'Notes', cell: () => 'ok' }]}
        tableLayout='fixed'
        data={[{ id: '1', name: 'Row A', version: '01.01.000' }]}
        total={1}
        page={1}
        pageSize={20}
        onPageChange={vi.fn()}
      />,
    );
    expect(screen.getByText('#1')).toBeInTheDocument();
    expect(screen.getByText('Row A')).toBeInTheDocument();
    explicitView.unmount();

    // toolbarActions renders both alone and alongside onRefresh with divider
    const aloneView = wrap(
      <DataTable
        columns={[{ accessorKey: 'name', header: 'Name' }]}
        data={[{ id: '1', name: 'Alone' }]}
        total={1}
        page={1}
        pageSize={20}
        onPageChange={vi.fn()}
        toolbarActions={<button type='button'>Create</button>}
      />,
    );
    expect(screen.getByRole('button', { name: 'Create' })).toBeInTheDocument();
    aloneView.unmount();

    const groupedView = wrap(
      <DataTable
        columns={[{ accessorKey: 'name', header: 'Name' }]}
        data={[{ id: '1', name: 'Grouped' }]}
        total={1}
        page={1}
        pageSize={20}
        onPageChange={vi.fn()}
        onRefresh={vi.fn()}
        toolbarActions={<button type='button'>Create</button>}
      />,
    );
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create' })).toBeInTheDocument();
    groupedView.unmount();

    const leadingView = wrap(
      <DataTable
        columns={[{ accessorKey: 'name', header: 'Name' }]}
        data={[{ id: '1', name: 'Lead' }]}
        total={1}
        page={1}
        pageSize={20}
        onPageChange={vi.fn()}
        toolbarLeading={<span>Leading</span>}
      />,
    );
    expect(screen.getByText('Leading').closest('[data-slot="data-table-toolbar"]')).not.toBeNull();
    leadingView.unmount();
  });
});

it('reserves rows, follows visible leaf geometry, then reveals only after a slow load', () => {
  vi.useFakeTimers();
  const defs: ColumnDef<SampleRow>[] = [
    {
      id: 'group',
      header: 'Group',
      columns: [{ id: 'index', meta: { cellClassName: 'text-center' } }, ...columns],
    },
    ...['version', 'modifiedAt', 'referenceYear', 'option', 'actions'].map((id) => ({
      id,
      header: id,
    })),
  ];
  const data = Array.from({ length: 16 }, (_, i) => ({ id: String(i), name: 'Row ' + i }));
  const table = (loading: boolean, count: number, pageSize = 50, delay?: number) => (
    <AppIntlProvider initialLocale='en-US'>
      <DataTable
        columns={defs}
        data={data.slice(0, count)}
        page={1}
        pageSize={pageSize}
        total={48}
        loading={loading}
        skeletonDelayMs={delay}
        onRefresh={vi.fn()}
        onPageChange={vi.fn()}
        selectable='single'
      />
    </AppIntlProvider>
  );
  const { container, rerender } = render(table(true, 0));
  const frame = container.querySelector('[data-slot="table-frame"]')!;
  const body = container.querySelector('tbody')!;
  expect(frame).toHaveAttribute('aria-busy', 'true');
  expect(screen.getByLabelText('Refresh').querySelector('svg')).toHaveClass(
    'motion-safe:animate-spin',
  );
  expect(body.rows).toHaveLength(10);
  expect(body.rows[0]).toHaveClass('invisible');
  expect(body.rows[0].cells).toHaveLength(8);
  expect(body.rows[0]).toHaveAttribute('aria-hidden', 'true');
  expect(screen.queryByText('No records found')).toBeNull();
  act(() => vi.advanceTimersByTime(299));
  expect(body.querySelector('[data-slot="skeleton"]')).toBeNull();
  act(() => vi.advanceTimersByTime(1));
  const cells = body.rows[0].cells;
  expect(cells[1]).toHaveClass('text-center');
  for (const [i, width] of ['w-4', 'w-7', 'w-4/5', 'w-16', 'w-20', 'w-12'].entries()) {
    expect(cells[i].querySelector('[data-slot="skeleton"]')).toHaveClass(width);
  }
  expect(body.rows[1].cells[2].querySelector('[data-slot="skeleton"]')).toHaveClass('w-3/5');
  expect(cells[6].querySelectorAll('[data-slot="skeleton"]')).toHaveLength(2);
  expect(cells[7].querySelectorAll('[data-slot="skeleton"]')).toHaveLength(2);
  rerender(table(false, 16));
  expect(frame).not.toHaveAttribute('aria-busy');
  expect(body.rows[0]).toHaveClass('surface-reveal');
  expect(body.rows[1].style.getPropertyValue('--reveal-delay')).toBe('20ms');
  expect(body.rows[15].style.getPropertyValue('--reveal-delay')).toBe('140ms');
  rerender(table(true, 16));
  expect(screen.getByText('Row 0').closest('tr')).toHaveClass('opacity-60', 'pointer-events-none');
  act(() => vi.advanceTimersByTime(300));
  expect(body.rows).toHaveLength(12);
  rerender(table(false, 3));
  rerender(table(true, 3));
  rerender(table(false, 3));
  expect(body.querySelector('.surface-reveal')).toBeNull();
  rerender(table(true, 0, 10, 0));
  expect(body.rows).toHaveLength(3);
  rerender(table(true, 0, 2, 0));
  expect(body.rows).toHaveLength(2);
  rerender(table(true, 0, 0, 0));
  expect(body.rows).toHaveLength(1);
});

it('fills viewport-stretched table frames with skeleton rows based on measured height', () => {
  vi.useFakeTimers();
  const callbacks = new Map<Element, () => void>();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private callback: () => void) {}
      observe(element: Element) {
        callbacks.set(element, this.callback);
      }
      unobserve(element: Element) {
        callbacks.delete(element);
      }
      disconnect() {}
    },
  );
  try {
    const data = Array.from({ length: 4 }, (_, i) => ({ id: String(i), name: 'Row ' + i }));
    const view = (loading: boolean, rows: SampleRow[], pageSize = 50, tableClassName?: string) => (
      <AppIntlProvider initialLocale='en-US'>
        <DataTable
          columns={columns}
          data={rows}
          page={1}
          pageSize={pageSize}
          total={100}
          loading={loading}
          skeletonDelayMs={0}
          tableClassName={tableClassName}
          onPageChange={vi.fn()}
        />
      </AppIntlProvider>
    );
    const { container, rerender } = render(view(true, []));
    const frame = container.querySelector<HTMLElement>('[data-slot="table-frame"]')!;
    const body = container.querySelector('tbody')!;
    const thead = container.querySelector('thead')!;
    expect(frame).toHaveClass('[&_[data-slot=table-container]]:overflow-y-hidden');

    // flex-1 frame with zero height falls back to default 10 rows
    frame.style.flexGrow = '1';
    Object.defineProperty(frame, 'clientHeight', { value: 0, configurable: true });
    act(() => callbacks.get(frame)?.());
    expect(body.rows).toHaveLength(10);

    // Tall desktop frame with fallback row/header heights (0 -> 41/53): ceil((820 - 41) / 53) = 15
    Object.defineProperty(frame, 'clientHeight', { value: 820, configurable: true });
    act(() => callbacks.get(frame)?.());
    expect(body.rows).toHaveLength(15);

    // Compact row density with measured header (40) & row height (40): ceil((820 - 40) / 40) = 20
    vi.spyOn(thead, 'getBoundingClientRect').mockReturnValue({ height: 40 } as DOMRect);
    const rectSpy = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: HTMLElement) {
        if (this.tagName === 'THEAD') return { height: 40 } as DOMRect;
        if (this.tagName === 'TR') return { height: 40 } as DOMRect;
        return { height: 0 } as DOMRect;
      });
    rerender(view(true, [], 50, '[&_tbody_td]:py-1'));
    expect(body.rows).toHaveLength(20);

    // Caps at 40 rows even on ultra-tall frames
    Object.defineProperty(frame, 'clientHeight', { value: 3000, configurable: true });
    act(() => callbacks.get(frame)?.());
    expect(body.rows).toHaveLength(40);

    // Respects smaller lastRowCount once real data has loaded
    rectSpy.mockRestore();
    rerender(view(false, data, 50));
    rerender(view(true, data, 50));
    expect(body.rows).toHaveLength(4);

    // Reverts when frame is no longer flex-growing
    frame.style.flexGrow = '0';
    act(() => callbacks.get(frame)?.());
    expect(body.rows).toHaveLength(4);
  } finally {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  }
});

it('matches optional version columns, retains the previous page and resets on target change', async () => {
  vi.useFakeTimers();
  const pending = deferred<unknown>();
  const loadVersions = vi
    .fn()
    .mockReturnValueOnce(pending.promise)
    .mockImplementation(() => new Promise(() => {}));
  const sheet = (datasetId: string, full: boolean) => (
    <AppIntlProvider initialLocale='en-US'>
      <AllVersionsSheet
        open
        datasetId={datasetId}
        loadVersions={loadVersions}
        onOpenChange={vi.fn()}
        showLocation={full}
        showReferenceYear={full}
        showDataType={full}
        renderActions={full ? () => null : undefined}
      />
    </AppIntlProvider>
  );
  const { rerender } = render(sheet('one', true));
  const body = document.querySelector('tbody')!;
  expect(body.rows[0]).toHaveClass('invisible');
  act(() => vi.advanceTimersByTime(299));
  expect(body.querySelector('[data-slot="skeleton"]')).toBeNull();
  act(() => vi.advanceTimersByTime(1));
  expect(body.rows[0].cells).toHaveLength(8);
  expect(body.rows[0].querySelectorAll('[data-slot="skeleton"]')).toHaveLength(9);
  await act(async () =>
    pending.resolve({ data: [{ id: 'one', version: '01.00.000', name: 'Old page' }], total: 60 }),
  );
  expect(body.rows[0]).toHaveClass('surface-reveal');
  fireEvent.click(screen.getByLabelText('Next page'));
  expect(screen.getByText('Old page').closest('tr')).toHaveClass('opacity-60');
  expect(screen.getByText('60 · 2 / 2')).toBeVisible();
  act(() => vi.advanceTimersByTime(300));
  expect(body.rows).toHaveLength(1);
  rerender(sheet('two', false));
  expect(screen.queryByText('Old page')).toBeNull();
  expect(body.rows[0].cells).toHaveLength(4);
  expect(screen.getAllByRole('columnheader')).toHaveLength(4);
});

it('clears the versions sheet when the selected revision changes on the same dataset', async () => {
  const loadVersions = vi
    .fn()
    .mockResolvedValueOnce({
      data: [{ id: 'same', version: '01.00.000', name: 'Previous revision' }],
      total: 5,
    })
    .mockReturnValueOnce(new Promise(() => {}));
  const sheet = (version: string) => (
    <AppIntlProvider initialLocale='en-US'>
      <AllVersionsSheet
        open
        datasetId='same'
        version={version}
        loadVersions={loadVersions}
        onOpenChange={vi.fn()}
      />
    </AppIntlProvider>
  );
  const { rerender } = render(sheet('01.00.000'));
  await screen.findByText('Previous revision');
  rerender(sheet('02.00.000'));
  expect(screen.queryByText('Previous revision')).toBeNull();
  expect(screen.getByText('0 · 1 / 1')).toBeVisible();
  expect(loadVersions).toHaveBeenLastCalledWith('same', 1, 50);
});
