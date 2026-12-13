import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import { AppIntlProvider } from '@/app/providers/AppIntlProvider';
import {
  ProcessVariableParametersForm,
  ProcessVariableParametersView,
  type ProcessVariableParameter,
} from '@/features/datasets/processes/ProcessVariableParameters';
import { genProcessFromData, genProcessJsonOrdered } from '@/services/processes/util';

type Value = ProcessVariableParameter | ProcessVariableParameter[] | undefined;
const first = {
  '@name': 'factor',
  formula: 'a * 2',
  meanValue: 0,
  minimumValue: '-1',
  maximumValue: 5,
  uncertaintyDistributionType: 'normal',
  relativeStandardDeviation95In: '1.25',
  comment: [
    { '@xml:lang': 'en', '#text': 'Original comment' },
    { '@xml:lang': 'de', '#text': 'Originaler Kommentar' },
  ],
  retainedExtension: { unit: 'kg', nested: [1, 2] },
};
function Harness({ initial, disabled = false }: { initial: Value; disabled?: boolean }) {
  const [value, setValue] = useState(initial);
  return (
    <AppIntlProvider initialLocale='en-US'>
      <ProcessVariableParametersForm value={value} onChange={setValue} disabled={disabled} />
      <output data-testid='variables'>{JSON.stringify(value)}</output>
    </AppIntlProvider>
  );
}
const snapshot = () => JSON.parse(screen.getByTestId('variables').textContent!) as Value;
const rows = () => Array.from(document.querySelectorAll<HTMLElement>('[data-variable-index]'));

