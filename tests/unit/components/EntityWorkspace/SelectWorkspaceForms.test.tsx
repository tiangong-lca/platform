import { WorkspaceHostProvider } from '@/contexts/workspaceHostContext';
import { ReferenceChipField } from '@/components/EntityWorkspace/ReferenceChipField';
type ReferenceChipFieldProps =
  import('@/components/EntityWorkspace/ReferenceChipField').ReferenceChipFieldProps;
import { fetchEntityDetailCached } from '@/services/workspace/entityCache';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ConfigProvider, Form } from 'antd';
import { deferred } from './testUtils';

jest.mock('umi', () => ({
  ...require('./testUtils').umiMock,
  FormattedMessage: ({ defaultMessage }: { defaultMessage: string }) => defaultMessage,
  useModel: () => ({ initialState: { currentUser: { userid: 'owner' } } }),
}));
jest.mock('@/components/EntityWorkspace/ReferenceChipField', () => ({
  ReferenceChipField: jest.fn((props) => <div>{props.fullPickerNode}</div>),
}));
jest.mock('@/services/workspace/entityCache', () => ({
  fetchEntityDetailCached: jest.fn(),
  subscribeEntityCache: jest.fn(() => () => {}),
}));
jest.mock('@/pages/Utils', () => ({ validateRefObjectId: jest.fn() }));
jest.mock('@/pages/Unitgroups/Components/select/formMini', () => ({
  __esModule: true,
  default: () => null,
}));
import ContactForm from '@/pages/Contacts/Components/select/form';
import { getContactDetail } from '@/services/contacts/api';
jest.mock('@/services/contacts/api', () => ({
  getContactDetail: jest.fn(),
  getReferenceUnit: jest.fn(async () => ({ data: { refUnitName: 'kg' } })),
}));
jest.mock('@/services/contacts/util', () => ({ genContactFromData: (data: unknown) => data }));
jest.mock('@/pages/Contacts/Components/edit', () => ({ __esModule: true, default: () => null }));
jest.mock('@/pages/Contacts/Components/view', () => ({ __esModule: true, default: () => null }));
jest.mock('@/pages/Contacts/Components/select/drawer', () => ({
  __esModule: true,
  default: ({ onData }: { onData: (id: string, version: string) => void }) => (
    <button type='button' onClick={() => onData('picked', '1')}>
      Full picker
    </button>
  ),
}));
import FlowpropertyForm from '@/pages/Flowproperties/Components/select/form';
import { getFlowpropertyDetail } from '@/services/flowproperties/api';
jest.mock('@/services/flowproperties/api', () => ({
  getFlowpropertyDetail: jest.fn(),
  getReferenceUnit: jest.fn(async () => ({ data: { refUnitName: 'kg' } })),
}));
jest.mock('@/services/flowproperties/util', () => ({
  genFlowpropertyFromData: (data: unknown) => data,
}));
jest.mock('@/pages/Flowproperties/Components/edit', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/pages/Flowproperties/Components/view', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/pages/Flowproperties/Components/select/drawer', () => ({
  __esModule: true,
  default: ({ onData }: { onData: (id: string, version: string) => void }) => (
    <button type='button' onClick={() => onData('picked', '1')}>
      Full picker
    </button>
  ),
}));
import FlowForm from '@/pages/Flows/Components/select/form';
import { getFlowDetail } from '@/services/flows/api';
jest.mock('@/services/flows/api', () => ({
  getFlowDetail: jest.fn(),
  getReferenceUnit: jest.fn(async () => ({ data: { refUnitName: 'kg' } })),
}));
jest.mock('@/services/flows/util', () => ({
  genFlowFromData: (data: unknown) => data,
  genFlowNameJson: (data: any) => data?.baseName ?? [],
}));
jest.mock('@/pages/Flows/Components/edit', () => ({ __esModule: true, default: () => null }));
jest.mock('@/pages/Flows/Components/view', () => ({ __esModule: true, default: () => null }));
jest.mock('@/pages/Flows/Components/select/drawer', () => ({
  __esModule: true,
  default: ({ onData }: { onData: (id: string, version: string) => void }) => (
    <button type='button' onClick={() => onData('picked', '1')}>
      Full picker
    </button>
  ),
}));
import SourceForm from '@/pages/Sources/Components/select/form';
import { getSourceDetail } from '@/services/sources/api';
jest.mock('@/services/sources/api', () => ({
  getSourceDetail: jest.fn(),
  getReferenceUnit: jest.fn(async () => ({ data: { refUnitName: 'kg' } })),
}));
jest.mock('@/services/sources/util', () => ({ genSourceFromData: (data: unknown) => data }));
jest.mock('@/pages/Sources/Components/edit', () => ({ __esModule: true, default: () => null }));
jest.mock('@/pages/Sources/Components/view', () => ({ __esModule: true, default: () => null }));
jest.mock('@/pages/Sources/Components/select/drawer', () => ({
  __esModule: true,
  default: ({ onData }: { onData: (id: string, version: string) => void }) => (
    <button type='button' onClick={() => onData('picked', '1')}>
      Full picker
    </button>
  ),
}));
import UnitGroupForm from '@/pages/Unitgroups/Components/select/form';
import { getUnitGroupDetail, getReferenceUnit } from '@/services/unitgroups/api';
jest.mock('@/services/unitgroups/api', () => ({
  getUnitGroupDetail: jest.fn(),
  getReferenceUnit: jest.fn(async () => ({ data: { refUnitName: 'kg' } })),
}));
jest.mock('@/services/unitgroups/util', () => ({ genUnitGroupFromData: (data: unknown) => data }));
jest.mock('@/pages/Unitgroups/Components/edit', () => ({ __esModule: true, default: () => null }));
jest.mock('@/pages/Unitgroups/Components/view', () => ({ __esModule: true, default: () => null }));
jest.mock('@/pages/Unitgroups/Components/select/drawer', () => ({
  __esModule: true,
  default: ({ onData }: { onData: (id: string, version: string) => void }) => (
    <button type='button' onClick={() => onData('picked', '1')}>
      Full picker
    </button>
  ),
}));

