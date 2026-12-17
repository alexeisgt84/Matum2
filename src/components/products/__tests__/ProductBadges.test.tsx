import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProductBadgesOverlay, ProductBadgesInline } from '../ProductBadges';
import { BadgeStyleSelector } from '../../store/BadgeStyleSelector';
import { getEffectiveProductBadges, isNewBadgeExpired } from '../../../constants/productBadges';
import { ProductCard as StoreProductCard } from '../../store/ProductCard';
import { ProductFormModal } from '../ProductFormModal';
import type { PublicProduct } from '../../../types/store';
import type { Product } from '../../../types/product';

vi.mock('heic2any', () => ({
  default: vi.fn(),
}));

vi.mock('@capacitor/camera', () => ({
  Camera: { getPhoto: vi.fn() },
  CameraResultType: { Uri: 'uri' },
  CameraSource: { Prompt: 'prompt' },
}));

vi.mock('../../../hooks/useProfile', () => ({
  useProfile: () => ({
    profile: { id: 'user-1', plan: 'free', gemini_api_key: null },
  }),
}));

vi.mock('../../../lib/supabase', () => ({
  supabase: {
    from: vi.fn(),
    storage: { from: vi.fn() },
    auth: { getSession: vi.fn() },
  },
}));

vi.mock('react-hot-toast', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    loading: vi.fn(),
    dismiss: vi.fn(),
  },
}));

const basePublicProduct: PublicProduct = {
  id: 'prod-1',
  catalog_id: 'cat-1',
  name: 'Camisa de Lino',
  description: 'Camisa fresca',
  price: 25,
  currency: 'USD',
  imagen_url: 'https://example.com/shirt.jpg',
  is_out_of_stock: false,
  is_featured: false,
  badges: [],
  stock_status: 'available',
};

const baseAdminProduct: Product = {
  id: 'prod-1',
  catalog_id: 'cat-1',
  name: 'Camisa de Lino',
  description: 'Camisa fresca',
  price: 25,
  currency: 'USD',
  imagen_url: 'https://example.com/shirt.jpg',
  position: 0,
  is_active: true,
  is_featured: false,
  badges: ['on_sale'],
  is_out_of_stock: false,
  stock_status: 'available',
  created_at: '2026-11-17T00:00:00Z',
  nemu_product_id: null,
};

