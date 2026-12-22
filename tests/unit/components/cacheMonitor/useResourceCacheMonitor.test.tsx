import { useResourceCacheMonitor } from '@/components/CacheMonitor/useResourceCacheMonitor';
import { act, render } from '@testing-library/react';

const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
const consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

const flushTimers = async (ms: number) => {
  await act(async () => {
    vi.advanceTimersByTime(ms);
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
};

describe('useResourceCacheMonitor', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  afterAll(() => {
    consoleErrorSpy.mockRestore();
    consoleLogSpy.mockRestore();
  });

  it('processes files in multiple batches and waits between batches', async () => {
    vi.useFakeTimers();

    const getManifest = vi.fn(() => null);
    const setManifest = vi.fn();
    const getCachedFileList = vi.fn().mockResolvedValue([]);
    const cacheFile = vi.fn().mockResolvedValue(true);
    const onCacheUpdated = vi.fn();

    const TestComponent = () => {
      useResourceCacheMonitor({
        version: '1.0.0',
        files: ['file-a', 'file-b', 'file-c'],
        batchSize: 2,
        getManifest,
        setManifest,
        getCachedFileList,
        cacheFile,
        onCacheUpdated,
        logMessages: {
          upToDate: 'up to date',
          start: 'starting cache',
          success: (successCount, totalFiles) => `success ${successCount}/${totalFiles}`,
          issues: (successCount, totalFiles, errorCount) =>
            `issues ${successCount}/${totalFiles}/${errorCount}`,
          failure: 'cache failed',
        },
        startDelayMs: 1,
        batchDelayMs: 25,
      });

      return null;
    };

    render(<TestComponent />);

    await flushTimers(1);
    await flushTimers(25);

    expect(cacheFile).toHaveBeenNthCalledWith(1, 'file-a');
    expect(cacheFile).toHaveBeenNthCalledWith(2, 'file-b');
    expect(cacheFile).toHaveBeenNthCalledWith(3, 'file-c');
    expect(setManifest).toHaveBeenCalledWith({
      version: '1.0.0',
      files: ['file-a', 'file-b', 'file-c'],
      cachedAt: expect.any(Number),
      decompressed: true,
    });
    expect(consoleLogSpy).toHaveBeenCalledWith('starting cache');
    expect(consoleLogSpy).toHaveBeenCalledWith('success 3/3');
    expect(onCacheUpdated).toHaveBeenCalledWith(['file-a', 'file-b', 'file-c']);
    expect(getCachedFileList).not.toHaveBeenCalled();
  });

  it('logs an in-memory invalidation failure without failing the completed cache update', async () => {
    vi.useFakeTimers();

    const setManifest = vi.fn();
    const onCacheUpdated = vi.fn().mockRejectedValue(new Error('invalidation failed'));

    const TestComponent = () => {
      useResourceCacheMonitor({
        version: '1.0.0',
        files: ['file-a'],
        batchSize: 1,
        getManifest: vi.fn(() => null),
        setManifest,
        getCachedFileList: vi.fn().mockResolvedValue([]),
        cacheFile: vi.fn().mockResolvedValue(true),
        onCacheUpdated,
        logMessages: {
          upToDate: 'up to date',
          start: 'starting cache',
          success: (successCount, totalFiles) => `success ${successCount}/${totalFiles}`,
          issues: (successCount, totalFiles, errorCount) =>
            `issues ${successCount}/${totalFiles}/${errorCount}`,
          failure: 'cache failed',
        },
        startDelayMs: 1,
      });

      return null;
    };

    render(<TestComponent />);

    await flushTimers(1);

    expect(onCacheUpdated).toHaveBeenCalledWith(['file-a']);
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      'Failed to invalidate in-memory resource cache:',
      expect.objectContaining({ message: 'invalidation failed' }),
    );
    expect(setManifest).toHaveBeenCalledWith(
      expect.objectContaining({ files: ['file-a'], version: '1.0.0' }),
    );
  });
});
