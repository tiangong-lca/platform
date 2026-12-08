import {
  isRequiredReferenceRule,
  useReferenceSelectFormState,
} from '@/components/EntityWorkspace/useReferenceSelectFormState';
import { getRefData } from '@/services/general/api';
import { fetchEntityDetailCached, subscribeEntityCache } from '@/services/workspace/entityCache';
import { act, renderHook } from '@testing-library/react';
import { deferred } from './testUtils';
type RefCheckType = import('@/contexts/refCheckContext').RefCheckType;
type Rule = import('antd/es/form').Rule;

let mockMounted = true;
let mockWatched: Record<string, unknown> | undefined;
let mockChecks: { refCheckData?: RefCheckType[] | null } | undefined;
jest.mock('@/contexts/workspaceHostContext', () => ({
  useWorkspaceHost: () => ({ mounted: mockMounted }),
}));
jest.mock('@/contexts/refCheckContext', () => ({ useRefCheckContext: () => mockChecks }));
jest.mock('antd', () => ({ Form: { useWatch: jest.fn(() => mockWatched) } }));
jest.mock('@/services/general/api', () => ({ getRefData: jest.fn() }));
jest.mock('@/services/workspace/entityCache', () => ({
  fetchEntityDetailCached: jest.fn(),
  subscribeEntityCache: jest.fn(),
}));
const fetchDetail = jest.mocked(fetchEntityDetailCached);
const subscribe = jest.mocked(subscribeEntityCache);
let refresh: () => void;
const unsubscribe = jest.fn();
const onSync = jest.fn();
const formRef = { current: { getFieldValue: jest.fn() } };
const options = () => ({
  entityKind: 'contact' as const,
  legacyRefTable: 'contacts' as const,
  name: ['ref'],
  formRef: formRef as any,
  onIdVersionSync: onSync,
});
const ref = { id: 'a', version: '1', userId: 'owner', ruleVerification: false, stateCode: 0 };
beforeEach(() => {
  mockMounted = true;
  mockWatched = { '@refObjectId': 'a', '@version': '1' };
  mockChecks = { refCheckData: [] };
  onSync.mockReset();
  unsubscribe.mockReset();
  formRef.current.getFieldValue.mockReset();
  fetchDetail.mockReset().mockResolvedValue({ data: ref, success: true } as never);
  subscribe.mockImplementation((listener) => {
    refresh = listener;
    return unsubscribe;
  });
});

it('splits required object rules while retaining function and optional rules', async () => {
  const required = { required: true };
  const optional = { required: false };
  const factory: Rule = () => ({ required: true });
  expect(
    [null, factory, {}, optional, required].map((rule) => isRequiredReferenceRule(rule as Rule)),
  ).toEqual([false, false, false, false, true]);
  const { result } = renderHook(() =>
    useReferenceSelectFormState({ ...options(), rules: [required, optional, factory] }),
  );
  await act(async () => {});
  expect(result.current.requiredRules).toEqual([required]);
  expect(result.current.notRequiredRules).toEqual([optional, factory]);
  expect(result.current.isRequired).toBe(true);
  expect(result.current.errRef).toEqual({
    id: 'a',
    version: '1',
    ruleVerification: false,
    nonExistent: false,
  });
});

it('uses the nested field fallback and synchronizes each identity once with the latest callback', async () => {
  mockWatched = undefined;
  formRef.current.getFieldValue.mockImplementation((path: string[]) =>
    path[path.length - 1] === '@version' ? '1' : 'a',
  );
  const nextSync = jest.fn();
  const { result, rerender } = renderHook(
    ({ callback }) =>
      useReferenceSelectFormState({
        ...options(),
        parentName: ['parent'],
        onIdVersionSync: callback,
      }),
    { initialProps: { callback: onSync } },
  );
  await act(async () => {});
  expect(formRef.current.getFieldValue).toHaveBeenCalledWith(['parent', 'ref', '@refObjectId']);
  expect(onSync).toHaveBeenCalledTimes(1);
  rerender({ callback: nextSync });
  expect(nextSync).not.toHaveBeenCalled();
  mockWatched = { '@refObjectId': 'b', '@version': '2' };
  rerender({ callback: nextSync });
  await act(async () => {});
  expect(nextSync).toHaveBeenCalledWith('b', '2');
  expect(result.current.id).toBe('b');
});

