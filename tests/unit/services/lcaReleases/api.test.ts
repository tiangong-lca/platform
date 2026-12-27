import { FunctionRegion } from '@supabase/supabase-js';
import {
  DecompressionStream as NodeDecompressionStream,
  ReadableStream as NodeReadableStream,
} from 'node:stream/web';
import { gzipSync } from 'node:zlib';

const mockAuthGetSession = vi.fn();
const mockFunctionsInvoke = vi.fn();

vi.mock('@/services/supabase', () => ({
  __esModule: true,
  supabase: {
    auth: { getSession: (...args: any[]) => mockAuthGetSession(...args) },
    functions: { invoke: (...args: any[]) => mockFunctionsInvoke(...args) },
  },
}));

import {
  type CalculationExportProjection,
  getCalculationExport,
  requestCalculationExport,
  fetchFreshCalculationExportBlob,
  createLcaReleaseArtifactDownload,
  fetchCalculationBundleArtifactText,
  fetchCalculationBundleDownloadBlob,
  fetchCalculationBundleRecords,
  fetchFreshCalculationBundleDownloadBlob,
  getCalculationBundle,
  getCurrentLcaRelease,
  getCurrentLcaReleaseForProcess,
  getLcaRelease,
} from '@/services/lcaReleases';

const originalCrypto = global.crypto;
const originalDecompressionStream = global.DecompressionStream;
const originalFetch = global.fetch;
const originalResponse = global.Response;

class StreamResponse {
  body: any;

  constructor(body: ArrayBuffer | any) {
    this.body =
      body && typeof body.getReader === 'function'
        ? body
        : new NodeReadableStream({
            start(controller) {
              controller.enqueue(new Uint8Array(body));
              controller.close();
            },
          });
  }

  async text() {
    const chunks: Uint8Array[] = [];
    const reader = this.body?.getReader();
    if (!reader) return '';
    while (true) {
      const item = await reader.read();
      if (item.done) break;
      chunks.push(item.value);
    }
    const size = chunks.reduce((total, chunk) => total + chunk.byteLength, 0);
    const output = new Uint8Array(size);
    let offset = 0;
    chunks.forEach((chunk) => {
      output.set(chunk, offset);
      offset += chunk.byteLength;
    });
    return new TextDecoder().decode(output);
  }
}

function setCryptoDigest(fill: number) {
  Object.defineProperty(global, 'crypto', {
    configurable: true,
    value: {
      subtle: {
        digest: vi.fn(async () => new Uint8Array(32).fill(fill).buffer),
      },
    },
  });
}

function restoreGlobal(
  name: 'crypto' | 'DecompressionStream' | 'fetch' | 'Response',
  value: unknown,
) {
  Object.defineProperty(global, name, { configurable: true, writable: true, value });
}

