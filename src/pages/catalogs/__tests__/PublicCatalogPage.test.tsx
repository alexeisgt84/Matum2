import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { PublicCatalogPage } from '../PublicCatalogPage';
import { supabase } from '../../../lib/supabase';
import * as offlineCache from '../../../lib/offlineCache';
import * as shareLib from '../../../lib/share';
import { clearShortLinkCache } from '../../../lib/shortLinks';
import { clearPublicStoreSessionCache } from '../../../lib/publicStoreSessionCache';
import { clearActiveAdsCache } from '../../../lib/ads';

const { mockUseAuthStore } = vi.hoisted(() => ({
  mockUseAuthStore: vi.fn(() => ({ user: null as any })),
}));

vi.mock('../../../lib/supabase', () => ({
  supabase: {
    from: vi.fn(),
  },
}));

vi.mock('../../../store/authStore', () => ({
  useAuthStore: () => mockUseAuthStore(),
}));

vi.mock('../../../hooks/useCommissions', () => ({
  useCommissions: () => ({
    registerPendingCommission: vi.fn(),
    checkAffiliateStatus: vi.fn(),
    applyForAffiliation: vi.fn(),
    myAffiliation: null,
    loading: false,
  }),
}));

vi.mock('../../../hooks/useStoreTheme', () => ({
  useStoreTheme: () => ({
    themeStyles: {},
    titleColor: undefined,
  }),
}));

vi.mock('../../../lib/analytics', () => ({
  trackCatalogEvent: vi.fn(),
  recordStoreView: vi.fn(),
}));

vi.mock('../../../lib/share', () => ({
  shareContent: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../../../lib/marketplace', () => ({
  toggleMarketplaceStock: vi.fn().mockResolvedValue(true),
}));

vi.mock('../../../lib/offlineCache', () => ({
  getCatalogFromCache: vi.fn(),
  getCatalogProductsFromCache: vi.fn(),
  getCatalogCategoriesFromCache: vi.fn(),
  saveCatalogToCache: vi.fn(),
  saveCatalogProductsToCache: vi.fn(),
  saveCatalogCategoriesToCache: vi.fn(),
  isOffline: vi.fn(),
  isNetworkError: vi.fn(),
}));

describe('PublicCatalogPage - bloqueo e inactividad', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(offlineCache.isOffline).mockReturnValue(false);
    vi.mocked(offlineCache.isNetworkError).mockReturnValue(false);
    vi.mocked(offlineCache.getCatalogProductsFromCache).mockResolvedValue([
      { id: 'p1', name: 'Producto Secreto', price: 100, is_active: true },
    ]);
    vi.mocked(offlineCache.getCatalogCategoriesFromCache).mockResolvedValue([]);
    vi.mocked(offlineCache.saveCatalogToCache).mockResolvedValue(undefined);
  });

  it('no muestra el catálogo cacheado antes de verificar y muestra el estado de suspensión si el servidor indica is_blocked', async () => {
    vi.mocked(offlineCache.getCatalogFromCache).mockResolvedValue({
      id: 'cat-1',
      slug: 'mi-tienda',
      name: 'Mi Tienda Cacheada',
      is_active: true,
      is_public: true,
      is_blocked: false,
    });

    let resolveCatalogQuery!: (value: any) => void;
    const catalogPromise = new Promise(resolve => {
      resolveCatalogQuery = resolve;
    });

    const maybeSingle = vi.fn().mockReturnValue(catalogPromise);
    const eq = vi.fn().mockReturnValue({ maybeSingle });
    const select = vi.fn().mockReturnValue({ eq });
    vi.mocked(supabase.from).mockReturnValue({ select } as any);

    render(
      <MemoryRouter initialEntries={['/mi-tienda']}>
        <Routes>
          <Route path="/:slug" element={<PublicCatalogPage />} />
        </Routes>
      </MemoryRouter>
    );

    // Mientras consulta al servidor, debe mostrar pantalla de carga y nunca el catálogo cacheado
    expect(screen.getByText(/Cargando tienda/i)).toBeInTheDocument();
    expect(screen.queryByText('Mi Tienda Cacheada')).not.toBeInTheDocument();
    expect(screen.queryByText('Producto Secreto')).not.toBeInTheDocument();

    // El servidor responde que el catálogo está bloqueado
    resolveCatalogQuery({
      data: {
        id: 'cat-1',
        slug: 'mi-tienda',
        name: 'Mi Tienda Cacheada',
        is_active: true,
        is_public: true,
        is_blocked: true,
        blocked_reason: 'Incumplimiento de normas',
      },
      error: null,
    });

    await waitFor(() => {
      expect(screen.getByText('Tienda no disponible')).toBeInTheDocument();
    });

    expect(screen.getByText(/Catálogo suspendido: Incumplimiento de normas/i)).toBeInTheDocument();
    expect(screen.queryByText('Mi Tienda Cacheada')).not.toBeInTheDocument();
    expect(screen.queryByText('Producto Secreto')).not.toBeInTheDocument();
    expect(offlineCache.saveCatalogToCache).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'cat-1', is_blocked: true })
    );
  });

  it('no muestra el catálogo en modo offline si el caché ya está marcado como bloqueado', async () => {
    vi.mocked(offlineCache.isOffline).mockReturnValue(true);
    vi.mocked(offlineCache.getCatalogFromCache).mockResolvedValue({
      id: 'cat-1',
      slug: 'mi-tienda',
      name: 'Mi Tienda Cacheada',
      is_active: true,
      is_public: true,
      is_blocked: true,
      blocked_reason: 'Suspendido por admin',
    });

    render(
      <MemoryRouter initialEntries={['/mi-tienda']}>
        <Routes>
          <Route path="/:slug" element={<PublicCatalogPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Tienda no disponible')).toBeInTheDocument();
    });

    expect(screen.getByText(/Catálogo suspendido: Suspendido por admin/i)).toBeInTheDocument();
    expect(screen.queryByText('Mi Tienda Cacheada')).not.toBeInTheDocument();
  });

  it('muestra la pantalla minimalista de inactividad con causa y cuenta regresiva cuando is_active es false y is_public es true', async () => {
    vi.mocked(offlineCache.getCatalogFromCache).mockResolvedValue(null);

    const futureDate = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000 + 3 * 60 * 60 * 1000).toISOString();
    const maybeSingle = vi.fn().mockResolvedValue({
      data: {
        id: 'cat-2',
        slug: 'tienda-pausada',
        name: 'Boutique Aurora',
        is_active: false,
        is_public: true,
        is_blocked: false,
        inactive_reason: 'Inventario general de temporada.',
        reopen_at: futureDate,
      },
      error: null,
    });
    const eq = vi.fn().mockReturnValue({ maybeSingle });
    const select = vi.fn().mockReturnValue({ eq });
    vi.mocked(supabase.from).mockReturnValue({ select } as any);

    render(
      <MemoryRouter initialEntries={['/tienda-pausada']}>
        <Routes>
          <Route path="/:slug" element={<PublicCatalogPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Volvemos pronto')).toBeInTheDocument();
    });

    expect(screen.getByText('Boutique Aurora')).toBeInTheDocument();
    expect(screen.getByText('Inventario general de temporada.')).toBeInTheDocument();
    expect(screen.getByText('Días')).toBeInTheDocument();
    expect(screen.getByText('Horas')).toBeInTheDocument();
    expect(screen.getByText('Min')).toBeInTheDocument();
    expect(screen.getByText('Seg')).toBeInTheDocument();
  });

  it('permite acceder por enlace directo si is_public es false (privado)', async () => {
    vi.mocked(offlineCache.getCatalogFromCache).mockResolvedValue(null);

    const maybeSingle = vi.fn().mockResolvedValue({
      data: {
        id: 'cat-3',
        slug: 'tienda-privada',
        name: 'Tienda Privada',
        is_active: false,
        is_public: false,
        is_blocked: false,
        inactive_reason: 'Acceso solo por enlace directo',
      },
      error: null,
    });
    const eq = vi.fn().mockReturnValue({ maybeSingle });
    const select = vi.fn().mockReturnValue({ eq });
    vi.mocked(supabase.from).mockReturnValue({ select } as any);

    render(
      <MemoryRouter initialEntries={['/tienda-privada']}>
        <Routes>
          <Route path="/:slug" element={<PublicCatalogPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Tienda Privada')).toBeInTheDocument();
    });

    expect(screen.getByText('Acceso solo por enlace directo')).toBeInTheDocument();
  });
});

