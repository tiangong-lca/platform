import {
  WorkspaceFlowPropertyInspector,
  useWorkspaceRowSdkErrors,
} from '@/components/EntityWorkspace/WorkspaceFlowPropertyInspector';
import { WorkspaceUnitInspector } from '@/components/EntityWorkspace/WorkspaceUnitInspector';
import { getRules } from '@/pages/Utils';
type ValidationIssueSdkDetail = import('@/pages/Utils/review').ValidationIssueSdkDetail;
type DraftController = import('@/services/workspace/types').DraftController;
type WorkspaceRowContext = import('@/services/workspace/types').WorkspaceRowContext;
type WorkspaceTab = import('@/services/workspace/types').WorkspaceTab;
import { workspaceActions } from '@/services/workspace/workspaceStore';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
type ProFormInstance = import('@ant-design/pro-components').ProFormInstance;
type RefObject<T> = import('react').RefObject<T>;
import { makeTab } from './testUtils';

jest.mock('umi', () => require('./testUtils').umiMock);
let mockFormProps: any;
async function submit() {
  let result: boolean | undefined;
  await act(async () => {
    result = await mockFormProps.onFinish();
  });
  return result;
}
const mockForm = {
  resetFields: jest.fn(),
  setFieldsValue: jest.fn(),
  getFieldsValue: jest.fn(),
  getFieldError: jest.fn<string[], [(string | number)[]]>(() => []),
  setFields: jest.fn(),
};
jest.mock('@ant-design/pro-components', () => ({
  ProForm: (props: any) => {
    const { Form } = jest.requireActual('antd');
    mockFormProps = props;
    props.formRef.current = mockForm;
    return <Form disabled={props.disabled}>{props.children}</Form>;
  },
}));
jest.mock('@/components/WorkspaceForm/WorkspaceLangTextItem', () => ({
  __esModule: true,
  default: ({ label }: any) => <span>{label}</span>,
}));
jest.mock('@/pages/Flowproperties/Components/select/form', () => ({
  __esModule: true,
  default: ({ onData, lang, rules }: any) => (
    <button type='button' onClick={() => onData({})} data-lang={lang} data-rules={rules.length}>
      Select property
    </button>
  ),
}));
jest.mock('@/services/general/util', () => ({
  ...jest.requireActual('@/services/general/util'),
  getLangText: (data: any, lang: string) =>
    (Array.isArray(data) ? data : [data]).find((item: any) => item?.['@xml:lang'] === lang)?.[
      '#text'
    ] ?? '',
}));
jest.mock('@/pages/Utils', () => ({ getRules: jest.fn(() => []) }));
jest.mock('@/pages/Utils/validation/messages', () => ({
  getSdkSuggestedFixMessage: (_intl: unknown, detail: any) => detail.suggestedFix ?? '',
}));
jest.mock('@/components/EntityWorkspace/WorkspaceEntityRenderer', () => ({
  EntitySummaryCard: ({ entity, onTab, onPeek }: any) => (
    <div>
      <output>
        {entity.id}:{entity.version}:{entity.lang}
      </output>
      <button type='button' onClick={onTab}>
        Open reference tab
      </button>
      <button type='button' onClick={onPeek}>
        Preview reference
      </button>
    </div>
  ),
}));

beforeEach(() => {
  workspaceActions.resetWorkspace();
  jest.clearAllMocks();
  mockForm.getFieldsValue.mockReturnValue({ meanValue: '3' });
  mockForm.getFieldError.mockReturnValue([]);
});
afterEach(() => {
  cleanup();
  workspaceActions.resetWorkspace();
  jest.restoreAllMocks();
});

