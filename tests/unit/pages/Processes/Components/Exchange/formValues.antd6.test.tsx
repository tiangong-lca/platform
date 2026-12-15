import ProcessExchangeCreate from '@/pages/Processes/Components/Exchange/create';
import ProcessExchangeEdit from '@/pages/Processes/Components/Exchange/edit';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

let mockForm: {
  setFieldsValue: (values: Record<string, unknown>) => void;
  getFieldValue: (name: string) => unknown;
};
let mockImmediateReference: unknown;
const mockFinishResult = jest.fn();

const mockSelectedReference = {
  '@refObjectId': '00000000-0000-4000-8000-000000000001',
  '@version': '01.01.002',
  'common:shortDescription': [
    { '@xml:lang': 'zh', '#text': '测试流' },
    { '@xml:lang': 'en', '#text': 'Test flow' },
  ],
};

jest.mock('umi', () => ({
  FormattedMessage: ({ defaultMessage, id }: any) => defaultMessage ?? id,
  useIntl: () => ({ formatMessage: ({ defaultMessage, id }: any) => defaultMessage ?? id }),
}));
jest.mock('@/pages/Utils', () => ({ getRules: () => [] }));
jest.mock('@/pages/Processes/sdkValidationUi', () => ({
  getSdkSuggestedFixMessage: () => '',
  resolveRequiredValidationMessage: () => '',
}));
jest.mock('@/components/LangTextItem/form', () => () => null);
jest.mock('@/components/LocationTextItem/codeSelect', () => () => null);
jest.mock('@/components/UnitConvert', () => () => null);
jest.mock('@/pages/Sources/Components/select/form', () => () => null);
jest.mock('@/components/ToolBarButton', () => ({ onClick }: any) => (
  <button type='button' onClick={onClick}>
    Open exchange
  </button>
));

// Keep the real ProForm lifecycle and antd store; replace only network-backed
// selectors and unrelated form controls.
jest.mock('@ant-design/pro-components', () => {
  const { ProForm } = jest.requireActual('@ant-design/pro-components');
  return {
    ProForm: (props: any) => (
      <ProForm
        {...props}
        onFinish={async (values: unknown) => {
          const result = await props.onFinish(values);
          mockFinishResult(result);
          return result;
        }}
        onInit={(_: unknown, form: typeof mockForm) => {
          mockForm = form;
        }}
      />
    ),
  };
});

jest.mock('@/pages/Flows/Components/select/form', () => {
  const { Form, Input } = jest.requireActual('antd');
  return ({ name, formRef, onData }: any) => (
    <>
      <button
        type='button'
        onClick={() => {
          void Promise.resolve().then(async () => {
            await formRef.current.setFieldValue(name, mockSelectedReference);
            mockImmediateReference = formRef.current.getFieldsValue().referenceToFlowDataSet;
            onData();
          });
        }}
      >
        Select flow
      </button>
      <Form.Item name={[...name, '@refObjectId']}>
        <Input />
      </Form.Item>
      <Form.Item name={[...name, '@version']}>
        <Input />
      </Form.Item>
      <Form.List name={[...name, 'common:shortDescription']}>
        {(fields: Array<{ key: number; name: number }>) =>
          fields.map((field) => (
            <div key={field.key}>
              <Form.Item name={[field.name, '@xml:lang']}>
                <Input />
              </Form.Item>
              <Form.Item name={[field.name, '#text']}>
                <Input />
              </Form.Item>
            </div>
          ))
        }
      </Form.List>
    </>
  );
});

it('checks the entire grouped input and saves both exact quantities', async () => {
  const onData = jest.fn();
  render(<ProcessExchangeCreate direction='input' lang='en' onData={onData} showRules />);
  fireEvent.click(screen.getByRole('button', { name: 'Open exchange' }));
  const mean = await screen.findByLabelText('Mean amount');
  for (const digit of '1,234,5678') {
    fireEvent.change(mean, { target: { value: (mean as HTMLInputElement).value + digit } });
  }
  expect(mean).toHaveValue('1,234,5678');
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await screen.findAllByText('pages.process.exchange.amountFormat');
  expect(onData).not.toHaveBeenCalled();
  fireEvent.change(mean, { target: { value: '717,389.3835' } });
  expect(screen.getByLabelText('Resulting amount')).toHaveValue('717,389.3835');
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() =>
    expect(onData).toHaveBeenCalledWith(
      expect.objectContaining({ meanAmount: '717389.3835', resultingAmount: '717389.3835' }),
    ),
  );
});

it('trims padded decimals on save and still catches unparameterized amount conflicts', async () => {
  const onData = jest.fn();
  mockFinishResult.mockClear();
  render(<ProcessExchangeCreate direction='input' lang='en' onData={onData} showRules />);
  fireEvent.click(screen.getByRole('button', { name: 'Open exchange' }));
  const mean = await screen.findByLabelText('Mean amount');
  const variable = screen.getByLabelText('Variable');
  const result = screen.getByLabelText('Resulting amount');
  fireEvent.change(variable, { target: { value: 'factor' } });
  fireEvent.change(mean, { target: { value: ' 717389.3835 ' } });
  fireEvent.change(result, { target: { value: '999' } });
  fireEvent.change(variable, { target: { value: '' } });
  expect(await screen.findByText('pages.process.exchange.amountConflict')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(mockFinishResult).toHaveBeenCalledWith(false));
  expect(onData).not.toHaveBeenCalled();
  expect(result).toHaveValue('999');
  fireEvent.change(result, { target: { value: ' 717389.3835 ' } });
  expect(screen.queryByText('pages.process.exchange.amountConflict')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(mockFinishResult).toHaveBeenCalledWith(true));
  expect(onData).toHaveBeenCalledTimes(1);
  expect(onData).toHaveBeenCalledWith(
    expect.objectContaining({ meanAmount: '717389.3835', resultingAmount: '717389.3835' }),
  );
});