describe('PublicCatalogPage - enlaces al compartir en APK nativa', () => {
  const originalLocation = window.location;

  beforeEach(() => {
    vi.clearAllMocks();
    clearShortLinkCache();
    mockUseAuthStore.mockReturnValue({ user: null });
    delete (supabase as any).rpc;
    vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
    delete (window as any).location;
    (window as any).location = {
      protocol: 'https:',
      hostname: 'localhost',
      host: 'localhost',
      origin: 'https://localhost',
      pathname: '/mi-tienda',
      search: '',
      hash: '',
      href: 'https://localhost/mi-tienda',
    };
    vi.mocked(offlineCache.isOffline).mockReturnValue(false);
    vi.mocked(offlineCache.isNetworkError).mockReturnValue(false);
    vi.mocked(offlineCache.getCatalogFromCache).mockResolvedValue(null);
    vi.mocked(offlineCache.getCatalogProductsFromCache).mockResolvedValue([]);
    vi.mocked(offlineCache.getCatalogCategoriesFromCache).mockResolvedValue([]);
    vi.mocked(offlineCache.saveCatalogToCache).mockResolvedValue(undefined);
    vi.mocked(offlineCache.saveCatalogProductsToCache).mockResolvedValue(undefined);
    vi.mocked(offlineCache.saveCatalogCategoriesToCache).mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.mocked(Capacitor.isNativePlatform).mockReturnValue(false);
    Object.defineProperty(window, 'location', {
      configurable: true,
      writable: true,
      value: originalLocation,
    });
  });

  it('respeta la plantilla al compartir producto en APK (solo incluye enlace con etiqueta) y comparte tienda con https://nazaar.shop', async () => {
    let shareTemplateValue: string | null = '*{product_name}*\n{product_price}\nVer: {product_url}';

    const setupSupabaseMock = (template: string | null) => {
      shareTemplateValue = template;
      vi.mocked(supabase.from).mockImplementation((table: string) => {
        if (table === 'system_settings') {
          return {
            select: vi.fn().mockResolvedValue({
              data: [{ key: 'app_url', value: 'nazaar.shop' }],
              error: null,
            }),
          } as any;
        }
        if (table === 'catalogs') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: {
                    id: 'cat-1',
                    slug: 'mi-tienda',
                    name: 'Mi Tienda',
                    slogan: 'Lo mejor',
                    user_id: 'owner-1',
                    is_active: true,
                    is_public: true,
                    is_blocked: false,
                    share_template: shareTemplateValue,
                  },
                  error: null,
                }),
              }),
            }),
          } as any;
        }
        if (table === 'products') {
          const order2 = vi.fn().mockResolvedValue({
            data: [
              {
                id: 'p1',
                name: 'Zapatilla Pro',
                description: 'Cómoda',
                price: 2500,
                currency: 'CUP',
                is_active: true,
                is_out_of_stock: false,
                stock_status: 'available',
              },
            ],
            error: null,
          });
          const order1 = vi.fn().mockReturnValue({ order: order2 });
          const eqActive = vi.fn().mockReturnValue({ order: order1 });
          const eqCatalog = vi.fn().mockReturnValue({ eq: eqActive });
          return {
            select: vi.fn().mockReturnValue({ eq: eqCatalog }),
          } as any;
        }
        if (table === 'categories') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  order: vi.fn().mockResolvedValue({ data: [], error: null }),
                }),
              }),
            }),
          } as any;
        }
        if (table === 'users') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: { phone: '5355555555', full_name: 'Vendedor', plan: 'free' },
                  error: null,
                }),
              }),
            }),
          } as any;
        }
        return {} as any;
      });
    };

    setupSupabaseMock('*{product_name}*\n{product_price}\nVer: {product_url}');

    const { unmount } = render(
      <MemoryRouter initialEntries={['/mi-tienda']}>
        <Routes>
          <Route path="/:slug" element={<PublicCatalogPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Zapatilla Pro')).toBeInTheDocument();
    });

    // Compartir tienda (sí pasa url pública)
    fireEvent.click(screen.getByRole('button', { name: /Compartir$/i }));
    await waitFor(() => {
      expect(shareLib.shareContent).toHaveBeenCalledWith(
        expect.objectContaining({
          url: 'https://nazaar.shop/mi-tienda',
        })
      );
    });
    expect(vi.mocked(shareLib.shareContent).mock.calls[0][0].text).not.toContain('localhost');

    // Compartir producto con etiqueta {product_url}: incluye URL en text pero no pasa url separada
    fireEvent.click(screen.getByRole('button', { name: 'Compartir Zapatilla Pro' }));
    await waitFor(() => {
      expect(shareLib.shareContent).toHaveBeenCalledTimes(2);
    });
    const prodPayloadWithTag = vi.mocked(shareLib.shareContent).mock.calls[1][0];
    expect(prodPayloadWithTag.url).toBeUndefined();
    expect(prodPayloadWithTag.text).toContain('https://nazaar.shop/mi-tienda/p/p1');
    expect(prodPayloadWithTag.text).not.toContain('localhost');

    unmount();
    vi.clearAllMocks();

    // Segundo render: plantilla SIN etiquetas de enlace
    setupSupabaseMock('*{product_name}* · {product_price}');
    render(
      <MemoryRouter initialEntries={['/mi-tienda']}>
        <Routes>
          <Route path="/:slug" element={<PublicCatalogPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Zapatilla Pro')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Compartir Zapatilla Pro' }));
    await waitFor(() => {
      expect(shareLib.shareContent).toHaveBeenCalledTimes(1);
    });
    const prodPayloadWithoutTag = vi.mocked(shareLib.shareContent).mock.calls[0][0];
    expect(prodPayloadWithoutTag.url).toBeUndefined();
    expect(prodPayloadWithoutTag.text).toMatch(/^\*Zapatilla Pro\* · 2[.,]?500 CUP$/);
    expect(prodPayloadWithoutTag.text).not.toContain('nazaar.shop');
    expect(prodPayloadWithoutTag.text).not.toContain('localhost');
  });

  it('usa enlace corto /s/<code> con referido oculto cuando supabase.rpc responde y no invoca RPC si la plantilla no usa {product_url}', async () => {
    const mockRpc = vi.fn().mockResolvedValue({ data: 'k7X9m2', error: null });
    (supabase as any).rpc = mockRpc;
    mockUseAuthStore.mockReturnValue({
      user: { id: 'aff-1', referral_code: 'ref_abc123' },
    });

    const setupMock = (shareTemplate: string) => {
      vi.mocked(supabase.from).mockImplementation((table: string) => {
        if (table === 'system_settings') {
          return {
            select: vi.fn().mockResolvedValue({
              data: [{ key: 'app_url', value: 'nazaar.shop' }],
              error: null,
            }),
          } as any;
        }
        if (table === 'catalogs') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: {
                    id: 'cat-1',
                    slug: 'mi-tienda',
                    name: 'Mi Tienda',
                    user_id: 'owner-1',
                    is_active: true,
                    is_public: true,
                    is_blocked: false,
                    share_template: shareTemplate,
                  },
                  error: null,
                }),
              }),
            }),
          } as any;
        }
        if (table === 'products') {
          const order2 = vi.fn().mockResolvedValue({
            data: [
              {
                id: 'p1',
                name: 'Zapatilla Pro',
                description: 'Cómoda',
                price: 2500,
                currency: 'CUP',
                is_active: true,
                is_out_of_stock: false,
                stock_status: 'available',
              },
            ],
            error: null,
          });
          const order1 = vi.fn().mockReturnValue({ order: order2 });
          const eqActive = vi.fn().mockReturnValue({ order: order1 });
          const eqCatalog = vi.fn().mockReturnValue({ eq: eqActive });
          return {
            select: vi.fn().mockReturnValue({ eq: eqCatalog }),
          } as any;
        }
        if (table === 'categories') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  order: vi.fn().mockResolvedValue({ data: [], error: null }),
                }),
              }),
            }),
          } as any;
        }
        if (table === 'users') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: { phone: '5355555555', full_name: 'Vendedor', plan: 'free' },
                  error: null,
                }),
              }),
            }),
          } as any;
        }
        return {} as any;
      });
    };

    setupMock('*{product_name}*\n{product_price}\nVer: {product_url}');

    const { unmount } = render(
      <MemoryRouter initialEntries={['/mi-tienda']}>
        <Routes>
          <Route path="/:slug" element={<PublicCatalogPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Zapatilla Pro')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Compartir Zapatilla Pro' }));
    await waitFor(() => {
      expect(shareLib.shareContent).toHaveBeenCalledTimes(1);
    });

    expect(mockRpc).toHaveBeenCalledWith('get_or_create_short_link', {
      p_catalog_id: 'cat-1',
      p_product_id: 'p1',
      p_referral_code: 'ref_abc123',
    });
    const sharedText = vi.mocked(shareLib.shareContent).mock.calls[0][0].text;
    expect(sharedText).toContain('https://nazaar.shop/s/k7X9m2');
    expect(sharedText).not.toContain('?ref=');

    unmount();
    vi.clearAllMocks();
    clearShortLinkCache();
    setupMock('*{product_name}* · {product_price}');

    render(
      <MemoryRouter initialEntries={['/mi-tienda']}>
        <Routes>
          <Route path="/:slug" element={<PublicCatalogPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Zapatilla Pro')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Compartir Zapatilla Pro' }));
    await waitFor(() => {
      expect(shareLib.shareContent).toHaveBeenCalledTimes(1);
    });
    expect(mockRpc).not.toHaveBeenCalled();
  });
});

