import type { Mock } from 'vitest';
/**
 * Tests for locations service utility functions
 * Path: src/services/locations/util.ts
 */

const mockDecompressGzipData = vi.fn();
const mockGetAllCachedKeys = vi.fn();
const mockGetCachedJsonEntry = vi.fn();
const mockGetLocalStorageJson = vi.fn();
const mockInitIndexedDbStore = vi.fn();
const mockPutCachedJsonEntry = vi.fn();
const mockSetLocalStorageJson = vi.fn();
const mockSha256Hex = vi.fn();

vi.mock('@/services/general/browserResourceCache', () => ({
  __esModule: true,
  decompressGzipData: (...args: any[]) => mockDecompressGzipData(...args),
  getAllCachedKeys: (...args: any[]) => mockGetAllCachedKeys(...args),
  getCachedJsonEntry: (...args: any[]) => mockGetCachedJsonEntry(...args),
  getLocalStorageJson: (...args: any[]) => mockGetLocalStorageJson(...args),
  initIndexedDbStore: (...args: any[]) => mockInitIndexedDbStore(...args),
  putCachedJsonEntry: (...args: any[]) => mockPutCachedJsonEntry(...args),
  setLocalStorageJson: (...args: any[]) => mockSetLocalStorageJson(...args),
  sha256Hex: (...args: any[]) => mockSha256Hex(...args),
}));

import {
  cacheAndDecompressLocationFile,
  getCachedLocationFileData,
  getCachedLocationFileList,
  getCachedOrFetchLocationFileData,
  getLocationCacheManifest,
  setLocationCacheManifest,
} from '@/services/locations/util';
import { getReferenceResourceDefinition } from '@/services/referenceResources/manifest';

