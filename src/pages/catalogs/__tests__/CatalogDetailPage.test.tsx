import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { HeaderProvider } from '../../../lib/HeaderContext';
import { CatalogDetailPage } from '../CatalogDetailPage';

const {
  mockUpdateCategoriesOrder,
  mockUpdateProductsOrder,
  mockGetProducts,
  mockGetCategories,
  mockGetMessages,
  mockGetLinkedGroups,
  mockGetAppUrl,
  mockShareContent,
  mockGetOrCreateShortLink,
  mockNoop,
  mockSendingIds,
  mockUser,
  mockSharedContentList,
  sampleCategories,
  sampleProducts,
  sampleMessages,
  sampleLinkedGroups,
  sampleAvailableGroups,
} = vi.hoisted(() => ({
  mockUpdateCategoriesOrder: vi.fn().mockResolvedValue(undefined),
  mockUpdateProductsOrder: vi.fn().mockResolvedValue(undefined),
  mockGetProducts: vi.fn().mockResolvedValue(undefined),
  mockGetCategories: vi.fn().mockResolvedValue(undefined),
  mockGetMessages: vi.fn().mockResolvedValue(undefined),
  mockGetLinkedGroups: vi.fn().mockResolvedValue(undefined),
  mockGetAppUrl: () => 'https://nazaar.shop',
  mockShareContent: vi.fn().mockResolvedValue(undefined),
  mockGetOrCreateShortLink: vi.fn().mockResolvedValue('https://nazaar.shop/s/SHORT1'),
  mockNoop: vi.fn(),
  mockSendingIds: new Set<string>(),
  mockUser: { id: 'user-1', phone: '5350000000', plan: 'pro', referral_code: 'REF1' },
  mockSharedContentList: [] as any[],
  sampleCategories: [
    { id: 2, catalog_id: 'cat-1', name: 'Bebidas', icon: 'Coffee', display_order: 1, is_active: true },
    { id: 1, catalog_id: 'cat-1', name: 'Comida', icon: 'Utensils', display_order: 0, is_active: true },
  ],
  sampleProducts: [
    {
      id: 'p1',
      catalog_id: 'cat-1',
      name: 'Café Espresso',
      description: 'Fuerte',
      price: 150,
      currency: 'CUP',
      imagen_url: 'https://cdn.test/p1.jpg',
      position: 0,
      is_active: true,
      is_featured: false,
      badges: [],
      is_out_of_stock: false,
      stock_status: 'available',
      created_at: '2026-11-20T10:00:00Z',
      nemu_product_id: null,
      category_id: 2,
    },
    {
      id: 'p2',
      catalog_id: 'cat-1',
      name: 'Empanada',
      description: 'Casera',
      price: 100,
      currency: 'CUP',
      imagen_url: 'https://cdn.test/p2.jpg',
      position: 1,
      is_active: true,
      is_featured: false,
      badges: [],
      is_out_of_stock: false,
      stock_status: 'available',
      created_at: '2026-11-20T10:00:00Z',
      nemu_product_id: null,
      category_id: 1,
    },
    {
      id: 'p3',
      catalog_id: 'cat-1',
      name: 'Servilletas',
      description: 'Paquete',
      price: 80,
      currency: 'CUP',
      imagen_url: null,
      position: 2,
      is_active: true,
      is_featured: false,
      badges: [],
      is_out_of_stock: false,
      stock_status: 'available',
      created_at: '2026-11-20T10:00:00Z',
      nemu_product_id: null,
      category_id: null,
    },
  ],
  sampleMessages: [{ id: 'm1', type: 'catalog_products', is_sequence: true }],
  sampleLinkedGroups: [] as any[],
  sampleAvailableGroups: [] as any[],
}));

let latestOnDragEnd: ((result: any) => void) | null = null;

vi.mock('@hello-pangea/dnd', () => ({
  DragDropContext: ({ children, onDragEnd }: any) => {
    latestOnDragEnd = onDragEnd;
    return <div data-testid="dnd-context">{children}</div>;
  },
  Droppable: ({ children, droppableId }: any) => (
    <div data-droppable-id={droppableId}>
      {children(
        {
          droppableProps: {},
          innerRef: mockNoop,
          placeholder: null,
        },
        { isDraggingOver: false }
      )}
    </div>
  ),
  Draggable: ({ children, draggableId }: any) => (
    <div data-draggable-id={draggableId}>
      {children(
        {
          draggableProps: {},
          dragHandleProps: {},
          innerRef: mockNoop,
        },
        { isDragging: false }
      )}
    </div>
  ),
}));