describe('PublicCatalogPage - categorías de productos disponibles', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    clearPublicStoreSessionCache();
    mockUseAuthStore.mockReturnValue({ user: null });
    delete (supabase as any).rpc;
    vi.mocked(offlineCache.isOffline).mockReturnValue(false);
    vi.mocked(offlineCache.isNetworkError).mockReturnValue(false);
    vi.mocked(offlineCache.getCatalogFromCache).mockResolvedValue(null);
    vi.mocked(offlineCache.getCatalogProductsFromCache).mockResolvedValue([]);
    vi.mocked(offlineCache.getCatalogCategoriesFromCache).mockResolvedValue([]);
    vi.mocked(offlineCache.saveCatalogToCache).mockResolvedValue(undefined);
    vi.mocked(offlineCache.saveCatalogProductsToCache).mockResolvedValue(undefined);
    vi.mocked(offlineCache.saveCatalogCategoriesToCache).mockResolvedValue(undefined);
  });

  const mockStoreQueries = ({
    catalogType = 'store',
    products,
    categories,
    footerPhone = null,
    ownerPhone = '5355555555',
    isActive = true,
    ads = [],
  }: {
    catalogType?: 'store' | 'marketplace';
    products: any[];
    categories: any[];
    footerPhone?: string | null;
    ownerPhone?: string | null;
    isActive?: boolean;
    ads?: any[];
  }) => {
    vi.mocked(supabase.from).mockImplementation((table: string) => {
      if (table === 'ads') {
        const order2 = vi.fn().mockResolvedValue({ data: ads, error: null });
        const order1 = vi.fn().mockReturnValue({ order: order2 });
        const eqActive = vi.fn().mockReturnValue({ order: order1 });
        return { select: vi.fn().mockReturnValue({ eq: eqActive }) } as any;
      }
      if (table === 'system_settings') {
        return {
          select: vi.fn().mockResolvedValue({
            data: [{ key: 'app_url', value: 'nazaar.shop' }],
            error: null,
          }),
        } as any;
      }
      if (table === 'catalogs') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({
                data: {
                  id: 'cat-1',
                  slug: 'mi-tienda',
                  name: 'Mi Tienda',
                  user_id: 'owner-1',
                  is_active: isActive,
                  is_public: true,
                  is_blocked: false,
                  catalog_type: catalogType,
                  footer_phone: footerPhone,
                },
                error: null,
              }),
            }),
          }),
        } as any;
      }
      if (table === 'products') {
        const order2 = vi.fn().mockResolvedValue({ data: products, error: null });
        const order1 = vi.fn().mockReturnValue({ order: order2 });
        const eqActive = vi.fn().mockReturnValue({ order: order1 });
        const eqCatalog = vi.fn().mockReturnValue({ eq: eqActive });
        return { select: vi.fn().mockReturnValue({ eq: eqCatalog }) } as any;
      }
      if (table === 'categories') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({ data: categories, error: null }),
              }),
            }),
          }),
        } as any;
      }
      if (table === 'users') {
        const userPayload = { data: { phone: ownerPhone, full_name: 'Vendedor', plan: 'free' }, error: null };
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue(userPayload),
              maybeSingle: vi.fn().mockResolvedValue(userPayload),
            }),
          }),
        } as any;
      }
      return {} as any;
    });
  };

  it('muestra en CategoryRail solo las categorías que tienen al menos un producto disponible', async () => {
    mockStoreQueries({
      categories: [
        { id: 1, name: 'Calzado', icon: 'footprints', display_order: 0, is_active: true },
        { id: 2, name: 'Agotados', icon: 'ban', display_order: 1, is_active: true },
        { id: 3, name: 'Vacía', icon: 'folder', display_order: 2, is_active: true },
        { id: 4, name: 'Ropa', icon: 'shirt', display_order: 3, is_active: true },
      ],
      products: [
        {
          id: 'p1',
          name: 'Tenis Blancos',
          price: 1500,
          currency: 'CUP',
          category_id: 1,
          is_active: true,
          is_out_of_stock: false,
          stock_status: 'available',
        },
        {
          id: 'p2',
          name: 'Producto Sin Stock Flag',
          price: 1000,
          currency: 'CUP',
          category_id: 2,
          is_active: true,
          is_out_of_stock: true,
          stock_status: 'available',
        },
        {
          id: 'p3',
          name: 'Producto Sin Stock Status',
          price: 1000,
          currency: 'CUP',
          category_id: 2,
          is_active: true,
          is_out_of_stock: false,
          stock_status: 'out_of_stock',
        },
        {
          id: 'p4',
          name: 'Camisa Azul',
          price: 800,
          currency: 'CUP',
          category_id: 4,
          is_active: true,
          is_out_of_stock: false,
          stock_status: 'available',
        },
      ],
    });

    render(
      <MemoryRouter initialEntries={['/mi-tienda']}>
        <Routes>
          <Route path="/:slug" element={<PublicCatalogPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Tenis Blancos')).toBeInTheDocument();
    });

    expect(screen.getByRole('button', { name: 'Calzado' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ropa' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Agotados' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Vacía' })).not.toBeInTheDocument();
  });

  it('oculta CategoryRail y el botón de agrupar cuando ninguna categoría tiene productos disponibles', async () => {
    mockStoreQueries({
      categories: [
        { id: 1, name: 'Calzado', icon: 'footprints', display_order: 0, is_active: true },
        { id: 2, name: 'Accesorios', icon: 'watch', display_order: 1, is_active: true },
      ],
      products: [
        {
          id: 'p1',
          name: 'Producto Agotado',
          price: 1500,
          currency: 'CUP',
          category_id: 1,
          is_active: true,
          is_out_of_stock: true,
          stock_status: 'out_of_stock',
        },
        {
          id: 'p2',
          name: 'Producto Sin Categoría',
          price: 500,
          currency: 'CUP',
          category_id: null,
          is_active: true,
          is_out_of_stock: false,
          stock_status: 'available',
        },
      ],
    });

    render(
      <MemoryRouter initialEntries={['/mi-tienda']}>
        <Routes>
          <Route path="/:slug" element={<PublicCatalogPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Producto Sin Categoría')).toBeInTheDocument();
    });

    expect(screen.queryByRole('navigation', { name: 'Categorías' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /agrupación por categoría|Agrupar productos por categoría/i })
    ).not.toBeInTheDocument();
  });

  it('en modo offline desde caché muestra solo categorías con productos disponibles', async () => {
    vi.mocked(offlineCache.isOffline).mockReturnValue(true);
    vi.mocked(offlineCache.getCatalogFromCache).mockResolvedValue({
      id: 'cat-1',
      slug: 'mi-tienda',
      name: 'Mi Tienda Offline',
      user_id: 'owner-1',
      is_active: true,
      is_public: true,
      is_blocked: false,
    });
    vi.mocked(offlineCache.getCatalogCategoriesFromCache).mockResolvedValue([
      { id: 10, name: 'Bebidas', icon: 'cup-soda', display_order: 0, is_active: true },
      { id: 20, name: 'Postres', icon: 'cake', display_order: 1, is_active: true },
    ]);
    vi.mocked(offlineCache.getCatalogProductsFromCache).mockResolvedValue([
      {
        id: 'p1',
        name: 'Jugo Natural',
        price: 300,
        currency: 'CUP',
        category_id: 10,
        is_active: true,
        is_out_of_stock: false,
        stock_status: 'available',
      },
      {
        id: 'p2',
        name: 'Flan Agotado',
        price: 400,
        currency: 'CUP',
        category_id: 20,
        is_active: true,
        is_out_of_stock: true,
        stock_status: 'out_of_stock',
      },
    ]);

    render(
      <MemoryRouter initialEntries={['/mi-tienda']}>
        <Routes>
          <Route path="/:slug" element={<PublicCatalogPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Jugo Natural')).toBeInTheDocument();
    });

    expect(screen.getByRole('button', { name: 'Bebidas' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Postres' })).not.toBeInTheDocument();
  });

  it('en marketplace oculta la categoría y restablece el filtro a Todo cuando se agota su último producto disponible', async () => {
    mockUseAuthStore.mockReturnValue({
      user: { id: 'seller-1', phone: '5355551111' },
    });

    mockStoreQueries({
      catalogType: 'marketplace',
      categories: [
        { id: 1, name: 'Electrónica', icon: 'cpu', display_order: 0, is_active: true },
        { id: 2, name: 'Hogar', icon: 'home', display_order: 1, is_active: true },
      ],
      products: [
        {
          id: 'p1',
          name: 'Audífonos BT',
          price: 3500,
          currency: 'CUP',
          category_id: 1,
          contact_phone: '5355551111',
          is_active: true,
          is_out_of_stock: false,
          stock_status: 'available',
        },
        {
          id: 'p2',
          name: 'Lámpara LED',
          price: 1200,
          currency: 'CUP',
          category_id: 2,
          contact_phone: '5355999999',
          is_active: true,
          is_out_of_stock: false,
          stock_status: 'available',
        },
      ],
    });

    render(
      <MemoryRouter initialEntries={['/mi-tienda']}>
        <Routes>
          <Route path="/:slug" element={<PublicCatalogPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Audífonos BT')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Electrónica' }));
    expect(screen.queryByText('Lámpara LED')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Marcar agotado' }));

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Electrónica' })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Todo' })).toHaveAttribute('aria-pressed', 'true');
    });

    expect(screen.getByRole('button', { name: 'Hogar' })).toBeInTheDocument();
    expect(screen.getByText('Lámpara LED')).toBeInTheDocument();
  });

  it('oculta los controles de selección para anuncios cuando el usuario no es admin', async () => {
    mockUseAuthStore.mockReturnValue({
      user: { id: 'buyer-1', phone: '5355551111', role: 'user' },
    });

    mockStoreQueries({
      categories: [{ id: 1, name: 'General', icon: 'tag', display_order: 0, is_active: true }],
      products: [
        {
          id: 'p1',
          name: 'Café Molido',
          price: 500,
          currency: 'CUP',
          category_id: 1,
          is_active: true,
          is_out_of_stock: false,
          stock_status: 'available',
        },
      ],
    });

    render(
      <MemoryRouter initialEntries={['/mi-tienda']}>
        <Routes>
          <Route path="/:slug" element={<PublicCatalogPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Café Molido')).toBeInTheDocument();
    });

    expect(
      screen.queryByRole('button', { name: /Seleccionar productos para anuncios/i })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Agregar Café Molido a anuncios/i })
    ).not.toBeInTheDocument();
  });

  it('permite al admin general seleccionar múltiples productos en otra tienda y abrir el modal de anuncios', async () => {
    mockUseAuthStore.mockReturnValue({
      user: { id: 'admin-99', phone: '5350000000', role: 'admin' },
    });

    mockStoreQueries({
      categories: [{ id: 1, name: 'General', icon: 'tag', display_order: 0, is_active: true }],
      products: [
        {
          id: 'p1',
          name: 'Café Molido',
          price: 500,
          currency: 'CUP',
          category_id: 1,
          is_active: true,
          is_out_of_stock: false,
          stock_status: 'available',
        },
        {
          id: 'p2',
          name: 'Té Verde',
          price: 350,
          currency: 'CUP',
          category_id: 1,
          is_active: true,
          is_out_of_stock: false,
          stock_status: 'available',
        },
      ],
    });

    render(
      <MemoryRouter initialEntries={['/mi-tienda']}>
        <Routes>
          <Route path="/:slug" element={<PublicCatalogPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Café Molido')).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'Seleccionar productos para anuncios' })
    );

    expect(screen.getByText(/Selección para anuncios \(0\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Seleccionar Café Molido para anuncios' }));
    fireEvent.click(screen.getByRole('button', { name: 'Seleccionar Té Verde para anuncios' }));

    const promoteBtn = screen.getByRole('button', { name: /Agregar a anuncios \(2\)/i });
    fireEvent.click(promoteBtn);

    expect(await screen.findByText('Agregar 2 productos a anuncios')).toBeInTheDocument();
    expect(screen.getByText('Productos seleccionados (2)')).toBeInTheDocument();
  });

  it('permite al admin general agregar un producto de su propia tienda desde el botón rápido', async () => {
    // owner-1 es el dueño en mockStoreQueries
    mockUseAuthStore.mockReturnValue({
      user: { id: 'owner-1', phone: '5350000000', role: 'admin' },
    });

    mockStoreQueries({
      categories: [{ id: 1, name: 'General', icon: 'tag', display_order: 0, is_active: true }],
      products: [
        {
          id: 'p1',
          name: 'Miel Orgánica',
          price: 800,
          currency: 'CUP',
          category_id: 1,
          is_active: true,
          is_out_of_stock: false,
          stock_status: 'available',
        },
      ],
    });

    render(
      <MemoryRouter initialEntries={['/mi-tienda']}>
        <Routes>
          <Route path="/:slug" element={<PublicCatalogPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Miel Orgánica')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Agregar Miel Orgánica a anuncios' }));

    expect(await screen.findByText('Agregar producto a anuncios')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Miel Orgánica')).toBeInTheDocument();
  });

  it('muestra la sección de anuncios verticales debajo de la barra de categorías a visitantes y la oculta al dueño', async () => {
    clearActiveAdsCache();
    mockUseAuthStore.mockReturnValue({
      user: { id: 'visitor-1', phone: '5355559999', role: 'user' },
    });

    const verticalAds = [
      {
        id: 'ad-v-1',
        title: 'Promo Vertical Café',
        subtitle: '500 CUP · Otra Tienda',
        image_url: null,
        cta_label: 'Ver producto',
        badge_text: 'Patrocinado',
        format: 'vertical',
        destination_type: 'product',
        whatsapp_phone: null,
        whatsapp_message: null,
        product_url: '/otra-tienda/p/prod-9',
        target_catalog_id: 'cat-2',
        target_product_id: 'prod-9',
        show_in_store: true,
        show_in_product: true,
        show_in_directory: false,
        priority: 10,
        is_active: true,
        starts_at: null,
        ends_at: null,
        impressions_count: 0,
        clicks_count: 0,
        created_by: 'admin-1',
        created_at: '2026-12-03T10:00:00Z',
        updated_at: '2026-12-03T10:00:00Z',
      },
    ];

    mockStoreQueries({
      categories: [{ id: 1, name: 'Bebidas', icon: 'coffee', display_order: 0, is_active: true }],
      products: [
        {
          id: 'p1',
          name: 'Té Helado',
          price: 200,
          currency: 'CUP',
          category_id: 1,
          is_active: true,
          is_out_of_stock: false,
          stock_status: 'available',
        },
      ],
      ads: verticalAds,
    });

    const { unmount } = render(
      <MemoryRouter initialEntries={['/mi-tienda']}>
        <Routes>
          <Route path="/:slug" element={<PublicCatalogPage />} />
        </Routes>
      </MemoryRouter>
    );

    const verticalSection = await screen.findByRole('region', { name: 'Anuncios verticales' });
    expect(verticalSection).toBeInTheDocument();
    expect(screen.getByText('Promo Vertical Café')).toBeInTheDocument();

    const categoryNav = screen.getByRole('navigation', { name: 'Categorías' });
    expect(
      categoryNav.compareDocumentPosition(verticalSection) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();

    unmount();

    // Para el dueño de la tienda no debe mostrarse la sección de anuncios
    clearActiveAdsCache();
    clearPublicStoreSessionCache();
    mockUseAuthStore.mockReturnValue({
      user: { id: 'owner-1', phone: '5350000000', role: 'user' },
    });

    render(
      <MemoryRouter initialEntries={['/mi-tienda']}>
        <Routes>
          <Route path="/:slug" element={<PublicCatalogPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Té Helado')).toBeInTheDocument();
    });

    expect(
      screen.queryByRole('region', { name: 'Anuncios verticales' })
    ).not.toBeInTheDocument();
  });

  it('ordena siempre primero los destacados y luego por display_order de categoría en vista plana y agrupada', async () => {
    clearActiveAdsCache();
    clearPublicStoreSessionCache();
    localStorage.clear();

    mockStoreQueries({
      categories: [
        { id: 2, name: 'Bebidas', icon: 'coffee', display_order: 1, is_active: true },
        { id: 1, name: 'Comida', icon: 'utensils', display_order: 0, is_active: true },
      ],
      products: [
        {
          id: 'p-none',
          name: 'Bolsa Genérica',
          price: 100,
          currency: 'CUP',
          category_id: null,
          position: 0,
          is_featured: false,
          is_active: true,
          is_out_of_stock: false,
          stock_status: 'available',
        },
        {
          id: 'p-bebida',
          name: 'Refresco Frío',
          price: 200,
          currency: 'CUP',
          category_id: 2,
          position: 0,
          is_featured: false,
          is_active: true,
          is_out_of_stock: false,
          stock_status: 'available',
        },
        {
          id: 'p-comida',
          name: 'Sándwich Clásico',
          price: 300,
          currency: 'CUP',
          category_id: 1,
          position: 0,
          is_featured: false,
          is_active: true,
          is_out_of_stock: false,
          stock_status: 'available',
        },
        {
          id: 'p-destacado',
          name: 'Combo Especial',
          price: 900,
          currency: 'CUP',
          category_id: null,
          position: 5,
          is_featured: true,
          is_active: true,
          is_out_of_stock: false,
          stock_status: 'available',
        },
      ],
    });

    render(
      <MemoryRouter initialEntries={['/mi-tienda']}>
        <Routes>
          <Route path="/:slug" element={<PublicCatalogPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Combo Especial')).toBeInTheDocument();
    });

    // En vista plana por defecto: Destacado -> Comida (order 0) -> Bebidas (order 1) -> Sin categoría
    const flatHeadings = screen
      .getAllByRole('heading', { level: 3 })
      .map(h => h.textContent);
    expect(flatHeadings).toEqual([
      'Combo Especial',
      'Sándwich Clásico',
      'Refresco Frío',
      'Bolsa Genérica',
    ]);

    // Al activar agrupación por categoría: sección Destacados primero, luego Comida, Bebidas y Otros productos
    fireEvent.click(
      screen.getByRole('button', { name: /Agrupar productos por categoría/i })
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 2, name: 'Destacados' })).toBeInTheDocument();
    });

    const sectionTitles = screen
      .getAllByRole('heading', { level: 2 })
      .map(h => h.textContent);
    expect(sectionTitles).toEqual(['Destacados', 'Comida', 'Bebidas', 'Otros productos']);
  });

  it('en tienda que no es tipo Nazaar dirige todos los vínculos de WhatsApp al teléfono de contacto de la tienda (footer_phone)', async () => {
    mockStoreQueries({
      catalogType: 'store',
      footerPhone: '+53 52223333',
      ownerPhone: '5359998888',
      categories: [{ id: 1, name: 'General', icon: 'tag', display_order: 0, is_active: true }],
      products: [
        {
          id: 'p1',
          name: 'Café Molido',
          price: 500,
          currency: 'CUP',
          category_id: 1,
          contact_phone: '5351110000',
          is_active: true,
          is_out_of_stock: false,
          stock_status: 'available',
        },
      ],
    });

    render(
      <MemoryRouter initialEntries={['/mi-tienda']}>
        <Routes>
          <Route path="/:slug" element={<PublicCatalogPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Café Molido')).toBeInTheDocument();
    });

    const heroLink = screen.getByRole('link', { name: /Escríbenos/i });
    expect(heroLink).toHaveAttribute('href', 'https://wa.me/5352223333');

    const footerPhoneLink = screen.getByRole('link', { name: '+53 52223333' });
    expect(footerPhoneLink).toHaveAttribute('href', 'https://wa.me/5352223333');
  });

  it('en tienda que no es tipo Nazaar usa el teléfono del dueño si no hay teléfono de contacto configurado', async () => {
    mockStoreQueries({
      catalogType: 'store',
      footerPhone: '',
      ownerPhone: '5359998888',
      categories: [{ id: 1, name: 'General', icon: 'tag', display_order: 0, is_active: true }],
      products: [
        {
          id: 'p1',
          name: 'Café Molido',
          price: 500,
          currency: 'CUP',
          category_id: 1,
          is_active: true,
          is_out_of_stock: false,
          stock_status: 'available',
        },
      ],
    });

    render(
      <MemoryRouter initialEntries={['/mi-tienda']}>
        <Routes>
          <Route path="/:slug" element={<PublicCatalogPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Café Molido')).toBeInTheDocument();
    });

    const heroLink = screen.getByRole('link', { name: /Escríbenos/i });
    expect(heroLink).toHaveAttribute('href', 'https://wa.me/5359998888');

    const footerPhoneLink = screen.getByRole('link', { name: '5359998888' });
    expect(footerPhoneLink).toHaveAttribute('href', 'https://wa.me/5359998888');
  });

  it('en tienda inactiva que no es tipo Nazaar usa el teléfono del dueño si footer_phone está vacío', async () => {
    mockStoreQueries({
      catalogType: 'store',
      isActive: false,
      footerPhone: null,
      ownerPhone: '5359998888',
      categories: [],
      products: [],
    });

    render(
      <MemoryRouter initialEntries={['/mi-tienda']}>
        <Routes>
          <Route path="/:slug" element={<PublicCatalogPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('link', { name: /Contactar por WhatsApp/i })).toBeInTheDocument();
    });

    expect(screen.getByRole('link', { name: /Contactar por WhatsApp/i })).toHaveAttribute(
      'href',
      'https://wa.me/5359998888'
    );
  });

  it('no muestra comisión en tarjeta ni en vista rápida cuando enable_affiliates está desactivado, incluso para el dueño', async () => {
    clearPublicStoreSessionCache();
    mockUseAuthStore.mockReturnValue({
      user: { id: 'owner-1', phone: '5355555555' },
    });
    vi.mocked(supabase.from).mockImplementation((table: string) => {
      if (table === 'ads') {
        const order2 = vi.fn().mockResolvedValue({ data: [], error: null });
        const order1 = vi.fn().mockReturnValue({ order: order2 });
        const eqActive = vi.fn().mockReturnValue({ order: order1 });
        return { select: vi.fn().mockReturnValue({ eq: eqActive }) } as any;
      }
      if (table === 'system_settings') {
        return {
          select: vi.fn().mockResolvedValue({
            data: [{ key: 'app_url', value: 'nazaar.shop' }],
            error: null,
          }),
        } as any;
      }
      if (table === 'catalogs') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({
                data: {
                  id: 'cat-aff-off',
                  slug: 'tienda-sin-afiliados',
                  name: 'Tienda Sin Afiliados',
                  user_id: 'owner-1',
                  is_active: true,
                  is_public: true,
                  is_blocked: false,
                  catalog_type: 'store',
                  enable_affiliates: false,
                },
                error: null,
              }),
            }),
          }),
        } as any;
      }
      if (table === 'categories') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({ data: [], error: null }),
              }),
            }),
          }),
        } as any;
      }
      if (table === 'products') {
        const order2 = vi.fn().mockResolvedValue({
          data: [
            {
              id: 'p-comm-1',
              catalog_id: 'cat-aff-off',
              name: 'Cafetera Espresso',
              description: 'Acero inoxidable',
              price: 5000,
              currency: 'CUP',
              commission_amount: 200,
              commission_currency: 'CUP',
              is_active: true,
              is_out_of_stock: false,
              stock_status: 'available',
            },
          ],
          error: null,
        });
        const order1 = vi.fn().mockReturnValue({ order: order2 });
        const eqActive = vi.fn().mockReturnValue({ order: order1 });
        const eqCatalog = vi.fn().mockReturnValue({ eq: eqActive });
        return { select: vi.fn().mockReturnValue({ eq: eqCatalog }) } as any;
      }
      if (table === 'users') {
        const userPayload = { data: { phone: '5355555555', full_name: 'Vendedor', plan: 'free' }, error: null };
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue(userPayload),
              maybeSingle: vi.fn().mockResolvedValue(userPayload),
            }),
          }),
        } as any;
      }
      return {} as any;
    });

    render(
      <MemoryRouter initialEntries={['/tienda-sin-afiliados']}>
        <Routes>
          <Route path="/:slug" element={<PublicCatalogPage embedded />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Cafetera Espresso')).toBeInTheDocument();
    });

    expect(screen.queryByText(/Comisión:/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/\+200 CUP/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('Cafetera Espresso'));
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 2, name: 'Cafetera Espresso' })).toBeInTheDocument();
    });
    expect(screen.queryByText(/Tu ganancia de promotor/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/\+200 CUP/i)).not.toBeInTheDocument();
  });

  it('muestra comisión cuando enable_affiliates está activado para el dueño', async () => {
    clearPublicStoreSessionCache();
    mockUseAuthStore.mockReturnValue({
      user: { id: 'owner-1', phone: '5355555555' },
    });
    vi.mocked(supabase.from).mockImplementation((table: string) => {
      if (table === 'ads') {
        const order2 = vi.fn().mockResolvedValue({ data: [], error: null });
        const order1 = vi.fn().mockReturnValue({ order: order2 });
        const eqActive = vi.fn().mockReturnValue({ order: order1 });
        return { select: vi.fn().mockReturnValue({ eq: eqActive }) } as any;
      }
      if (table === 'system_settings') {
        return {
          select: vi.fn().mockResolvedValue({
            data: [{ key: 'app_url', value: 'nazaar.shop' }],
            error: null,
          }),
        } as any;
      }
      if (table === 'catalogs') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({
                data: {
                  id: 'cat-aff-on',
                  slug: 'tienda-con-afiliados',
                  name: 'Tienda Con Afiliados',
                  user_id: 'owner-1',
                  is_active: true,
                  is_public: true,
                  is_blocked: false,
                  catalog_type: 'store',
                  enable_affiliates: true,
                },
                error: null,
              }),
            }),
          }),
        } as any;
      }
      if (table === 'categories') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({ data: [], error: null }),
              }),
            }),
          }),
        } as any;
      }
      if (table === 'products') {
        const order2 = vi.fn().mockResolvedValue({
          data: [
            {
              id: 'p-comm-2',
              catalog_id: 'cat-aff-on',
              name: 'Cafetera Deluxe',
              description: 'Doble filtro',
              price: 5500,
              currency: 'CUP',
              commission_amount: 250,
              commission_currency: 'CUP',
              is_active: true,
              is_out_of_stock: false,
              stock_status: 'available',
            },
          ],
          error: null,
        });
        const order1 = vi.fn().mockReturnValue({ order: order2 });
        const eqActive = vi.fn().mockReturnValue({ order: order1 });
        const eqCatalog = vi.fn().mockReturnValue({ eq: eqActive });
        return { select: vi.fn().mockReturnValue({ eq: eqCatalog }) } as any;
      }
      if (table === 'users') {
        const userPayload = { data: { phone: '5355555555', full_name: 'Vendedor', plan: 'free' }, error: null };
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue(userPayload),
              maybeSingle: vi.fn().mockResolvedValue(userPayload),
            }),
          }),
        } as any;
      }
      return {} as any;
    });

    render(
      <MemoryRouter initialEntries={['/tienda-con-afiliados']}>
        <Routes>
          <Route path="/:slug" element={<PublicCatalogPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Cafetera Deluxe')).toBeInTheDocument();
    });

    expect(screen.getByText(/Comisión:\s*\+250 CUP/i)).toBeInTheDocument();
  });
});