const cases = [
  {
    kind: 'contact' as const,
    Component: ContactForm,
    getDetail: jest.mocked(getContactDetail),
    root: 'contactDataSet',
    info: 'contactInformation',
    field: 'common:shortName',
  },
  {
    kind: 'flowproperty' as const,
    Component: FlowpropertyForm,
    getDetail: jest.mocked(getFlowpropertyDetail),
    root: 'flowPropertyDataSet',
    info: 'flowPropertiesInformation',
    field: 'common:name',
  },
  {
    kind: 'flow' as const,
    Component: FlowForm,
    getDetail: jest.mocked(getFlowDetail),
    root: 'flowDataSet',
    info: 'flowInformation',
    field: 'name',
  },
  {
    kind: 'source' as const,
    Component: SourceForm,
    getDetail: jest.mocked(getSourceDetail),
    root: 'sourceDataSet',
    info: 'sourceInformation',
    field: 'common:shortName',
  },
  {
    kind: 'unitgroup' as const,
    Component: UnitGroupForm,
    getDetail: jest.mocked(getUnitGroupDetail),
    root: 'unitGroupDataSet',
    info: 'unitGroupInformation',
    field: 'common:name',
  },
];
const chip = jest.mocked(ReferenceChipField);
const latestChip = () => chip.mock.calls[chip.mock.calls.length - 1]![0] as ReferenceChipFieldProps;
const description = [{ '@xml:lang': 'en', '#text': 'Selected reference' }];
function detail(testCase: (typeof cases)[number], id = 'picked', extra = {}) {
  return {
    success: true,
    data: {
      id,
      version: '1',
      userId: 'owner',
      ruleVerification: true,
      json: {
        [testCase.root]: {
          [testCase.info]: {
            dataSetInformation: {
              [testCase.field]: testCase.kind === 'flow' ? { baseName: description } : description,
            },
          },
        },
      },
      ...extra,
    },
  };
}
function mount(testCase: (typeof cases)[number], props = {}) {
  let form!: import('antd').FormInstance;
  const onData = jest.fn();
  function Harness() {
    [form] = Form.useForm();
    const Component = testCase.Component;
    return (
      <ConfigProvider theme={{ token: { motion: false } }}>
        <WorkspaceHostProvider>
          <Form form={form}>
            <Component
              drawerVisible={false}
              name={['ref']}
              label='Reference'
              lang='en'
              formRef={{ current: form }}
              onData={onData}
              {...props}
            />
          </Form>
        </WorkspaceHostProvider>
      </ConfigProvider>
    );
  }
  return {
    ...render(<Harness />),
    get form() {
      return form;
    },
    onData,
  };
}
beforeEach(() => {
  chip.mockClear();
  jest.mocked(fetchEntityDetailCached).mockImplementation(
    async (kind, id) =>
      detail(
        cases.find((item) => item.kind === kind)!,
        id,
      ) as never,
  );
  cases.forEach((testCase) =>
    testCase.getDetail.mockReset().mockResolvedValue(detail(testCase) as never),
  );
});
afterEach(cleanup);
describe.each(cases)('$kind workspace reference adapter', (testCase) => {
  it('selects through the full picker, refreshes the exact reference and checks ownership', async () => {
    const view = mount(testCase);
    expect(latestChip().type).toBe(testCase.kind);
    expect(latestChip().canEdit).toBe(false);
    await act(async () => latestChip().onUpdateReference!());
    expect(testCase.getDetail).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Full picker' }));
    await act(async () => {});
    expect(view.form.getFieldValue(['ref'])).toMatchObject({
      '@refObjectId': 'picked',
      '@version': '1',
      'common:shortDescription': description,
    });
    expect(view.onData).toHaveBeenCalledTimes(1);
    expect(latestChip().canEdit).toBe(true);
    await act(async () => latestChip().onUpdateReference!());
    expect(testCase.getDetail).toHaveBeenLastCalledWith('picked', '1');
    expect(view.onData).toHaveBeenCalledTimes(2);
    for (const extra of [{ userId: 'other' }, { stateCode: 20 }, { userId: undefined }]) {
      testCase.getDetail.mockResolvedValueOnce(detail(testCase, 'picked', extra) as never);
      await act(async () => latestChip().onSelectReference!('picked', '1'));
      expect(latestChip().canEdit).toBe(false);
    }
  });
  it('rejects late selections and accepts missing detail without inventing a version', async () => {
    const first = deferred<any>();
    const second = deferred<any>();
    testCase.getDetail.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const view = mount(testCase);
    let old!: void | Promise<void>;
    let current!: void | Promise<void>;
    act(() => {
      old = latestChip().onSelectReference!('old', '1');
      current = latestChip().onSelectReference!('new', '1');
    });
    await act(async () => {
      second.resolve(detail(testCase, 'new'));
      await current;
    });
    await act(async () => {
      first.resolve(detail(testCase, 'old'));
      await old;
    });
    expect(view.form.getFieldValue(['ref', '@refObjectId'])).toBe('new');
    expect(view.onData).toHaveBeenCalledTimes(1);
    testCase.getDetail.mockResolvedValueOnce({ data: null } as never);
    await act(async () => latestChip().onSelectReference!('missing', '1'));
    expect(view.form.getFieldValue(['ref', '@refObjectId'])).toBe('missing');
    expect(view.form.getFieldValue(['ref', '@version'])).toBe(
      testCase.kind === 'flow' ? '' : undefined,
    );
    const calls = testCase.getDetail.mock.calls.length;
    await act(async () => latestChip().onUpdateReference!());
    expect(testCase.getDetail).toHaveBeenCalledTimes(calls);
  });
  if (testCase.kind === 'contact') {
    it('omits the full picker when disabled', () => {
      mount(testCase, { disabled: true });
      expect(screen.queryByRole('button', { name: 'Full picker' })).not.toBeInTheDocument();
      expect(latestChip().disabled).toBe(true);
    });
  }
});