it('waits for visibility in classic forms and always synchronizes in a workspace', async () => {
  mockMounted = false;
  const { result, rerender } = renderHook(() =>
    useReferenceSelectFormState({ ...options(), syncWhenVisible: false }),
  );
  expect(result.current.id).toBeUndefined();
  expect(onSync).not.toHaveBeenCalled();
  mockMounted = true;
  rerender();
  await act(async () => {});
  expect(result.current.id).toBe('a');
  expect(onSync).toHaveBeenCalledWith('a', '1');
});

it('discards old cache refreshes and responses after identity change or unmount', async () => {
  const first = deferred<any>();
  const second = deferred<any>();
  const oldIdentity = deferred<any>();
  const afterUnmount = deferred<any>();
  fetchDetail
    .mockReturnValueOnce(first.promise)
    .mockReturnValueOnce(second.promise)
    .mockReturnValueOnce(oldIdentity.promise)
    .mockReturnValueOnce(afterUnmount.promise);
  const { result, rerender, unmount } = renderHook(() => useReferenceSelectFormState(options()));
  act(() => refresh());
  await act(async () => second.resolve({ data: { ...ref, userId: 'latest' } }));
  await act(async () => first.resolve({ data: { ...ref, userId: 'stale' } }));
  expect(result.current.dataUserId).toBe('latest');
  act(() => refresh());
  mockWatched = { '@refObjectId': 'b', '@version': '2' };
  rerender();
  await act(async () => oldIdentity.resolve({ data: { ...ref, userId: 'stale' } }));
  expect(result.current.refData).toBeNull();
  const epoch = result.current.selectionEpoch;
  unmount();
  await act(async () => afterUnmount.resolve({ data: ref }));
  expect(epoch.current).toBe(1);
  expect(unsubscribe).toHaveBeenCalledTimes(2);
});

it('retains a missing-reference error across empty validation refreshes and matches context errors', async () => {
  fetchDetail.mockResolvedValue({ data: null, success: false });
  const { result, rerender } = renderHook(() => useReferenceSelectFormState(options()));
  await act(async () => {});
  expect(result.current.errRef).toEqual({
    id: 'a',
    version: '1',
    ruleVerification: true,
    nonExistent: true,
  });
  mockChecks = { refCheckData: [] };
  rerender();
  expect(result.current.errRef?.nonExistent).toBe(true);
  const error = { ...ref, nonExistent: false };
  mockChecks = { refCheckData: [error] };
  rerender();
  expect(result.current.errRef).toBe(error);
});

it.each([
  { id: undefined },
  { version: undefined },
  { ruleVerification: true },
  { stateCode: 100 },
  { stateCode: 200 },
])('does not flag an ineligible detail: %j', async (patch) => {
  fetchDetail.mockResolvedValue({ data: { ...ref, ...patch }, success: true } as never);
  const { result } = renderHook(() =>
    useReferenceSelectFormState({ ...options(), rules: [{ required: true }] }),
  );
  await act(async () => {});
  expect(result.current.errRef).toBeNull();
  act(() => result.current.updateErrRefByDetail({ ...ref, ...patch }));
  expect(result.current.errRef).toBeNull();
});

it.each([undefined, {}, { '@refObjectId': 'a' }])(
  'does not fetch an incomplete reference: %j',
  async (value) => {
    mockWatched = value;
    mockChecks = undefined;
    const { result } = renderHook(() =>
      useReferenceSelectFormState({ ...options(), formRef: { current: undefined } }),
    );
    await act(async () => {});
    expect(fetchDetail).not.toHaveBeenCalled();
    expect(result.current.refData).toBeNull();
  },
);

it('supports a custom legacy error resolver and a sparse legacy form instance', async () => {
  mockMounted = false;
  mockWatched = undefined;
  mockChecks = { refCheckData: null };
  const resolver = jest.fn(() => null);
  renderHook(() =>
    useReferenceSelectFormState({
      ...options(),
      formRef: { current: {} as any },
      resolveLegacyRefError: resolver,
    }),
  );
  expect(resolver).toHaveBeenCalledWith(
    expect.objectContaining({ id: undefined, version: undefined, refCheckData: null }),
  );
  expect(getRefData).not.toHaveBeenCalled();
});
