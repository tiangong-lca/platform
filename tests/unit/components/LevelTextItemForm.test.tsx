/**
 * Tests for LevelTextItemForm component
 * Path: src/components/LevelTextItem/form.tsx
 */

import ClassificationSystemsForm, { LevelTextItemForm } from '@/components/LevelTextItem/form';
import { SUPPORTED_CONTENT_LANGUAGES } from '@/services/general/contentLanguageRegistry';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
let mockClassificationForm: any;
let mockClassificationSource: any;
let mockClassificationWatched: any;
const mockClassificationItems = new Map<string, any>();
const mockGetILCDClassification = jest.fn();
const mockGetILCDFlowCategorization = jest.fn();
let latestTreeSelectProps: any = null;

const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolver, rejecter) => {
    resolve = resolver;
    reject = rejecter;
  });
  return { promise, reject, resolve };
};

jest.mock('@/services/classifications/api', () => ({
  getILCDClassification: (...args: any[]) => mockGetILCDClassification(...args),
  getILCDFlowCategorization: (...args: any[]) => mockGetILCDFlowCategorization(...args),
}));

jest.mock('@/services/classifications/system', () => {
  const actual = jest.requireActual('@/services/classifications/system');
  return {
    ...actual,
    getClassificationSource: (dataType: string) =>
      mockClassificationSource ?? actual.getClassificationSource(dataType),
  };
});

jest.mock('umi', () => ({
  useIntl: () => ({ formatMessage: ({ defaultMessage, id }: any) => defaultMessage ?? id }),
  FormattedMessage: ({ defaultMessage, id }: { defaultMessage?: string; id: string }) => (
    <span>{defaultMessage ?? id}</span>
  ),
}));

jest.mock('antd', () => {
  const React = require('react');
  const flattenSelectable = (nodes: any[] = []): any[] =>
    nodes.flatMap((node) => {
      const children = node.children ? flattenSelectable(node.children) : [];
      if (node.selectable === false) {
        return children;
      }
      return [node, ...children];
    });

  const TreeSelect = ({ treeData = [], onChange, showSearch }: any) => {
    const options = flattenSelectable(treeData);
    latestTreeSelectProps = { treeData, onChange, showSearch };
    return (
      <div>
        {options.map((option: any) => (
          <button
            key={option.id}
            type='button'
            onClick={() => onChange(option.id)}
            data-testid={`classification-option-${option.id}`}
          >
            {option.title || option.label || option.id}
          </button>
        ))}
      </div>
    );
  };

  const Input = (props: any) => (
    <input data-testid='hidden-input' type={props.onChange ? 'text' : 'hidden'} {...props} />
  );
  const FormItem = ({ children, label, help, hidden, validateStatus, ...props }: any) => {
    if (props.name) mockClassificationItems.set(JSON.stringify(props.name), props);
    return (
      <div
        data-testid='form-item'
        data-hidden={hidden ? 'true' : 'false'}
        data-validate-status={validateStatus}
      >
        {label ? <label>{typeof label === 'string' ? label : label}</label> : null}
        <div>
          {mockClassificationForm &&
          props.name &&
          React.isValidElement(children) &&
          children.type === Input
            ? React.cloneElement(children, {
                'aria-label': label?.props?.defaultMessage,
                onChange: (event: any) => {
                  mockClassificationForm.setFieldValue(props.name, event.target.value);
                  children.props.onChange?.(event);
                },
              })
            : children}
        </div>
        {help ? <div role='alert'>{help}</div> : null}
      </div>
    );
  };
  const Form: any = () => null;
  Form.useFormInstance = () => mockClassificationForm;
  Form.useWatch = () => mockClassificationWatched;
  Form.Item = FormItem;

  const Cascader = ({ options }: any) => (
    <div data-testid='cascader'>{JSON.stringify(options)}</div>
  );

  const theme = {
    useToken: () => ({ token: { colorError: '#ff4d4f' } }),
  };

  return {
    Cascader,
    Form,
    Input,
    TreeSelect,
    theme,
  };
});

