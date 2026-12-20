import { DatasetOptionItems } from '@/features/datasets/shared/DatasetOptionItems';
import { Select, SelectContent, SelectTrigger, SelectValue } from '@/components/ui/select';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';
import { describe, it, expect } from 'vitest';
import {
  DatasetText,
  datasetOptionIntl,
  ReadingContext,
  ReadingMenu,
  readingName,
  translations,
  useDatasetReading,
  type ReadingChoice,
} from '@/features/datasets/shared/DatasetReading';

const row = (code: string, text: string) => ({ '@xml:lang': code, '#text': text });
const names = [row('en', 'Water'), row('zh', '水'), row('fr', 'Eau')];
const record = {
  names,
  info: { description: [row('de', ' '), null, row('zh', '-'), row('en', 'Drinking water')] },
};

function Reader({ data, initial }: { data: typeof record; initial?: ReadingChoice }) {
  const reading = useDatasetReading(data, initial);
  return (
    <ReadingContext.Provider value={reading}>
      <ReadingMenu {...reading} />
      <h1>{readingName([data.names], reading)}</h1>
      <dl>
        <div data-testid='name'>
          <DatasetText value={data.names} label='Name' />
        </div>
      </dl>
      <div data-testid='description'>
        <DatasetText value={data.info.description} />
      </div>
    </ReadingContext.Provider>
  );
}
const page = (data = record, initial?: ReadingChoice) => (
  <IntlProvider locale='en'>
    <Reader data={data} initial={initial} />
  </IntlProvider>
);
const menu = () => screen.getByRole('button', { name: /^Data language/ });
const rows = () =>
  Array.from(screen.getByTestId('name').querySelectorAll('[data-content-language]')).map(
    (row) => row.firstElementChild?.textContent,
  );

describe('Dataset reading language', () => {
  it('localizes controlled values without claiming a missing authored translation', async () => {
    const user = userEvent.setup();
    const data = { ...record, names: [row('en', 'Water')] };
    render(
      <IntlProvider locale='zh-CN' onError={() => {}}>
        <Reader data={data} />
      </IntlProvider>,
    );
    expect(within(screen.getByTestId('name')).getByTitle('English')).toHaveTextContent('en');
    await user.click(menu());
    expect(screen.getByRole('button', { name: '简体中文' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(screen.getByRole('button', { name: 'English' }));
    expect(within(screen.getByTestId('name')).queryByTitle('English')).toBeNull();
    const type = { id: 'pages.flow.view.modellingAndValidation.typeOfDataSet.productFlow' };
    expect(datasetOptionIntl('zh').formatMessage(type)).toBe('产品流');
    expect(datasetOptionIntl('es').formatMessage(type)).toBe('Product flow');
    expect(
      datasetOptionIntl('de').formatMessage({ id: 'unmapped', defaultMessage: 'Imported' }),
    ).toBe('Imported');
    expect(datasetOptionIntl('fr').formatMessage({ id: 'unmapped' })).toBe('unmapped');
  });
  it('changes translated options without replacing an unknown saved value', async () => {
    const user = userEvent.setup();
    const options = [
      {
        value: 'Product flow',
        id: 'pages.flow.view.modellingAndValidation.typeOfDataSet.productFlow',
        defaultMessage: 'Product flow',
      },
    ];
    render(
      <IntlProvider locale='en'>
        <Select value='Legacy'>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <DatasetOptionItems options={options} value='Legacy' language='zh' />
          </SelectContent>
        </Select>
      </IntlProvider>,
    );
    const trigger = screen.getByRole('combobox');
    expect(trigger).toHaveTextContent('Legacy');
    await user.click(trigger);
    expect(screen.getByRole('option', { name: 'Legacy' })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('option', { name: '产品流' })).toBeVisible();
  });
  it('uses populated languages across tabs, keeps the real fallback visible and never duplicates it', async () => {
    const user = userEvent.setup();
    const view = render(page());
    expect(rows()).toEqual(['Water']);
    expect(within(screen.getByTestId('name')).queryByText('English')).toBeNull();
    await user.click(menu());
    expect(screen.queryByText('Deutsch')).toBeNull();
    await user.click(screen.getByRole('button', { name: '简体中文' }));
    expect(screen.getByRole('heading')).toHaveTextContent('水');
    const description = within(screen.getByTestId('description'));
    expect(description.getByTitle('English')).toHaveTextContent('en');
    expect(description.getByText('Drinking water')).toBeVisible();
    await user.click(menu());
    await user.click(screen.getByRole('checkbox', { name: 'English' }));
    expect(rows()).toEqual(['水', 'Water']);
    expect(description.getAllByText('Drinking water')).toHaveLength(1);
    await user.click(
      within(screen.getByRole('group', { name: 'Comparison language' })).getByRole('checkbox', {
        name: 'Français',
      }),
    );
    expect(rows()).toEqual(['水', 'Water', 'Eau']);
    await user.click(
      within(screen.getByRole('dialog')).getAllByRole('button', { name: 'Français' })[0],
    );
    expect(rows()).toEqual(['Eau', 'Water', '水']);
    await user.click(menu());
    await user.click(screen.getByRole('checkbox', { name: 'English' }));
    expect(rows()).toEqual(['Eau', '水']);
    await user.click(screen.getByRole('checkbox', { name: '简体中文' }));
    await user.keyboard('{Escape}');
    expect(rows()).toEqual(['Eau']);
    const other = { ...record, names: [row('en', 'Air')] };
    view.rerender(page(other));
    expect(rows()).toEqual(['Air']);
    expect(screen.queryByRole('button', { name: /^Data language/ })).toBeNull();
  });
  it('preserves untagged text without inventing a language', () => {
    render(
      <IntlProvider locale='en'>
        <DatasetText value='Source note' />
      </IntlProvider>,
    );
    const value = screen.getByText('Source note');
    expect(value.closest('[data-content-language]')).not.toHaveAttribute('lang');
    expect(screen.queryByRole('button')).toBeNull();
  });
  it('offers the other translation when reading the interface language, and tolerates absent choices', async () => {
    const user = userEvent.setup();
    const data = { ...record, names: names.slice(0, 2) };
    render(
      <IntlProvider locale='zh-CN' onError={() => {}}>
        <Reader data={data} initial={{ primary: 'zh', compare: ['de', 'zh'] }} />
      </IntlProvider>,
    );
    expect(rows()).toEqual(['水']);
    await user.click(menu());
    await user.click(screen.getByRole('checkbox'));
    await user.keyboard('{Escape}');
    expect(rows()).toEqual(['水', 'Water']);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(translations(['', null, {}, row('de', '-')])).toEqual([]);
    expect(readingName(['Plain text', row('de', 'Luft')], { primary: 'fr' })).toBe(
      'Plain text; Luft',
    );
  });
});
