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
