import WorkspaceRepeatedField from '@/components/WorkspaceForm/WorkspaceRepeatedField';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { Form } from 'antd';

jest.mock('umi', () => ({
  FormattedMessage: ({ defaultMessage }: any) => defaultMessage,
  useIntl: () => ({ formatMessage: ({ defaultMessage }: any) => defaultMessage }),
}));

const name = ['nested', 'items'];
async function setup(value: unknown, props: Record<string, unknown> = {}) {
  let form: any;
  const onChange = jest.fn();
  function Harness() {
    [form] = Form.useForm();
    return (
      <Form form={form} initialValues={{ nested: { items: value } }}>
        <WorkspaceRepeatedField name={name} onChange={onChange} {...props}>
          {(path) => <output data-testid='path'>{JSON.stringify(path)}</output>}
        </WorkspaceRepeatedField>
      </Form>
    );
  }
  let rendered: any;
  await act(async () => {
    rendered = render(<Harness />);
  });
  return { ...rendered, onChange, read: () => form.getFieldValue(name) };
}

describe('WorkspaceRepeatedField', () => {
  it('uses absolute singleton paths and promotes scalar values on add', async () => {
    const { read, onChange } = await setup({ text: 'first' });
    expect(screen.getByTestId('path')).toHaveTextContent(JSON.stringify(name));
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    });
    expect(read()).toEqual([{ text: 'first' }, {}]);
    expect(screen.getAllByTestId('path').map((item) => item.textContent)).toEqual([
      JSON.stringify([...name, 0]),
      JSON.stringify([...name, 1]),
    ]);
    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: 'Delete' })[0]);
    });
    expect(read()).toEqual([{}]);
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it.each([null, undefined, { text: 'existing' }])(
    'normalizes array-only input %p',
    async (value) => {
      const { read, onChange } = await setup(value, { arrayOnly: true });
      expect(read()).toEqual(value === null || value === undefined ? [] : [value]);
      expect(onChange).toHaveBeenCalledTimes(1);
      expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument();
    },
  );

  it('keeps an empty editor after removing the last array entry and supports custom labels', async () => {
    const { read, onChange } = await setup([{ text: 'existing' }], {
      arrayOnly: true,
      showEmptyEditor: true,
      addLabel: 'Add row',
      deleteLabel: 'Remove row',
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Remove row' }));
    });
    expect(read()).toEqual([]);
    expect(screen.getByTestId('path')).toHaveTextContent(JSON.stringify([...name, 0]));
    expect(screen.queryByRole('button', { name: 'Remove row' })).not.toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Add row' }));
    });
    expect(read()).toEqual([{}]);
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it.each([null, undefined])('does not retain empty singleton %p when adding', async (value) => {
    const { read } = await setup(value, { showEmptyEditor: true });
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    });
    expect(read()).toEqual([{}]);
  });

  it('removes a populated singleton in empty-editor mode', async () => {
    const { read } = await setup(false, { showEmptyEditor: true });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    });
    expect(read()).toEqual([]);
  });

  it('filters nullish array entries while preserving zero and false', async () => {
    const { read } = await setup([null, undefined, 0, false]);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    });
    expect(read()).toEqual([0, false, {}]);
  });
});