vi.mock('../../../lib/supabase', () => {
  const catalogData = {
    id: 'cat-1',
    user_id: 'user-1',
    name: 'Tienda Demo',
    slug: 'tienda-demo',
    is_active: true,
    is_public: true,
    follow_code: 'MAT-001',
    usd_to_cup_rate: 300,
    cup_to_usd_rate: 0.0033,
    share_template: '🔥 *{product_name}* · {product_price} {product_currency}\n🔗 {product_url}',
    multi_share_template:
      '✨ *{catalog_name}* ({products_count} productos) ✨\n\n{products_list}\n\n🔗 {store_url}',
  };
  return {
    supabase: {
      from: vi.fn((table: string) => {
        if (table === 'catalogs') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({ data: catalogData, error: null }),
              }),
            }),
          };
        }
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({ data: { count: 0 }, count: 0, error: null }),
            }),
          }),
          insert: vi.fn().mockResolvedValue({ data: [], error: null }),
        };
      }),
    },
  };
});

vi.mock('../../../lib/offlineCache', () => ({
  isOffline: () => false,
  isNetworkError: () => false,
  getCatalogFromCache: vi.fn().mockResolvedValue({
    id: 'cat-1',
    user_id: 'user-1',
    name: 'Tienda Demo',
    slug: 'tienda-demo',
    is_active: true,
    is_public: true,
    share_template: '🔥 *{product_name}* · {product_price} {product_currency}\n🔗 {product_url}',
    multi_share_template:
      '✨ *{catalog_name}* ({products_count} productos) ✨\n\n{products_list}\n\n🔗 {store_url}',
  }),
  saveCatalogToCache: vi.fn().mockResolvedValue(undefined),
  getCatalogProductsFromCache: vi.fn().mockResolvedValue(null),
  getCatalogCategoriesFromCache: vi.fn().mockResolvedValue(null),
  saveCatalogCategoriesToCache: vi.fn().mockResolvedValue(undefined),
  saveCatalogProductsToCache: vi.fn().mockResolvedValue(undefined),
  upsertCatalogProductsInCache: vi.fn().mockResolvedValue(undefined),
  syncCatalogForOffline: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../../../store/authStore', () => ({
  useAuthStore: () => ({ user: mockUser }),
}));

vi.mock('../../../store/shareStore', () => ({
  useShareStore: () => ({
    sharedContentList: mockSharedContentList,
    removeSharedContent: mockNoop,
  }),
}));

vi.mock('../../../hooks/useSystemSettings', () => ({
  useSystemSettings: () => ({
    getAppUrl: mockGetAppUrl,
  }),
}));

vi.mock('../../../hooks/useEvolution', () => ({
  useEvolution: () => ({ instance: null }),
}));

vi.mock('../../../hooks/useCategories', () => ({
  useCategories: () => ({
    categories: sampleCategories,
    loading: false,
    getCategories: mockGetCategories,
    updateCategoriesOrder: mockUpdateCategoriesOrder,
  }),
}));

vi.mock('../../../hooks/useProducts', () => ({
  useProducts: () => ({
    products: sampleProducts,
    loading: false,
    hasMore: false,
    loadMore: mockNoop,
    getProducts: mockGetProducts,
    saveProduct: mockNoop,
    deleteProduct: mockNoop,
    deleteProducts: mockNoop,
    updateProductsOrder: mockUpdateProductsOrder,
    toggleProductFeatured: mockNoop,
    updateProductBadges: mockNoop,
    updateProductsCategory: mockNoop,
  }),
}));

vi.mock('../../../hooks/useMessages', () => ({
  useMessages: () => ({
    messages: sampleMessages,
    loading: false,
    getMessages: mockGetMessages,
    saveMessage: mockNoop,
    deleteMessage: mockNoop,
    deleteMessages: mockNoop,
    updateMessagesOrder: mockNoop,
    toggleMessageSequence: mockNoop,
  }),
}));

vi.mock('../../../hooks/useWhatsAppGroups', () => ({
  useWhatsAppGroups: () => ({
    linkedGroups: sampleLinkedGroups,
    availableGroups: sampleAvailableGroups,
    loading: false,
    fetchError: null,
    getLinkedGroups: mockGetLinkedGroups,
    fetchAvailableGroups: mockNoop,
    linkGroup: mockNoop,
    unlinkGroup: mockNoop,
    toggleGroupStatus: mockNoop,
    applyGroupPreset: mockNoop,
  }),
}));

vi.mock('../../../hooks/useSendingEngine', () => ({
  useSendingEngine: () => ({
    sendCatalogToGroups: mockNoop,
    sendSingleMessage: mockNoop,
    sendSingleProduct: mockNoop,
    sendProductOutOfStock: mockNoop,
    sendProductAvailable: mockNoop,
    sendingIds: mockSendingIds,
  }),
}));