it('rejects a stale reference-unit response and renders multilingual reference-unit comments', async () => {
  const pending = deferred<any>();
  jest.mocked(getReferenceUnit).mockReturnValueOnce(pending.promise);
  const testCase = cases.find((item) => item.kind === 'unitgroup')!;
  const selected = detail(testCase);
  (selected.data.json[testCase.root] as any).units = {
    unit: { '@dataSetInternalID': '0', name: 'kg', generalComment: description },
  };
  (selected.data.json[testCase.root] as any)[testCase.info].quantitativeReference = {
    referenceToReferenceUnit: '0',
  };
  testCase.getDetail.mockResolvedValueOnce(selected as never);
  const view = mount(testCase);
  await act(async () => latestChip().onSelectReference!('picked', '1'));
  expect(view.form.getFieldValue(['ref', 'refUnit'])).toEqual({
    name: 'kg',
    generalComment: description,
  });
  act(() => view.form.setFieldValue(['ref'], { '@refObjectId': 'new', '@version': '1' }));
  await act(async () => {});
  await act(async () =>
    pending.resolve({ data: { refUnitName: 'Stale unit', refUnitGeneralComment: [] } }),
  );
  expect(view.form.getFieldValue(['ref', 'refUnit', 'name'])).toBe('kg');
});
