import { describe, it, expect, vi, beforeEach } from 'vitest';

const { invokeMock } = vi.hoisted(() => ({
  invokeMock: vi.fn(),
}));

vi.mock('../supabase', () => ({
  supabase: {
    functions: {
      invoke: invokeMock,
    },
  },
}));

import { categorizeUncategorizedProducts } from '../aiService';

describe('categorizeUncategorizedProducts', () => {
  beforeEach(() => {
    invokeMock.mockReset();
  });

  it('lanza error si no se provee un catalogId válido', async () => {
    await expect(categorizeUncategorizedProducts('')).rejects.toThrow(
      'Se requiere un ID de catálogo válido.'
    );
    expect(invokeMock).not.toHaveBeenCalled();
  });

  it('invoca categorize-catalog-products con catalogId y opciones', async () => {
    const mockResult = {
      totalUncategorized: 2,
      categorizedCount: 2,
      createdCategoriesCount: 1,
      reusedCatalogCategoriesCount: 1,
      reusedOtherStoreCategoriesCount: 1,
      createdNewCategoriesCount: 0,
      createdCategories: [{ id: 10, name: 'Electrodomésticos', icon: 'Zap', source: 'other_store' }],
      assignments: [
        {
          productId: 'p1',
          productName: 'Split Inverter',
          categoryId: 5,
          categoryName: 'Climatización',
          icon: 'Snowflake',
          source: 'catalog',
        },
        {
          productId: 'p2',
          productName: 'Licuadora',
          categoryId: 10,
          categoryName: 'Electrodomésticos',
          icon: 'Zap',
          source: 'other_store',
        },
      ],
      dryRun: false,
    };

    invokeMock.mockResolvedValueOnce({ data: mockResult, error: null });

    const res = await categorizeUncategorizedProducts('  cat-123  ', {
      dryRun: false,
      productIds: ['p1', 'p2'],
    });

    expect(invokeMock).toHaveBeenCalledWith('categorize-catalog-products', {
      body: {
        catalogId: 'cat-123',
        dryRun: false,
        productIds: ['p1', 'p2'],
      },
    });
    expect(res).toEqual(mockResult);
  });

  it('extrae el mensaje de error estructurado de la Edge Function', async () => {
    invokeMock.mockResolvedValueOnce({
      data: null,
      error: {
        context: {
          json: async () => ({
            error: 'NO_API_KEY',
            message: 'Por favor, configura tu API Key de Gemini en tu perfil para usar la IA.',
          }),
        },
      },
    });

    await expect(categorizeUncategorizedProducts('cat-123')).rejects.toThrow(
      '[NO_API_KEY] Por favor, configura tu API Key de Gemini en tu perfil para usar la IA.'
    );
  });

  it('lanza error si la respuesta no tiene el formato esperado', async () => {
    invokeMock.mockResolvedValueOnce({
      data: { ok: true },
      error: null,
    });

    await expect(categorizeUncategorizedProducts('cat-123')).rejects.toThrow(
      'La IA no devolvió una respuesta válida de categorización.'
    );
  });
});
