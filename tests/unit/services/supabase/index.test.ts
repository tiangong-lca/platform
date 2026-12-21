const originalEnv = { ...process.env };

const mockCreateClient = vi.fn();

vi.mock('@supabase/supabase-js', () => ({
  __esModule: true,
  createClient: (...args: any[]) => mockCreateClient(...args),
}));

describe('supabase client bootstrap (src/services/supabase/index.ts)', () => {
  beforeEach(() => {
    vi.resetModules();
    mockCreateClient.mockReset();
    process.env = { ...originalEnv };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('initializes supabase client with env configuration and options', async () => {
    process.env.SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_PUBLISHABLE_KEY = 'public-key';
    const expectedOptions = {
      db: {
        schema: 'api',
      },
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
      },
    };
    const mockedClient = { client: true };
    mockCreateClient.mockReturnValue(mockedClient);

    const { supabase } = await import('@/services/supabase/index');

    expect(mockCreateClient).toHaveBeenCalledTimes(1);
    expect(mockCreateClient).toHaveBeenCalledWith(
      'https://example.supabase.co',
      'public-key',
      expectedOptions,
    );
    expect(supabase).toBe(mockedClient);
  });

  it('falls back to empty config when env vars are missing', async () => {
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_PUBLISHABLE_KEY;

    mockCreateClient.mockReturnValue({ client: 'empty-env' });

    const { supabase } = await import('@/services/supabase/index');

    expect(mockCreateClient).toHaveBeenCalledWith('', '', expect.any(Object));
    expect(supabase).toEqual({ client: 'empty-env' });
  });
});
