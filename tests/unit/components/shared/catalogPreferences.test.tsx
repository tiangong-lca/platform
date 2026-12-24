import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';
import { expect, it } from 'vitest';

import {
  adjustCatalogColumns,
  CatalogDisplayOptions,
  useCatalogPreferences,
} from '@/components/shared/CatalogPreferences';

function Catalog() {
  const prefs = useCatalogPreferences('fixture');
  const columns = adjustCatalogColumns(
    [{ id: 'name' }, { id: 'locationOfSupply' }, { id: 'actions' }],
    prefs.prefs,
  );
  return (
    <>
      <CatalogDisplayOptions {...prefs} />
      <output>{JSON.stringify(columns)}</output>
    </>
  );
}
function mount() {
  return render(
    <IntlProvider locale='en'>
      <Catalog />
    </IntlProvider>,
  );
}

it('persists only layout preferences and recovers from malformed storage', async () => {
  const key = 'catalog.layout.fixture';
  localStorage.setItem(key, 'bad');
  const user = userEvent.setup();
  const view = mount();
  await user.click(screen.getByRole('button', { name: 'Table settings' }));
  await user.click(screen.getByRole('checkbox', { name: 'Compact rows' }));
  fireEvent.change(screen.getByRole('slider', { name: 'Location Column width' }), {
    target: { value: '16' },
  });
  expect(screen.getByRole('status')).toHaveTextContent('"widthRem":16');
  await user.click(screen.getByRole('checkbox', { name: 'Reference year' }));
  await user.click(screen.getByRole('checkbox', { name: 'Location' }));
  expect(screen.getByRole('status')).not.toHaveTextContent('locationOfSupply');
  view.unmount();
  const stored = JSON.parse(localStorage.getItem(key)!);
  stored.widths.dataType = 90;
  stored.widths.index = 1;
  localStorage.setItem(key, JSON.stringify(stored));
  const next = mount();
  await user.click(screen.getByRole('button', { name: 'Table settings' }));
  expect(screen.getByRole('checkbox', { name: 'Compact rows' })).toBeChecked();
  expect(screen.getByRole('slider', { name: 'Location Column width' })).toBeDisabled();
  await user.click(screen.getByRole('checkbox', { name: 'Location' }));
  expect(screen.getByRole('status')).toHaveTextContent('"widthRem":16');
  await user.click(screen.getByRole('button', { name: 'Reset' }));
  expect(screen.getByRole('checkbox', { name: 'Compact rows' })).not.toBeChecked();
  expect(screen.getByRole('status')).not.toHaveTextContent('widthRem');
  next.unmount();
  localStorage.removeItem(key);
  mount();
  expect(screen.getByRole('status')).toHaveTextContent('locationOfSupply');
});

it('retains identity and actions ahead of optional columns at intermediate widths', () => {
  const columns = ['index', 'name', 'referenceYear', 'locationOfSupply', 'version', 'actions'].map(
    (id) => ({ id, meta: { widthRem: 8 } }),
  );
  const prefs = { compact: false, hidden: [], widths: {} };
  expect(adjustCatalogColumns(columns, prefs, 32).map((col) => col.id)).toEqual([
    'name',
    'locationOfSupply',
    'version',
    'actions',
  ]);
  expect(adjustCatalogColumns(columns, prefs, 24).map((col) => col.id)).toEqual([
    'name',
    'version',
    'actions',
  ]);
  expect(
    adjustCatalogColumns(columns, { ...prefs, widths: { referenceYear: 10 } }, 34).map(
      (col) => col.id,
    ),
  ).toEqual(['name', 'referenceYear', 'version', 'actions']);
  expect(adjustCatalogColumns(columns, prefs, 48)).toHaveLength(6);
});

it('shows only toggles for columns present in the current table', async () => {
  function ScopedCatalog() {
    const prefs = useCatalogPreferences('scoped');
    return (
      <CatalogDisplayOptions
        {...prefs}
        columns={[
          { id: 'index' },
          { id: 'name' },
          { id: 'version' },
          { id: 'modifiedAt' },
          { id: 'actions' },
        ]}
      />
    );
  }
  const user = userEvent.setup();
  render(
    <IntlProvider locale='en'>
      <ScopedCatalog />
    </IntlProvider>,
  );
  await user.click(screen.getByRole('button', { name: 'Table settings' }));
  expect(screen.getByRole('checkbox', { name: 'Index' })).toBeInTheDocument();
  expect(screen.getByRole('checkbox', { name: 'Updated at' })).toBeInTheDocument();
  expect(screen.queryByRole('checkbox', { name: 'Location' })).not.toBeInTheDocument();
  expect(screen.queryByRole('checkbox', { name: 'Reference year' })).not.toBeInTheDocument();
  expect(screen.queryByRole('checkbox', { name: 'Type of data set' })).not.toBeInTheDocument();
});

it('distributes extra viewport width proportionally with caps and keeps user-resized columns fixed', () => {
  const columns = [
    { id: 'index', meta: { widthRem: 3.25 } },
    { id: 'name', meta: { minWidthRem: 14.75, growWeight: 3 } },
    { id: 'location', meta: { widthRem: 7.5, maxWidthRem: 14, growWeight: 1.5 } },
    { id: 'modifiedAt', meta: { widthRem: 7.25, maxWidthRem: 9.5, growWeight: 0.5 } },
    { id: 'actions', meta: { widthRem: 7.5 } },
  ];
  const prefs = { compact: false, hidden: [], widths: {} };
  const widthOf = (list: ReturnType<typeof adjustCatalogColumns>, id: string) =>
    (list.find((col) => col.id === id)?.meta as { widthRem?: number } | undefined)?.widthRem;

  // Tight viewport (no extra room beyond preferred base total = 47.5rem)
  const tight = adjustCatalogColumns(columns, prefs, 46);
  expect(widthOf(tight, 'location')).toBe(7.5);
  expect(widthOf(tight, 'modifiedAt')).toBe(7.25);

  // Medium viewport (+10rem extra shared across weights 3 + 1.5 + 0.5 = 5)
  const medium = adjustCatalogColumns(columns, prefs, 57.5);
  expect(widthOf(medium, 'name')).toBeUndefined();
  expect(widthOf(medium, 'index')).toBe(3.25);
  expect(widthOf(medium, 'actions')).toBe(7.5);
  expect(widthOf(medium, 'location')).toBe(10.5);
  expect(widthOf(medium, 'modifiedAt')).toBe(8.25);

  // Wide viewport clamps capped columns at maxWidthRem and honors user-resized width
  const wide = adjustCatalogColumns(columns, { ...prefs, widths: { location: 9 } }, 120);
  expect(widthOf(wide, 'name')).toBeUndefined();
  expect(widthOf(wide, 'location')).toBe(9);
  expect(widthOf(wide, 'modifiedAt')).toBe(9.5);
  expect(widthOf(wide, 'index')).toBe(3.25);
  expect(widthOf(wide, 'actions')).toBe(7.5);

  // Unknown fluid column without minWidthRem uses fallback base
  const minimal = adjustCatalogColumns([{ id: 'name' }], prefs, 60);
  expect(widthOf(minimal, 'name')).toBeUndefined();
});