jest.mock('@/components/TidasRepeatedField', () => ({
  __esModule: true,
  default: ({ name, children, addLabel, deleteLabel }: any) => {
    const value = mockClassificationForm.getFieldValue(name);
    const paths =
      Array.isArray(value) && value.length
        ? value.map((_: any, index: number) => [...name, index])
        : [name];
    return (
      <div>
        {addLabel}
        {deleteLabel}
        {paths.map((path: any) => (
          <div key={JSON.stringify(path)}>{children(path)}</div>
        ))}
      </div>
    );
  },
}));

describe('LevelTextItemForm', () => {
  const createFormRef = (initialStore: Record<string, any> = {}) => {
    const store: Record<string, any> = JSON.parse(JSON.stringify(initialStore));

    const setValueAtPath = (path: any[], value: any) => {
      let node = store;
      for (let i = 0; i < path.length - 1; i += 1) {
        const key = path[i];
        if (!node[key]) {
          node[key] = {};
        }
        node = node[key];
      }
      node[path[path.length - 1]] = value;
    };

    const getValueAtPath = (path: any[]): any => {
      let node: any = store;
      for (const key of path) {
        node = node?.[key];
        if (node === undefined) {
          return undefined;
        }
      }
      return node;
    };

    const getFieldValue = jest.fn((path: any) =>
      getValueAtPath(Array.isArray(path) ? path : [path]),
    );
    const setFieldValue = jest.fn(async (path: any, value: any) => {
      const finalPath = Array.isArray(path) ? path : [path];
      setValueAtPath(finalPath, value);
    });

    return {
      current: {
        getFieldValue,
        setFieldValue,
      },
    };
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockClassificationForm = undefined;
    mockClassificationSource = undefined;
    mockClassificationWatched = undefined;
    mockClassificationItems.clear();
    latestTreeSelectProps = null;
  });

  it('shows validation help when classification is required but missing', async () => {
    mockGetILCDClassification.mockResolvedValue({ data: [], success: true });
    const formRef = createFormRef();

    render(
      <LevelTextItemForm
        name={['classification']}
        lang='en'
        dataType='Process'
        flowType='Product flow'
        formRef={formRef}
        hidden={false}
        onData={jest.fn()}
        rules={[]}
        showRules
      />,
    );

    await waitFor(() => {
      expect(mockGetILCDClassification).toHaveBeenCalledWith('Process', 'en', ['all']);
    });

    expect(screen.getByText('Classification')).toBeInTheDocument();
    expect(screen.getByText('Please input classification')).toBeInTheDocument();
  });

  it('shows external validation help when classification validation fails', async () => {
    mockGetILCDClassification.mockResolvedValue({ data: [], success: true });
    const formRef = createFormRef();

    render(
      <LevelTextItemForm
        name={['classification']}
        lang='en'
        dataType='Process'
        flowType='Product flow'
        formRef={formRef}
        hidden={false}
        onData={jest.fn()}
        rules={[]}
        showRules={false}
        validationHelp='Select an existing classification.'
        validationStatus='error'
      />,
    );

    expect(screen.getAllByTestId('form-item')[0]).toHaveAttribute('data-validate-status', 'error');
    expect(screen.getByText('Select an existing classification.')).toBeInTheDocument();

    await waitFor(() => {
      expect(mockGetILCDClassification).toHaveBeenCalledWith('Process', 'en', ['all']);
    });
  });

  it('fetches flow categorization when requesting elementary flow data', async () => {
    mockGetILCDFlowCategorization.mockResolvedValue({ data: [], success: true });
    const formRef = createFormRef();

    render(
      <LevelTextItemForm
        name={['classification']}
        lang='en'
        dataType='Flow'
        flowType='Elementary flow'
        formRef={formRef}
        hidden={false}
        onData={jest.fn()}
        rules={[]}
        showRules={false}
      />,
    );

    await waitFor(() => {
      expect(mockGetILCDFlowCategorization).toHaveBeenCalledWith('en', ['all']);
    });
  });

  it('updates form fields and clears validation once a classification is selected', async () => {
    mockGetILCDClassification.mockResolvedValue({
      data: [
        {
          id: 'level-1',
          label: 'Root',
          value: 'root',
          children: [
            {
              id: 'level-2',
              label: 'Leaf',
              value: 'leaf',
            },
          ],
        },
      ],
      success: true,
    });

    const formRef = createFormRef();
    const onData = jest.fn();

    render(
      <LevelTextItemForm
        name={['classification']}
        lang='en'
        dataType='Process'
        formRef={formRef}
        hidden={false}
        flowType='Product flow'
        onData={onData}
        rules={[]}
        showRules
      />,
    );

    await waitFor(() => {
      expect(mockGetILCDClassification).toHaveBeenCalled();
    });

    const optionButton = await screen.findByRole('button', { name: 'Root/Leaf' });
    fireEvent.click(optionButton);

    await waitFor(() => {
      expect(onData).toHaveBeenCalledTimes(1);
      expect(formRef.current?.setFieldValue).toHaveBeenCalledWith(
        ['classification', 'id'],
        ['level-1', 'level-2'],
      );
      expect(formRef.current?.setFieldValue).toHaveBeenCalledWith(
        ['classification', 'value'],
        ['root', 'leaf'],
      );
      expect(formRef.current?.setFieldValue).toHaveBeenCalledWith(
        ['classification', 'showValue'],
        'level-2',
      );
    });

    await waitFor(() => {
      expect(screen.queryByText('Please input classification')).not.toBeInTheDocument();
    });
  });

  it('uses default props and skips flow classification fetch when flowType is missing', async () => {
    const formRef = createFormRef();

    render(
      <LevelTextItemForm
        name={['classification']}
        lang='en'
        dataType='Flow'
        formRef={formRef}
        onData={jest.fn()}
      />,
    );

    await waitFor(() => {
      expect(mockGetILCDClassification).not.toHaveBeenCalled();
      expect(mockGetILCDFlowCategorization).not.toHaveBeenCalled();
    });
    expect(screen.queryByText('Please input classification')).not.toBeInTheDocument();
  });

  it('derives the show value from stored classification values and supports tree filtering', async () => {
    mockGetILCDClassification.mockResolvedValue({
      data: [
        {
          id: 'level-1',
          label: 'Root',
          value: 'root',
          children: [
            {
              id: 'level-2',
              title: 'Leaf without label',
            },
          ],
        },
      ],
      success: true,
    });

    const formRef = createFormRef({
      classification: {
        value: ['Root/'],
      },
    });

    render(
      <LevelTextItemForm
        name={['classification']}
        lang='en'
        dataType='Process'
        flowType='Product flow'
        formRef={formRef}
        hidden={false}
        onData={jest.fn()}
        rules={[]}
        showRules={false}
      />,
    );

    await waitFor(() => {
      expect(formRef.current?.setFieldValue).toHaveBeenCalledWith(
        ['classification', 'showValue'],
        'level-2',
      );
    });

    expect(latestTreeSelectProps.showSearch.treeNodeFilterProp).toBe('title');
    expect(latestTreeSelectProps.showSearch.filterTreeNode('root', { title: 'Root/' })).toBe(true);
    expect(
      latestTreeSelectProps.showSearch.filterTreeNode('zzz', { title: undefined }),
    ).toBeUndefined();

    fireEvent.click(await screen.findByRole('button', { name: 'Root/' }));

    await waitFor(() => {
      expect(formRef.current?.setFieldValue).toHaveBeenCalledWith(
        ['classification', 'id'],
        ['level-1', 'level-2'],
      );
      expect(formRef.current?.setFieldValue).toHaveBeenCalledWith(
        ['classification', 'value'],
        ['root', 'Root/'],
      );
    });
  });

  it('falls back when stored values and selected ids cannot be resolved', async () => {
    mockGetILCDClassification.mockResolvedValue({
      data: [
        {
          id: 'level-1',
          label: 'Root',
          value: 'root',
        },
      ],
      success: true,
    });

    const formRef = createFormRef({
      classification: {
        value: ['unknown-leaf'],
      },
    });
    const onData = jest.fn();

    render(
      <LevelTextItemForm
        name={['classification']}
        lang='en'
        dataType='Process'
        flowType='Product flow'
        formRef={formRef}
        hidden={false}
        onData={onData}
        rules={[]}
        showRules
      />,
    );

    await waitFor(() => {
      expect(formRef.current?.setFieldValue).toHaveBeenCalledWith(
        ['classification', 'showValue'],
        '',
      );
    });

    await act(async () => {
      await latestTreeSelectProps.onChange('missing-id');
    });

    await waitFor(() => {
      expect(formRef.current?.setFieldValue).toHaveBeenCalledWith(['classification', 'id'], []);
      expect(formRef.current?.setFieldValue).toHaveBeenCalledWith(['classification', 'value'], []);
      expect(formRef.current?.setFieldValue).toHaveBeenCalledWith(
        ['classification', 'showValue'],
        undefined,
      );
      expect(onData).toHaveBeenCalled();
    });

    expect(screen.getByText('Please input classification')).toBeInTheDocument();
  });

  it('refreshes for every registry content language selected by its parent', async () => {
    mockGetILCDClassification.mockResolvedValue({ data: [], success: true });
    const formRef = createFormRef();
    const renderControl = (lang: string) => (
      <LevelTextItemForm
        name={['classification']}
        lang={lang}
        dataType='Process'
        flowType='Product flow'
        formRef={formRef}
        onData={jest.fn()}
      />
    );
    const { rerender } = render(renderControl(SUPPORTED_CONTENT_LANGUAGES[0]));

    for (const languageCode of SUPPORTED_CONTENT_LANGUAGES) {
      rerender(renderControl(languageCode));
      await waitFor(() => {
        expect(mockGetILCDClassification).toHaveBeenCalledWith('Process', languageCode, ['all']);
      });
    }
  });

  it('ignores a stale classification response after the parent switches language', async () => {
    const [initialLanguage, nextLanguage] = SUPPORTED_CONTENT_LANGUAGES;
    expect(nextLanguage).toBeDefined();
    const initialRequest = deferred<any>();
    mockGetILCDClassification.mockReturnValueOnce(initialRequest.promise).mockResolvedValueOnce({
      success: true,
      data: [{ id: 'next', label: 'Current label', value: 'current' }],
    });
    const formRef = createFormRef();
    const renderControl = (lang: string) => (
      <LevelTextItemForm
        name={['classification']}
        lang={lang}
        dataType='Process'
        flowType='Product flow'
        formRef={formRef}
        onData={jest.fn()}
      />
    );
    const { rerender } = render(renderControl(initialLanguage));

    rerender(renderControl(nextLanguage));
    expect(await screen.findByRole('button', { name: 'Current label' })).toBeInTheDocument();

    await act(async () => {
      initialRequest.resolve({
        success: true,
        data: [{ id: 'stale', label: 'Stale label', value: 'stale' }],
      });
      await initialRequest.promise;
    });

    expect(screen.queryByRole('button', { name: 'Stale label' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Current label' })).toBeInTheDocument();
  });

  it('keeps locale refresh failures and missing data from reviving stale options', async () => {
    const [initialLanguage, staleLanguage, failingLanguage, missingDataLanguage] =
      SUPPORTED_CONTENT_LANGUAGES;
    expect(missingDataLanguage).toBeDefined();
    const staleRequest = deferred<any>();
    mockGetILCDClassification
      .mockResolvedValueOnce({
        success: true,
        data: [{ id: 'initial', label: 'Initial option', value: 'initial' }],
      })
      .mockReturnValueOnce(staleRequest.promise)
      .mockRejectedValueOnce(new Error('current locale failed'))
      .mockResolvedValueOnce({ success: true });
    const formRef = createFormRef();
    const renderControl = (lang: string) => (
      <LevelTextItemForm
        name={['classification']}
        lang={lang}
        dataType='Process'
        flowType='Product flow'
        formRef={formRef}
        onData={jest.fn()}
      />
    );
    const { rerender } = render(renderControl(initialLanguage));

    expect(await screen.findByRole('button', { name: 'Initial option' })).toBeInTheDocument();
    rerender(renderControl(staleLanguage));
    await waitFor(() => {
      expect(mockGetILCDClassification).toHaveBeenCalledWith('Process', staleLanguage, ['all']);
    });

    rerender(renderControl(failingLanguage));
    await waitFor(() => {
      expect(mockGetILCDClassification).toHaveBeenCalledWith('Process', failingLanguage, ['all']);
      expect(screen.queryByRole('button', { name: 'Initial option' })).not.toBeInTheDocument();
    });

    rerender(renderControl(missingDataLanguage));
    await waitFor(() => {
      expect(mockGetILCDClassification).toHaveBeenCalledWith('Process', missingDataLanguage, [
        'all',
      ]);
      expect(latestTreeSelectProps.treeData).toEqual([]);
    });

    await act(async () => {
      staleRequest.reject(new Error('stale locale failed'));
      await staleRequest.promise.catch(() => undefined);
    });

    expect(latestTreeSelectProps.treeData).toEqual([]);
    expect(screen.queryByRole('button', { name: 'Initial option' })).not.toBeInTheDocument();
  });
  describe('classification systems', () => {
    const source = require('@/services/classifications/system').getClassificationSource('Process');
    const leaf = { id: 'leaf', label: 'Leaf', value: 'Leaf' };
    const systemProps = (extra = {}) => ({
      name: ['systems', 'common:class'],
      dataType: 'Process',
      lang: 'en',
      formRef: { current: mockClassificationForm },
      onData: jest.fn(),
      ...extra,
    });
    const setupSystems = (systems: any, extra = {}) => {
      mockClassificationForm = createFormRef({ systems }).current;
      const props = systemProps(extra);
      const view = render(<ClassificationSystemsForm {...props} />);
      return { ...view, props };
    };
    beforeEach(() => mockGetILCDClassification.mockResolvedValue({ data: [leaf] }));
    it('hides the whole editor and supports watched and missing collection values', async () => {
      const hidden = setupSystems(undefined, { hidden: true });
      expect(hidden.container).toBeEmptyDOMElement();
      hidden.unmount();
      mockClassificationWatched = [];
      const view = setupSystems(undefined);
      await act(async () => {});
      expect(view.container).toHaveTextContent('Add system');
      expect(mockClassificationItems.get(JSON.stringify(['systems'])).rules).toEqual([]);
    });
    it('saves the built-in identity with a selected path and retains explicit identities', async () => {
      const view = setupSystems({ 'common:class': {} }, { showRules: true });
      fireEvent.click(await screen.findByRole('button', { name: 'Leaf' }));
      await waitFor(() => expect(view.props.onData).toHaveBeenCalledTimes(1));
      expect(mockClassificationForm.getFieldValue(['systems', '@name'])).toBe(source.name);
      expect(mockClassificationForm.getFieldValue(['systems', '@classes'])).toBe(source.uri);
      expect(
        mockClassificationItems.get(JSON.stringify(['systems', 'common:class', 'showValue'])).rules,
      ).toHaveLength(1);
      fireEvent.click(screen.getByRole('button', { name: 'Leaf' }));
      await waitFor(() => expect(view.props.onData).toHaveBeenCalledTimes(2));
      await act(async () => latestTreeSelectProps.onChange(undefined));
      expect(mockClassificationForm.getFieldValue(['systems', 'common:class', 'id'])).toEqual([]);
    });
    it('serializes a selected path when moving to an external system and restores built-in paths', async () => {
      const view = setupSystems({ 'common:class': { id: ['leaf'], value: ['Leaf'] } });
      const name = screen.getByRole('textbox', { name: 'Classification system' });
      fireEvent.change(name, { target: { value: 'External' } });
      expect(mockClassificationForm.getFieldValue(['systems', 'common:class'])).toEqual({
        '@level': '0',
        '@classId': 'leaf',
        '#text': 'Leaf',
      });
      view.rerender(<ClassificationSystemsForm {...view.props} />);
      expect(screen.getByText('Level')).toBeInTheDocument();
      fireEvent.change(screen.getByRole('textbox', { name: 'Classification system URI' }), {
        target: { value: 'https://example.test/classes' },
      });
      expect(view.props.onData).toHaveBeenCalledTimes(2);
      fireEvent.change(screen.getByRole('textbox', { name: 'Classification system' }), {
        target: { value: source.name },
      });
      fireEvent.change(screen.getByRole('textbox', { name: 'Classification system URI' }), {
        target: { value: source.uri },
      });
      expect(mockClassificationForm.getFieldValue(['systems', 'common:class'])).toMatchObject({
        id: ['leaf'],
        value: ['Leaf'],
      });
    });
    it('requires names and class fields for repeated external systems', () => {
      setupSystems(
        [
          {
            '@name': 'External',
            'common:class': [{ '@level': '0', '@classId': 'x', '#text': 'Custom' }],
          },
        ],
        { rules: [{ required: true }] },
      );
      expect(
        mockClassificationItems.get(JSON.stringify(['systems', 0, '@name'])).rules,
      ).toHaveLength(1);
      for (const key of ['@level', '@classId', '#text']) {
        expect(
          mockClassificationItems.get(JSON.stringify(['systems', 0, 'common:class', 0, key])).rules,
        ).toHaveLength(1);
      }
      expect(screen.getByText('Remove class')).toBeInTheDocument();
    });
    it('edits categories without a system identity or injected required rules', async () => {
      const rules = [{ validator: jest.fn() }];
      const view = setupSystems(
        {},
        { name: ['systems', 'common:category'], showRules: true, required: false, rules },
      );
      expect(
        screen.queryByRole('textbox', { name: 'Classification system' }),
      ).not.toBeInTheDocument();
      expect(screen.getByText('Add class')).toBeInTheDocument();
      expect(screen.getByText('Remove class')).toBeInTheDocument();
      fireEvent.click(await screen.findByRole('button', { name: 'Leaf' }));
      await waitFor(() => expect(view.props.onData).toHaveBeenCalled());
      expect(mockClassificationForm.getFieldValue(['systems', '@name'])).toBeUndefined();
      expect(
        mockClassificationItems.get(JSON.stringify(['systems', 'common:category', 'showValue']))
          .rules,
      ).toBe(rules);
    });
    it.each([undefined, 'Product flow'])(
      'shows Flow source hints only after flow type selection: %s',
      async (flowType) => {
        setupSystems({}, { dataType: 'Flow', flowType });
        await act(async () => {});
        expect(
          screen
            .getByRole('textbox', { name: 'Classification system' })
            .getAttribute('placeholder'),
        ).toBe(flowType ? 'CPC Ver. 3.0' : null);
      },
    );
    it('retains supplied built-in validation rules and handles a source without a URI', async () => {
      mockClassificationSource = { ...source, uri: null };
      const rules = [{ required: true }];
      const view = setupSystems([{ 'common:class': {} }], { rules });
      expect(
        screen.getByRole('textbox', { name: 'Classification system URI' }),
      ).not.toHaveAttribute('placeholder');
      fireEvent.click(await screen.findByRole('button', { name: 'Leaf' }));
      await waitFor(() => expect(view.props.onData).toHaveBeenCalledTimes(1));
      expect(mockClassificationForm.getFieldValue(['systems', 0, '@classes'])).toBeUndefined();
      expect(
        mockClassificationItems.get(JSON.stringify(['systems', 0, 'common:class', 'showValue']))
          .rules,
      ).toBe(rules);
    });
  });
});
