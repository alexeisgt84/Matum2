import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  buildTrafficTimeSeries,
  fetchViewsAnalytics,
  getCountryFlag,
  getCountryName,
  getOrCreateVisitorId,
  inferCountryFromTimezone,
  recordStoreView,
  type ViewEvent,
} from '../analytics';
import { supabase } from '../supabase';

vi.mock('../supabase', () => {
  const queryBuilder = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    insert: vi.fn().mockResolvedValue({ error: null }),
    update: vi.fn().mockReturnValue({
      eq: vi.fn().mockResolvedValue({ error: null }),
    }),
    maybeSingle: vi.fn().mockResolvedValue({ data: { views_count: 5 }, error: null }),
  };

  return {
    supabase: {
      from: vi.fn().mockReturnValue(queryBuilder),
      rpc: vi.fn().mockResolvedValue({ error: null }),
      _queryBuilder: queryBuilder,
    },
  };
});

describe('analytics tracking', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.clearAllMocks();
  });

  it('generates and stores a unique visitor id', () => {
    const vid1 = getOrCreateVisitorId();
    expect(vid1).toBeDefined();
    expect(typeof vid1).toBe('string');
    expect(vid1.length).toBeGreaterThan(5);

    // Debe persistir el mismo visitor ID en siguientes llamadas
    const vid2 = getOrCreateVisitorId();
    expect(vid2).toBe(vid1);
  });

  it('calls record_store_view RPC when recording store view', async () => {
    await recordStoreView({
      catalogId: 'cat-123',
      referralCode: 'ref_alex',
    });

    expect(supabase.rpc).toHaveBeenCalledWith('record_store_view', expect.objectContaining({
      p_catalog_id: 'cat-123',
      p_referral_code: 'ref_alex',
      p_country_code: expect.anything(),
      p_timezone: expect.anything(),
    }));
  });

  it('sends inferred country code and timezone to record_store_view RPC', async () => {
    const originalDateTimeFormat = Intl.DateTimeFormat;
    Intl.DateTimeFormat = (() => ({
      resolvedOptions: () => ({ timeZone: 'America/Havana' }),
    })) as unknown as typeof Intl.DateTimeFormat;

    try {
      await recordStoreView({
        catalogId: 'cat-havana',
      });

      expect(supabase.rpc).toHaveBeenCalledWith('record_store_view', expect.objectContaining({
        p_catalog_id: 'cat-havana',
        p_country_code: 'CU',
        p_timezone: 'America/Havana',
      }));
    } finally {
      Intl.DateTimeFormat = originalDateTimeFormat;
    }
  });

  it('calls record_store_view RPC with product_id when recording product view', async () => {
    await recordStoreView({
      catalogId: 'cat-123',
      productId: 'prod-456',
      referralCode: 'ref_promo',
    });

    expect(supabase.rpc).toHaveBeenCalledWith('record_store_view', expect.objectContaining({
      p_catalog_id: 'cat-123',
      p_product_id: 'prod-456',
      p_referral_code: 'ref_promo',
    }));
  });

  it('debounces duplicate views within the same session', async () => {
    await recordStoreView({
      catalogId: 'cat-123',
      productId: 'prod-789',
    });
    expect(supabase.rpc).toHaveBeenCalledTimes(1);

    // Segunda llamada inmediata con mismos IDs
    await recordStoreView({
      catalogId: 'cat-123',
      productId: 'prod-789',
    });
    // Debe haber prevenido duplicación
    expect(supabase.rpc).toHaveBeenCalledTimes(1);
  });
});