describe('lcaReleases api', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthGetSession.mockResolvedValue({
      data: { session: { access_token: 'access-token' } },
    });
    restoreGlobal('crypto', originalCrypto);
    restoreGlobal('DecompressionStream', originalDecompressionStream);
    restoreGlobal('fetch', originalFetch);
    restoreGlobal('Response', originalResponse);
  });

  afterAll(() => {
    restoreGlobal('crypto', originalCrypto);
    restoreGlobal('DecompressionStream', originalDecompressionStream);
    restoreGlobal('fetch', originalFetch);
    restoreGlobal('Response', originalResponse);
  });

  it('keeps status reads distinct from explicit export requests and defaults to Parquet', async () => {
    mockFunctionsInvoke.mockResolvedValue({ data: { ok: true, data: {} }, error: null });
    await getCalculationExport('package-1');
    await requestCalculationExport('package-1');
    expect(mockFunctionsInvoke.mock.calls.map((call) => call[1].body)).toEqual([
      { action: 'get_calculation_export', packageId: 'package-1', format: 'parquet', offset: 0 },
      { action: 'request_calculation_export', packageId: 'package-1', format: 'parquet' },
    ]);
  });

  function matrixExportFixture() {
    const format = 'matrix_report_xlsx';
    const packageId = 'package-1';
    const workbook = {
      fileName: 'matrix-report.xlsx',
      mediaType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      signedDownloadUrl: 'https://download.example/matrix-report.xlsx',
      signedDownloadExpiresInSeconds: 900,
      sha256: '01'.repeat(32),
      byteSize: 1,
      recordCount: 2,
    };
    const manifest = {
      ...workbook,
      fileName: 'export-manifest.json',
      mediaType: 'application/json',
      signedDownloadUrl: 'https://download.example/export-manifest.json',
      recordCount: 1,
    };
    const completed: CalculationExportProjection = {
      packageId,
      format,
      workerJobId: 'matrix-job',
      bundleContentHash: 'bundle-1',
      sourceManifestSha256: 'manifest-1',
      status: 'completed',
      progress: 1,
      errorCode: null,
      errorMessage: null,
      nextAction: null,
      result: { files: [workbook], manifest, totalFiles: 1, offset: 0, nextOffset: null },
    };
    return { completed, workbook, manifest };
  }

  it('requests the matrix export and refreshes its workbook and manifest links by format', async () => {
    const { completed, workbook, manifest } = matrixExportFixture();
    const { packageId, format } = completed;
    mockFunctionsInvoke
      .mockResolvedValueOnce({ data: { ok: true, data: { status: 'queued' } }, error: null })
      .mockResolvedValue({ data: { ok: true, data: completed }, error: null });
    setCryptoDigest(1);
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      arrayBuffer: async () => new Uint8Array([1]).buffer,
    });

    await requestCalculationExport(packageId, format);
    const { data } = await getCalculationExport(packageId, format);
    if (!data?.result) throw new Error('Expected a completed matrix export');
    for (const file of [workbook, manifest]) {
      const stale = { ...file, signedDownloadUrl: 'https://download.example/expired' };
      await expect(fetchFreshCalculationExportBlob(data, stale)).resolves.toMatchObject({
        type: file.mediaType,
        size: file.byteSize,
      });
      expect(global.fetch).toHaveBeenLastCalledWith(file.signedDownloadUrl, {
        credentials: 'omit',
      });
    }
    const read = { action: 'get_calculation_export', packageId, format, offset: 0 };
    expect(mockFunctionsInvoke.mock.calls.map((call) => call[1].body)).toEqual([
      { action: 'request_calculation_export', packageId, format },
      read,
      read,
      read,
    ]);
  });

  it.each([{ packageId: 'package-2' }, { format: 'lcia_xlsx' }])(
    'rejects a changed binding %j for workbook and manifest on first read and after a 403',
    async (change) => {
      const { completed, workbook, manifest } = matrixExportFixture();
      mockFunctionsInvoke.mockResolvedValue({
        data: { ok: true, data: { ...completed, ...change } },
        error: null,
      });
      for (const file of [workbook, manifest]) {
        global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 403 });
        await expect(fetchFreshCalculationExportBlob(completed, file)).rejects.toThrow(
          'binding changed',
        );
        expect(global.fetch).not.toHaveBeenCalled();

        mockFunctionsInvoke.mockResolvedValueOnce({
          data: { ok: true, data: completed },
          error: null,
        });
        await expect(fetchFreshCalculationExportBlob(completed, file)).rejects.toThrow(
          'binding changed',
        );
        expect(global.fetch).toHaveBeenCalledTimes(1);
        expect(global.fetch).toHaveBeenCalledWith(file.signedDownloadUrl, { credentials: 'omit' });
      }
    },
  );

  it('refreshes only the same export binding and verifies downloaded bytes', async () => {
    setCryptoDigest(1);
    const file = {
      fileName: 'lci-inventory-000000.parquet',
      sha256: '01'.repeat(32),
      byteSize: 1,
      mediaType: 'application/vnd.apache.parquet',
      signedDownloadUrl: 'https://download.example/fresh',
    };
    const projection: any = {
      packageId: 'package-1',
      format: 'parquet',
      workerJobId: 'job-1',
      bundleContentHash: 'bundle-1',
      sourceManifestSha256: 'manifest-1',
      status: 'completed',
      result: {
        offset: 20,
        files: [file],
        manifest: { ...file, fileName: 'export-manifest.json' },
      },
    };
    mockFunctionsInvoke.mockResolvedValue({ data: { ok: true, data: projection }, error: null });
    global.fetch = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 403 })
      .mockResolvedValue({
        ok: true,
        status: 200,
        arrayBuffer: async () => new Uint8Array([1]).buffer,
      }) as any;
    await expect(fetchFreshCalculationExportBlob(projection, file as any)).resolves.toBeInstanceOf(
      Blob,
    );
    expect(mockFunctionsInvoke).toHaveBeenCalledTimes(2);
    expect(
      mockFunctionsInvoke.mock.calls.every(
        (call) => call[1].body.action === 'get_calculation_export' && call[1].body.offset === 20,
      ),
    ).toBe(true);
    for (const change of [
      { workerJobId: 'replacement' },
      { bundleContentHash: 'replacement' },
      { status: 'failed' },
    ]) {
      mockFunctionsInvoke.mockResolvedValue({
        data: { ok: true, data: { ...projection, ...change } },
        error: null,
      });
      await expect(fetchFreshCalculationExportBlob(projection, file as any)).rejects.toThrow(
        'binding changed',
      );
    }
    mockFunctionsInvoke.mockResolvedValue({
      data: {
        ok: true,
        data: {
          ...projection,
          result: { ...projection.result, files: [{ ...file, sha256: '02'.repeat(32) }] },
        },
      },
      error: null,
    });
    await expect(fetchFreshCalculationExportBlob(projection, file as any)).rejects.toThrow(
      'metadata changed',
    );
    expect(global.fetch).toHaveBeenCalledTimes(2);
    mockFunctionsInvoke.mockResolvedValue({ data: { ok: true, data: projection }, error: null });
    global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 500 }) as any;
    await expect(
      fetchFreshCalculationExportBlob({ ...projection, result: null }, file as any),
    ).rejects.toThrow('(500)');
    expect(mockFunctionsInvoke.mock.lastCall?.[1].body.offset).toBe(0);
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it('routes authenticated Calculation Bundle and release read requests', async () => {
    mockFunctionsInvoke
      .mockResolvedValueOnce({ data: { ok: true, data: { packageId: 'package-1' } }, error: null })
      .mockResolvedValueOnce({ data: { ok: true, data: { releaseRunId: 'current' } }, error: null })
      .mockResolvedValueOnce({ data: { ok: true, data: { releaseRunId: 'process' } }, error: null })
      .mockResolvedValueOnce({ data: { ok: true, data: { releaseRunId: 'private' } }, error: null })
      .mockResolvedValueOnce({
        data: { ok: true, data: { artifactId: 'artifact-1' } },
        error: null,
      });

    await getCalculationBundle('11111111-1111-4111-8111-111111111111');
    await getCurrentLcaRelease();
    await getCurrentLcaReleaseForProcess('22222222-2222-4222-8222-222222222222', '01.00.000');
    await getLcaRelease('33333333-3333-4333-8333-333333333333');
    const download = await createLcaReleaseArtifactDownload('44444444-4444-4444-8444-444444444444');

    expect(mockFunctionsInvoke).toHaveBeenNthCalledWith(1, 'app_lca_release_commands', {
      body: {
        action: 'get_calculation_bundle',
        packageId: '11111111-1111-4111-8111-111111111111',
      },
      headers: { Authorization: 'Bearer access-token' },
      region: FunctionRegion.UsEast1,
    });
    expect(mockFunctionsInvoke).toHaveBeenNthCalledWith(3, 'lca_release_results', {
      body: {
        mode: 'process',
        processId: '22222222-2222-4222-8222-222222222222',
        processVersion: '01.00.000',
      },
      headers: { Authorization: 'Bearer access-token' },
      region: FunctionRegion.UsEast1,
    });
    expect(download).toMatchObject({ data: { artifactId: 'artifact-1' }, status: 200 });
  });

  it('allows anonymous public release reads but rejects private bundle reads without a session', async () => {
    mockAuthGetSession.mockResolvedValue({ data: { session: null } });
    mockFunctionsInvoke.mockResolvedValueOnce({ data: { releaseRunId: 'public' }, error: null });

    await expect(getCalculationBundle('11111111-1111-4111-8111-111111111111')).resolves.toEqual({
      data: null,
      error: {
        message: 'Authentication required',
        code: 'AUTH_REQUIRED',
        details: '',
        hint: '',
      },
      count: null,
      status: 401,
      statusText: 'AUTH_REQUIRED',
    });
    await expect(getCurrentLcaRelease()).resolves.toMatchObject({
      data: { releaseRunId: 'public' },
      status: 200,
    });
    expect(mockFunctionsInvoke).toHaveBeenCalledTimes(1);
    expect(mockFunctionsInvoke).toHaveBeenCalledWith('lca_release_results', {
      body: { mode: 'current' },
      region: FunctionRegion.UsEast1,
    });
  });

  it('normalizes HTTP and command failure envelopes', async () => {
    mockFunctionsInvoke
      .mockResolvedValueOnce({
        data: null,
        error: {
          message: 'FunctionsHttpError',
          context: {
            status: 403,
            json: async () => ({
              code: 'not_data_product_manager',
              message: 'Manager role required',
              details: { role: 'member' },
              hint: 'Use a manager account',
            }),
          },
        },
      })
      .mockResolvedValueOnce({
        data: { ok: false, error: 'publication_not_found', detail: 'No release', status: 404 },
        error: null,
      })
      .mockResolvedValueOnce({
        data: { ok: false },
        error: null,
      });

    await expect(getCurrentLcaRelease()).resolves.toMatchObject({
      error: {
        code: 'not_data_product_manager',
        message: 'Manager role required',
        details: { role: 'member' },
        hint: 'Use a manager account',
      },
      status: 403,
    });
    await expect(getCurrentLcaRelease()).resolves.toMatchObject({
      error: { code: 'publication_not_found', message: 'No release' },
      status: 404,
    });
    await expect(getCurrentLcaRelease()).resolves.toMatchObject({
      error: { code: 'FUNCTION_ERROR', message: 'Request failed' },
      status: 400,
    });
  });

  it('falls back safely for missing and invalid function error payloads', async () => {
    mockFunctionsInvoke
      .mockResolvedValueOnce({ data: null, error: { message: 'Offline' } })
      .mockResolvedValueOnce({
        data: null,
        error: {
          context: {
            json: async () => {
              throw new Error('invalid json');
            },
          },
        },
      })
      .mockResolvedValueOnce({
        data: null,
        error: {
          context: { status: 502, json: async () => ({ error: 'upstream_failed' }) },
        },
      });

    await expect(getCurrentLcaRelease()).resolves.toMatchObject({
      error: { message: 'Offline', code: 'FUNCTION_ERROR' },
      status: 500,
    });
    await expect(getCurrentLcaRelease()).resolves.toMatchObject({
      error: { message: 'Request failed', code: 'FUNCTION_ERROR' },
      status: 500,
    });
    await expect(getCurrentLcaRelease()).resolves.toMatchObject({
      error: { message: 'Request failed', code: 'upstream_failed' },
      status: 502,
    });
  });

  it('downloads, verifies, and parses uncompressed NDJSON artifacts', async () => {
    const bytes = new TextEncoder().encode('{"value":1}\n\n{"value":2}\n');
    setCryptoDigest(0);
    global.fetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      arrayBuffer: async () => bytes.buffer,
    })) as any;
    const artifact = {
      kind: 'lci',
      path: 'results/lci.ndjson',
      schemaVersion: 'test',
      mediaType: 'application/x-ndjson',
      compression: 'none',
      sha256: '00'.repeat(32),
      byteSize: bytes.byteLength,
      recordCount: 2,
      signedDownloadUrl: 'https://download.example/lci',
      signedDownloadExpiresInSeconds: 900,
    };

    await expect(fetchCalculationBundleArtifactText(artifact)).resolves.toContain('{"value":1}');
    await expect(fetchCalculationBundleRecords<{ value: number }>(artifact)).resolves.toEqual([
      { value: 1 },
      { value: 2 },
    ]);
    expect(global.fetch).toHaveBeenCalledWith('https://download.example/lci', {
      credentials: 'omit',
    });
  });

  it('downloads and verifies raw artifacts before exposing a browser Blob', async () => {
    const bytes = new Uint8Array([1, 2, 3, 4]);
    setCryptoDigest(3);
    global.fetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      arrayBuffer: async () => bytes.buffer,
    })) as any;

    const blob = await fetchCalculationBundleDownloadBlob({
      signedDownloadUrl: 'https://download.example/raw',
      sha256: '03'.repeat(32),
      byteSize: bytes.byteLength,
      mediaType: 'application/x-ndjson',
    });

    expect(blob).toBeInstanceOf(Blob);
    expect(blob.size).toBe(bytes.byteLength);
    expect(blob.type).toBe('application/x-ndjson');
    expect(global.fetch).toHaveBeenCalledWith('https://download.example/raw', {
      credentials: 'omit',
    });

    const fallbackTypeBlob = await fetchCalculationBundleDownloadBlob({
      signedDownloadUrl: 'https://download.example/raw',
      sha256: '03'.repeat(32),
      byteSize: bytes.byteLength,
      mediaType: '',
    });
    expect(fallbackTypeBlob.type).toBe('application/octet-stream');
  });

  it('fails closed before exposing an invalid raw download', async () => {
    const oneByte = new Uint8Array([1]);
    const twoBytes = new Uint8Array([1, 2]);
    global.fetch = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 403 })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        arrayBuffer: async () => oneByte.buffer,
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        arrayBuffer: async () => twoBytes.buffer,
      }) as any;
    const download = {
      signedDownloadUrl: 'https://download.example/raw',
      sha256: '00'.repeat(32),
      byteSize: twoBytes.byteLength,
      mediaType: 'application/octet-stream',
    };

    await expect(fetchCalculationBundleDownloadBlob(download)).rejects.toThrow('(403)');
    await expect(fetchCalculationBundleDownloadBlob(download)).rejects.toThrow('size mismatch');
    setCryptoDigest(9);
    await expect(fetchCalculationBundleDownloadBlob(download)).rejects.toThrow('SHA-256 mismatch');
  });

  it('refreshes secure links per click and retries one expired signed URL', async () => {
    const bytes = new Uint8Array([1, 2, 3, 4]);
    const expected = {
      sha256: '03'.repeat(32),
      byteSize: bytes.byteLength,
      mediaType: 'application/x-ndjson',
    };
    const projection = (signedDownloadUrl: string) => ({
      calculationBundle: {
        manifestDownload: { ...expected, signedDownloadUrl, signedDownloadExpiresInSeconds: 900 },
        artifacts: [
          {
            ...expected,
            path: 'results/lci.ndjson.gz',
            signedDownloadUrl,
            signedDownloadExpiresInSeconds: 900,
          },
        ],
      },
    });
    mockFunctionsInvoke
      .mockResolvedValueOnce({
        data: { ok: true, data: projection('https://download.example/expired') },
        error: null,
      })
      .mockResolvedValueOnce({
        data: { ok: true, data: projection('https://download.example/fresh') },
        error: null,
      });
    setCryptoDigest(3);
    global.fetch = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 410 })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        arrayBuffer: async () => bytes.buffer,
      }) as any;

    await expect(
      fetchFreshCalculationBundleDownloadBlob(
        '11111111-1111-4111-8111-111111111111',
        'results/lci.ndjson.gz',
        expected,
      ),
    ).resolves.toMatchObject({ size: bytes.byteLength, type: expected.mediaType });
    expect(mockFunctionsInvoke).toHaveBeenCalledTimes(2);
    expect(global.fetch).toHaveBeenNthCalledWith(1, 'https://download.example/expired', {
      credentials: 'omit',
    });
    expect(global.fetch).toHaveBeenNthCalledWith(2, 'https://download.example/fresh', {
      credentials: 'omit',
    });
  });

  it('refreshes calculation product downloads by role and rejects missing role projections', async () => {
    const bytes = new Uint8Array([1, 2, 3, 4]);
    const expected = {
      sha256: '03'.repeat(32),
      byteSize: bytes.byteLength,
      mediaType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    };
    mockFunctionsInvoke
      .mockResolvedValueOnce({
        data: {
          ok: true,
          data: {
            calculationBundle: {
              manifestDownload: expected,
              artifacts: [],
            },
          },
        },
        error: null,
      })
      .mockResolvedValueOnce({
        data: {
          ok: true,
          data: {
            calculationBundle: {
              manifestDownload: expected,
              artifacts: [],
              downloads: [
                {
                  ...expected,
                  role: 'lcia_results_xlsx',
                  signedDownloadUrl: 'https://download.example/results.xlsx',
                  signedDownloadExpiresInSeconds: 900,
                },
              ],
            },
          },
        },
        error: null,
      });
    setCryptoDigest(3);
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      arrayBuffer: async () => bytes.buffer,
    }) as any;

    await expect(
      fetchFreshCalculationBundleDownloadBlob(
        '11111111-1111-4111-8111-111111111111',
        'download:lcia_results_csv_zip',
        expected,
      ),
    ).rejects.toThrow('no longer available');
    await expect(
      fetchFreshCalculationBundleDownloadBlob(
        '11111111-1111-4111-8111-111111111111',
        'download:lcia_results_xlsx',
        expected,
      ),
    ).resolves.toMatchObject({ size: bytes.byteLength, type: expected.mediaType });
    expect(global.fetch).toHaveBeenCalledWith('https://download.example/results.xlsx', {
      credentials: 'omit',
    });
  });

  it('rejects missing, denied, or drifted fresh Calculation Bundle downloads before saving', async () => {
    const expected = {
      sha256: '00'.repeat(32),
      byteSize: 2,
      mediaType: 'application/octet-stream',
    };
    mockFunctionsInvoke
      .mockResolvedValueOnce({
        data: { ok: false, code: 'access_denied', message: 'Access denied' },
        error: null,
      })
      .mockResolvedValueOnce({
        data: {
          ok: true,
          data: { calculationBundle: { manifestDownload: expected, artifacts: [] } },
        },
        error: null,
      })
      .mockResolvedValueOnce({
        data: {
          ok: true,
          data: { calculationBundle: { manifestDownload: expected, artifacts: [] } },
        },
        error: null,
      })
      .mockResolvedValueOnce({
        data: {
          ok: true,
          data: {
            calculationBundle: {
              manifestDownload: expected,
              artifacts: [
                {
                  ...expected,
                  path: 'results/lci.ndjson.gz',
                  sha256: 'ff'.repeat(32),
                },
              ],
            },
          },
        },
        error: null,
      });
    global.fetch = vi.fn() as any;

    await expect(
      fetchFreshCalculationBundleDownloadBlob('package', null, expected),
    ).rejects.toThrow('Access denied');
    await expect(
      fetchFreshCalculationBundleDownloadBlob('package', 'missing.ndjson.gz', expected),
    ).rejects.toThrow('no longer available');
    await expect(
      fetchFreshCalculationBundleDownloadBlob('package', 'download:missing-role', expected),
    ).rejects.toThrow('no longer available');
    await expect(
      fetchFreshCalculationBundleDownloadBlob('package', 'results/lci.ndjson.gz', expected),
    ).rejects.toThrow('metadata changed');
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('fails closed for unavailable manifests and non-refreshable verified download failures', async () => {
    const bytes = new Uint8Array([1, 2]);
    const expected = {
      sha256: '00'.repeat(32),
      byteSize: bytes.byteLength,
      mediaType: 'application/octet-stream',
    };
    mockFunctionsInvoke
      .mockResolvedValueOnce({ data: { ok: true, data: null }, error: null })
      .mockResolvedValueOnce({
        data: {
          ok: true,
          data: { calculationBundle: { artifacts: [] } },
        },
        error: null,
      })
      .mockResolvedValueOnce({
        data: {
          ok: true,
          data: {
            calculationBundle: {
              manifestDownload: {
                ...expected,
                signedDownloadUrl: 'https://download.example/manifest',
              },
              artifacts: [],
            },
          },
        },
        error: null,
      });
    setCryptoDigest(9);
    global.fetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      arrayBuffer: async () => bytes.buffer,
    })) as any;

    await expect(
      fetchFreshCalculationBundleDownloadBlob('package', null, expected),
    ).rejects.toThrow('secure links are unavailable');
    await expect(
      fetchFreshCalculationBundleDownloadBlob('package', null, expected),
    ).rejects.toThrow('no longer available: manifest');
    await expect(
      fetchFreshCalculationBundleDownloadBlob('package', null, expected),
    ).rejects.toThrow('SHA-256 mismatch');
    expect(mockFunctionsInvoke).toHaveBeenCalledTimes(3);
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it('decompresses verified gzip records and tolerates already-decoded responses', async () => {
    const plain = Buffer.from('{"value":"gzip"}\n');
    const compressed = gzipSync(plain);
    restoreGlobal('DecompressionStream', NodeDecompressionStream);
    restoreGlobal('Response', StreamResponse);
    setCryptoDigest(1);
    global.fetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        arrayBuffer: async () =>
          compressed.buffer.slice(
            compressed.byteOffset,
            compressed.byteOffset + compressed.byteLength,
          ),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        arrayBuffer: async () =>
          plain.buffer.slice(plain.byteOffset, plain.byteOffset + plain.byteLength),
      }) as any;
    const gzipArtifact = {
      signedDownloadUrl: 'https://download.example/gzip',
      sha256: '01'.repeat(32),
      byteSize: compressed.byteLength,
      uncompressedSha256: '02'.repeat(32),
      uncompressedByteSize: plain.byteLength,
      compression: 'gzip',
    };
    await expect(fetchCalculationBundleArtifactText(gzipArtifact)).resolves.toBe(plain.toString());

    setCryptoDigest(2);
    await expect(fetchCalculationBundleArtifactText(gzipArtifact)).resolves.toBe(plain.toString());
  });

  it('reports download, size, hash, and browser decompression failures', async () => {
    global.fetch = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 410 })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        arrayBuffer: async () => new Uint8Array([1]).buffer,
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        arrayBuffer: async () => new Uint8Array([1]).buffer,
      }) as any;
    const artifact = {
      signedDownloadUrl: 'https://download.example/file',
      sha256: '00'.repeat(32),
      byteSize: 2,
      compression: 'none',
    };
    await expect(fetchCalculationBundleArtifactText(artifact)).rejects.toThrow('(410)');
    await expect(fetchCalculationBundleArtifactText(artifact)).rejects.toThrow('size mismatch');

    setCryptoDigest(9);
    await expect(fetchCalculationBundleArtifactText({ ...artifact, byteSize: 1 })).rejects.toThrow(
      'SHA-256 mismatch',
    );

    const compressed = gzipSync(Buffer.from('gzip'));
    restoreGlobal('crypto', undefined);
    global.fetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      arrayBuffer: async () =>
        compressed.buffer.slice(
          compressed.byteOffset,
          compressed.byteOffset + compressed.byteLength,
        ),
    })) as any;
    await expect(
      fetchCalculationBundleArtifactText({
        ...artifact,
        byteSize: compressed.byteLength,
        compression: 'gzip',
      }),
    ).rejects.toThrow('SHA-256 verification is not supported');

    setCryptoDigest(0);
    restoreGlobal('DecompressionStream', undefined);
    await expect(
      fetchCalculationBundleArtifactText({
        ...artifact,
        byteSize: compressed.byteLength,
        compression: 'gzip',
      }),
    ).rejects.toThrow('not supported by this browser');

    const plain = new TextEncoder().encode('already decoded');
    global.fetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      arrayBuffer: async () => plain.buffer,
    })) as any;
    await expect(
      fetchCalculationBundleArtifactText({
        ...artifact,
        compression: 'gzip',
      }),
    ).rejects.toThrow('transparent-decompression integrity metadata');
    await expect(
      fetchCalculationBundleArtifactText({
        ...artifact,
        compression: 'gzip',
        uncompressedByteSize: plain.byteLength,
      }),
    ).rejects.toThrow('transparent-decompression integrity metadata');
  });
});
