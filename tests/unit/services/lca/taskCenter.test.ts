import type { Mock } from 'vitest';
// @ts-nocheck

const STORAGE_KEY = 'tg_lca_task_center_v2:owner-a';

const buildWorkerJob = (workerJobId: string, status: string, overrides: any = {}) => ({
  id: workerJobId,
  jobKind: overrides.jobKind ?? 'lca.solve_one',
  status,
  phase: overrides.phase ?? null,
  subjectType: 'lca_job',
  subjectId: overrides.subjectId ?? overrides.lcaJobId ?? workerJobId,
  subjectVersion: overrides.subjectVersion ?? overrides.snapshotId ?? 'snapshot-1',
  result:
    overrides.result !== undefined
      ? overrides.result
      : status === 'completed'
        ? {
            lcaJobId: overrides.lcaJobId ?? overrides.subjectId ?? workerJobId,
            snapshotId: overrides.snapshotId ?? 'snapshot-1',
            resultId: overrides.resultId ?? 'result-1',
          }
        : null,
  errorCode: overrides.errorCode ?? null,
  errorMessage: overrides.errorMessage ?? null,
  createdAt: '2026-03-12T12:00:00.000Z',
  updatedAt: '2026-03-12T12:00:10.000Z',
});

const mockWorkerJobReads = (mock: Mock, jobsById: Record<string, any>) => {
  mock.mockImplementation(async (request: any) => {
    if (request?.action === 'read') {
      const job = jobsById[request.jobId];
      if (job instanceof Error) {
        return { data: null, error: { message: job.message } };
      }
      return { data: job ?? null, error: job ? null : { message: 'worker_job_not_found' } };
    }
    return { data: [], error: null };
  });
};

const flushAsync = async () => {
  for (let index = 0; index < 24; index += 1) {
    await Promise.resolve();
  }
};

const createDeferred = () => {
  let resolve: (value: any) => void;
  let reject: (reason?: any) => void;
  const promise = new Promise((nextResolve, nextReject) => {
    resolve = nextResolve;
    reject = nextReject;
  });
  return { promise, resolve: resolve!, reject: reject! };
};

const storePersistedTasks = (tasks: any[], overrides: Record<string, any> = {}) => {
  window.localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      version: 1,
      savedAt: '2026-03-12T12:00:00.000Z',
      tasks,
      ...overrides,
    }),
  );
};

async function loadTaskCenterModule(setupMocks?: (mocks: any) => void) {
  vi.resetModules();

  const mocks = {
    submitLcaSolve: vi.fn(),
    requestWorkerJobsApi: vi.fn().mockResolvedValue({ data: [], error: null }),
  };

  setupMocks?.(mocks);

  vi.doMock('@/services/lca/api', () => ({
    __esModule: true,
    submitLcaSolve: (...args: any[]) => mocks.submitLcaSolve(...args),
  }));

  vi.doMock('@/services/workerJobs/api', () => ({
    __esModule: true,
    requestWorkerJobsApi: (...args: any[]) => mocks.requestWorkerJobsApi(...args),
  }));

  const module = await import('@/services/lca/taskCenter');
  module.bindLcaTaskCenterOwner('owner-a');
  return { module, mocks };
}