describe('ProductBadges components', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('no renderiza ningún contenedor vacío cuando el producto no tiene etiquetas o solo tiene is_featured', () => {
    const { container } = render(<ProductBadgesOverlay badges={[]} />);
    expect(container).toBeEmptyDOMElement();

    const featuredOnly = render(<ProductBadgesOverlay badges={['featured']} />);
    expect(featuredOnly.container).toBeEmptyDOMElement();

    const inline = render(<ProductBadgesInline badges={[]} />);
    expect(inline.container).toBeEmptyDOMElement();
  });

  it('muestra como máximo una etiqueta sobresaliendo desde arriba con pliegue trasero y sin emojis', () => {
    render(<ProductBadgesOverlay badges={['on_sale', 'new', 'low_stock']} />);
    const overlay = screen.getByTestId('product-badges-overlay');
    expect(overlay).toHaveClass('top-0', 'right-2', 'pointer-events-none');

    const items = overlay.querySelectorAll('[data-badge-id]');
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveAttribute('data-badge-id', 'on_sale');
    expect(items[0].textContent).toBe('EN OFERTA');
  });

  it('integra la etiqueta en la tarjeta de tienda sobresaliendo desde arriba sin interferir con el botón compartir', () => {
    const { rerender } = render(
      <StoreProductCard
        product={{ ...basePublicProduct, is_featured: true }}
        quantity={0}
        price={{ main: '25 USD' }}
        onOpen={vi.fn()}
        onAdd={vi.fn()}
        onRemove={vi.fn()}
        onShare={vi.fn()}
      />
    );

    // is_featured solo ordena al inicio y no muestra etiqueta visual
    expect(screen.queryByTestId('product-badges-overlay')).not.toBeInTheDocument();

    rerender(
      <StoreProductCard
        product={{ ...basePublicProduct, badges: ['discount'], is_featured: true }}
        quantity={0}
        price={{ main: '25 USD' }}
        onOpen={vi.fn()}
        onAdd={vi.fn()}
        onRemove={vi.fn()}
        onShare={vi.fn()}
      />
    );

    const overlay = screen.getByTestId('product-badges-overlay');
    expect(overlay).toHaveClass('top-0', 'right-2');
    expect(within(overlay).getByText('DESCUENTO')).toBeInTheDocument();

    const shareButton = screen.getByRole('button', { name: /Compartir Camisa de Lino/i });
    expect(shareButton).toHaveClass('bottom-2', 'right-2');
  });

  it('permite seleccionar una única etiqueta por producto, ver vista previa y guardar sin modificar otros datos', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue(true);
    const onSaveBadges = vi.fn().mockResolvedValue(true);

    render(
      <ProductFormModal
        isOpen={true}
        onClose={vi.fn()}
        onSave={onSave}
        onSaveBadges={onSaveBadges}
        product={baseAdminProduct}
      />
    );

    const badgesSection = screen.getByRole('region', { name: /Etiquetas del producto/i });
    expect(badgesSection).toBeInTheDocument();
    expect(within(badgesSection).queryByRole('button', { name: /DESTACADO/i })).not.toBeInTheDocument();

    const previewCard = screen.getByTestId('product-badges-preview-card');
    expect(within(previewCard).getByText('EN OFERTA')).toBeInTheDocument();

    const newBadgeBtn = within(badgesSection).getByRole('button', { name: /NUEVO/i });
    await user.click(newBadgeBtn);

    // Al elegir NUEVO debe reemplazar a EN OFERTA (solo 1 etiqueta por tarjeta)
    expect(within(previewCard).getByText('NUEVO')).toBeInTheDocument();
    expect(within(previewCard).queryByText('EN OFERTA')).not.toBeInTheDocument();

    // Producto Destacado sigue siendo independiente para ordenar al inicio
    expect(screen.getByRole('button', { name: /Marcar como destacado/i })).toBeInTheDocument();

    const saveBadgesBtn = within(badgesSection).getByRole('button', { name: /Guardar etiquetas/i });
    await user.click(saveBadgesBtn);

    expect(onSaveBadges).toHaveBeenCalledWith(baseAdminProduct, ['new']);
    expect(onSave).not.toHaveBeenCalled();
  });

  it('autoquita la etiqueta nuevo pasado 3 días de estar publicado pero la mantiene antes o si no está publicado', () => {
    const nowMs = Date.parse('2026-11-28T12:00:00Z');
    const twoDaysAgo = '2026-11-26T12:00:01Z';
    const threeDaysAgo = '2026-11-25T12:00:00Z';

    expect(
      isNewBadgeExpired({ is_active: true, created_at: twoDaysAgo }, nowMs)
    ).toBe(false);
    expect(
      getEffectiveProductBadges(['new'], { is_active: true, created_at: twoDaysAgo }, nowMs)
    ).toEqual(['new']);

    // Al cumplir exactamente 3 días publicado, 'new' expira
    expect(
      isNewBadgeExpired({ is_active: true, created_at: threeDaysAgo }, nowMs)
    ).toBe(true);
    expect(
      getEffectiveProductBadges(['new'], { is_active: true, created_at: threeDaysAgo }, nowMs)
    ).toEqual([]);

    // Si se asignó después (new_badge_assigned_at), cuenta desde esa fecha
    expect(
      getEffectiveProductBadges(
        ['new'],
        { is_active: true, created_at: '2026-11-01T00:00:00Z', new_badge_assigned_at: twoDaysAgo },
        nowMs
      )
    ).toEqual(['new']);

    // Si está inactivo (borrador), no expira
    expect(
      getEffectiveProductBadges(['new'], { is_active: false, created_at: threeDaysAgo }, nowMs)
    ).toEqual(['new']);

    // Otras etiquetas no expiran tras 3 días
    expect(
      getEffectiveProductBadges(['on_sale'], { is_active: true, created_at: threeDaysAgo }, nowMs)
    ).toEqual(['on_sale']);

    const { container } = render(
      <ProductBadgesOverlay
        badges={['new']}
        badgeContext={{ is_active: true, created_at: '2020-01-01T00:00:00Z' }}
      />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('muestra la etiqueta REBAJA DEL X% cuando está vigente (< 48h) y la oculta al expirar', () => {
    const futureExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const pastExpiry = new Date(Date.now() - 1000).toISOString();

    const { container, rerender } = render(
      <ProductBadgesOverlay
        badges={[]}
        badgeContext={{ price_drop_percent: 25, price_drop_expires_at: futureExpiry }}
      />
    );
    const overlay = within(container).getByTestId('product-badges-overlay');
    expect(overlay).toHaveClass('top-0', 'right-0');
    const triangleBadge = overlay.querySelector('[data-badge-id="price_drop"]');
    expect(triangleBadge).toHaveAttribute('data-badge-shape', 'triangle');
    expect(triangleBadge).toHaveStyle({ clipPath: 'polygon(0 0, 100% 0, 100% 100%)' });
    expect(within(overlay).getByText('25')).toBeInTheDocument();
    expect(within(overlay).getByText('REBAJA DEL 25%')).toBeInTheDocument();

    // Incluso con compact o className personalizado de cinta superior, la rebaja va en triángulo arriba a la derecha
    const compactRender = render(
      <ProductBadgesOverlay
        badges={[]}
        badgeContext={{ price_drop_percent: 30, price_drop_expires_at: futureExpiry }}
        compact
        className="-top-1.5 left-4"
      />
    );
    const compactOverlay = within(compactRender.container).getByTestId('product-badges-overlay');
    expect(compactOverlay).toHaveClass('top-0', 'right-0');
    expect(within(compactOverlay).getByText('30')).toBeInTheDocument();
    compactRender.unmount();

    const inlineRender = render(
      <ProductBadgesInline
        badges={[]}
        badgeContext={{ price_drop_percent: 25, price_drop_expires_at: futureExpiry }}
      />
    );
    expect(within(inlineRender.container).getByText('REBAJA DEL 25%')).toBeInTheDocument();
    inlineRender.unmount();

    const storeCardRender = render(
      <StoreProductCard
        product={{
          ...basePublicProduct,
          price_drop_percent: 25,
          price_drop_expires_at: futureExpiry,
        }}
        quantity={0}
        price={{ main: '18.75 USD' }}
        onOpen={vi.fn()}
        onAdd={vi.fn()}
        onRemove={vi.fn()}
        onShare={vi.fn()}
      />
    );
    expect(within(storeCardRender.container).getByText('REBAJA DEL 25%')).toBeInTheDocument();
    storeCardRender.unmount();

    // Al expirar tras 48h desaparece si no hay etiqueta manual, o vuelve a la manual si existe
    rerender(
      <ProductBadgesOverlay
        badges={[]}
        badgeContext={{ price_drop_percent: 25, price_drop_expires_at: pastExpiry }}
      />
    );
    expect(within(container).queryByText('REBAJA DEL 25%')).not.toBeInTheDocument();

    rerender(
      <ProductBadgesOverlay
        badges={['on_sale']}
        badgeContext={{ price_drop_percent: 25, price_drop_expires_at: pastExpiry }}
      />
    );
    expect(within(container).getByText('EN OFERTA')).toBeInTheDocument();
  });

  it('muestra vista previa de REBAJA DEL X% en ProductFormModal al editar y reducir el precio', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue(true);

    render(
      <ProductFormModal
        isOpen={true}
        onClose={vi.fn()}
        onSave={onSave}
        product={{ ...baseAdminProduct, price: 100, badges: [] }}
      />
    );

    const previewCard = screen.getByTestId('product-badges-preview-card');
    expect(within(previewCard).queryByText(/REBAJA DEL/i)).not.toBeInTheDocument();

    const priceInput = screen.getByPlaceholderText('0.00');
    await user.clear(priceInput);
    await user.type(priceInput, '80');

    expect(within(previewCard).getByText('REBAJA DEL 20%')).toBeInTheDocument();
  });

  it('renderiza los distintos estilos configurables de etiqueta en ProductBadgesOverlay y StoreProductCard', async () => {
    const user = userEvent.setup();
    const dropCtx = {
      price_drop_percent: 45,
      price_drop_expires_at: '2099-12-31T23:59:59.000Z',
    };

    const { rerender } = render(
      <ProductBadgesOverlay badgeContext={dropCtx} badgeStyle="classic_corner" />
    );
    expect(screen.getByTestId('product-badges-overlay').querySelector('[data-badge-style="classic_corner"]')).toBeInTheDocument();
    expect(screen.getByText('-45%')).toBeInTheDocument();

    rerender(<ProductBadgesOverlay badgeContext={dropCtx} badgeStyle="diagonal_ribbon" />);
    expect(screen.getByTestId('product-badges-overlay').querySelector('[data-badge-style="diagonal_ribbon"]')).toBeInTheDocument();

    rerender(<ProductBadgesOverlay badgeContext={dropCtx} badgeStyle="circular_seal" />);
    expect(screen.getByTestId('product-badges-overlay').querySelector('[data-badge-style="circular_seal"]')).toBeInTheDocument();
    expect(screen.getByText('45%')).toBeInTheDocument();
    expect(screen.getByText('OFF')).toBeInTheDocument();

    rerender(<ProductBadgesOverlay badgeContext={dropCtx} badgeStyle="top_banner" />);
    expect(screen.getByTestId('product-badges-overlay').querySelector('[data-badge-style="top_banner"]')).toBeInTheDocument();
    expect(screen.getByText('OFERTA · -45%')).toBeInTheDocument();

    rerender(<ProductBadgesOverlay badgeContext={dropCtx} badgeStyle="bookmark_tag" />);
    expect(screen.getByTestId('product-badges-overlay').querySelector('[data-badge-style="bookmark_tag"]')).toBeInTheDocument();

    rerender(
      <StoreProductCard
        product={{
          ...basePublicProduct,
          price: 110,
          currency: 'USD',
          description: 'Cancelación activa de ruido',
          ...dropCtx,
        }}
        quantity={0}
        price={{ main: '110 USD' }}
        categoryName="Audio"
        badgeStyle="inline_price"
        onOpen={vi.fn()}
        onAdd={vi.fn()}
        onRemove={vi.fn()}
        onShare={vi.fn()}
      />
    );
    expect(screen.queryByTestId('product-badges-overlay')).not.toBeInTheDocument();
    expect(screen.getByTestId('product-badges-inline')).toHaveTextContent('-45%');
    expect(screen.getByText('Audio')).toBeInTheDocument();
    expect(screen.getByText('Cancelación activa de ruido')).toBeInTheDocument();
    expect(screen.getByText('200 USD')).toBeInTheDocument();
    expect(screen.getByText('Ahorras 90 USD (45%)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Agregar Camisa de Lino al pedido/i })).toHaveTextContent('Agregar al carrito');

    const onChange = vi.fn();
    render(<BadgeStyleSelector value="default" onChange={onChange} />);
    await user.click(screen.getByRole('button', { name: /Sello Circular/i }));
    expect(onChange).toHaveBeenCalledWith('circular_seal');
  });
});