vi.mock('../../../hooks/usePlanLimits', () => ({
  usePlanLimits: () => ({
    counts: { catalogs: 1, products: 3, groups: 0 },
    limits: { catalogs: 3, products: 200, groups: 3 },
    canAddProduct: true,
    refresh: mockNoop,
  }),
}));

vi.mock('../../../components/catalogs/CatalogCommissionsModal', () => ({
  CatalogCommissionsModal: () => null,
}));
vi.mock('../../../components/products/ProductFormModal', () => ({
  ProductFormModal: () => null,
}));
vi.mock('../../../components/catalogs/NemuImportModal', () => ({
  NemuImportModal: () => null,
}));
vi.mock('../../../components/products/ManageCategoriesModal', () => ({
  ManageCategoriesModal: () => null,
}));
vi.mock('../../../lib/share', () => ({
  shareContent: mockShareContent,
}));
vi.mock('../../../lib/shortLinks', () => ({
  getOrCreateShortLink: mockGetOrCreateShortLink,
}));

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/catalogs/cat-1']}>
      <HeaderProvider>
        <Routes>
          <Route path="/catalogs/:catalogId" element={<CatalogDetailPage />} />
        </Routes>
      </HeaderProvider>
    </MemoryRouter>
  );

describe('CatalogDetailPage - organización por categoría', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    latestOnDragEnd = null;
  });

  it('agrupa productos por categoría en orden display_order al pulsar el botón de organización, permite colapsar secciones y mover productos entre categorías', async () => {
    renderPage();

    const toggleBtn = await screen.findByRole('button', {
      name: /Organizar productos por categoría/i,
    });
    expect(toggleBtn).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(toggleBtn);

    expect(toggleBtn).toHaveAttribute('aria-pressed', 'true');
    expect(localStorage.getItem('matum_catalog_group_by_category')).toBe('true');

    // Los encabezados de sección y sus productos aparecen en orden display_order: Comida (0), Bebidas (1), Sin categoría (al final)
    const headings = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(headings).toEqual([
      'Comida',
      'Empanada',
      'Bebidas',
      'Café Espresso',
      'Sin categoría',
      'Servilletas',
    ]);

    // Colapsar "Comida" oculta su producto "Empanada"
    expect(screen.getByText('Empanada')).toBeInTheDocument();
    const comidaButton = screen.getByRole('heading', { level: 3, name: 'Comida' }).closest('[role="button"]')!;
    fireEvent.click(comidaButton);
    expect(screen.queryByText('Empanada')).not.toBeInTheDocument();

    // Volver a expandir "Comida"
    fireEvent.click(comidaButton);
    expect(screen.getByText('Empanada')).toBeInTheDocument();

    // Simular arrastrar "Café Espresso" desde Bebidas (category-2) hacia Comida (category-1)
    expect(latestOnDragEnd).toBeTypeOf('function');
    act(() => {
      latestOnDragEnd!({
        source: { droppableId: 'category-2', index: 0 },
        destination: { droppableId: 'category-1', index: 1 },
      });
    });

    expect(mockUpdateProductsOrder).toHaveBeenCalledTimes(1);
    const updatedList = mockUpdateProductsOrder.mock.calls[0][0];
    expect(updatedList.map((p: any) => ({ id: p.id, category_id: p.category_id, position: p.position }))).toEqual([
      { id: 'p2', category_id: 1, position: 0 },
      { id: 'p1', category_id: 1, position: 1 },
      { id: 'p3', category_id: null, position: 2 },
    ]);
  });

  it('permite activar orden "Por categoría" desde el menú y reordenar categorías con las flechas', async () => {
    renderPage();

    const sortBtn = await screen.findByTitle('Ordenar');
    fireEvent.click(sortBtn);

    const byCategoryOption = await screen.findByText('Por categoría');
    fireEvent.click(byCategoryOption);

    await waitFor(() => {
      expect(localStorage.getItem('matum_catalog_group_by_category')).toBe('true');
    });

    const moveDownComida = screen.getByRole('button', { name: 'Bajar categoría Comida' });
    fireEvent.click(moveDownComida);

    expect(mockUpdateCategoriesOrder).toHaveBeenCalledTimes(1);
    expect(mockUpdateCategoriesOrder.mock.calls[0][0].map((c: any) => c.id)).toEqual([2, 1]);
  });

  it('muestra por defecto primero los destacados y luego por categoría, y en vista agrupada ubica Destacados al principio', async () => {
    const prevFeatured = sampleProducts[0].is_featured;
    sampleProducts[0].is_featured = true; // Café Espresso está en Bebidas (display_order: 1), Empanada en Comida (display_order: 0)

    try {
      renderPage();

      await screen.findByText('Empanada');

      // Vista plana por defecto: Café Espresso (destacado) -> Empanada (Comida, display_order 0) -> Servilletas (sin categoría)
      const flatHeadings = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
      expect(flatHeadings).toEqual(['Café Espresso', 'Empanada', 'Servilletas']);

      // Al activar agrupación por categoría, aparece sección Destacados al principio antes de Comida y Bebidas
      fireEvent.click(screen.getByRole('button', { name: /Organizar productos por categoría/i }));

      const groupedHeadings = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
      expect(groupedHeadings).toEqual([
        'Destacados',
        'Café Espresso',
        'Comida',
        'Empanada',
        'Bebidas',
        'Sin categoría',
        'Servilletas',
      ]);
    } finally {
      sampleProducts[0].is_featured = prevFeatured;
    }
  });
});