describe('buildTrafficTimeSeries', () => {
  it('returns empty series when there are no events', () => {
    const result = buildTrafficTimeSeries([], 'all', new Date('2026-11-19T12:00:00Z'));
    expect(result.byDay).toEqual([]);
    expect(result.byWeek).toEqual([]);
    expect(result.byMonth).toEqual([]);
  });

  it('groups events by day, week, and month and fills gaps', () => {
    const now = new Date(2026, 10, 19, 12, 0, 0); // 19 nov 2026 local
    const events: ViewEvent[] = [
      {
        catalog_id: 'cat-1',
        product_id: null,
        referral_code: 'ref1',
        created_at: new Date(2026, 9, 15, 10, 0, 0).toISOString(), // 15 oct 2026
      },
      {
        catalog_id: 'cat-1',
        product_id: 'prod-1',
        referral_code: null,
        created_at: new Date(2026, 10, 17, 14, 0, 0).toISOString(), // 17 nov 2026
      },
      {
        catalog_id: 'cat-1',
        product_id: null,
        referral_code: 'ref2',
        created_at: new Date(2026, 10, 19, 9, 0, 0).toISOString(), // 19 nov 2026
      },
      {
        catalog_id: 'cat-1',
        product_id: 'prod-2',
        referral_code: 'ref2',
        created_at: new Date(2026, 10, 19, 11, 0, 0).toISOString(), // 19 nov 2026
      },
    ];

    const series7d = buildTrafficTimeSeries(events, '7d', now);
    expect(series7d.byDay).toHaveLength(7);
    const nov17 = series7d.byDay.find(d => d.key === '2026-11-17');
    const nov18 = series7d.byDay.find(d => d.key === '2026-11-18');
    const nov19 = series7d.byDay.find(d => d.key === '2026-11-19');

    expect(nov17).toMatchObject({ storeViews: 0, productViews: 1, referralViews: 0, totalViews: 1 });
    expect(nov18).toMatchObject({ storeViews: 0, productViews: 0, referralViews: 0, totalViews: 0 });
    expect(nov19).toMatchObject({ storeViews: 1, productViews: 1, referralViews: 2, totalViews: 2 });

    const seriesAll = buildTrafficTimeSeries(events, 'all', now);
    expect(seriesAll.byMonth.map(m => m.key)).toEqual(['2026-10', '2026-11']);
    expect(seriesAll.byMonth[0]).toMatchObject({ storeViews: 1, productViews: 0, totalViews: 1 });
    expect(seriesAll.byMonth[1]).toMatchObject({ storeViews: 1, productViews: 2, totalViews: 3 });

    expect(seriesAll.byWeek.length).toBeGreaterThanOrEqual(5);
    const totalWeekly = seriesAll.byWeek.reduce((acc, w) => acc + w.totalViews, 0);
    expect(totalWeekly).toBe(4);
  });

  it('filters events by catalogId across byDay, byWeek, and byMonth', () => {
    const now = new Date(2026, 10, 19, 12, 0, 0);
    const events: ViewEvent[] = [
      {
        catalog_id: 'cat-1',
        product_id: null,
        referral_code: 'ref1',
        created_at: new Date(2026, 9, 15, 10, 0, 0).toISOString(),
      },
      {
        catalog_id: 'cat-2',
        product_id: 'prod-2',
        referral_code: null,
        created_at: new Date(2026, 10, 18, 11, 0, 0).toISOString(),
      },
      {
        catalog_id: 'cat-1',
        product_id: 'prod-1',
        referral_code: 'ref2',
        created_at: new Date(2026, 10, 19, 9, 0, 0).toISOString(),
      },
      {
        catalog_id: 'cat-2',
        product_id: null,
        referral_code: null,
        created_at: new Date(2026, 10, 19, 10, 0, 0).toISOString(),
      },
    ];

    const filtered = buildTrafficTimeSeries(events, 'all', now, 'cat-1');
    const nov18 = filtered.byDay.find(d => d.key === '2026-11-18');
    const nov19 = filtered.byDay.find(d => d.key === '2026-11-19');

    expect(nov18).toMatchObject({ storeViews: 0, productViews: 0, totalViews: 0 });
    expect(nov19).toMatchObject({ storeViews: 0, productViews: 1, referralViews: 1, totalViews: 1 });
    expect(filtered.byMonth.map(m => m.key)).toEqual(['2026-10', '2026-11']);
    expect(filtered.byMonth[0]).toMatchObject({ storeViews: 1, productViews: 0, totalViews: 1 });
    expect(filtered.byMonth[1]).toMatchObject({ storeViews: 0, productViews: 1, totalViews: 1 });
    expect(filtered.byWeek.reduce((acc, w) => acc + w.totalViews, 0)).toBe(2);

    const noMatches = buildTrafficTimeSeries(events, 'all', now, 'cat-missing');
    expect(noMatches).toEqual({ byDay: [], byWeek: [], byMonth: [] });
  });
});

describe('geo helpers', () => {
  it('infers ISO country codes from IANA timezones', () => {
    expect(inferCountryFromTimezone('America/Havana')).toBe('CU');
    expect(inferCountryFromTimezone('Europe/Madrid')).toBe('ES');
    expect(inferCountryFromTimezone('America/Mexico_City')).toBe('MX');
    expect(inferCountryFromTimezone('America/New_York')).toBe('US');
    expect(inferCountryFromTimezone('America/Argentina/Buenos_Aires')).toBe('AR');
    expect(inferCountryFromTimezone('Invalid/Zone')).toBeNull();
    expect(inferCountryFromTimezone(null)).toBeNull();
  });

  it('returns flag emojis for valid ISO-2 codes and globe fallback otherwise', () => {
    expect(getCountryFlag('cu')).toBe('🇨🇺');
    expect(getCountryFlag('US')).toBe('🇺🇸');
    expect(getCountryFlag('ES')).toBe('🇪🇸');
    expect(getCountryFlag('XX')).toBe('🌍');
    expect(getCountryFlag('T1')).toBe('🌍');
    expect(getCountryFlag(null)).toBe('🌍');
  });

  it('returns Spanish country names or fallback label for unknown', () => {
    expect(getCountryName('CU')).toBe('Cuba');
    expect(getCountryName('us')).toBe('Estados Unidos');
    expect(getCountryName('NL')).toBe('Países Bajos');
    expect(getCountryName('XX')).toBe('No especificado (Histórico)');
    expect(getCountryName(null)).toBe('No especificado (Histórico)');
  });
});

