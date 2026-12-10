import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QuickPromoteProductsModal } from '../QuickPromoteProductsModal';
import type { PromoteProductCandidate } from '../../../types/ad';

const { mockCreateAdsBulk, mockNavigate } = vi.hoisted(() => ({
  mockCreateAdsBulk: vi.fn(),
  mockNavigate: vi.fn(),
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('../../../store/authStore', () => ({
  useAuthStore: () => ({
    user: { id: 'admin-1', role: 'admin', phone: '5350000000' },
  }),
}));

vi.mock('../../../store/adminAdStore', () => ({
  useAdminAdStore: () => ({
    createAdsBulk: mockCreateAdsBulk,
    saving: false,
  }),
}));

const makeCandidate = (overrides: Partial<PromoteProductCandidate> = {}): PromoteProductCandidate => ({
  id: 'p1',
  name: 'Audífonos Pro',
  description: 'Cancelación de ruido activa',
  price: 45,
  currency: 'USD',
  imagen_url: 'https://cdn.test/audifonos.jpg',
  catalog_id: 'cat-1',
  catalog_name: 'Tech Store',
  catalog_slug: 'tech-store',
  is_public: true,
  ...overrides,
});

describe('QuickPromoteProductsModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCreateAdsBulk.mockResolvedValue([{ id: 'ad-new-1', target_product_id: 'p1' }]);
  });

  it('publica un producto con valores prellenados y formato elegido', async () => {
    const onClose = vi.fn();
    const onCreated = vi.fn();

    render(
      <MemoryRouter>
        <QuickPromoteProductsModal
          isOpen
          products={[makeCandidate()]}
          onClose={onClose}
          onCreated={onCreated}
        />
      </MemoryRouter>
    );

    const titleInput = screen.getByDisplayValue('Audífonos Pro');
    const subtitleInput = screen.getByPlaceholderText(
      'Ej: Nombre de la tienda o promoción breve...'
    ) as HTMLTextAreaElement;
    expect(subtitleInput.value).toBe('Tech Store');
    expect(screen.getByText('45 USD')).toBeInTheDocument();

    fireEvent.change(titleInput, { target: { value: 'Audífonos Pro Edición 2026' } });

    fireEvent.click(screen.getByText('Tarjeta In-Feed'));
    fireEvent.click(screen.getByRole('button', { name: 'Publicar anuncio' }));

    await waitFor(() => {
      expect(mockCreateAdsBulk).toHaveBeenCalledTimes(1);
    });

    expect(mockCreateAdsBulk).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          title: 'Audífonos Pro Edición 2026',
          subtitle: 'Tech Store',
          format: 'in_feed',
          destination_type: 'product',
          product_url: '/tech-store/p/p1',
          target_catalog_id: 'cat-1',
          target_product_id: 'p1',
          show_in_store: true,
          show_in_product: true,
          show_in_directory: false,
        }),
      ],
      'admin-1'
    );
    expect(onCreated).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it('permite publicar múltiples productos, avisa de duplicados y permite quitar uno antes de enviar', async () => {
    mockCreateAdsBulk.mockResolvedValue([{ id: 'ad-1', target_product_id: 'p1' }]);

    render(
      <MemoryRouter>
        <QuickPromoteProductsModal
          isOpen
          products={[
            makeCandidate({ id: 'p1', name: 'Producto A' }),
            makeCandidate({ id: 'p2', name: 'Producto B', price: 1200, currency: 'CUP' }),
          ]}
          alreadyPromotedIds={new Set(['p1'])}
          onClose={vi.fn()}
        />
      </MemoryRouter>
    );

    expect(
      screen.getByText(/1 producto seleccionado ya tiene un anuncio creado/i)
    ).toBeInTheDocument();
    expect(screen.getByText('Productos seleccionados (2)')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Quitar Producto B' }));
    expect(screen.getByDisplayValue('Producto A')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Publicar anuncio' }));

    await waitFor(() => {
      expect(mockCreateAdsBulk).toHaveBeenCalledTimes(1);
    });
    expect(mockCreateAdsBulk.mock.calls[0][0]).toHaveLength(1);
    expect(mockCreateAdsBulk.mock.calls[0][0][0].target_product_id).toBe('p1');
  });

  it('muestra error de validación si no hay ninguna vista seleccionada', async () => {
    render(
      <MemoryRouter>
        <QuickPromoteProductsModal
          isOpen
          products={[makeCandidate()]}
          onClose={vi.fn()}
        />
      </MemoryRouter>
    );

    const checkboxes = screen.getAllByRole('checkbox');
    // checkboxes[0] = Vista Tiendas, checkboxes[1] = Vista Productos
    fireEvent.click(checkboxes[0]);
    fireEvent.click(checkboxes[1]);
    fireEvent.click(screen.getByRole('button', { name: 'Publicar anuncio' }));

    expect(
      await screen.findByText('Selecciona al menos una vista donde mostrar el anuncio.')
    ).toBeInTheDocument();
    expect(mockCreateAdsBulk).not.toHaveBeenCalled();
  });

  it('permite elegir formato Anuncio Vertical y publica con format vertical', async () => {
    render(
      <MemoryRouter>
        <QuickPromoteProductsModal
          isOpen
          products={[makeCandidate()]}
          onClose={vi.fn()}
        />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByText('Anuncio Vertical'));
    fireEvent.click(screen.getByRole('button', { name: 'Publicar anuncio' }));

    await waitFor(() => {
      expect(mockCreateAdsBulk).toHaveBeenCalledTimes(1);
    });

    expect(mockCreateAdsBulk).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          format: 'vertical',
          target_product_id: 'p1',
        }),
      ],
      'admin-1'
    );
  });
});