describe('CatalogDetailPage - compartir selección múltiple', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('usa multi_share_template e incluye las imágenes cuando se seleccionan 2 productos', async () => {
    renderPage();

    const selectCafe = await screen.findByRole('button', { name: 'Seleccionar Café Espresso' });
    const selectEmpanada = screen.getByRole('button', { name: 'Seleccionar Empanada' });

    fireEvent.click(selectCafe);
    fireEvent.click(selectEmpanada);

    const shareButton = await screen.findByRole('button', { name: 'Compartir' });
    fireEvent.click(shareButton);

    await waitFor(() => {
      expect(mockShareContent).toHaveBeenCalledTimes(1);
    });

    expect(mockGetOrCreateShortLink).not.toHaveBeenCalled();
    expect(mockShareContent).toHaveBeenCalledWith({
      title: 'Tienda Demo',
      text:
        '✨ *Tienda Demo* (2 productos) ✨\n\n' +
        '🛍️ *Café Espresso*\n💵 150 CUP\nFuerte\n\n' +
        '🛍️ *Empanada*\n💵 100 CUP\nCasera\n\n' +
        '🔗 https://nazaar.shop/tienda-demo?ref=REF1',
      imageUrls: ['https://cdn.test/p1.jpg', 'https://cdn.test/p2.jpg'],
      storeBanner: {
        storeName: 'Tienda Demo',
        storeLogoUrl: undefined,
        storeSlogan: undefined,
        storeUrl: 'https://nazaar.shop/tienda-demo',
        userPhone: '5350000000',
        primaryColor: undefined,
      },
    });
  });

  it('usa share_template y resuelve enlace corto cuando en selección múltiple hay 1 solo producto', async () => {
    renderPage();

    const selectCafe = await screen.findByRole('button', { name: 'Seleccionar Café Espresso' });
    fireEvent.click(selectCafe);

    const shareButton = await screen.findByRole('button', { name: 'Compartir' });
    fireEvent.click(shareButton);

    await waitFor(() => {
      expect(mockShareContent).toHaveBeenCalledTimes(1);
    });

    expect(mockGetOrCreateShortLink).toHaveBeenCalledWith({
      baseUrl: 'https://nazaar.shop',
      catalogId: 'cat-1',
      productId: 'p1',
      referralCode: 'REF1',
      fallbackUrl: 'https://nazaar.shop/tienda-demo/p/p1?ref=REF1',
    });
    expect(mockShareContent).toHaveBeenCalledWith({
      title: 'Café Espresso',
      text: '🔥 *Café Espresso* · 150 CUP\n🔗 https://nazaar.shop/s/SHORT1',
      imageUrls: ['https://cdn.test/p1.jpg'],
      storeBanner: {
        storeName: 'Tienda Demo',
        storeLogoUrl: undefined,
        storeSlogan: undefined,
        storeUrl: 'https://nazaar.shop/tienda-demo',
        userPhone: '5350000000',
        primaryColor: undefined,
      },
    });
  });
});

describe('CatalogDetailPage - promoción directa a anuncios para admin', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    (mockUser as any).role = 'admin';
  });

  afterEach(() => {
    delete (mockUser as any).role;
  });

  it('muestra botón Anunciar en tarjetas y barra masiva para admin y abre el modal', async () => {
    renderPage();

    const quickAdBtn = await screen.findByRole('button', {
      name: 'Agregar Café Espresso a anuncios',
    });
    fireEvent.click(quickAdBtn);

    expect(await screen.findByText('Agregar producto a anuncios')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Café Espresso')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    fireEvent.click(screen.getByRole('button', { name: 'Seleccionar Café Espresso' }));
    fireEvent.click(screen.getByRole('button', { name: 'Seleccionar Empanada' }));

    const bulkAdBtn = await screen.findByRole('button', { name: 'Anunciar' });
    fireEvent.click(bulkAdBtn);

    expect(await screen.findByText('Agregar 2 productos a anuncios')).toBeInTheDocument();
    expect(screen.getByText('Productos seleccionados (2)')).toBeInTheDocument();
  });
});