describe.each(['unit', 'flowProperty'] as const)('%s inspector boundary states', (kind) => {
  function setup({
    data = {},
    context,
    tabPatch = {},
    controllerPatch = {},
    mode = 'view',
    internalId = '7',
  }: {
    data?: any;
    context?: WorkspaceRowContext;
    tabPatch?: Partial<WorkspaceTab>;
    controllerPatch?: Partial<DraftController>;
    mode?: 'view' | 'edit' | 'create';
    internalId?: string;
  } = {}) {
    const key = workspaceActions.openEntity(
      makeTab({ type: kind === 'unit' ? 'unitgroup' : 'flow', ...tabPatch }),
    );
    const controller: DraftController = {
      save: async () => true,
      getUnit: () => data,
      getFlowProperty: () => data,
      getUnitGroupContext: () => context!,
      getFlowContext: () => context!,
      addUnit: jest.fn(),
      updateUnit: jest.fn(),
      addFlowProperty: jest.fn(),
      updateFlowProperty: jest.fn(),
      ...controllerPatch,
    };
    workspaceActions.registerController(key, controller);
    const node = (nextMode = mode) =>
      kind === 'unit' ? (
        <WorkspaceUnitInspector
          unitGroupTabKey={key}
          internalId={internalId || undefined}
          mode={nextMode}
        />
      ) : (
        <WorkspaceFlowPropertyInspector
          flowTabKey={key}
          internalId={internalId || undefined}
          mode={nextMode}
        />
      );
    return { ...render(node()), key, controller, node };
  }

  it('shows empty state without a parent controller or row', () => {
    const node =
      kind === 'unit' ? (
        <WorkspaceUnitInspector unitGroupTabKey='missing' mode='edit' internalId='7' />
      ) : (
        <WorkspaceFlowPropertyInspector flowTabKey='missing' mode='edit' internalId='7' />
      );
    const view = render(node);
    expect(view.container.querySelector('.ant-empty')).toBeInTheDocument();
    view.unmount();
    const missing = setup({
      data: undefined,
      controllerPatch: { getUnit: undefined, getFlowProperty: undefined },
    });
    expect(missing.container.querySelector('.ant-empty')).toBeInTheDocument();
  });

  it('renders missing view values and skips absent optional fields and references', () => {
    const { container } = setup();
    expect(screen.getAllByText('-').length).toBeGreaterThan(0);
    expect(container.querySelector('.ant-descriptions')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open reference tab' })).not.toBeInTheDocument();
  });

  it.each([{ mode: 'view' as const }, { disabled: true }, { canEdit: false }])(
    'rejects programmatic submission for parent permissions %j',
    async (tabPatch) => {
      const { controller } = setup({ mode: 'edit', tabPatch });
      expect(mockFormProps.disabled).toBe(true);
      expect(await submit()).toBe(false);
      expect(controller.updateUnit).not.toHaveBeenCalled();
      expect(controller.updateFlowProperty).not.toHaveBeenCalled();
    },
  );

  it('rejects disabled context and missing create/update callbacks', async () => {
    const first = setup({ mode: 'edit', context: { lang: 'en', disabled: true } });
    expect(await submit()).toBe(false);
    first.unmount();
    const second = setup({
      mode: 'edit',
      controllerPatch: { updateUnit: undefined, updateFlowProperty: undefined },
    });
    expect(await submit()).toBe(false);
    second.unmount();
    setup({ mode: 'create', controllerPatch: { addUnit: undefined, addFlowProperty: undefined } });
    expect(await submit()).toBe(false);
  });

  it('handles an unmounted form ref and empty values without losing create/update routing', async () => {
    const close = jest.spyOn(workspaceActions, 'closePeek');
    const view = setup({ mode: 'create', internalId: '' });
    mockFormProps.formRef.current = undefined;
    await act(async () => expect(await submit()).toBe(true));
    expect(
      kind === 'unit' ? view.controller.addUnit : view.controller.addFlowProperty,
    ).toHaveBeenCalledWith({});
    expect(close).toHaveBeenCalledTimes(1);
    view.rerender(view.node('edit'));
    mockForm.getFieldsValue.mockReturnValue(undefined);
    // An edit with no internal ID has no row and cannot expose a submit form.
    expect(view.container.querySelector('.ant-empty')).toBeInTheDocument();
    view.unmount();
    const edit = setup({ mode: 'edit', context: { lang: 'fr', showRules: true } });
    expect(getRules).toHaveBeenCalledTimes(kind === 'flowProperty' ? 2 : 0);
    mockForm.getFieldsValue.mockReturnValue(undefined);
    await act(async () => expect(await submit()).toBe(true));
    expect(
      kind === 'unit' ? edit.controller.updateUnit : edit.controller.updateFlowProperty,
    ).toHaveBeenCalledWith('7', {});
    const select = screen.queryByRole('button', { name: 'Select property' });
    if (select) fireEvent.click(select);
  });
});

it.each([
  {
    reference: {
      '@refObjectId': 'property',
      '@version': '2',
      'common:shortDescription': [{ '@xml:lang': 'fr', '#text': 'French property' }],
    },
    title: 'French property',
    version: '2',
    context: { lang: 'fr' },
  },
  { reference: { '@refObjectId': 'property' }, title: 'property', version: '', context: undefined },
])(
  'renders flow-property references and routes actions with fallback identity: $title',
  ({ reference, title, version, context }) => {
    const key = workspaceActions.openEntity(makeTab({ type: 'flow' }));
    workspaceActions.registerController(key, {
      save: async () => true,
      getFlowContext: () => context!,
      getFlowProperty: () => ({
        referenceToFlowPropertyDataSet: reference,
        meanValue: 0,
        minimumValue: 0,
        maximumValue: 10,
        generalComment: [{ '@xml:lang': 'en', '#text': 'View comment' }],
      }),
    });
    const open = jest.spyOn(workspaceActions, 'openEntity');
    const peek = jest.spyOn(workspaceActions, 'pushPeek');
    render(<WorkspaceFlowPropertyInspector flowTabKey={key} internalId='7' mode='view' />);
    expect(screen.getByText('View comment')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Open reference tab' }));
    expect(open).toHaveBeenCalledWith({
      type: 'flowproperty',
      id: 'property',
      version,
      lang: context?.lang ?? 'en',
      mode: 'view',
      title,
      fromTabKey: key,
    });
    fireEvent.click(screen.getByRole('button', { name: 'Preview reference' }));
    expect(peek).toHaveBeenCalledWith(
      expect.objectContaining({ label: title, version, lang: context?.lang ?? 'en' }),
    );
  },
);

function ErrorsProbe({
  formRef,
  highlights,
  editing = true,
  internalId = '7',
}: {
  formRef: RefObject<ProFormInstance | undefined>;
  highlights?: ValidationIssueSdkDetail[];
  editing?: boolean;
  internalId?: string;
}) {
  return (
    <output data-testid='lang-errors'>
      {JSON.stringify(useWorkspaceRowSdkErrors(formRef, highlights, 'unit', internalId, editing))}
    </output>
  );
}
const highlight = (patch: any = {}): ValidationIssueSdkDetail => ({
  fieldPath: 'unit[#7].meanValue',
  suggestedFix: 'SDK error',
  ...patch,
});

it('maps row SDK paths, deduplicates messages, and preserves native validation while replacing SDK errors', () => {
  const errors = new Map<string, string[]>();
  mockForm.getFieldError.mockImplementation((name?: any) => errors.get(JSON.stringify(name)) ?? []);
  mockForm.setFields.mockImplementation((changes: any) => {
    for (const { name, errors: next } of changes) errors.set(JSON.stringify(name), next);
  });
  errors.set('["meanValue"]', ['Native error']);
  const ref = { current: mockForm } as unknown as RefObject<ProFormInstance | undefined>;
  const highlights = [
    highlight(),
    highlight(),
    highlight({ fieldPath: 'unit[#7].generalComment.0.#text' }),
    highlight({ fieldPath: 'unit[#7].generalComment.0.#text' }),
    highlight({ fieldPath: 'unit[#7].generalComment.en.#text' }),
    highlight({ fieldPath: 'unit[#7].generalComment.1.other' }),
    highlight({ fieldPath: 'unit[#7].nested.2.amount', presentation: 'field' }),
    highlight({ fieldPath: 'unit[#7]', formName: [] }),
    highlight({ fieldPath: 'unit[#7].', formName: [] }),
    highlight({ fieldPath: 'unit[#7].blank', suggestedFix: '' }),
    highlight({
      fieldPath: 'unit[#7].meanValue',
      formName: ['meanValue'],
      suggestedFix: 'Second SDK error',
    }),
    highlight({ fieldPath: 'unit[#8].meanValue' }),
    highlight({ fieldPath: 'unit[#7].ignored', presentation: 'summary' }),
    highlight({ fieldPath: undefined }),
  ];
  const view = render(<ErrorsProbe formRef={ref} highlights={highlights} />);
  expect(screen.getByTestId('lang-errors')).toHaveTextContent('{"0":["SDK error"]}');
  expect(errors.get('["meanValue"]')).toEqual(['Native error', 'SDK error', 'Second SDK error']);
  expect(errors.get('["nested",2,"amount"]')).toEqual(['SDK error']);
  view.rerender(
    <ErrorsProbe formRef={ref} highlights={[highlight({ suggestedFix: 'Replacement' })]} />,
  );
  expect(errors.get('["meanValue"]')).toEqual(['Native error', 'Replacement']);
  view.rerender(<ErrorsProbe formRef={ref} />);
  expect(errors.get('["meanValue"]')).toEqual(['Native error']);
  expect(screen.getByTestId('lang-errors')).toHaveTextContent('{}');
  mockForm.setFields.mockClear();
  errors.set('["meanValue"]', ['Native error', 'SDK error']);
  view.rerender(<ErrorsProbe formRef={ref} highlights={[highlight()]} />);
  expect(mockForm.setFields).not.toHaveBeenCalled();
});

it('skips SDK synchronization without editing or a form API', () => {
  const view = render(<ErrorsProbe formRef={{ current: undefined }} highlights={[highlight()]} />);
  expect(mockForm.setFields).not.toHaveBeenCalled();
  view.rerender(
    <ErrorsProbe
      formRef={{ current: mockForm } as any}
      editing={false}
      highlights={[highlight()]}
    />,
  );
  expect(mockForm.setFields).not.toHaveBeenCalled();
});
