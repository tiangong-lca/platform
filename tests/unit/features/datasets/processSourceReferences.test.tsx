import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  refresh: vi.fn(),
  error: vi.fn(),
  selection: undefined as undefined | ((value: TidasReferenceValue) => void),
}));
vi.mock('@/features/datasets/shared/datasetOptions', () => ({
  refreshReferenceToLatest: mocks.refresh,
}));
vi.mock('sonner', () => ({ toast: { error: mocks.error } }));
vi.mock('@/features/datasets/sources/SourcePickerDialog', () => ({
  SourcePickerDialog: ({ open, onSelect, onClose }: any) => {
    if (open) mocks.selection = onSelect;
    return open ? (
      <button
        type='button'
        onClick={() => {
          onSelect({
            '@refObjectId': 'selected',
            '@version': '03.00.000',
            '@type': 'source data set',
            'common:shortDescription': [{ '@xml:lang': 'en', '#text': 'Selected source' }],
          });
          onClose();
        }}
      >
        Pick exact source
      </button>
    ) : null;
  },
}));
import { AppIntlProvider } from '@/app/providers/AppIntlProvider';
import {
  ProcessSourceReferencesField,
  ProcessSourceReferencesView,
  updateExchangeSources,
} from '@/features/datasets/processes/ProcessSourceReferencesField';
import type { TidasReferenceValue } from '@/components/shared/ReferencePickerField';
import type { ReferenceItem } from '@/services/general/data';
const source = (id: string, version = '01.00.000'): ReferenceItem => ({
  '@refObjectId': id,
  '@version': version,
  '@type': 'source data set',
  '@uri': `opaque/${id}.xml`,
  'common:shortDescription': [{ '@xml:lang': 'en', '#text': `Evidence ${id}` }],
});
function Harness({
  initial,
  disabled = false,
}: {
  initial: TidasReferenceValue[];
  disabled?: boolean;
}) {
  const [value, setValue] = useState(initial);
  return (
    <AppIntlProvider initialLocale='en-US'>
      <ProcessSourceReferencesField
        value={value}
        label='Sources'
        onChange={setValue}
        disabled={disabled}
      />
      <output data-testid='snapshot'>{JSON.stringify(value)}</output>
      <button type='button' onClick={() => setValue([source('reset')])}>
        Replace all
      </button>
    </AppIntlProvider>
  );
}
const rows = () => Array.from(document.querySelectorAll<HTMLElement>('[data-source-row-index]'));
const snapshot = () =>
  JSON.parse(screen.getByTestId('snapshot').textContent!) as TidasReferenceValue[];
beforeEach(() => {
  vi.clearAllMocks();
  mocks.refresh.mockResolvedValue(source('a', '01.00.002'));
});