it.each([
  {
    variable: '',
    mean: '717,389.3835',
    result: '717,389.3835',
    expectedMean: '-1234.0000000000000001',
  },
  { variable: 'x', mean: 0, result: '12,34', expectedMean: 0 },
])(
  'preserves invalid output until an explicit correction (variable "$variable")',
  async ({ variable, mean, result, expectedMean }) => {
    const onData = jest.fn();
    render(
      <ProcessExchangeEdit
        id='0'
        data={[
          {
            '@dataSetInternalID': '0',
            exchangeDirection: 'Output',
            referenceToVariable: variable,
            meanAmount: mean,
            resultingAmount: result,
          },
        ]}
        lang='en'
        buttonType='text'
        setViewDrawerVisible={jest.fn()}
        onData={onData}
        showRules={false}
        autoOpen
      />,
    );
    const output = await screen.findByLabelText('Resulting amount');
    expect(output).toHaveValue(result);
    expect(mockForm.getFieldValue('meanAmount')).toBe(mean);
    const save = screen.getByRole('button', { name: 'Save' });
    fireEvent.click(save);
    await screen.findAllByText('pages.process.exchange.amountFormat');
    expect(onData).not.toHaveBeenCalled();
    expect(output).toHaveValue(result);
    fireEvent.change(output, { target: { value: '-1,234.0000000000000001' } });
    fireEvent.click(save);
    await waitFor(() =>
      expect(onData).toHaveBeenCalledWith([
        expect.objectContaining({
          meanAmount: expectedMean,
          resultingAmount: '-1234.0000000000000001',
        }),
      ]),
    );
  },
);

it.each(['create', 'edit'] as const)(
  '%s saves multilingual flow names selected last without another field change',
  async (mode) => {
    const onData = jest.fn();
    const otherExchange = { '@dataSetInternalID': '1', exchangeDirection: 'Output', meanAmount: 2 };
    if (mode === 'create') {
      render(<ProcessExchangeCreate direction='input' lang='en' onData={onData} />);
      fireEvent.click(screen.getByRole('button', { name: 'Open exchange' }));
    } else {
      render(
        <ProcessExchangeEdit
          id='0'
          data={[{ '@dataSetInternalID': '0', exchangeDirection: 'Input' }, otherExchange]}
          lang='en'
          buttonType='text'
          setViewDrawerVisible={jest.fn()}
          onData={onData}
          showRules={false}
          autoOpen
        />,
      );
    }
    await screen.findByRole('button', { name: 'Select flow' });
    await act(async () => {
      mockForm.setFieldsValue({ meanAmount: 1, resultingAmount: 1 });
      fireEvent.click(screen.getByRole('button', { name: 'Select flow' }));
    });
    // Reproduce the actual antd 6 boundary, rather than mocking away the race.
    expect(mockImmediateReference).toEqual({
      ...mockSelectedReference,
      'common:shortDescription': [],
    });
    expect(await screen.findByDisplayValue('测试流')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    const expectedExchange = expect.objectContaining({
      referenceToFlowDataSet: mockSelectedReference,
      meanAmount: 1,
      resultingAmount: 1,
    });
    await waitFor(() => {
      expect(onData).toHaveBeenCalledWith(
        mode === 'create' ? expectedExchange : [expectedExchange, otherExchange],
      );
    });
  },
);

it.each([
  ['input', 'Input', 'Output'],
  ['output', 'Output', 'Input'],
])(
  'defaults to %s on first open and restores it after reopening',
  async (direction, expected, other) => {
    const onData = jest.fn();
    render(<ProcessExchangeCreate direction={direction} lang='en' onData={onData} />);
    fireEvent.click(screen.getByRole('button', { name: 'Open exchange' }));
    await screen.findByRole('button', { name: 'Select flow' });
    expect(mockForm.getFieldValue('exchangeDirection')).toBe(expected);
    expect(screen.getByText(expected, { exact: true })).toBeVisible();

    const directionInput = screen.getByRole('combobox', { name: 'Exchange direction' });
    fireEvent.mouseDown(directionInput);
    fireEvent.keyDown(directionInput, {
      key: expected === 'Input' ? 'ArrowDown' : 'ArrowUp',
      keyCode: expected === 'Input' ? 40 : 38,
    });
    fireEvent.keyDown(directionInput, { key: 'Enter', keyCode: 13 });
    expect(mockForm.getFieldValue('exchangeDirection')).toBe(other);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'Open exchange' }));
    await screen.findByRole('button', { name: 'Select flow' });
    expect(mockForm.getFieldValue('exchangeDirection')).toBe(expected);
    expect(screen.getByText(expected, { exact: true })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(onData).toHaveBeenCalledWith(expect.objectContaining({ exchangeDirection: expected }));
    });
  },
);