describe('Locations Util (src/services/locations/util.ts)', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    global.fetch = vi.fn() as any;
    mockSha256Hex.mockResolvedValue('unmanaged-digest');
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  it('gets and sets the location cache manifest through browser cache helpers', () => {
    const manifest = { version: '1.0.0', files: ['a'], cachedAt: 1, decompressed: true };
    mockGetLocalStorageJson.mockReturnValue(manifest);

    expect(getLocationCacheManifest()).toEqual(manifest);
    setLocationCacheManifest(manifest);

    expect(mockGetLocalStorageJson).toHaveBeenCalledWith('location_cache_manifest');
    expect(mockSetLocalStorageJson).toHaveBeenCalledWith('location_cache_manifest', manifest);
  });

  it('returns cached location file names from IndexedDB', async () => {
    const db = { close: vi.fn() };
    mockInitIndexedDbStore.mockResolvedValue(db);
    mockGetAllCachedKeys.mockResolvedValue(['one.json.gz', 'two.json.gz']);

    await expect(getCachedLocationFileList()).resolves.toEqual(['one.json.gz', 'two.json.gz']);
    expect(mockGetAllCachedKeys).toHaveBeenCalledWith(db, 'location_files');
    expect(db.close).toHaveBeenCalledTimes(1);
  });

  it('returns an empty file list and logs when cache listing fails', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockInitIndexedDbStore.mockRejectedValue(new Error('db failed'));

    await expect(getCachedLocationFileList()).resolves.toEqual([]);
    expect(consoleErrorSpy).toHaveBeenCalled();
    consoleErrorSpy.mockRestore();
  });

  it('returns cached location file data when present', async () => {
    const db = { close: vi.fn() };
    mockInitIndexedDbStore.mockResolvedValue(db);
    mockGetCachedJsonEntry.mockResolvedValue({ data: { hello: 'world' } });

    await expect(getCachedLocationFileData('file.json.gz')).resolves.toEqual({ hello: 'world' });
    expect(mockGetCachedJsonEntry).toHaveBeenCalledWith(db, 'location_files', 'file.json.gz');
    expect(db.close).toHaveBeenCalledTimes(1);
  });

  it('rejects a managed location entry from a previous manifest revision', async () => {
    const resource = getReferenceResourceDefinition('ilcd-locations');
    const asset = resource.runtimeAssets.en!;
    mockInitIndexedDbStore.mockResolvedValue('db');
    mockGetCachedJsonEntry.mockResolvedValue({
      data: { stale: true },
      revision: `${resource.cacheRevision}-previous`,
      sha256: asset.jsonDigest.value,
    });

    await expect(getCachedLocationFileData(asset.fileName)).resolves.toBeNull();
  });

  it('accepts a managed location entry only with the exact revision and JSON digest', async () => {
    const resource = getReferenceResourceDefinition('ilcd-locations');
    const asset = resource.runtimeAssets.en!;
    mockInitIndexedDbStore.mockResolvedValue('db');
    mockGetCachedJsonEntry.mockResolvedValue({
      data: { current: true },
      revision: resource.cacheRevision,
      sha256: asset.jsonDigest.value,
    });
    mockSha256Hex.mockResolvedValue(asset.jsonDigest.value);

    await expect(getCachedLocationFileData(asset.fileName)).resolves.toEqual({ current: true });
  });

  it('rejects managed cached JSON that does not match its asserted current digest', async () => {
    const resource = getReferenceResourceDefinition('ilcd-locations');
    const asset = resource.runtimeAssets.en!;
    mockInitIndexedDbStore.mockResolvedValue('db');
    mockGetCachedJsonEntry.mockResolvedValue({
      data: { tampered: true },
      revision: resource.cacheRevision,
      sha256: asset.jsonDigest.value,
    });
    mockSha256Hex.mockResolvedValue('0'.repeat(64));

    await expect(getCachedLocationFileData(asset.fileName)).resolves.toBeNull();
  });

  it('returns null and logs when reading cached location file data fails', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockInitIndexedDbStore.mockRejectedValue(new Error('db failed'));

    await expect(getCachedLocationFileData('file.json.gz')).resolves.toBeNull();
    expect(consoleErrorSpy).toHaveBeenCalled();
    consoleErrorSpy.mockRestore();
  });

  it('downloads, decompresses, parses, and stores a location file', async () => {
    const db = { close: vi.fn() };
    (global.fetch as Mock).mockResolvedValue({
      ok: true,
      arrayBuffer: vi.fn().mockResolvedValue(new ArrayBuffer(8)),
    });
    mockDecompressGzipData.mockResolvedValue(JSON.stringify({ ok: true }));
    mockInitIndexedDbStore.mockResolvedValue(db);

    await expect(cacheAndDecompressLocationFile('file.json.gz')).resolves.toBe(true);
    expect(global.fetch).toHaveBeenCalledWith('/locations/file.json.gz');
    expect(mockPutCachedJsonEntry).toHaveBeenCalledWith(db, 'location_files', 'file.json.gz', {
      ok: true,
    });
    expect(db.close).toHaveBeenCalledTimes(1);
  });

  it('shares one location fetch and cache write between concurrent callers', async () => {
    let releaseFetch!: (response: unknown) => void;
    const fetchResult = new Promise((resolve) => {
      releaseFetch = resolve;
    });
    (global.fetch as Mock).mockReturnValue(fetchResult);
    mockDecompressGzipData.mockResolvedValue(JSON.stringify({ shared: true }));
    mockInitIndexedDbStore.mockResolvedValue('db');

    const first = cacheAndDecompressLocationFile('shared.json.gz');
    const second = cacheAndDecompressLocationFile('shared.json.gz');

    expect(second).toBe(first);
    expect(global.fetch).toHaveBeenCalledTimes(1);
    releaseFetch({
      ok: true,
      arrayBuffer: vi.fn().mockResolvedValue(new ArrayBuffer(8)),
    });

    await expect(Promise.all([first, second])).resolves.toEqual([true, true]);
    expect(mockPutCachedJsonEntry).toHaveBeenCalledTimes(1);
  });

  it('clears a failed location flight so a later caller can retry', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    (global.fetch as Mock)
      .mockRejectedValueOnce(new Error('network failed'))
      .mockResolvedValueOnce({
        ok: true,
        arrayBuffer: vi.fn().mockResolvedValue(new ArrayBuffer(8)),
      });
    mockDecompressGzipData.mockResolvedValue(JSON.stringify({ retried: true }));
    mockInitIndexedDbStore.mockResolvedValue('db');

    await expect(cacheAndDecompressLocationFile('retry.json.gz')).resolves.toBe(false);
    await expect(cacheAndDecompressLocationFile('retry.json.gz')).resolves.toBe(true);

    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(mockPutCachedJsonEntry).toHaveBeenCalledTimes(1);
    consoleErrorSpy.mockRestore();
  });

  it('verifies and persists the exact manifest identity for a managed location asset', async () => {
    const resource = getReferenceResourceDefinition('ilcd-locations');
    const asset = resource.runtimeAssets.en!;
    const gzipBytes = new ArrayBuffer(8);
    (global.fetch as Mock).mockResolvedValue({
      ok: true,
      arrayBuffer: vi.fn().mockResolvedValue(gzipBytes),
    });
    mockSha256Hex
      .mockResolvedValueOnce(asset.gzipDigest.value)
      .mockResolvedValueOnce(asset.jsonDigest.value);
    mockDecompressGzipData.mockResolvedValue(JSON.stringify({ ok: true }));
    mockInitIndexedDbStore.mockResolvedValue('db');

    await expect(cacheAndDecompressLocationFile(asset.fileName)).resolves.toBe(true);
    expect(mockPutCachedJsonEntry).toHaveBeenCalledWith(
      'db',
      'location_files',
      asset.fileName,
      { ok: true },
      { revision: resource.cacheRevision, sha256: asset.jsonDigest.value },
    );
  });

  it('rejects a managed reference asset from the wrong cache scope', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const classificationAsset = getReferenceResourceDefinition('cpc').runtimeAssets.en!;
    (global.fetch as Mock).mockResolvedValue({
      ok: true,
      arrayBuffer: vi.fn().mockResolvedValue(new ArrayBuffer(8)),
    });

    await expect(cacheAndDecompressLocationFile(classificationAsset.fileName)).resolves.toBe(false);
    expect(mockDecompressGzipData).not.toHaveBeenCalled();
    expect(mockPutCachedJsonEntry).not.toHaveBeenCalled();
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      expect.stringContaining(`Failed to cache location file ${classificationAsset.fileName}`),
      expect.objectContaining({
        message: expect.stringContaining('is not a location asset'),
      }),
    );
    consoleErrorSpy.mockRestore();
  });

  it('rejects a managed location asset whose decompressed JSON digest differs', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const asset = getReferenceResourceDefinition('ilcd-locations').runtimeAssets.en!;
    (global.fetch as Mock).mockResolvedValue({
      ok: true,
      arrayBuffer: vi.fn().mockResolvedValue(new ArrayBuffer(8)),
    });
    mockSha256Hex
      .mockResolvedValueOnce(asset.gzipDigest.value)
      .mockResolvedValueOnce('0'.repeat(64));
    mockDecompressGzipData.mockResolvedValue(JSON.stringify({ tampered: true }));

    await expect(cacheAndDecompressLocationFile(asset.fileName)).resolves.toBe(false);
    expect(mockPutCachedJsonEntry).not.toHaveBeenCalled();
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      expect.stringContaining(`Failed to cache location file ${asset.fileName}`),
      expect.objectContaining({
        message: expect.stringContaining('Location JSON digest mismatch'),
      }),
    );
    consoleErrorSpy.mockRestore();
  });

  it('fails closed before parsing when a managed location gzip digest differs', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const asset = getReferenceResourceDefinition('ilcd-locations').runtimeAssets.en!;
    (global.fetch as Mock).mockResolvedValue({
      ok: true,
      arrayBuffer: vi.fn().mockResolvedValue(new ArrayBuffer(8)),
    });
    mockSha256Hex.mockResolvedValue('0'.repeat(64));

    await expect(cacheAndDecompressLocationFile(asset.fileName)).resolves.toBe(false);
    expect(mockDecompressGzipData).not.toHaveBeenCalled();
    expect(mockPutCachedJsonEntry).not.toHaveBeenCalled();
    consoleErrorSpy.mockRestore();
  });

  it('returns false when the remote location file is missing', async () => {
    const consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    (global.fetch as Mock).mockResolvedValue({ ok: false });

    await expect(cacheAndDecompressLocationFile('missing.json.gz')).resolves.toBe(false);
    expect(consoleWarnSpy).toHaveBeenCalled();
    consoleWarnSpy.mockRestore();
  });

  it('returns false when caching a location file throws', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    (global.fetch as Mock).mockRejectedValue(new Error('network failed'));

    await expect(cacheAndDecompressLocationFile('broken.json.gz')).resolves.toBe(false);
    expect(consoleErrorSpy).toHaveBeenCalled();
    consoleErrorSpy.mockRestore();
  });

  it('returns cached location file data immediately when available', async () => {
    mockInitIndexedDbStore.mockResolvedValue('db');
    mockGetCachedJsonEntry.mockResolvedValue({ data: { value: 1 } });

    await expect(getCachedOrFetchLocationFileData('cached.json.gz')).resolves.toEqual({ value: 1 });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('fetches and rereads a location file when the cache is empty', async () => {
    mockInitIndexedDbStore.mockResolvedValue('db');
    mockGetCachedJsonEntry
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ data: { value: 2 } });
    (global.fetch as Mock).mockResolvedValue({
      ok: true,
      arrayBuffer: vi.fn().mockResolvedValue(new ArrayBuffer(8)),
    });
    mockDecompressGzipData.mockResolvedValue(JSON.stringify({ value: 2 }));

    await expect(getCachedOrFetchLocationFileData('miss.json.gz')).resolves.toEqual({ value: 2 });
    expect(mockGetCachedJsonEntry).toHaveBeenCalledTimes(2);
  });

  it('returns null when a missing cached file also fails to download', async () => {
    mockInitIndexedDbStore.mockResolvedValue('db');
    mockGetCachedJsonEntry.mockResolvedValue(null);
    (global.fetch as Mock).mockResolvedValue({ ok: false });

    await expect(getCachedOrFetchLocationFileData('missing.json.gz')).resolves.toBeNull();
  });
});
