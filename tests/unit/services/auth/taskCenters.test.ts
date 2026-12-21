// @ts-nocheck
const flush = async () => {
  for (let i = 0; i < 12; i += 1) await Promise.resolve();
};
async function setup(authOverride?: any) {
  vi.resetModules();
  let callback: any;
  const auth =
    authOverride !== undefined
      ? authOverride
      : {
          getClaims: vi
            .fn()
            .mockResolvedValue({ data: { claims: { sub: 'owner-b' } }, error: null }),
          onAuthStateChange: vi.fn((listener) => {
            callback = listener;
            return { data: { subscription: { unsubscribe: vi.fn() } } };
          }),
        };
  const bind = [vi.fn(), vi.fn(), vi.fn()];
  vi.doMock('@/services/supabase', () => ({ supabase: { auth } }));
  vi.doMock('@/services/lca/taskCenter', () => ({ bindLcaTaskCenterOwner: bind[0] }));
  vi.doMock('@/services/tidasPackage/taskCenter', () => ({
    bindTidasPackageTaskCenterOwner: bind[1],
  }));
  vi.doMock('@/services/dataProducts/taskCenter', () => ({
    bindDataProductTaskCenterOwner: bind[2],
  }));
  const module = await import('@/services/auth/taskCenters');
  const onIdentityChange = vi.fn();
  const subscription = module.subscribeToTaskCenterAuthChanges(onIdentityChange);
  return {
    module,
    auth,
    bind,
    subscription,
    onIdentityChange,
    event: (event, id) => callback(event, id ? { user: { id } } : null),
  };
}
describe('verified task-center auth ownership', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.doUnmock('@/services/supabase');
    vi.doUnmock('@/services/lca/taskCenter');
    vi.doUnmock('@/services/tidasPackage/taskCenter');
    vi.doUnmock('@/services/dataProducts/taskCenter');
  });
  it('exposes only verified admitted ownership for document-local editor recovery', async () => {
    const { module, event, subscription } = await setup();
    expect(module.getAdmittedSessionIdentity()).toEqual({ ownerId: null, generation: 0 });
    module.bindTaskCenterOwner(' owner-a ');
    const admitted = module.getAdmittedSessionIdentity();
    expect(admitted).toEqual({ ownerId: 'owner-a', generation: 1 });
    event('TOKEN_REFRESHED', 'owner-a');
    expect(module.getAdmittedSessionIdentity()).toEqual(admitted);
    event('SIGNED_IN', 'owner-b');
    expect(module.getAdmittedSessionIdentity().ownerId).toBeNull();
    expect(module.getAdmittedSessionIdentity().generation).toBeGreaterThan(admitted.generation);
    expect(module.bindTaskCenterOwner('owner-b')).toBe(false);
    expect(module.getAdmittedSessionIdentity().ownerId).toBeNull();
    subscription.unsubscribe();
    const fresh = await setup();
    fresh.module.bindTaskCenterOwner('owner-a');
    fresh.module.bindTaskCenterOwner(null);
    expect(fresh.module.getAdmittedSessionIdentity().ownerId).toBeNull();
    fresh.subscription.unsubscribe();
  });
  it('invalidates cross-tab identity immediately and requests full app admission outside the SDK callback', async () => {
    const { module, auth, bind, event, subscription, onIdentityChange } = await setup();
    module.bindTaskCenterOwner('owner-a');
    const staleAdmission = module.getTaskCenterIdentityGeneration();
    const notified = vi.fn();
    const unsubscribe = module.subscribeTaskCenterIdentity(notified);
    event('SIGNED_OUT', null);
    event('SIGNED_IN', 'owner-b');
    bind.forEach((mock) => expect(mock).toHaveBeenLastCalledWith(null));
    expect(auth.getClaims).not.toHaveBeenCalled();
    expect(module.bindTaskCenterOwner('owner-a', staleAdmission)).toBe(false);
    vi.runOnlyPendingTimers();
    await flush();
    bind.forEach((mock) => expect(mock).toHaveBeenLastCalledWith(null));
    expect(onIdentityChange).toHaveBeenCalledTimes(1);
    expect(notified).toHaveBeenCalledTimes(2);
    // A same-document lookup must not clear the reload barrier.
    expect(module.bindTaskCenterOwner('owner-b')).toBe(false);
    const generation = module.getTaskCenterIdentityGeneration();
    const calls = bind[0].mock.calls.length;
    event('TOKEN_REFRESHED', 'owner-b');
    event('SIGNED_IN', 'owner-b');
    vi.runOnlyPendingTimers();
    await flush();
    expect(module.getTaskCenterIdentityGeneration()).toBe(generation);
    expect(bind[0]).toHaveBeenCalledTimes(calls);
    expect(onIdentityChange).toHaveBeenCalledTimes(1);
    expect(auth.getClaims).not.toHaveBeenCalled();
    unsubscribe();
    subscription.unsubscribe();
  });
  it('keeps anonymous startup unadmitted and preserves the foreign barrier across same-document clearing', async () => {
    const { module, auth, bind, event, subscription, onIdentityChange } = await setup();
    event('INITIAL_SESSION', 'owner-b');
    vi.runOnlyPendingTimers();
    await flush();
    expect(auth.getClaims).not.toHaveBeenCalled();
    expect(onIdentityChange).not.toHaveBeenCalled();
    module.bindTaskCenterOwner('owner-a');
    event('SIGNED_IN', 'owner-b');
    expect(module.bindTaskCenterOwner(null)).toBe(true);
    expect(module.bindTaskCenterOwner('owner-b')).toBe(false);
    vi.runOnlyPendingTimers();
    await flush();
    bind.forEach((mock) => expect(mock).toHaveBeenLastCalledWith(null));
    expect(onIdentityChange).toHaveBeenCalledTimes(1);
    subscription.unsubscribe();
  });

  it('cancels an unsubscribed foreign reload and permits admission only in a fresh document', async () => {
    const old = await setup();
    old.module.bindTaskCenterOwner('owner-a');
    old.event('SIGNED_IN', 'owner-b');
    old.subscription.unsubscribe();
    vi.runOnlyPendingTimers();
    expect(old.onIdentityChange).not.toHaveBeenCalled();
    expect(old.module.bindTaskCenterOwner('owner-b')).toBe(false);
    const fresh = await setup();
    expect(fresh.module.bindTaskCenterOwner('owner-b')).toBe(true);
    const generation = fresh.module.getTaskCenterIdentityGeneration();
    fresh.event('TOKEN_REFRESHED', 'owner-b');
    fresh.event('SIGNED_IN', 'owner-b');
    vi.runOnlyPendingTimers();
    expect(fresh.module.getTaskCenterIdentityGeneration()).toBe(generation);
    expect(fresh.onIdentityChange).not.toHaveBeenCalled();
    fresh.subscription.unsubscribe();
  });

  it('requests fresh application admission after cross-tab signout without reading claims or hydrating another owner', async () => {
    const { module, auth, bind, event, subscription, onIdentityChange } = await setup();
    module.bindTaskCenterOwner('owner-a');
    event('SIGNED_OUT', null);
    expect(onIdentityChange).not.toHaveBeenCalled();
    bind.forEach((mock) => expect(mock).toHaveBeenLastCalledWith(null));
    vi.runOnlyPendingTimers();
    await flush();
    expect(auth.getClaims).not.toHaveBeenCalled();
    expect(onIdentityChange).toHaveBeenCalledTimes(1);
    event('SIGNED_OUT', null);
    subscription.unsubscribe();
    vi.runOnlyPendingTimers();
    expect(onIdentityChange).toHaveBeenCalledTimes(1);
  });

  it('does not let a same-document admission cancel a signout reload', async () => {
    const { module, event, subscription, onIdentityChange } = await setup();
    module.bindTaskCenterOwner('owner-a');
    event('SIGNED_OUT', null);
    expect(module.bindTaskCenterOwner('owner-b')).toBe(false);
    vi.runOnlyPendingTimers();
    expect(onIdentityChange).toHaveBeenCalledTimes(1);
    subscription.unsubscribe();
  });

  it('suppresses the superseded reload when auth notifications reenter through a synchronous subscriber', async () => {
    const { module, event, subscription, onIdentityChange } = await setup();
    module.bindTaskCenterOwner('owner-a');
    let changedAgain = false;
    const unsubscribe = module.subscribeTaskCenterIdentity(() => {
      if (!changedAgain) {
        changedAgain = true;
        event('SIGNED_IN', 'owner-c');
      }
    });
    event('SIGNED_IN', 'owner-b');
    vi.runOnlyPendingTimers();
    expect(onIdentityChange).toHaveBeenCalledTimes(1);
    expect(module.bindTaskCenterOwner('owner-c')).toBe(false);
    unsubscribe();
    subscription.unsubscribe();
  });

  it('normalizes owner identity and permits duplicate admission without restarting domain recovery', async () => {
    const { module, bind, subscription } = await setup();
    module.bindTaskCenterOwner(' owner-a ');
    const generation = module.getTaskCenterIdentityGeneration();
    module.bindTaskCenterOwner('owner-a');
    expect(module.getTaskCenterIdentityGeneration()).toBe(generation);
    module.bindTaskCenterOwner(' ');
    bind.forEach((mock) => expect(mock).toHaveBeenLastCalledWith(null));
    subscription.unsubscribe();
  });
  it.each([null, 17, { getClaims: vi.fn() }, () => undefined])(
    'supports isolated bootstrap without an SDK event surface',
    async (auth) => {
      expect((await setup(auth)).subscription).toBeUndefined();
    },
  );
});