describe('lca task center', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-03-12T12:00:00.000Z'));
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.doUnmock('@/services/lca/api');
    vi.doUnmock('@/services/workerJobs/api');
    window.localStorage.clear();
  });

  it('shares an in-flight list read across concurrent refresh requests', async () => {
    const { module, mocks } = await loadTaskCenterModule();
    await flushAsync();
    mocks.requestWorkerJobsApi.mockClear();
    const pending = createDeferred();
    mocks.requestWorkerJobsApi.mockReturnValue(pending.promise);
    const first = module.refreshLcaTasksFromWorkerJobs();
    const second = module.refreshLcaTasksFromWorkerJobs();
    expect(mocks.requestWorkerJobsApi).toHaveBeenCalledTimes(1);
    pending.resolve({ data: [], error: null });
    await Promise.all([first, second]);
  });

  it('discards a previous owner list response after switching accounts', async () => {
    const { module, mocks } = await loadTaskCenterModule();
    await flushAsync();
    const pending = createDeferred();
    mocks.requestWorkerJobsApi.mockReturnValueOnce(pending.promise);
    const previous = module.refreshLcaTasksFromWorkerJobs();
    module.bindLcaTaskCenterOwner?.('owner-b');
    await flushAsync();
    pending.resolve({ data: [buildWorkerJob('owner-a-job', 'completed')], error: null });
    await previous;
    expect(module.listLcaTasks()).toEqual([]);
  });

  it('isolates storage by owner, drops unattributable legacy tasks, and performs no anonymous reads', async () => {
    storePersistedTasks([
      {
        id: 'owner-a-cache',
        sequence: 1,
        mode: 'single',
        scope: 'full_library',
        state: 'completed',
        phase: 'completed',
        message: 'done',
        createdAt: '2026-03-12T12:00:00Z',
        updatedAt: '2026-03-12T12:00:00Z',
        phaseTimeline: [],
      },
    ]);
    window.localStorage.setItem('tg_lca_task_center_v1', window.localStorage.getItem(STORAGE_KEY)!);
    const { module, mocks } = await loadTaskCenterModule();
    await flushAsync();
    expect(module.listLcaTasks()[0].id).toBe('owner-a-cache');
    expect(window.localStorage.getItem('tg_lca_task_center_v1')).toBeNull();
    module.bindLcaTaskCenterOwner('owner-b');
    await flushAsync();
    expect(module.listLcaTasks()).toEqual([]);
    module.bindLcaTaskCenterOwner('owner-a');
    expect(module.listLcaTasks()[0].id).toBe('owner-a-cache');
    module.bindLcaTaskCenterOwner(null);
    await flushAsync();
    mocks.requestWorkerJobsApi.mockClear();
    await module.refreshLcaTasksFromWorkerJobs();
    expect(mocks.requestWorkerJobsApi).not.toHaveBeenCalled();
    expect(() => module.submitLcaTask({ demand_mode: 'all_unit' })).toThrow('authenticated');
    expect(() => module.getLcaTaskStorageKey(' ')).toThrow('authenticated');
    expect(module.getLcaTaskStorageKey(' owner/a ')).toBe('tg_lca_task_center_v2:owner%2Fa');
  });

  it('ignores late submission and polling results without carrying work to the next owner', async () => {
    const submit = createDeferred();
    const { module, mocks } = await loadTaskCenterModule(({ submitLcaSolve }) =>
      submitLcaSolve.mockReturnValue(submit.promise),
    );
    await flushAsync();
    module.submitLcaTask({ demand_mode: 'all_unit' });
    module.bindLcaTaskCenterOwner('owner-b');
    submit.resolve({
      mode: 'snapshot_building',
      build_job_id: 'build-a',
      build_worker_job_id: 'worker-a',
    });
    await flushAsync();
    expect(module.listLcaTasks()).toEqual([]);
    expect(
      mocks.requestWorkerJobsApi.mock.calls.filter(([request]) => request.action === 'read'),
    ).toEqual([]);
    const pendingRead = createDeferred();
    mocks.submitLcaSolve.mockResolvedValue({
      mode: 'queued',
      job_id: 'solve-b',
      worker_job_id: 'worker-b',
    });
    mocks.requestWorkerJobsApi.mockImplementation((request) =>
      request.action === 'read' ? pendingRead.promise : Promise.resolve({ data: [], error: null }),
    );
    module.submitLcaTask({ demand_mode: 'all_unit' });
    await flushAsync();
    module.bindLcaTaskCenterOwner('owner-c');
    pendingRead.resolve({ data: buildWorkerJob('worker-b', 'running'), error: null });
    await flushAsync();
    vi.advanceTimersByTime(5000);
    await flushAsync();
    expect(module.listLcaTasks()).toEqual([]);
    expect(
      mocks.requestWorkerJobsApi.mock.calls.filter(([request]) => request.action === 'read'),
    ).toHaveLength(1);
  });

  it('keeps stable same-owner refresh identity and cancels a waiting poll on logout', async () => {
    const { module, mocks } = await loadTaskCenterModule();
    await flushAsync();
    module.bindLcaTaskCenterOwner('owner-a');
    mocks.requestWorkerJobsApi.mockResolvedValue({
      data: [buildWorkerJob('stable-job', 'completed')],
      error: null,
    });
    await module.refreshLcaTasksFromWorkerJobs();
    const timeline = module.listLcaTasks()[0].phaseTimeline;
    await module.refreshLcaTasksFromWorkerJobs();
    expect(module.listLcaTasks()[0].phaseTimeline).toBe(timeline);
    mocks.submitLcaSolve.mockResolvedValue({
      mode: 'queued',
      job_id: 'waiting-job',
      worker_job_id: 'waiting-worker',
    });
    mocks.requestWorkerJobsApi.mockResolvedValue({
      data: buildWorkerJob('waiting-worker', 'running'),
      error: null,
    });
    module.submitLcaTask({ demand_mode: 'all_unit' });
    await flushAsync();
    module.bindLcaTaskCenterOwner(' ');
    module.removeLcaTask('stable-job');
    module.clearFinishedLcaTasks();
    vi.advanceTimersByTime(5000);
    await flushAsync();
    expect(module.listLcaTasks()).toEqual([]);
    expect(
      mocks.requestWorkerJobsApi.mock.calls.filter(([request]) => request.action === 'read'),
    ).toHaveLength(1);
  });

  it('fences recovery discovery and reentrant owner changes before processing submit responses', async () => {
    storePersistedTasks([
      {
        id: 'legacy-job',
        sequence: 1,
        mode: 'single',
        scope: 'full_library',
        state: 'running',
        phase: 'solving',
        solveJobId: 'legacy-solve',
        message: 'waiting',
        createdAt: '2026-03-12T12:00:00Z',
        updatedAt: '2026-03-12T12:00:00Z',
        phaseTimeline: [],
      },
    ]);
    const pending = createDeferred();
    const { module, mocks } = await loadTaskCenterModule(({ requestWorkerJobsApi }) =>
      requestWorkerJobsApi.mockReturnValueOnce(pending.promise),
    );
    module.bindLcaTaskCenterOwner('owner-b');
    pending.resolve({ data: [], error: null });
    await flushAsync();
    expect(module.listLcaTasks()).toEqual([]);
    mocks.submitLcaSolve.mockResolvedValue({
      mode: 'queued',
      job_id: 'queued-job',
      worker_job_id: 'queued-worker',
    });
    const unsubscribe = module.subscribeLcaTasks(() => {
      if (module.listLcaTasks().some((task) => task.workerJobId === 'queued-worker'))
        module.bindLcaTaskCenterOwner(null);
    });
    module.submitLcaTask({ demand_mode: 'all_unit' });
    await flushAsync();
    unsubscribe();
    expect(module.listLcaTasks()).toEqual([]);
    expect(
      mocks.requestWorkerJobsApi.mock.calls.filter(([request]) => request.action === 'read'),
    ).toEqual([]);
  });

  it('does not submit after a synchronous owner change and does not replay work on duplicate binds', async () => {
    const { module, mocks } = await loadTaskCenterModule();
    await flushAsync();
    const unsubscribe = module.subscribeLcaTasks(() => {
      if (module.listLcaTasks().length) module.bindLcaTaskCenterOwner(null);
    });
    module.submitLcaTask({ demand_mode: 'all_unit' });
    await flushAsync();
    expect(mocks.submitLcaSolve).not.toHaveBeenCalled();
    unsubscribe();
    module.bindLcaTaskCenterOwner('owner-a');
    await flushAsync();
    mocks.submitLcaSolve.mockClear();
    mocks.submitLcaSolve.mockReturnValue(createDeferred().promise);
    module.submitLcaTask({ demand_mode: 'all_unit' });
    await flushAsync();
    const readCount = mocks.requestWorkerJobsApi.mock.calls.length;
    module.bindLcaTaskCenterOwner('owner-a');
    module.bindLcaTaskCenterOwner(' owner-a ');
    await flushAsync();
    expect(mocks.submitLcaSolve).toHaveBeenCalledTimes(1);
    expect(mocks.requestWorkerJobsApi).toHaveBeenCalledTimes(readCount);
    module.bindLcaTaskCenterOwner(null);
  });

  it('captures the admitted owner in transport intent and invalidates it before stale requests can send', async () => {
    const pending = createDeferred();
    let captured: any;
    const { module } = await loadTaskCenterModule(({ submitLcaSolve }) =>
      submitLcaSolve.mockImplementation((_: unknown, options: any) => {
        captured = options.taskSession;
        return pending.promise;
      }),
    );
    await flushAsync();
    module.submitLcaTask({ demand_mode: 'all_unit' });
    expect(captured.ownerId).toBe('owner-a');
    expect(captured.isCurrent()).toBe(true);
    module.bindLcaTaskCenterOwner('owner-b');
    expect(captured.isCurrent()).toBe(false);
    pending.resolve({ mode: 'cache_hit', snapshot_id: 'old-snapshot', result_id: 'old-result' });
    await flushAsync();
    expect(module.listLcaTasks()).toEqual([]);
  });

  it('normalizes stored tasks, skips invalid entries, and applies request/timeline fallbacks', async () => {
    storePersistedTasks(
      [
        'invalid-raw-task',
        {
          id: '   ',
          sequence: 0,
          mode: 'single',
          scope: 'full_library',
          state: 'completed',
          phase: 'completed',
          message: 'Blank id',
          createdAt: '2026-03-12T09:00:00.000Z',
          updatedAt: '2026-03-12T09:00:05.000Z',
          phaseTimeline: [],
        },
        {
          id: 'invalid-mode',
          sequence: 1,
          mode: 'bad',
          scope: 'full_library',
          state: 'completed',
          phase: 'completed',
          message: 'Invalid mode',
          createdAt: '2026-03-12T09:00:00.000Z',
          updatedAt: '2026-03-12T09:00:05.000Z',
          phaseTimeline: [],
        },
        {
          id: 'invalid-state',
          sequence: 2,
          mode: 'single',
          scope: 'full_library',
          state: 'bad',
          phase: 'completed',
          message: 'Invalid state',
          createdAt: '2026-03-12T09:00:00.000Z',
          updatedAt: '2026-03-12T09:00:05.000Z',
          phaseTimeline: [],
        },
        {
          id: 'invalid-phase',
          sequence: 3,
          mode: 'single',
          scope: 'full_library',
          state: 'completed',
          phase: 'bad',
          message: 'Invalid phase',
          createdAt: '2026-03-12T09:00:00.000Z',
          updatedAt: '2026-03-12T09:00:05.000Z',
          phaseTimeline: [],
        },
        {
          id: 'all-unit-task',
          sequence: 0,
          request: {
            demand_mode: 'all_unit',
            solve: { return_h: true },
          },
          mode: 'all_unit',
          scope: '',
          state: 'completed',
          phase: 'completed',
          message: 123,
          createdAt: 'invalid-date',
          updatedAt: 'invalid-date',
          phaseTimeline: [null, { phase: 'completed', startedAt: 'invalid-date' }],
        },
        {
          id: 'index-task',
          sequence: 2,
          request: {
            demand: { process_index: 0 },
          },
          mode: 'single',
          scope: 'data_product',
          state: 'completed',
          phase: 'completed',
          message: 'Index request',
          createdAt: '2026-03-12T08:00:00.000Z',
          updatedAt: '2026-03-12T08:00:10.000Z',
          phaseTimeline: [
            { phase: 'failed', startedAt: '2026-03-12T08:00:00.000Z' },
            {
              phase: 'solving',
              startedAt: '2026-03-12T08:00:05.000Z',
              endedAt: 'bad',
              durationMs: -1,
            },
          ],
        },
        {
          id: 'invalid-request-task',
          sequence: 3,
          request: {
            demand: {},
          },
          mode: 'single',
          scope: 'full_library',
          state: 'completed',
          phase: 'solving',
          message: 'Invalid request',
          createdAt: '2026-03-12T07:00:00.000Z',
          updatedAt: '2026-03-12T07:00:10.000Z',
          phaseTimeline: [],
        },
        {
          id: 'metadata-task',
          sequence: 'not-an-integer',
          request: {
            demand: { process_id: 'process-meta', process_version: '4.0.0' },
          },
          mode: 'single',
          scope: 'full_library',
          state: 'completed',
          phase: 'completed',
          message: 'Metadata task',
          createdAt: 123,
          updatedAt: 456,
          workerJobId: 'worker-meta',
          rootJobId: 'root-meta',
          jobKind: 'lca.solve_one',
          snapshotId: 'snapshot-meta',
          resultId: 'result-meta',
          error: 'meta-error',
          phaseTimeline: {},
        },
      ],
      {
        savedAt: 'invalid-date',
      },
    );

    const { module } = await loadTaskCenterModule();
    const tasks = module.listLcaTasks();

    expect(tasks).toHaveLength(4);

    const allUnitTask = tasks.find((item: any) => item.id === 'all-unit-task');
    const indexTask = tasks.find((item: any) => item.id === 'index-task');
    const invalidRequestTask = tasks.find((item: any) => item.id === 'invalid-request-task');
    const metadataTask = tasks.find((item: any) => item.id === 'metadata-task');

    expect(allUnitTask).toMatchObject({
      id: 'all-unit-task',
      sequence: 1,
      scope: 'full_library',
      request: { demand_mode: 'all_unit', solve: { return_h: true } },
      message: 'Recovered task',
      phaseTimeline: [{ phase: 'submitting' }],
    });
    expect(indexTask).toMatchObject({
      id: 'index-task',
      request: { demand: { process_index: 0 } },
      phaseTimeline: [{ phase: 'solving', startedAt: '2026-03-12T08:00:05.000Z' }],
    });
    expect(invalidRequestTask).toMatchObject({
      id: 'invalid-request-task',
      request: undefined,
      phaseTimeline: [{ phase: 'solving', startedAt: '2026-03-12T07:00:00.000Z' }],
    });
    expect(metadataTask).toMatchObject({
      id: 'metadata-task',
      sequence: 9,
      workerJobId: 'worker-meta',
      rootJobId: 'root-meta',
      jobKind: 'lca.solve_one',
      snapshotId: 'snapshot-meta',
      resultId: 'result-meta',
      error: 'meta-error',
      phaseTimeline: [{ phase: 'submitting' }],
    });
  });

  it('ignores storage when localStorage is unavailable during hydration and persistence', async () => {
    const originalDescriptor = Object.getOwnPropertyDescriptor(window, 'localStorage');

    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: undefined,
    });

    try {
      const { module } = await loadTaskCenterModule((next) => {
        next.submitLcaSolve.mockResolvedValue({
          mode: 'cache_hit',
          snapshot_id: 'snapshot-no-storage',
          cache_key: 'cache-no-storage',
          result_id: 'result-no-storage',
        });
      });

      expect(module.listLcaTasks()).toEqual([]);

      module.submitLcaTask({
        demand: { process_id: 'process-no-storage', process_version: '1.0.0' },
      });

      await flushAsync();
      expect(module.listLcaTasks()[0]).toMatchObject({
        state: 'completed',
        resultId: 'result-no-storage',
      });
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(window, 'localStorage', originalDescriptor);
      }
    }
  });

  it('drops invalid persisted payloads when the schema version mismatches or JSON is corrupted', async () => {
    storePersistedTasks([], { version: 999 });
    let loaded = await loadTaskCenterModule();

    expect(loaded.module.listLcaTasks()).toEqual([]);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();

    vi.resetModules();
    vi.doUnmock('@/services/lca/api');
    window.localStorage.setItem(STORAGE_KEY, '{bad-json');

    loaded = await loadTaskCenterModule();
    expect(loaded.module.listLcaTasks()).toEqual([]);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe('{bad-json');
  });

  it('treats non-array persisted task payloads as empty', async () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 1,
        savedAt: '2026-03-12T12:00:00.000Z',
        tasks: { id: 'not-an-array' },
      }),
    );

    const { module } = await loadTaskCenterModule();

    expect(module.listLcaTasks()).toEqual([]);
  });

  it('hydrates persisted tasks even when savedAt is missing', async () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 1,
        tasks: [
          {
            id: 'missing-saved-at',
            sequence: 1,
            mode: 'single',
            scope: 'full_library',
            state: 'completed',
            phase: 'completed',
            message: 'Missing savedAt',
            createdAt: '2026-03-12T09:00:00.000Z',
            updatedAt: '2026-03-12T09:00:05.000Z',
            phaseTimeline: [],
          },
        ],
      }),
    );

    const { module } = await loadTaskCenterModule();

    expect(module.listLcaTasks()).toEqual([
      expect.objectContaining({
        id: 'missing-saved-at',
        state: 'completed',
      }),
    ]);
  });

  it('submits a task, handles cache hits, persists state, and notifies subscribers', async () => {
    const { module } = await loadTaskCenterModule((next) => {
      next.submitLcaSolve.mockResolvedValue({
        mode: 'cache_hit',
        snapshot_id: 'snapshot-cache',
        cache_key: 'cache-1',
        result_id: 'result-cache',
      });
    });

    const listener = vi.fn();
    const unsubscribe = module.subscribeLcaTasks(listener);

    const task = module.submitLcaTask({
      scope: 'data_product',
      demand: { process_id: 'process-1', process_version: '1.0.0' },
    });

    expect(task.mode).toBe('single');
    expect(task.scope).toBe('data_product');
    expect(task.state).toBe('running');

    await flushAsync();

    const [savedTask] = module.listLcaTasks();
    expect(savedTask).toMatchObject({
      id: task.id,
      state: 'completed',
      phase: 'completed',
      snapshotId: 'snapshot-cache',
      resultId: 'result-cache',
      message: 'Cache hit (result result-cache)',
    });
    expect(savedTask.phaseTimeline[0]).toEqual(
      expect.objectContaining({
        phase: 'submitting',
        endedAt: expect.any(String),
      }),
    );
    expect(listener).toHaveBeenCalled();

    const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}');
    expect(stored.tasks[0]).toMatchObject({
      id: task.id,
      state: 'completed',
      resultId: 'result-cache',
    });

    module.clearFinishedLcaTasks();
    expect(module.listLcaTasks()).toEqual([]);

    unsubscribe();
  });

  it('refreshes LCA tasks from canonical worker_jobs and keeps legacy job ids as domain refs', async () => {
    const { module, mocks } = await loadTaskCenterModule((next) => {
      next.requestWorkerJobsApi.mockResolvedValue({
        data: [
          {
            id: 'worker-build-1',
            jobKind: 'lca.build_snapshot',
            status: 'running',
            phase: 'build_snapshot',
            subjectType: 'lca_job',
            subjectId: 'legacy-build-1',
            subjectVersion: 'snapshot-build-worker',
            createdAt: '2026-03-12T11:00:00.000Z',
            updatedAt: '2026-03-12T11:00:02.000Z',
          },
          {
            id: 'worker-solve-1',
            jobKind: 'lca.solve_all_unit',
            status: 'completed',
            subjectType: 'lca_job',
            subjectId: 'legacy-solve-1',
            subjectVersion: 'snapshot-solve-worker',
            result: {
              lcaJobId: 'legacy-solve-1',
              snapshotId: 'snapshot-solve-worker',
              resultId: 'result-worker-1',
            },
            createdAt: '2026-03-12T10:00:00.000Z',
            updatedAt: '2026-03-12T10:10:00.000Z',
          },
          {
            id: 'package-worker',
            jobKind: 'tidas.export_package',
            status: 'running',
          },
        ],
        error: null,
      });
    });

    await module.refreshLcaTasksFromWorkerJobs();

    expect(mocks.requestWorkerJobsApi).toHaveBeenCalledWith({
      action: 'list',
      subjectType: 'lca_job',
      statuses: [
        'queued',
        'running',
        'waiting',
        'completed',
        'blocked',
        'stale',
        'failed',
        'cancelled',
      ],
      limit: 30,
    });
    expect(module.listLcaTasks()).toEqual([
      expect.objectContaining({
        id: 'worker-build-1',
        workerJobId: 'worker-build-1',
        jobKind: 'lca.build_snapshot',
        buildJobId: 'legacy-build-1',
        snapshotId: 'snapshot-build-worker',
        phase: 'building_snapshot',
        state: 'running',
      }),
      expect.objectContaining({
        id: 'worker-solve-1',
        workerJobId: 'worker-solve-1',
        jobKind: 'lca.solve_all_unit',
        solveJobId: 'legacy-solve-1',
        snapshotId: 'snapshot-solve-worker',
        resultId: 'result-worker-1',
        mode: 'all_unit',
        phase: 'completed',
        state: 'completed',
      }),
    ]);
  });

  it('maps canonical worker_jobs failed, solving, and fallback submitting states', async () => {
    const { module } = await loadTaskCenterModule((next) => {
      next.requestWorkerJobsApi.mockResolvedValue({
        data: [
          {
            id: 'worker-failed-1',
            jobKind: 'lca.solve_one',
            status: 'blocked',
            subjectType: 'lca_job',
            subjectId: 'legacy-failed-1',
            createdAt: '2026-03-12T11:20:00.000Z',
            updatedAt: '2026-03-12T11:21:00.000Z',
          },
          {
            id: 'worker-solving-1',
            jobKind: 'lca.solve_all_unit',
            status: 'running',
            subjectType: 'lca_job',
            subjectId: 'legacy-solving-1',
            phase: 'unknown-worker-phase',
            createdAt: '2026-03-12T11:10:00.000Z',
            updatedAt: '2026-03-12T11:11:00.000Z',
          },
          {
            id: 'worker-submitting-1',
            jobKind: 'lca.prepare',
            status: 'waiting',
            subjectType: 'lca_job',
            phase: 123,
            createdAt: '2026-03-12T11:00:00.000Z',
            updatedAt: '2026-03-12T11:01:00.000Z',
          },
          {
            id: 'worker-build-no-phase',
            jobKind: 'lca.build_snapshot',
            status: 'running',
            subjectType: 'lca_job',
            createdAt: '2026-03-12T10:50:00.000Z',
            updatedAt: '2026-03-12T10:51:00.000Z',
          },
          {
            id: 'worker-completed-no-result',
            jobKind: 'lca.solve_one',
            status: 'completed',
            subjectType: 'lca_job',
            subjectId: 'legacy-completed-no-result',
            result: {},
            createdAt: '2026-03-12T10:40:00.000Z',
            updatedAt: '2026-03-12T10:41:00.000Z',
          },
        ],
        error: null,
      });
    });

    await module.refreshLcaTasksFromWorkerJobs();
    const tasks = module.listLcaTasks();

    expect(tasks.find((item: any) => item.id === 'worker-failed-1')).toMatchObject({
      state: 'failed',
      phase: 'failed',
      message: 'Task failed',
      error: 'blocked',
    });
    expect(tasks.find((item: any) => item.id === 'worker-solving-1')).toMatchObject({
      mode: 'all_unit',
      state: 'running',
      phase: 'solving',
      message: 'Solving (legacy-solving-1)',
    });
    expect(tasks.find((item: any) => item.id === 'worker-submitting-1')).toMatchObject({
      state: 'running',
      phase: 'submitting',
      message: 'Submitting task',
    });
    expect(tasks.find((item: any) => item.id === 'worker-build-no-phase')).toMatchObject({
      state: 'running',
      phase: 'building_snapshot',
      message: 'Building snapshot (worker-build-no-phase)',
    });
    expect(tasks.find((item: any) => item.id === 'worker-completed-no-result')).toMatchObject({
      state: 'completed',
      phase: 'completed',
      message: 'Completed',
      resultId: undefined,
    });
  });

  it('merges worker_jobs updates into existing local tasks by canonical and legacy ids', async () => {
    storePersistedTasks([
      {
        id: 'local-worker-match',
        sequence: 7,
        mode: 'single',
        scope: 'full_library',
        state: 'running',
        phase: 'building_snapshot',
        message: 'local worker',
        createdAt: '2026-03-12T09:00:00.000Z',
        updatedAt: '2026-03-12T09:01:00.000Z',
        workerJobId: 'worker-match',
        phaseTimeline: [{ phase: 'building_snapshot', startedAt: '2026-03-12T09:00:00.000Z' }],
      },
      {
        id: 'local-id-match',
        sequence: 8,
        mode: 'single',
        scope: 'full_library',
        state: 'running',
        phase: 'submitting',
        message: 'local id',
        createdAt: '2026-03-12T09:10:00.000Z',
        updatedAt: '2026-03-12T09:11:00.000Z',
        phaseTimeline: [{ phase: 'submitting', startedAt: '2026-03-12T09:10:00.000Z' }],
      },
      {
        id: 'local-build-match',
        sequence: 9,
        mode: 'single',
        scope: 'full_library',
        state: 'running',
        phase: 'submitting',
        message: 'local build',
        createdAt: '2026-03-12T09:20:00.000Z',
        updatedAt: '2026-03-12T09:21:00.000Z',
        buildJobId: 'legacy-build-match',
        phaseTimeline: [{ phase: 'submitting', startedAt: '2026-03-12T09:20:00.000Z' }],
      },
      {
        id: 'local-solve-match',
        sequence: 10,
        mode: 'single',
        scope: 'full_library',
        state: 'running',
        phase: 'submitting',
        message: 'local solve',
        createdAt: '2026-03-12T09:30:00.000Z',
        updatedAt: '2026-03-12T09:31:00.000Z',
        solveJobId: 'legacy-solve-match',
        phaseTimeline: [{ phase: 'submitting', startedAt: '2026-03-12T09:30:00.000Z' }],
      },
    ]);
    const { module } = await loadTaskCenterModule((next) => {
      next.requestWorkerJobsApi.mockResolvedValue({
        data: [
          {
            id: 'worker-match',
            jobKind: 'lca.build_snapshot',
            status: 'running',
            subjectType: 'lca_job',
            subjectId: 'legacy-worker-match',
            createdAt: '2026-03-12T10:00:00.000Z',
            updatedAt: '2026-03-12T10:01:00.000Z',
          },
          {
            id: 'local-id-match',
            jobKind: 'lca.prepare',
            status: 'waiting',
            subjectType: 'lca_job',
            createdAt: '2026-03-12T10:10:00.000Z',
            updatedAt: '2026-03-12T10:11:00.000Z',
          },
          {
            id: 'worker-build-match',
            jobKind: 'lca.build_snapshot',
            status: 'running',
            subjectType: 'lca_job',
            subjectId: 'legacy-build-match',
            createdAt: '2026-03-12T10:20:00.000Z',
            updatedAt: '2026-03-12T10:21:00.000Z',
          },
          {
            id: 'worker-solve-match',
            jobKind: 'lca.solve_one',
            status: 'running',
            subjectType: 'lca_job',
            subjectId: 'legacy-solve-match',
            createdAt: '2026-03-12T10:30:00.000Z',
            updatedAt: '2026-03-12T10:31:00.000Z',
          },
        ],
        error: null,
      });
    });

    await module.refreshLcaTasksFromWorkerJobs();
    const tasks = module.listLcaTasks();

    expect(tasks.find((item: any) => item.id === 'local-worker-match')).toMatchObject({
      sequence: 7,
      phase: 'building_snapshot',
    });
    expect(
      tasks.find((item: any) => item.id === 'local-worker-match')?.phaseTimeline[0],
    ).toMatchObject({
      phase: 'building_snapshot',
      startedAt: '2026-03-12T09:00:00.000Z',
    });
    expect(tasks.find((item: any) => item.id === 'local-id-match')).toMatchObject({
      phase: 'submitting',
      workerJobId: 'local-id-match',
    });
    expect(tasks.find((item: any) => item.id === 'local-build-match')).toMatchObject({
      phase: 'building_snapshot',
      workerJobId: 'worker-build-match',
      buildJobId: 'legacy-build-match',
    });
    expect(tasks.find((item: any) => item.id === 'local-solve-match')).toMatchObject({
      phase: 'solving',
      workerJobId: 'worker-solve-match',
      solveJobId: 'legacy-solve-match',
    });
  });

  it('surfaces worker_jobs refresh API errors with explicit and fallback messages', async () => {
    const explicit = await loadTaskCenterModule((next) => {
      next.requestWorkerJobsApi.mockResolvedValue({ data: null, error: { message: 'api down' } });
    });
    await expect(explicit.module.refreshLcaTasksFromWorkerJobs()).rejects.toThrow('api down');

    const fallback = await loadTaskCenterModule((next) => {
      next.requestWorkerJobsApi.mockResolvedValue({ data: null, error: {} });
    });
    await expect(fallback.module.refreshLcaTasksFromWorkerJobs()).rejects.toThrow(
      'Failed to refresh LCA worker jobs',
    );
  });

  it('keeps existing LCA tasks when worker_jobs refresh returns no mappable tasks', async () => {
    storePersistedTasks([
      {
        id: 'existing-lca-task',
        sequence: 1,
        mode: 'single',
        scope: 'full_library',
        state: 'completed',
        phase: 'completed',
        message: 'existing',
        createdAt: '2026-03-12T09:00:00.000Z',
        updatedAt: '2026-03-12T09:01:00.000Z',
        phaseTimeline: [{ phase: 'completed', startedAt: '2026-03-12T09:00:00.000Z' }],
      },
    ]);
    const { module } = await loadTaskCenterModule((next) => {
      next.requestWorkerJobsApi.mockResolvedValue({
        error: null,
      });
    });

    const refreshed = await module.refreshLcaTasksFromWorkerJobs();

    expect(refreshed).toEqual([
      expect.objectContaining({
        id: 'existing-lca-task',
        message: 'existing',
      }),
    ]);
  });

  it('notifies and unsubscribes task-center open request listeners', async () => {
    const { module } = await loadTaskCenterModule();
    const listener = vi.fn();
    const unsubscribe = module.subscribeLcaTaskCenterOpenRequests(listener);

    module.requestOpenLcaTaskCenter();
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
    module.requestOpenLcaTaskCenter();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('transitions through snapshot building and solving phases before completing', async () => {
    const { module, mocks } = await loadTaskCenterModule((next) => {
      next.submitLcaSolve
        .mockResolvedValueOnce({
          mode: 'snapshot_building',
          snapshot_id: 'snapshot-build',
          build_job_id: 'build-1',
          build_snapshot_id: 'snapshot-build',
          build_worker_job_id: 'worker-build-1',
        })
        .mockResolvedValueOnce({
          mode: 'queued',
          snapshot_id: 'snapshot-build',
          cache_key: 'cache-queued',
          job_id: 'solve-1',
          worker_job_id: 'worker-solve-1',
        });

      mockWorkerJobReads(next.requestWorkerJobsApi, {
        'worker-build-1': {
          jobKind: 'lca.build_snapshot',
          status: 'completed',
          phase: null,
          subjectType: 'lca_job',
          result: null,
          errorCode: null,
          errorMessage: null,
          createdAt: '2026-03-12T12:00:00.000Z',
          updatedAt: '2026-03-12T12:00:10.000Z',
        },
        'worker-solve-1': buildWorkerJob('worker-solve-1', 'completed', {
          jobKind: 'lca.solve_all_unit',
          lcaJobId: 'solve-1',
          snapshotId: 'snapshot-build',
          resultId: 'result-solve',
        }),
      });
    });

    const task = module.submitLcaTask({
      scope: 'full_library',
      demand_mode: 'all_unit',
      solve: { return_h: true },
    });

    await flushAsync();

    const [savedTask] = module.listLcaTasks();
    expect(savedTask).toMatchObject({
      id: task.id,
      mode: 'all_unit',
      state: 'completed',
      phase: 'completed',
      buildJobId: 'build-1',
      solveJobId: 'solve-1',
      snapshotId: 'snapshot-build',
      resultId: 'result-solve',
    });
    expect(savedTask.phaseTimeline.map((item: any) => item.phase)).toEqual([
      'submitting',
      'building_snapshot',
      'submitting',
      'solving',
    ]);
    expect(mocks.submitLcaSolve).toHaveBeenCalledTimes(2);
    expect(mocks.requestWorkerJobsApi).toHaveBeenCalledWith({
      action: 'read',
      jobId: 'worker-build-1',
    });
    expect(mocks.requestWorkerJobsApi).toHaveBeenCalledWith({
      action: 'read',
      jobId: 'worker-solve-1',
    });
  });

  it('marks the task failed when solving completes without a result id', async () => {
    const { module } = await loadTaskCenterModule((next) => {
      next.submitLcaSolve.mockResolvedValue({
        mode: 'queued',
        snapshot_id: 'snapshot-queued',
        cache_key: 'cache-queued',
        job_id: 'solve-missing',
        worker_job_id: 'worker-solve-missing',
      });
      mockWorkerJobReads(next.requestWorkerJobsApi, {
        'worker-solve-missing': {
          jobKind: 'lca.solve_one',
          status: 'completed',
          phase: null,
          subjectType: 'lca_job',
          result: {},
          errorCode: null,
          errorMessage: null,
          createdAt: '2026-03-12T12:00:00.000Z',
          updatedAt: '2026-03-12T12:00:10.000Z',
        },
      });
    });

    module.submitLcaTask({
      demand: { process_id: 'process-2', process_version: '2.0.0' },
    });

    await flushAsync();

    expect(module.listLcaTasks()[0]).toMatchObject({
      state: 'failed',
      phase: 'failed',
      error: 'result_id_missing',
      message: 'Solve finished but result is missing (solve-missing)',
    });
  });

  it('preserves snapshot ids on solve failure patches when worker results include them', async () => {
    const failed = await loadTaskCenterModule((next) => {
      next.submitLcaSolve.mockResolvedValue({
        mode: 'queued',
        snapshot_id: 'snapshot-solve-failed-with-result',
        cache_key: 'cache-solve-failed-with-result',
        job_id: 'solve-failed-with-result',
        worker_job_id: 'worker-solve-failed-with-result',
      });
      mockWorkerJobReads(next.requestWorkerJobsApi, {
        'worker-solve-failed-with-result': buildWorkerJob(
          'worker-solve-failed-with-result',
          'failed',
          {
            lcaJobId: 'solve-failed-with-result',
            snapshotId: 'snapshot-from-failed-worker',
          },
        ),
      });
    });

    failed.module.submitLcaTask({
      demand: { process_id: 'process-failed-with-result', process_version: '1.0.0' },
    });
    await flushAsync();
    expect(failed.module.listLcaTasks()[0]).toMatchObject({
      phase: 'failed',
      state: 'failed',
      snapshotId: 'snapshot-from-failed-worker',
      error: 'solve_failed',
    });

    const missingResult = await loadTaskCenterModule((next) => {
      next.submitLcaSolve.mockResolvedValue({
        mode: 'queued',
        snapshot_id: 'snapshot-missing-result-with-worker',
        cache_key: 'cache-missing-result-with-worker',
        job_id: 'solve-missing-result-with-worker',
        worker_job_id: 'worker-missing-result-with-worker',
      });
      mockWorkerJobReads(next.requestWorkerJobsApi, {
        'worker-missing-result-with-worker': buildWorkerJob(
          'worker-missing-result-with-worker',
          'completed',
          {
            lcaJobId: 'solve-missing-result-with-worker',
            snapshotId: 'snapshot-from-missing-result-worker',
            result: {
              lcaJobId: 'solve-missing-result-with-worker',
              snapshotId: 'snapshot-from-missing-result-worker',
            },
          },
        ),
      });
    });

    missingResult.module.submitLcaTask({
      demand: { process_id: 'process-missing-result-with-worker', process_version: '1.0.0' },
    });
    await flushAsync();
    expect(missingResult.module.listLcaTasks()[0]).toMatchObject({
      phase: 'failed',
      state: 'failed',
      snapshotId: 'snapshot-from-missing-result-worker',
      error: 'result_id_missing',
    });
  });

  it('polls non-terminal worker job statuses before completing a solve task', async () => {
    const readStatuses = ['queued', 'running', 'completed'];
    const { module } = await loadTaskCenterModule((next) => {
      next.submitLcaSolve.mockResolvedValue({
        mode: 'queued',
        snapshot_id: 'snapshot-delayed',
        cache_key: 'cache-delayed',
        job_id: 'solve-delayed',
        worker_job_id: 'worker-solve-delayed',
      });
      next.requestWorkerJobsApi.mockImplementation(async (request: any) => {
        if (request?.action !== 'read') {
          return { data: [], error: null };
        }
        const status = readStatuses.shift() ?? 'completed';
        const result =
          status === 'completed'
            ? {
                resultId: 'result-delayed',
              }
            : null;
        return {
          data: {
            jobKind: 'lca.solve_one',
            status,
            phase: null,
            subjectType: 'lca_job',
            result,
            errorCode: null,
            errorMessage: null,
            createdAt: '2026-03-12T12:00:00.000Z',
            updatedAt: '2026-03-12T12:00:10.000Z',
          },
          error: null,
        };
      });
    });

    module.submitLcaTask({
      demand: { process_id: 'process-delayed', process_version: '1.0.0' },
    });

    await flushAsync();
    expect(module.listLcaTasks()[0]).toMatchObject({
      state: 'running',
      message: 'Solving (solve-delayed): queued',
    });

    await vi.advanceTimersByTimeAsync(1000);
    await flushAsync();
    expect(module.listLcaTasks()[0]).toMatchObject({
      state: 'running',
      message: 'Solving (solve-delayed): running',
    });

    await vi.advanceTimersByTimeAsync(2000);
    await flushAsync();
    expect(module.listLcaTasks()[0]).toMatchObject({
      state: 'completed',
      resultId: 'result-delayed',
      message: 'Completed (result result-delayed)',
    });
  });

  it('marks the task failed when worker job polling times out', async () => {
    const { module } = await loadTaskCenterModule((next) => {
      next.submitLcaSolve.mockResolvedValue({
        mode: 'queued',
        snapshot_id: 'snapshot-timeout',
        cache_key: 'cache-timeout',
        job_id: 'solve-timeout',
        worker_job_id: 'worker-solve-timeout',
      });
      next.requestWorkerJobsApi.mockImplementation(async (request: any) => {
        if (request?.action === 'read') {
          return {
            data: buildWorkerJob('worker-solve-timeout', 'running', {
              lcaJobId: 'solve-timeout',
              snapshotId: 'snapshot-timeout',
            }),
            error: null,
          };
        }
        return { data: [], error: null };
      });
    });

    module.submitLcaTask({
      demand: { process_id: 'process-timeout', process_version: '1.0.0' },
    });

    await flushAsync();
    await vi.advanceTimersByTimeAsync(1000);
    await flushAsync();
    await vi.advanceTimersByTimeAsync(20 * 60 * 1000 + 1);
    await flushAsync();

    expect(module.listLcaTasks()[0]).toMatchObject({
      phase: 'failed',
      state: 'failed',
      message: 'Task failed',
      error: 'poll_timeout',
    });
  });

  it('marks the task failed when the worker job read returns no data', async () => {
    const { module } = await loadTaskCenterModule((next) => {
      next.submitLcaSolve.mockResolvedValue({
        mode: 'queued',
        snapshot_id: 'snapshot-missing-worker',
        cache_key: 'cache-missing-worker',
        job_id: 'solve-missing-worker',
        worker_job_id: 'worker-solve-missing-row',
      });
      next.requestWorkerJobsApi.mockResolvedValue({
        data: null,
        error: null,
      });
    });

    module.submitLcaTask({
      demand: { process_id: 'process-missing-worker', process_version: '1.0.0' },
    });

    await flushAsync();

    expect(module.listLcaTasks()[0]).toMatchObject({
      phase: 'failed',
      state: 'failed',
      message: 'Task failed',
      error: 'worker_job_not_found',
    });
  });

  it('marks the task failed when worker job reads return fallback errors', async () => {
    const { module } = await loadTaskCenterModule((next) => {
      next.submitLcaSolve.mockResolvedValue({
        mode: 'queued',
        snapshot_id: 'snapshot-worker-error',
        cache_key: 'cache-worker-error',
        job_id: 'solve-worker-error',
        worker_job_id: 'worker-solve-error',
      });
      next.requestWorkerJobsApi.mockResolvedValue({
        data: null,
        error: {},
      });
    });

    module.submitLcaTask({
      demand: { process_id: 'process-worker-error', process_version: '1.0.0' },
    });

    await flushAsync();

    expect(module.listLcaTasks()[0]).toMatchObject({
      phase: 'failed',
      state: 'failed',
      message: 'Task failed',
      error: 'Failed to read LCA worker job',
    });
  });

  it('reads worker job arrays from compatibility envelopes', async () => {
    const { module } = await loadTaskCenterModule((next) => {
      next.submitLcaSolve.mockResolvedValue({
        mode: 'queued',
        snapshot_id: 'snapshot-array',
        cache_key: 'cache-array',
        job_id: 'solve-array',
        worker_job_id: 'worker-solve-array',
      });
      next.requestWorkerJobsApi.mockResolvedValue({
        data: [
          buildWorkerJob('worker-solve-array', 'completed', {
            lcaJobId: 'solve-array',
            snapshotId: 'snapshot-array',
            resultId: 'result-array',
          }),
        ],
        error: null,
      });
    });

    module.submitLcaTask({
      demand: { process_id: 'process-array', process_version: '1.0.0' },
    });

    await flushAsync();

    expect(module.listLcaTasks()[0]).toMatchObject({
      phase: 'completed',
      state: 'completed',
      resultId: 'result-array',
    });
  });

  it('fails queued and snapshot-building submits that omit canonical worker job ids', async () => {
    const solve = await loadTaskCenterModule((next) => {
      next.submitLcaSolve.mockResolvedValue({
        mode: 'queued',
        snapshot_id: 'snapshot-no-solve-worker',
        cache_key: 'cache-no-solve-worker',
        job_id: 'solve-no-worker',
        worker_job_id: null,
      });
    });

    solve.module.submitLcaTask({
      demand: { process_id: 'process-no-solve-worker', process_version: '1.0.0' },
    });
    await flushAsync();
    expect(solve.module.listLcaTasks()[0]).toMatchObject({
      phase: 'failed',
      state: 'failed',
      solveJobId: 'solve-no-worker',
      error: 'worker_job_id_missing',
      message: 'Solve worker job is missing',
    });

    const build = await loadTaskCenterModule((next) => {
      next.submitLcaSolve.mockResolvedValue({
        mode: 'snapshot_building',
        snapshot_id: 'snapshot-no-build-worker',
        build_job_id: 'build-no-worker',
        build_snapshot_id: 'snapshot-no-build-worker',
        build_worker_job_id: null,
      });
    });

    build.module.submitLcaTask({
      demand: { process_id: 'process-no-build-worker', process_version: '1.0.0' },
    });
    await flushAsync();
    expect(build.module.listLcaTasks()[0]).toMatchObject({
      phase: 'failed',
      state: 'failed',
      buildJobId: 'build-no-worker',
      error: 'worker_job_id_missing',
      message: 'Snapshot build worker job is missing',
    });
  });

  it('hydrates running tasks from storage, resumes solve polling, and keeps the next sequence', async () => {
    storePersistedTasks([
      {
        id: 'restored-task',
        sequence: 7,
        request: {
          scope: 'full_library',
          demand: { process_id: 'process-restored', process_version: '1.0.0' },
        },
        mode: 'single',
        scope: 'full_library',
        state: 'running',
        phase: 'solving',
        message: 'Resuming',
        createdAt: '2026-03-12T10:00:00.000Z',
        updatedAt: '2026-03-12T10:05:00.000Z',
        workerJobId: 'worker-restored',
        solveJobId: 'solve-restored',
        phaseTimeline: [
          {
            phase: 'submitting',
            startedAt: '2026-03-12T10:00:00.000Z',
            endedAt: '2026-03-12T10:00:10.000Z',
            durationMs: 10000,
          },
          {
            phase: 'solving',
            startedAt: '2026-03-12T10:00:10.000Z',
          },
        ],
      },
    ]);

    const { module, mocks } = await loadTaskCenterModule((next) => {
      next.submitLcaSolve.mockResolvedValue({
        mode: 'cache_hit',
        snapshot_id: 'snapshot-next',
        cache_key: 'cache-next',
        result_id: 'result-next',
      });
      mockWorkerJobReads(next.requestWorkerJobsApi, {
        'worker-restored': buildWorkerJob('worker-restored', 'completed', {
          lcaJobId: 'solve-restored',
          snapshot_id: 'snapshot-restored',
          snapshotId: 'snapshot-restored',
          resultId: 'result-restored',
        }),
      });
    });

    await flushAsync();

    expect(module.listLcaTasks()[0]).toMatchObject({
      id: 'restored-task',
      state: 'completed',
      resultId: 'result-restored',
      solveJobId: 'solve-restored',
    });

    const nextTask = module.submitLcaTask({
      demand: { process_id: 'process-next', process_version: '2.0.0' },
    });
    await flushAsync();

    expect(nextTask.sequence).toBe(8);
    expect(mocks.submitLcaSolve).toHaveBeenCalled();
  });

  it('recovers legacy-only running solve tasks from canonical worker_jobs after reload', async () => {
    storePersistedTasks([
      {
        id: 'legacy-only-restored-task',
        sequence: 3,
        request: {
          scope: 'full_library',
          demand: { process_id: 'process-legacy-restored', process_version: '1.0.0' },
        },
        mode: 'single',
        scope: 'full_library',
        state: 'running',
        phase: 'solving',
        message: 'Legacy solve recovery',
        createdAt: '2026-03-12T10:00:00.000Z',
        updatedAt: '2026-03-12T10:05:00.000Z',
        solveJobId: 'legacy-solve-restored',
        snapshotId: 'snapshot-before-refresh',
        phaseTimeline: [
          {
            phase: 'submitting',
            startedAt: '2026-03-12T10:00:00.000Z',
            endedAt: '2026-03-12T10:00:10.000Z',
            durationMs: 10000,
          },
          {
            phase: 'solving',
            startedAt: '2026-03-12T10:00:10.000Z',
          },
        ],
      },
    ]);

    const recoveredJob = buildWorkerJob('worker-solve-restored', 'completed', {
      lcaJobId: 'legacy-solve-restored',
      snapshotId: 'snapshot-restored',
      resultId: 'result-restored-from-worker',
    });
    const { module, mocks } = await loadTaskCenterModule((next) => {
      next.requestWorkerJobsApi.mockImplementation(async (request: any) => {
        if (request?.action === 'list') {
          return {
            data: [recoveredJob],
            error: null,
          };
        }
        if (request?.action === 'read' && request.jobId === 'worker-solve-restored') {
          return {
            data: recoveredJob,
            error: null,
          };
        }
        return { data: null, error: { message: 'unexpected_worker_job_request' } };
      });
    });

    await flushAsync();

    expect(module.listLcaTasks()[0]).toMatchObject({
      id: 'legacy-only-restored-task',
      state: 'completed',
      phase: 'completed',
      workerJobId: 'worker-solve-restored',
      solveJobId: 'legacy-solve-restored',
      snapshotId: 'snapshot-restored',
      resultId: 'result-restored-from-worker',
    });
    expect(mocks.requestWorkerJobsApi).toHaveBeenCalledWith({
      action: 'list',
      subjectType: 'lca_job',
      statuses: [
        'queued',
        'running',
        'waiting',
        'completed',
        'blocked',
        'stale',
        'failed',
        'cancelled',
      ],
      limit: 30,
    });
    expect(mocks.requestWorkerJobsApi).toHaveBeenCalledWith({
      action: 'read',
      jobId: 'worker-solve-restored',
    });
  });

  it('fails legacy-only solve recovery when worker_jobs has no matching canonical job', async () => {
    storePersistedTasks([
      {
        id: 'legacy-solve-without-worker',
        sequence: 4,
        request: {
          demand: { process_id: 'process-no-worker-recovery', process_version: '1.0.0' },
        },
        mode: 'single',
        scope: 'full_library',
        state: 'running',
        phase: 'solving',
        message: 'Legacy solve recovery without worker',
        createdAt: '2026-03-12T10:00:00.000Z',
        updatedAt: '2026-03-12T10:05:00.000Z',
        solveJobId: 'legacy-solve-without-worker',
        phaseTimeline: [{ phase: 'solving', startedAt: '2026-03-12T10:00:10.000Z' }],
      },
    ]);

    const { module } = await loadTaskCenterModule((next) => {
      next.requestWorkerJobsApi.mockResolvedValue({
        data: [],
        error: null,
      });
    });

    await flushAsync();

    expect(module.listLcaTasks()[0]).toMatchObject({
      id: 'legacy-solve-without-worker',
      phase: 'failed',
      state: 'failed',
      error: 'worker_job_id_missing',
      message: 'Task recovery failed',
    });
  });

  it('falls back to recovery failure when canonical worker_jobs refresh throws', async () => {
    storePersistedTasks([
      {
        id: 'legacy-solve-refresh-error',
        sequence: 4,
        request: {
          demand: { process_id: 'process-refresh-error', process_version: '1.0.0' },
        },
        mode: 'single',
        scope: 'full_library',
        state: 'running',
        phase: 'solving',
        message: 'Legacy solve refresh error',
        createdAt: '2026-03-12T10:00:00.000Z',
        updatedAt: '2026-03-12T10:05:00.000Z',
        solveJobId: 'legacy-solve-refresh-error',
        phaseTimeline: [{ phase: 'solving', startedAt: '2026-03-12T10:00:10.000Z' }],
      },
    ]);

    const { module } = await loadTaskCenterModule((next) => {
      next.requestWorkerJobsApi.mockImplementation(async (request: any) => {
        if (request?.action === 'list') {
          throw new Error('worker_jobs_refresh_unavailable');
        }
        return { data: null, error: { message: 'unexpected_read' } };
      });
    });

    await flushAsync();

    expect(module.listLcaTasks()[0]).toMatchObject({
      id: 'legacy-solve-refresh-error',
      phase: 'failed',
      state: 'failed',
      error: 'worker_job_id_missing',
      message: 'Task recovery failed',
    });
  });

  it('fails legacy-only snapshot recovery when worker_jobs has no matching canonical job', async () => {
    storePersistedTasks([
      {
        id: 'legacy-build-without-worker',
        sequence: 5,
        request: {
          demand: { process_id: 'process-no-build-worker-recovery', process_version: '1.0.0' },
        },
        mode: 'single',
        scope: 'full_library',
        state: 'running',
        phase: 'building_snapshot',
        message: 'Legacy build recovery without worker',
        createdAt: '2026-03-12T10:00:00.000Z',
        updatedAt: '2026-03-12T10:05:00.000Z',
        buildJobId: 'legacy-build-without-worker',
        phaseTimeline: [{ phase: 'building_snapshot', startedAt: '2026-03-12T10:00:10.000Z' }],
      },
    ]);

    const { module } = await loadTaskCenterModule((next) => {
      next.requestWorkerJobsApi.mockResolvedValue({
        data: [],
        error: null,
      });
    });

    await flushAsync();

    expect(module.listLcaTasks()[0]).toMatchObject({
      id: 'legacy-build-without-worker',
      phase: 'failed',
      state: 'failed',
      error: 'worker_job_id_missing',
      message: 'Task recovery failed',
    });
  });

  it('keeps running tasks when clearing finished items and allows explicit removal', async () => {
    const { module } = await loadTaskCenterModule((next) => {
      next.submitLcaSolve
        .mockImplementationOnce(() => new Promise(() => {}))
        .mockResolvedValueOnce({
          mode: 'cache_hit',
          snapshot_id: 'snapshot-cache',
          cache_key: 'cache-hit',
          result_id: 'result-cache',
        });
    });

    const runningTask = module.submitLcaTask({
      demand: { process_id: 'process-running', process_version: '1.0.0' },
    });
    module.submitLcaTask({
      demand: { process_id: 'process-finished', process_version: '2.0.0' },
    });

    await flushAsync();

    expect(module.listLcaTasks()).toHaveLength(2);

    module.clearFinishedLcaTasks();
    expect(module.listLcaTasks()).toEqual([expect.objectContaining({ id: runningTask.id })]);

    module.removeLcaTask(runningTask.id);
    expect(module.listLcaTasks()).toEqual([]);
  });

  it('fails the task when snapshot building ends in a stale status', async () => {
    const { module } = await loadTaskCenterModule((next) => {
      next.submitLcaSolve.mockResolvedValue({
        mode: 'snapshot_building',
        snapshot_id: 'snapshot-build',
        build_job_id: 'build-stale',
        build_snapshot_id: 'snapshot-build',
        build_worker_job_id: 'worker-build-stale',
      });
      mockWorkerJobReads(next.requestWorkerJobsApi, {
        'worker-build-stale': {
          jobKind: 'lca.build_snapshot',
          status: 'stale',
          phase: null,
          subjectType: 'lca_job',
          result: null,
          errorCode: null,
          errorMessage: null,
          createdAt: '2026-03-12T12:00:00.000Z',
          updatedAt: '2026-03-12T12:00:10.000Z',
        },
      });
    });

    module.submitLcaTask({
      demand: { process_id: 'process-stale', process_version: '1.0.0' },
    });

    await flushAsync();

    expect(module.listLcaTasks()[0]).toMatchObject({
      phase: 'failed',
      state: 'failed',
      buildJobId: 'build-stale',
      snapshotId: 'snapshot-build',
      error: 'snapshot_build_stale',
      message: 'Snapshot build failed (build-stale)',
    });
  });

  it('fails the task when solve polling ends in a failed status', async () => {
    const { module } = await loadTaskCenterModule((next) => {
      next.submitLcaSolve.mockResolvedValue({
        mode: 'queued',
        snapshot_id: 'snapshot-solve',
        cache_key: 'cache-solve',
        job_id: 'solve-failed',
        worker_job_id: 'worker-solve-failed',
      });
      mockWorkerJobReads(next.requestWorkerJobsApi, {
        'worker-solve-failed': {
          jobKind: 'lca.solve_all_unit',
          status: 'failed',
          phase: null,
          subjectType: 'lca_job',
          result: null,
          errorCode: null,
          errorMessage: null,
          createdAt: '2026-03-12T12:00:00.000Z',
          updatedAt: '2026-03-12T12:00:10.000Z',
        },
      });
    });

    module.submitLcaTask({
      demand_mode: 'all_unit',
      solve: { return_h: true },
    });

    await flushAsync();

    expect(module.listLcaTasks()[0]).toMatchObject({
      phase: 'failed',
      state: 'failed',
      solveJobId: 'solve-failed',
      snapshotId: 'snapshot-solve',
      error: 'solve_failed',
      message: 'Solve failed (solve-failed)',
    });
  });

  it('stops retrying after the snapshot build retry limit is reached', async () => {
    const { module, mocks } = await loadTaskCenterModule((next) => {
      next.submitLcaSolve
        .mockResolvedValueOnce({
          mode: 'snapshot_building',
          snapshot_id: 'snapshot-1',
          build_job_id: 'build-1',
          build_snapshot_id: 'snapshot-1',
          build_worker_job_id: 'worker-build-1',
        })
        .mockResolvedValueOnce({
          mode: 'snapshot_building',
          snapshot_id: 'snapshot-2',
          build_job_id: 'build-2',
          build_snapshot_id: 'snapshot-2',
          build_worker_job_id: 'worker-build-2',
        })
        .mockResolvedValueOnce({
          mode: 'snapshot_building',
          snapshot_id: 'snapshot-3',
          build_job_id: 'build-3',
          build_snapshot_id: 'snapshot-3',
          build_worker_job_id: 'worker-build-3',
        })
        .mockResolvedValueOnce({
          mode: 'snapshot_building',
          snapshot_id: 'snapshot-4',
          build_job_id: 'build-4',
          build_snapshot_id: 'snapshot-4',
          build_worker_job_id: 'worker-build-4',
        });
      mockWorkerJobReads(next.requestWorkerJobsApi, {
        'worker-build-1': buildWorkerJob('worker-build-1', 'completed', {
          jobKind: 'lca.build_snapshot',
          lcaJobId: 'build-1',
          snapshotId: 'build-1-snapshot',
          resultId: null,
        }),
        'worker-build-2': buildWorkerJob('worker-build-2', 'completed', {
          jobKind: 'lca.build_snapshot',
          lcaJobId: 'build-2',
          snapshotId: 'build-2-snapshot',
          resultId: null,
        }),
        'worker-build-3': buildWorkerJob('worker-build-3', 'completed', {
          jobKind: 'lca.build_snapshot',
          lcaJobId: 'build-3',
          snapshotId: 'build-3-snapshot',
          resultId: null,
        }),
      });
    });

    module.submitLcaTask({
      demand: { process_id: 'process-retry', process_version: '1.0.0' },
    });

    await flushAsync();

    expect(module.listLcaTasks()[0]).toMatchObject({
      phase: 'failed',
      state: 'failed',
      buildJobId: 'build-4',
      snapshotId: 'snapshot-4',
      error: 'snapshot_build_retry_limit',
      message: 'Snapshot build retry limit reached',
    });
    expect(mocks.submitLcaSolve).toHaveBeenCalledTimes(4);
    expect(
      mocks.requestWorkerJobsApi.mock.calls.filter((call: any[]) => call[0]?.action === 'read'),
    ).toHaveLength(3);
  });

  it('marks the task failed when the initial submit throws', async () => {
    const { module } = await loadTaskCenterModule((next) => {
      next.submitLcaSolve.mockRejectedValue(new Error('submit_failed'));
    });

    module.submitLcaTask({
      demand: { process_id: 'process-error', process_version: '1.0.0' },
    });

    await flushAsync();

    expect(module.listLcaTasks()[0]).toMatchObject({
      phase: 'failed',
      state: 'failed',
      message: 'Task failed',
      error: 'submit_failed',
    });
  });

  it('stringifies non-Error submit failures', async () => {
    const { module } = await loadTaskCenterModule((next) => {
      next.submitLcaSolve.mockRejectedValue('submit_as_text');
    });

    module.submitLcaTask({
      demand: { process_id: 'process-string-error', process_version: '1.0.0' },
    });

    await flushAsync();

    expect(module.listLcaTasks()[0]).toMatchObject({
      phase: 'failed',
      state: 'failed',
      error: 'submit_as_text',
    });
  });

  it('resumes a stored submitting task by rerunning the solve request', async () => {
    storePersistedTasks([
      {
        id: 'restored-submit',
        sequence: 3,
        request: {
          scope: 'data_product',
          demand: { process_id: 'process-submit', process_version: '1.0.0' },
        },
        mode: 'single',
        scope: 'data_product',
        state: 'running',
        phase: 'submitting',
        message: 'Stored task',
        createdAt: '2026-03-12T10:00:00.000Z',
        updatedAt: '2026-03-12T10:00:05.000Z',
        phaseTimeline: [
          {
            phase: 'submitting',
            startedAt: '2026-03-12T10:00:00.000Z',
          },
        ],
      },
    ]);

    const { module, mocks } = await loadTaskCenterModule((next) => {
      next.submitLcaSolve.mockResolvedValue({
        mode: 'cache_hit',
        snapshot_id: 'snapshot-restored',
        cache_key: 'cache-restored',
        result_id: 'result-restored',
      });
    });

    await flushAsync();

    expect(module.listLcaTasks()[0]).toMatchObject({
      id: 'restored-submit',
      phase: 'completed',
      state: 'completed',
      resultId: 'result-restored',
      message: 'Cache hit (result result-restored)',
    });
    expect(mocks.submitLcaSolve).toHaveBeenCalledWith(
      {
        scope: 'data_product',
        demand: { process_id: 'process-submit', process_version: '1.0.0' },
      },
      expect.objectContaining({
        taskSession: expect.objectContaining({
          ownerId: 'owner-a',
          isCurrent: expect.any(Function),
        }),
      }),
    );
  });

  it('fails reload recovery when a snapshot build finishes but the stored request is missing', async () => {
    storePersistedTasks([
      {
        id: 'restored-build',
        sequence: 4,
        mode: 'single',
        scope: 'full_library',
        state: 'running',
        phase: 'building_snapshot',
        message: 'Stored build',
        createdAt: '2026-03-12T10:00:00.000Z',
        updatedAt: '2026-03-12T10:00:05.000Z',
        workerJobId: 'worker-build-restored',
        buildJobId: 'build-restored',
        phaseTimeline: [
          {
            phase: 'building_snapshot',
            startedAt: '2026-03-12T10:00:05.000Z',
          },
        ],
      },
    ]);

    const { module } = await loadTaskCenterModule((next) => {
      mockWorkerJobReads(next.requestWorkerJobsApi, {
        'worker-build-restored': buildWorkerJob('worker-build-restored', 'completed', {
          jobKind: 'lca.build_snapshot',
          lcaJobId: 'build-restored',
          snapshotId: 'snapshot-restored',
          resultId: null,
        }),
      });
    });

    await flushAsync();

    expect(module.listLcaTasks()[0]).toMatchObject({
      id: 'restored-build',
      phase: 'failed',
      state: 'failed',
      buildJobId: 'build-restored',
      snapshotId: 'snapshot-restored',
      error: 'request_missing_after_snapshot_build',
      message: 'Reload recovery failed',
    });
  });

  it('stops build-stage recovery when the restored snapshot build becomes stale', async () => {
    storePersistedTasks([
      {
        id: 'restored-build-stale',
        sequence: 4,
        request: {
          demand: { process_id: 'process-build-stale', process_version: '1.0.0' },
        },
        mode: 'single',
        scope: 'full_library',
        state: 'running',
        phase: 'building_snapshot',
        message: 'Stored build stale',
        createdAt: '2026-03-12T10:00:00.000Z',
        updatedAt: '2026-03-12T10:00:05.000Z',
        workerJobId: 'worker-build-restored-stale',
        buildJobId: 'build-restored-stale',
        phaseTimeline: [
          {
            phase: 'building_snapshot',
            startedAt: '2026-03-12T10:00:05.000Z',
          },
        ],
      },
    ]);

    const { module, mocks } = await loadTaskCenterModule((next) => {
      mockWorkerJobReads(next.requestWorkerJobsApi, {
        'worker-build-restored-stale': buildWorkerJob('worker-build-restored-stale', 'stale', {
          jobKind: 'lca.build_snapshot',
          lcaJobId: 'build-restored-stale',
          snapshotId: 'snapshot-restored-stale',
        }),
      });
    });

    await flushAsync();

    expect(module.listLcaTasks()[0]).toMatchObject({
      id: 'restored-build-stale',
      phase: 'failed',
      state: 'failed',
      error: 'snapshot_build_stale',
      message: 'Snapshot build failed (build-restored-stale)',
    });
    expect(mocks.submitLcaSolve).not.toHaveBeenCalled();
  });

  it('resumes snapshot-build recovery with the stored request when the build succeeds', async () => {
    storePersistedTasks([
      {
        id: 'restored-build-submit',
        sequence: 9,
        request: {
          scope: 'data_product',
          demand: { process_id: 'process-build-submit', process_version: '3.0.0' },
        },
        mode: 'single',
        scope: 'data_product',
        state: 'running',
        phase: 'building_snapshot',
        message: 'Stored build submit',
        createdAt: '2026-03-12T10:00:00.000Z',
        updatedAt: '2026-03-12T10:00:05.000Z',
        workerJobId: 'worker-build-restored-submit',
        buildJobId: 'build-restored-submit',
        phaseTimeline: [
          {
            phase: 'building_snapshot',
            startedAt: '2026-03-12T10:00:05.000Z',
          },
        ],
      },
    ]);

    const { module, mocks } = await loadTaskCenterModule((next) => {
      mockWorkerJobReads(next.requestWorkerJobsApi, {
        'worker-build-restored-submit': buildWorkerJob(
          'worker-build-restored-submit',
          'completed',
          {
            jobKind: 'lca.build_snapshot',
            lcaJobId: 'build-restored-submit',
            snapshotId: 'snapshot-restored-submit',
            resultId: null,
          },
        ),
      });
      next.submitLcaSolve.mockResolvedValue({
        mode: 'cache_hit',
        snapshot_id: 'snapshot-restored-submit',
        cache_key: 'cache-restored-submit',
        result_id: 'result-restored-submit',
      });
    });

    await flushAsync();

    expect(module.listLcaTasks()[0]).toMatchObject({
      id: 'restored-build-submit',
      phase: 'completed',
      state: 'completed',
      resultId: 'result-restored-submit',
      snapshotId: 'snapshot-restored-submit',
    });
    expect(mocks.submitLcaSolve).toHaveBeenCalledWith(
      {
        scope: 'data_product',
        demand: { process_id: 'process-build-submit', process_version: '3.0.0' },
      },
      expect.objectContaining({
        taskSession: expect.objectContaining({
          ownerId: 'owner-a',
          isCurrent: expect.any(Function),
        }),
      }),
    );
  });

  it('fails reload recovery immediately when a stored running task has no request metadata', async () => {
    storePersistedTasks([
      {
        id: 'restored-missing-request',
        sequence: 5,
        mode: 'single',
        scope: 'full_library',
        state: 'running',
        phase: 'submitting',
        message: 'Stored submit',
        createdAt: '2026-03-12T10:00:00.000Z',
        updatedAt: '2026-03-12T10:00:05.000Z',
        phaseTimeline: [
          {
            phase: 'submitting',
            startedAt: '2026-03-12T10:00:00.000Z',
          },
        ],
      },
    ]);

    const { module, mocks } = await loadTaskCenterModule();

    await flushAsync();

    expect(module.listLcaTasks()[0]).toMatchObject({
      id: 'restored-missing-request',
      phase: 'failed',
      state: 'failed',
      error: 'request_missing',
      message: 'Reload recovery failed',
    });
    expect(mocks.submitLcaSolve).not.toHaveBeenCalled();
  });

  it('marks a restored task as failed when recovery polling throws', async () => {
    storePersistedTasks([
      {
        id: 'restored-recovery-error',
        sequence: 6,
        request: {
          demand: { process_id: 'process-recovery', process_version: '1.0.0' },
        },
        mode: 'single',
        scope: 'full_library',
        state: 'running',
        phase: 'solving',
        message: 'Stored solve',
        createdAt: '2026-03-12T10:00:00.000Z',
        updatedAt: '2026-03-12T10:00:05.000Z',
        workerJobId: 'worker-restored-error',
        solveJobId: 'solve-restored-error',
        phaseTimeline: [
          {
            phase: 'solving',
            startedAt: '2026-03-12T10:00:05.000Z',
          },
        ],
      },
    ]);

    const { module } = await loadTaskCenterModule((next) => {
      mockWorkerJobReads(next.requestWorkerJobsApi, {
        'worker-restored-error': new Error('resume_boom'),
      });
    });

    await flushAsync();

    expect(module.listLcaTasks()[0]).toMatchObject({
      id: 'restored-recovery-error',
      phase: 'failed',
      state: 'failed',
      message: 'Task recovery failed',
      error: 'resume_boom',
    });
  });

  it('keeps already-ended timeline entries unchanged when a restored solve completes', async () => {
    storePersistedTasks([
      {
        id: 'restored-ended-timeline',
        sequence: 10,
        request: {
          demand: { process_id: 'process-ended-timeline', process_version: '1.0.0' },
        },
        mode: 'single',
        scope: 'full_library',
        state: 'running',
        phase: 'solving',
        message: 'Stored ended timeline',
        createdAt: '2026-03-12T10:00:00.000Z',
        updatedAt: '2026-03-12T10:00:05.000Z',
        workerJobId: 'worker-ended-timeline',
        solveJobId: 'solve-ended-timeline',
        phaseTimeline: [
          {
            phase: 'solving',
            startedAt: '2026-03-12T10:00:05.000Z',
            endedAt: '2026-03-12T10:00:06.000Z',
            durationMs: 1000,
          },
        ],
      },
    ]);

    const { module } = await loadTaskCenterModule((next) => {
      mockWorkerJobReads(next.requestWorkerJobsApi, {
        'worker-ended-timeline': buildWorkerJob('worker-ended-timeline', 'completed', {
          lcaJobId: 'solve-ended-timeline',
          snapshotId: 'snapshot-ended-timeline',
          resultId: 'result-ended-timeline',
        }),
      });
    });

    await flushAsync();

    expect(module.listLcaTasks()[0].phaseTimeline).toEqual([
      {
        phase: 'solving',
        startedAt: '2026-03-12T10:00:05.000Z',
        endedAt: '2026-03-12T10:00:06.000Z',
        durationMs: 1000,
      },
    ]);
  });

  it('preserves already-ended build timeline entries when recovery advances to the next phase', async () => {
    storePersistedTasks([
      {
        id: 'restored-ended-build',
        sequence: 11,
        request: {
          demand: { process_id: 'process-ended-build', process_version: '1.0.0' },
        },
        mode: 'single',
        scope: 'full_library',
        state: 'running',
        phase: 'building_snapshot',
        message: 'Stored ended build',
        createdAt: '2026-03-12T10:00:00.000Z',
        updatedAt: '2026-03-12T10:00:05.000Z',
        workerJobId: 'worker-ended-build',
        buildJobId: 'build-ended-build',
        phaseTimeline: [
          {
            phase: 'building_snapshot',
            startedAt: '2026-03-12T10:00:05.000Z',
            endedAt: '2026-03-12T10:00:06.000Z',
            durationMs: 1000,
          },
        ],
      },
    ]);

    const { module } = await loadTaskCenterModule((next) => {
      mockWorkerJobReads(next.requestWorkerJobsApi, {
        'worker-ended-build': buildWorkerJob('worker-ended-build', 'completed', {
          jobKind: 'lca.build_snapshot',
          lcaJobId: 'build-ended-build',
          snapshotId: 'snapshot-ended-build',
          resultId: null,
        }),
      });
      next.submitLcaSolve.mockResolvedValue({
        mode: 'cache_hit',
        snapshot_id: 'snapshot-ended-build',
        cache_key: 'cache-ended-build',
        result_id: 'result-ended-build',
      });
    });

    await flushAsync();

    expect(module.listLcaTasks()[0].phaseTimeline[0]).toEqual({
      phase: 'building_snapshot',
      startedAt: '2026-03-12T10:00:05.000Z',
      endedAt: '2026-03-12T10:00:06.000Z',
      durationMs: 1000,
    });
  });

  it('drops running tasks beyond the persisted limit before reload recovery starts', async () => {
    const persistedTasks = Array.from({ length: 31 }, (_, index) => ({
      id: `persisted-${index + 1}`,
      sequence: index + 1,
      request:
        index === 30
          ? {
              demand: { process_id: 'process-dropped', process_version: '1.0.0' },
            }
          : undefined,
      mode: 'single',
      scope: 'full_library',
      state: index === 30 ? 'running' : 'completed',
      phase: index === 30 ? 'solving' : 'completed',
      message: `Persisted ${index + 1}`,
      createdAt:
        index === 30
          ? '2026-03-11T09:00:00.000Z'
          : `2026-03-12T10:${String(index).padStart(2, '0')}:00.000Z`,
      updatedAt:
        index === 30
          ? '2026-03-11T09:00:30.000Z'
          : `2026-03-12T10:${String(index).padStart(2, '0')}:30.000Z`,
      solveJobId: index === 30 ? 'solve-dropped' : undefined,
      phaseTimeline:
        index === 30 ? [{ phase: 'solving', startedAt: '2026-03-12T10:30:00.000Z' }] : [],
    }));
    storePersistedTasks(persistedTasks);

    const { module, mocks } = await loadTaskCenterModule();

    await flushAsync();

    expect(module.listLcaTasks()).toHaveLength(30);
    expect(module.listLcaTasks().some((item: any) => item.id === 'persisted-31')).toBe(false);
    expect(
      mocks.requestWorkerJobsApi.mock.calls.some((call: any[]) => call[0]?.action === 'read'),
    ).toBe(false);
    expect(mocks.submitLcaSolve).not.toHaveBeenCalled();
  });

  it('updates listeners with fallback tick messages and ignores updates after task removal', async () => {
    const submitDeferred = createDeferred();
    const listenerMessages: string[] = [];

    const { module } = await loadTaskCenterModule((next) => {
      next.submitLcaSolve
        .mockImplementationOnce(() => submitDeferred.promise)
        .mockResolvedValueOnce({
          mode: 'queued',
          snapshot_id: 'snapshot-status',
          cache_key: 'cache-status',
          job_id: 'solve-status',
          worker_job_id: 'worker-solve-status',
        });
      mockWorkerJobReads(next.requestWorkerJobsApi, {
        'worker-solve-status': buildWorkerJob('worker-solve-status', 'completed', {
          lcaJobId: 'solve-status',
          snapshotId: 'snapshot-status',
          resultId: 'result-status',
        }),
      });
    });

    module.subscribeLcaTasks(() => {
      const [latest] = module.listLcaTasks();
      if (latest) {
        listenerMessages.push(latest.message);
      }
    });

    const removedTask = module.submitLcaTask({
      demand: { process_id: 'process-removed', process_version: '1.0.0' },
    });
    module.removeLcaTask(removedTask.id);
    submitDeferred.resolve({
      mode: 'cache_hit',
      snapshot_id: 'snapshot-removed',
      cache_key: 'cache-removed',
      result_id: 'result-removed',
    });

    const activeTask = module.submitLcaTask({
      demand: { process_id: 'process-status', process_version: '1.0.0' },
    });

    await flushAsync();

    expect(module.listLcaTasks()[0]).toMatchObject({
      id: activeTask.id,
      state: 'completed',
      resultId: 'result-status',
    });
    expect(module.listLcaTasks().some((item: any) => item.id === removedTask.id)).toBe(false);
    expect(listenerMessages).toContain('Solving (solve-status): completed');
  });

  it('drops expired persisted tasks during hydration', async () => {
    storePersistedTasks(
      [
        {
          id: 'expired-task',
          sequence: 1,
          mode: 'single',
          scope: 'full_library',
          state: 'completed',
          phase: 'completed',
          message: 'Expired task',
          createdAt: '2026-03-01T10:00:00.000Z',
          updatedAt: '2026-03-01T10:00:05.000Z',
          phaseTimeline: [],
        },
      ],
      {
        savedAt: '2026-03-01T10:00:00.000Z',
      },
    );

    const { module } = await loadTaskCenterModule();

    expect(module.listLcaTasks()).toEqual([]);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });
});