describe('per-row Process and exchange source references', () => {
  it('keeps the unchanged control and every sibling exact identity and URI when one source is refreshed', async () => {
    const user = userEvent.setup();
    const initial = [source('a'), source('b', '02.01.003')];
    render(<Harness initial={initial} />);
    expect(snapshot()).toEqual(initial);
    await user.click(within(rows()[0]).getByRole('button', { name: 'Update Reference' }));
    expect(snapshot()).toEqual([source('a', '01.00.002'), initial[1]]);
    expect(mocks.refresh).toHaveBeenCalledWith('sources', initial[0]);
  });
  it('replaces, clears, adds and deletes one row without truncating or reordering its siblings', async () => {
    const user = userEvent.setup();
    const initial = [source('a'), source('b', '02.00.001')];
    render(<Harness initial={initial} />);
    await user.click(within(rows()[0]).getByRole('button', { name: 'Reselect' }));
    await user.click(screen.getByRole('button', { name: 'Pick exact source' }));
    expect(snapshot()[0]['@refObjectId']).toBe('selected');
    expect(snapshot()[0]['@version']).toBe('03.00.000');
    expect(snapshot()[1]).toEqual(initial[1]);
    await user.click(within(rows()[0]).getByRole('button', { name: 'Clear' }));
    expect(snapshot()).toEqual([initial[1]]);
    await user.click(screen.getByRole('button', { name: 'Add source' }));
    expect(snapshot()).toEqual([initial[1]]);
    await user.click(screen.getByRole('button', { name: 'Pick exact source' }));
    expect(snapshot().map((ref) => ref['@refObjectId'])).toEqual(['b', 'selected']);
    await user.click(within(rows()[0]).getByRole('button', { name: 'Clear' }));
    expect(snapshot().map((ref) => ref['@refObjectId'])).toEqual(['selected']);
    await user.click(within(rows()[0]).getByRole('button', { name: 'Clear' }));
    expect(snapshot()).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Add source' }));
    expect(snapshot()).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Pick exact source' }));
    expect(snapshot()).toHaveLength(1);
    expect(snapshot()[0]['@refObjectId']).toBe('selected');
  });
  it('provides a separate delete action only for a pre-existing empty reference row', async () => {
    const user = userEvent.setup();
    render(<Harness initial={[{}]} />);
    expect(within(rows()[0]).queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete Sources 1' }));
    expect(snapshot()).toEqual([]);
  });
  it('allows the first selection without persisting an empty placeholder', async () => {
    const user = userEvent.setup();
    render(<Harness initial={[]} />);
    await user.click(screen.getByRole('button', { name: 'Select' }));
    await user.click(screen.getByRole('button', { name: 'Pick exact source' }));
    expect(snapshot()).toHaveLength(1);
  });
  it('follows the same reference when an earlier row is removed while its refresh is pending', async () => {
    const user = userEvent.setup();
    let resolve!: (value: TidasReferenceValue) => void;
    mocks.refresh.mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      }),
    );
    render(<Harness initial={[source('a'), source('b'), source('c')]} />);
    await user.click(within(rows()[1]).getByRole('button', { name: 'Update Reference' }));
    await user.click(within(rows()[0]).getByRole('button', { name: 'Clear' }));
    await act(async () => resolve(source('b', '02.00.000')));
    expect(snapshot()).toEqual([source('b', '02.00.000'), source('c')]);
  });
  it.each(['delete', 'replace', 'external', 'disabled'] as const)(
    'ignores the refresh after its target is %s',
    async (mode) => {
      const user = userEvent.setup();
      let resolve!: (value: TidasReferenceValue) => void;
      mocks.refresh.mockReturnValueOnce(
        new Promise((done) => {
          resolve = done;
        }),
      );
      const initial = [source('a'), source('b')];
      const view = render(<Harness initial={initial} />);
      await user.click(within(rows()[0]).getByRole('button', { name: 'Update Reference' }));
      if (mode === 'delete')
        await user.click(within(rows()[0]).getByRole('button', { name: 'Clear' }));
      if (mode === 'replace') {
        await user.click(within(rows()[0]).getByRole('button', { name: 'Reselect' }));
        await user.click(screen.getByRole('button', { name: 'Pick exact source' }));
      }
      if (mode === 'external')
        await user.click(screen.getByRole('button', { name: 'Replace all' }));
      if (mode === 'disabled') view.rerender(<Harness initial={initial} disabled />);
      await act(async () => resolve(source('a', '09.00.000')));
      expect(mocks.error).not.toHaveBeenCalled();
      expect(snapshot().some((ref) => ref['@version'] === '09.00.000')).toBe(false);
    },
  );
  it('ignores refresh completion after the source field unmounts', async () => {
    const user = userEvent.setup();
    let resolve!: (value: TidasReferenceValue) => void;
    mocks.refresh.mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      }),
    );
    const changed = vi.fn();
    const view = render(
      <AppIntlProvider initialLocale='en-US'>
        <ProcessSourceReferencesField value={[source('a')]} label='Sources' onChange={changed} />
      </AppIntlProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'Update Reference' }));
    view.unmount();
    await act(async () => resolve(source('a', '09.00.000')));
    expect(changed).not.toHaveBeenCalled();
  });
  it('ignores picker completions for removed or disabled rows', async () => {
    const user = userEvent.setup();
    const initial = [source('a'), source('b')];
    const view = render(<Harness initial={initial} />);
    await user.click(within(rows()[0]).getByRole('button', { name: 'Reselect' }));
    const old = mocks.selection!;
    await user.click(within(rows()[0]).getByRole('button', { name: 'Clear' }));
    act(() => old(source('unexpected')));
    expect(snapshot()).toEqual([initial[1]]);
    await user.click(within(rows()[0]).getByRole('button', { name: 'Reselect' }));
    const pending = mocks.selection!;
    view.rerender(<Harness initial={initial} disabled />);
    act(() => pending(source('unexpected')));
    expect(snapshot()).toEqual([initial[1]]);
  });
  it('uses the newest request for a row and preserves a concurrent edit to another row', async () => {
    const user = userEvent.setup();
    let first!: (value: TidasReferenceValue) => void;
    let second!: (value: TidasReferenceValue) => void;
    mocks.refresh
      .mockReturnValueOnce(
        new Promise((done) => {
          first = done;
        }),
      )
      .mockReturnValueOnce(
        new Promise((done) => {
          second = done;
        }),
      );
    render(<Harness initial={[source('a'), source('b'), source('c')]} />);
    await user.click(within(rows()[1]).getByRole('button', { name: 'Update Reference' }));
    await user.click(within(rows()[0]).getByRole('button', { name: 'Clear' }));
    await user.click(within(rows()[0]).getByRole('button', { name: 'Update Reference' }));
    await user.click(within(rows()[1]).getByRole('button', { name: 'Reselect' }));
    await user.click(screen.getByRole('button', { name: 'Pick exact source' }));
    await act(async () => second(source('b', '03.00.000')));
    await act(async () => first(source('b', '02.00.000')));
    expect(snapshot()).toEqual([
      source('b', '03.00.000'),
      expect.objectContaining({ '@refObjectId': 'selected', '@version': '03.00.000' }),
    ]);
  });
  it.each([null, new Error('unavailable')])(
    'retains sources and reports a current refresh failure (%s)',
    async (response) => {
      const user = userEvent.setup();
      if (response instanceof Error) mocks.refresh.mockRejectedValueOnce(response);
      else mocks.refresh.mockResolvedValueOnce(response);
      const initial = [source('a'), source('b')];
      render(<Harness initial={initial} />);
      await user.click(within(rows()[0]).getByRole('button', { name: 'Update Reference' }));
      expect(snapshot()).toEqual(initial);
      expect(mocks.error).toHaveBeenCalledWith('Action failed');
    },
  );
  it('renders every read-only source and its exact version, with an explicit empty value', () => {
    const view = render(
      <AppIntlProvider initialLocale='en-US'>
        <ProcessSourceReferencesView value={[source('a'), source('b', '02.00.000')]} />
      </AppIntlProvider>,
    );
    expect(screen.getByText('Evidence a')).toBeInTheDocument();
    expect(screen.getByText('Evidence b')).toBeInTheDocument();
    const version = screen.getByText('02.00.000');
    expect(version).toBeVisible();
    expect(within(version).getByTitle('b')).toHaveTextContent('b');
    view.rerender(
      <AppIntlProvider initialLocale='en-US'>
        <ProcessSourceReferencesView value={[{}]} />
      </AppIntlProvider>,
    );
    expect(rows()).toHaveLength(1);
    view.rerender(<ProcessSourceReferencesView value={[]} />);
    expect(screen.getByText('—')).toBeInTheDocument();
  });
  it('applies source changes to the current exchange without overwriting sibling edits or reviving a closed editor', () => {
    const current = {
      meanAmount: '7',
      referenceToVariable: 'updated_variable',
      generalComment: [{ '@xml:lang': 'en', '#text': 'edited while loading' }],
      referencesToDataSource: {
        referenceToDataSource: [source('a')],
        'common:other': 'retained raw metadata',
      },
    };
    const updated = updateExchangeSources(current, [source('b', '02.00.000')]);
    expect(updated).toEqual({
      ...current,
      referencesToDataSource: {
        ...current.referencesToDataSource,
        referenceToDataSource: [source('b', '02.00.000')],
      },
    });
    expect(current.referencesToDataSource.referenceToDataSource).toEqual([source('a')]);
    expect(updateExchangeSources(null, [source('b')])).toBeNull();
  });
});