describe('fetchViewsAnalytics', () => {
  afterEach(() => {
    (supabase.from as unknown as ReturnType<typeof vi.fn>).mockReturnValue((supabase as any)._queryBuilder);
  });

  const setupTableMocks = (options: {
    usersData: Array<{
      id: string;
      phone: string;
      full_name: string;
      plan: string;
      role: string;
      referral_code?: string | null;
      created_at?: string;
    }>;
    usersCount: number | null;
    newUsersCount?: number | null;
  }) => {
    const catalogsRes = { data: [], error: null };
    const productsRes = { data: [], error: null };
    const eventsRes = { data: [], error: null };

    (supabase.from as unknown as ReturnType<typeof vi.fn>).mockImplementation((table: string) => {
      if (table === 'catalogs') {
        return {
          select: vi.fn().mockReturnValue({
            order: vi.fn().mockResolvedValue(catalogsRes),
          }),
        };
      }
      if (table === 'products') {
        return {
          select: vi.fn().mockReturnValue({
            order: vi.fn().mockResolvedValue(productsRes),
          }),
        };
      }
      if (table === 'users') {
        return {
          select: vi.fn((_cols?: string, opts?: { count?: string; head?: boolean }) => {
            if (opts?.head) {
              return {
                gte: vi.fn().mockResolvedValue({
                  count: options.newUsersCount ?? 0,
                  error: null,
                }),
              };
            }
            const response = {
              data: options.usersData,
              count: options.usersCount,
              error: null,
            };
            return {
              gte: vi.fn().mockResolvedValue(response),
              then: (onFulfilled: any, onRejected: any) =>
                Promise.resolve(response).then(onFulfilled, onRejected),
            };
          }),
        };
      }
      if (table === 'analytics_views') {
        const rangeResult = {
          gte: vi.fn().mockResolvedValue(eventsRes),
          then: (onFulfilled: any, onRejected: any) =>
            Promise.resolve(eventsRes).then(onFulfilled, onRejected),
        };
        return {
          select: vi.fn().mockReturnValue({
            order: vi.fn().mockReturnValue({
              range: vi.fn().mockReturnValue(rangeResult),
            }),
          }),
        };
      }
      return (supabase as any)._queryBuilder;
    });
  };

  it('uses exact user count from Supabase for registeredUsersCount and falls back to users.length when count is null', async () => {
    setupTableMocks({
      usersData: [
        { id: 'u1', phone: '5551', full_name: 'Ana', plan: 'free', role: 'user' },
        { id: 'u2', phone: '5552', full_name: 'Luis', plan: 'pro', role: 'user' },
      ],
      usersCount: 1250,
    });

    const resWithCount = await fetchViewsAnalytics('all');
    expect(resWithCount.summary.registeredUsersCount).toBe(1250);
    expect(resWithCount.summary.activeUsersCount).toBe(1250);
    expect(resWithCount.summary.newUsersInPeriodCount).toBe(1250);

    setupTableMocks({
      usersData: [
        { id: 'u1', phone: '5551', full_name: 'Ana', plan: 'free', role: 'user' },
        { id: 'u2', phone: '5552', full_name: 'Luis', plan: 'pro', role: 'user' },
      ],
      usersCount: null,
    });

    const resFallback = await fetchViewsAnalytics('all');
    expect(resFallback.summary.registeredUsersCount).toBe(2);
    expect(resFallback.summary.activeUsersCount).toBe(2);
    expect(resFallback.summary.newUsersInPeriodCount).toBe(2);
  });

  it('uses period-filtered user count for newUsersInPeriodCount when dateRange is 7d', async () => {
    setupTableMocks({
      usersData: [
        { id: 'u1', phone: '5551', full_name: 'Ana', plan: 'free', role: 'user' },
        { id: 'u2', phone: '5552', full_name: 'Luis', plan: 'pro', role: 'user' },
      ],
      usersCount: 420,
      newUsersCount: 18,
    });

    const res = await fetchViewsAnalytics('7d');
    expect(res.summary.registeredUsersCount).toBe(420);
    expect(res.summary.newUsersInPeriodCount).toBe(18);
  });
});