describe('Process variable parameter authoring and readback', () => {
  it('keeps singleton shape, zero values, unknown fields and raw comments when another field changes', () => {
    const initial = {
      ...first,
      comment: { '@xml:lang': 'en', '#text': 'Singleton comment' },
      uncertaintyDistributionType: 'retained legacy type',
    };
    render(<Harness initial={initial} />);
    expect(screen.getByLabelText('Mean value')).toHaveValue('0');
    fireEvent.change(screen.getByLabelText('Formula'), { target: { value: 'factor + 3' } });
    expect(snapshot()).toEqual({ ...initial, formula: 'factor + 3' });
    expect(Array.isArray(snapshot())).toBe(false);
    expect(
      screen.getByRole('combobox', { name: 'Uncertainty distribution type' }),
    ).toHaveTextContent('retained legacy type');
  });
  it('edits every variable field and multilingual comment without changing another parameter, then serializes the complete result', async () => {
    const user = userEvent.setup();
    const second = {
      '@name': 'untouched',
      formula: 'factor - 2',
      meanValue: '9',
      retainedExtension: { source: 'exact original' },
    };
    const raw = {
      processInformation: {
        mathematicalRelations: {
          variableParameter: [structuredClone(first), structuredClone(second)],
        },
      },
    };
    const form = genProcessFromData(raw);
    render(<Harness initial={form.processInformation.mathematicalRelations?.variableParameter} />);
    const firstRow = within(rows()[0]);
    const changes = [
      ['Name of variable', 'updated_factor'],
      ['Formula', '3 * 7'],
      ['Mean value', '0'],
      ['Minimum value', '-2'],
      ['Maximum value', '12'],
      ['Relative standard deviation (95%) in %', '2.5'],
    ] as const;
    fireEvent.change(firstRow.getByLabelText('Mean value'), { target: { value: '1' } });
    for (const [label, value] of changes)
      fireEvent.change(firstRow.getByLabelText(label), { target: { value } });
    await user.click(firstRow.getByRole('combobox', { name: 'Uncertainty distribution type' }));
    await user.click(screen.getByRole('option', { name: 'Triangular' }));
    fireEvent.change(firstRow.getByRole('textbox', { name: 'Comment, units, defaults' }), {
      target: { value: 'Edited English comment' },
    });
    const updated = snapshot() as ProcessVariableParameter[];
    expect(updated[0]).toMatchObject({
      '@name': 'updated_factor',
      formula: '3 * 7',
      meanValue: '0',
      minimumValue: '-2',
      maximumValue: '12',
      uncertaintyDistributionType: 'triangular',
      relativeStandardDeviation95In: '2.5',
      retainedExtension: first.retainedExtension,
    });
    expect(updated[0].comment).toEqual([
      { '@xml:lang': 'en', '#text': 'Edited English comment' },
      first.comment[1],
    ]);
    expect(updated[1]).toMatchObject(second);
    const saved = genProcessJsonOrdered('11111111-1111-4111-8111-111111111111', {
      ...form,
      processInformation: {
        ...form.processInformation,
        mathematicalRelations: {
          ...form.processInformation.mathematicalRelations,
          variableParameter: updated,
        },
      },
    }).processDataSet.processInformation.mathematicalRelations.variableParameter;
    expect(saved).toMatchObject(updated);
    expect(raw.processInformation.mathematicalRelations.variableParameter).toEqual([first, second]);
  });
  it('adds and removes complete parameters without collapsing a remaining array or losing edited data', async () => {
    const user = userEvent.setup();
    render(<Harness initial={undefined} />);
    expect(rows()).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Add Variable / parameter' }));
    expect(rows()).toHaveLength(1);
    fireEvent.change(within(rows()[0]).getByLabelText('Name of variable'), {
      target: { value: 'first' },
    });
    await user.click(screen.getByRole('button', { name: 'Add Variable / parameter' }));
    fireEvent.change(within(rows()[1]).getByLabelText('Name of variable'), {
      target: { value: 'second' },
    });
    await user.click(
      within(rows()[0]).getByRole('button', { name: 'Delete Variable / parameter 1' }),
    );
    expect(snapshot()).toEqual([{ '@name': 'second' }]);
    fireEvent.change(screen.getByLabelText('Formula'), { target: { value: '2 + 3' } });
    expect(snapshot()).toEqual([{ '@name': 'second', formula: '2 + 3' }]);
    await user.click(screen.getByRole('button', { name: 'Delete Variable / parameter 1' }));
    expect(snapshot()).toEqual([]);
  });
  it('supports adding to and deleting an existing singleton and clearing a distribution explicitly', async () => {
    const user = userEvent.setup();
    render(<Harness initial={first} />);
    await user.click(screen.getByRole('combobox', { name: 'Uncertainty distribution type' }));
    await user.click(screen.getByRole('option', { name: '—' }));
    expect((snapshot() as ProcessVariableParameter).uncertaintyDistributionType).toBe('');
    await user.click(screen.getByRole('button', { name: 'Add Variable / parameter' }));
    expect(snapshot()).toEqual([{ ...first, uncertaintyDistributionType: '' }, {}]);
  });
  it('disables authoring controls while a transaction owns the form', () => {
    render(<Harness initial={[first]} disabled />);
    for (const control of screen.getAllByRole('textbox')) expect(control).toBeDisabled();
    expect(screen.getByRole('combobox', { name: 'Uncertainty distribution type' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Add Variable / parameter' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Delete Variable / parameter 1' })).toBeDisabled();
  });
  it('reads every defined field with localized uncertainty, zero and multilingual comments', async () => {
    const user = userEvent.setup();
    render(
      <AppIntlProvider initialLocale='en-US'>
        <ProcessVariableParametersView
          value={[
            first,
            { '@name': 'legacy', uncertaintyDistributionType: 'retained type', formula: null },
          ]}
          lang='en'
        />
      </AppIntlProvider>,
    );
    const firstRow = within(rows()[0]);
    for (const value of ['factor', 'a * 2', '0', '-1', '5', '1.25', 'Normal', 'Original comment'])
      expect(firstRow.getByText(value)).toBeInTheDocument();
    await user.click(firstRow.getByRole('button', { name: 'All languages' }));
    expect(firstRow.getByText('Originaler Kommentar')).toBeInTheDocument();
    expect(within(rows()[1]).getByText('retained type')).toBeInTheDocument();
  });
  it('shows an explicit empty read-only value', () => {
    render(
      <AppIntlProvider initialLocale='en-US'>
        <ProcessVariableParametersView value={undefined} lang='en' />
      </AppIntlProvider>,
    );
    expect(screen.getByText('—')).toBeInTheDocument();
  });
});
