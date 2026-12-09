import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ColumnDef } from '@tanstack/react-table';
import { describe, expect, it, vi } from 'vitest';

import { AppIntlProvider } from '@/app/providers/AppIntlProvider';
import { AllVersionsSheet } from '@/components/shared/AllVersionsSheet';
import { DataTable, nextSortOrder } from '@/components/shared/DataTable';
import {
  buildCascaderColumns,
  flattenTaxonomyPaths,
  TaxonomyCascader,
  type TaxonomyNode,
} from '@/components/shared/TaxonomyCascader';

type SampleRow = { id: string; name: string };

const columns: ColumnDef<SampleRow, unknown>[] = [
  { id: 'name', accessorKey: 'name', header: 'Name' },
];

function wrap(ui: React.ReactElement) {
  return render(<AppIntlProvider initialLocale='en-US'>{ui}</AppIntlProvider>);
}

describe('DataTable, AllVersionsSheet, and TaxonomyCascader', () => {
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
    const loadVersions = vi.fn().mockResolvedValueOnce([
      { id: 'd1', version: '01.00.000', name: 'Steel', modifiedAt: '2026-01-01' },
      { id: 'd1', version: '01.00.001' },
    ]);

    const view = wrap(
      <AllVersionsSheet
        open
        onOpenChange={vi.fn()}
        datasetId='d1'
        title='Steel'
        loadVersions={loadVersions}
        renderActions={(item) => <span>{`Open ${item.version}`}</span>}
      />,
    );

    expect(await screen.findByText('01.00.000')).toBeInTheDocument();
    expect(screen.getByText('Open 01.00.000')).toBeInTheDocument();

    // Empty versions without title or renderActions
    const loadEmpty = vi.fn().mockResolvedValueOnce([]);
    view.rerender(
      <AppIntlProvider initialLocale='en-US'>
        <AllVersionsSheet open onOpenChange={vi.fn()} datasetId='d2' loadVersions={loadEmpty} />
      </AppIntlProvider>,
    );
    await waitFor(() => expect(loadEmpty).toHaveBeenCalledWith('d2'));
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
});
