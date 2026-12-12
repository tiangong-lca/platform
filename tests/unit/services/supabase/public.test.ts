import { PUBLIC_ENTITY_TABLES, publicEntity } from '@/services/supabase/public';

const mockSchema = vi.fn();
const mockFrom = vi.fn();
const { supabase: mockSupabase } = await vi.importMock<any>('@/services/supabase');

vi.mock('@/services/supabase', () => ({
  supabase: {
    schema: (...args: unknown[]) => mockSchema(...args),
  },
}));

describe('public entity schema boundary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSchema.mockReturnValue({ from: mockFrom });
  });

  it.each(PUBLIC_ENTITY_TABLES)('routes %s through the explicit public schema', (table) => {
    publicEntity(table);

    expect(mockSchema).toHaveBeenCalledWith('public');
    expect(mockFrom).toHaveBeenCalledWith(table);
  });

  it('rejects non-core relations before constructing a query', () => {
    expect(() => publicEntity('roles')).toThrow('Unsupported public entity table: roles');
    expect(mockSchema).not.toHaveBeenCalled();
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('fails closed outside tests when explicit schema selection is unavailable', () => {
    const originalSchema = mockSupabase.schema;
    const originalNodeEnv = process.env.NODE_ENV;
    mockSupabase.schema = undefined;
    process.env.NODE_ENV = 'production';

    try {
      expect(() => publicEntity('processes')).toThrow(
        'Supabase client does not support explicit schema selection',
      );
    } finally {
      mockSupabase.schema = originalSchema;
      process.env.NODE_ENV = originalNodeEnv;
    }
  });
});
