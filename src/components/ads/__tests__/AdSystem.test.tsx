import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AdBannerCarousel } from '../AdBannerCarousel';
import { AdInFeedCard } from '../AdInFeedCard';
import { AdModalPopup } from '../AdModalPopup';
import { AdVerticalRail } from '../AdVerticalRail';
import * as adsLib from '../../../lib/ads';
import type { Ad } from '../../../types/ad';

const makeAd = (overrides: Partial<Ad> = {}): Ad => ({
  id: 'ad-1',
  title: 'Combo Especial Habana',
  subtitle: 'Entrega en 24 horas',
  image_url: null,
  cta_label: 'Pedir por WhatsApp',
  badge_text: 'Patrocinado',
  format: 'banner',
  destination_type: 'whatsapp',
  whatsapp_phone: '51234567',
  whatsapp_message: 'Hola!',
  product_url: null,
  target_catalog_id: null,
  target_product_id: null,
  show_in_store: true,
  show_in_product: true,
  show_in_directory: true,
  priority: 5,
  is_active: true,
  starts_at: null,
  ends_at: null,
  impressions_count: 0,
  clicks_count: 0,
  created_by: null,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  ...overrides,
});

describe('Componentes de Anuncios', () => {
  const openSpy = vi.fn();
  const originalOpen = window.open;

  let clickSpy: { mockRestore: () => void } | undefined;
  let impressionSpy: { mockRestore: () => void } | undefined;

  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    window.open = openSpy;
    clickSpy = vi.spyOn(adsLib, 'trackAdClick').mockResolvedValue(undefined);
    impressionSpy = vi.spyOn(adsLib, 'trackAdImpression').mockResolvedValue(undefined);
  });

  afterEach(() => {
    window.open = originalOpen;
    vi.useRealTimers();
    clickSpy?.mockRestore();
    impressionSpy?.mockRestore();
  });

  it('AdBannerCarousel abre WhatsApp y registra clic al hacer clic', () => {
    const ad = makeAd();
    render(
      <MemoryRouter>
        <AdBannerCarousel ads={[ad]} placement="store" />
      </MemoryRouter>
    );

    expect(screen.getByText('Combo Especial Habana')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Combo Especial Habana/i }));

    expect(adsLib.trackAdClick).toHaveBeenCalledWith('ad-1');
    expect(openSpy).toHaveBeenCalledWith(
      'https://wa.me/5351234567?text=Hola!',
      '_blank',
      'noopener,noreferrer'
    );
  });

  it('AdBannerCarousel navega internamente cuando el destino es un producto de Nazaar', () => {
    const ad = makeAd({
      id: 'ad-prod',
      title: 'Zapatillas Runner',
      cta_label: 'Ver producto',
      destination_type: 'product',
      whatsapp_phone: null,
      product_url: '/tienda-demo/p/prod-99',
    });

    render(
      <MemoryRouter initialEntries={['/otra-tienda']}>
        <Routes>
          <Route path="/otra-tienda" element={<AdBannerCarousel ads={[ad]} placement="store" />} />
          <Route path="/tienda-demo/p/prod-99" element={<div>Ficha Producto 99</div>} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /Zapatillas Runner/i }));
    expect(adsLib.trackAdClick).toHaveBeenCalledWith('ad-prod');
    expect(screen.getByText('Ficha Producto 99')).toBeInTheDocument();
  });

  it('AdInFeedCard renderiza título, badge y CTA y dispara clic', () => {
    const ad = makeAd({
      id: 'ad-feed',
      format: 'in_feed',
      title: 'Oferta Relámpago',
      badge_text: 'Recomendado',
      cta_label: 'Escribir',
    });

    render(
      <MemoryRouter>
        <AdInFeedCard ad={ad} placement="product" variant="grid" />
      </MemoryRouter>
    );

    expect(screen.getByText('Recomendado')).toBeInTheDocument();
    expect(screen.getByText('Oferta Relámpago')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: /Anuncio: Oferta Relámpago/i }));
    expect(adsLib.trackAdClick).toHaveBeenCalledWith('ad-feed');
    expect(openSpy).toHaveBeenCalled();
  });

  it('AdModalPopup aparece una sola vez por sesión y no reaparece al volver a montarse', () => {
    vi.useFakeTimers();
    const ad = makeAd({
      id: 'ad-modal-1',
      format: 'modal',
      title: 'Campaña Popup',
    });

    const { unmount } = render(
      <MemoryRouter>
        <AdModalPopup ad={ad} placement="store" delayMs={500} />
      </MemoryRouter>
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(600);
    });

    expect(screen.getByRole('dialog', { name: 'Campaña Popup' })).toBeInTheDocument();
    expect(adsLib.trackAdImpression).toHaveBeenCalledWith('ad-modal-1', 'store');

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar anuncio' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    unmount();

    // Al volver a montarse en la misma sesión, ya no debe abrirse
    render(
      <MemoryRouter>
        <AdModalPopup ad={ad} placement="store" delayMs={500} />
      </MemoryRouter>
    );

    act(() => {
      vi.advanceTimersByTime(1000);
    });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('AdVerticalRail renderiza anuncios verticales, registra impresiones y ejecuta clic en producto y WhatsApp', () => {
    const originalIO = globalThis.IntersectionObserver;
    globalThis.IntersectionObserver = vi.fn().mockImplementation((cb: any) => ({
      observe: vi.fn((target: Element) => {
        cb([{ isIntersecting: true, target }]);
      }),
      unobserve: vi.fn(),
      disconnect: vi.fn(),
      root: null,
      rootMargin: '',
      thresholds: [],
      takeRecords: () => [],
    }));

    try {
      const verticalWa = makeAd({
        id: 'ad-vert-wa',
        format: 'vertical',
        title: 'Combo Express',
        subtitle: 'Entrega hoy',
        cta_label: 'Escribir',
        destination_type: 'whatsapp',
      });
      const verticalProd = makeAd({
        id: 'ad-vert-prod',
        format: 'vertical',
        title: 'Reloj Deportivo',
        subtitle: 'Tech Store',
        cta_label: 'Ver producto',
        destination_type: 'product',
        whatsapp_phone: null,
        product_url: '/tech/p/reloj-1',
      });

      render(
        <MemoryRouter initialEntries={['/otra']}>
          <Routes>
            <Route
              path="/otra"
              element={<AdVerticalRail ads={[verticalWa, verticalProd]} placement="store" />}
            />
            <Route path="/tech/p/reloj-1" element={<div>Detalle Reloj</div>} />
          </Routes>
        </MemoryRouter>
      );

      expect(screen.getByRole('region', { name: 'Anuncios verticales' })).toBeInTheDocument();
      expect(screen.getByText('Combo Express')).toBeInTheDocument();
      expect(screen.getByText('Reloj Deportivo')).toBeInTheDocument();
      expect(adsLib.trackAdImpression).toHaveBeenCalledWith('ad-vert-wa', 'store');
      expect(adsLib.trackAdImpression).toHaveBeenCalledWith('ad-vert-prod', 'store');

      fireEvent.click(screen.getByRole('link', { name: 'Anuncio: Combo Express' }));
      expect(adsLib.trackAdClick).toHaveBeenCalledWith('ad-vert-wa');
      expect(openSpy).toHaveBeenCalledWith(
        'https://wa.me/5351234567?text=Hola!',
        '_blank',
        'noopener,noreferrer'
      );

      fireEvent.click(screen.getByRole('link', { name: 'Anuncio: Reloj Deportivo' }));
      expect(adsLib.trackAdClick).toHaveBeenCalledWith('ad-vert-prod');
      expect(screen.getByText('Detalle Reloj')).toBeInTheDocument();
    } finally {
      globalThis.IntersectionObserver = originalIO;
    }
  });

  it('muestra el precio en vivo actualizado y elimina el prefijo de precio legado del subtítulo en los 4 formatos', () => {
    vi.useFakeTimers();

    const productAd = makeAd({
      id: 'ad-live-price',
      title: 'Cafetera Espresso',
      subtitle: '1,200 CUP · Tienda Central',
      destination_type: 'product',
      whatsapp_phone: null,
      product_url: '/tienda-central/p/p-1',
      target_product_id: 'p-1',
      product_price: 1850,
      product_currency: 'CUP',
      cta_label: 'Ver producto',
    });

    const { unmount: unmountGrid } = render(
      <MemoryRouter>
        <AdInFeedCard ad={{ ...productAd, format: 'in_feed' }} placement="store" variant="grid" />
      </MemoryRouter>
    );
    expect(screen.getByText(/1[.,\s]?850 CUP/)).toBeInTheDocument();
    expect(screen.getByText('Tienda Central')).toBeInTheDocument();
    expect(screen.queryByText(/1,200 CUP/)).not.toBeInTheDocument();
    unmountGrid();

    const { unmount: unmountDir } = render(
      <MemoryRouter>
        <AdInFeedCard
          ad={{ ...productAd, format: 'in_feed' }}
          placement="directory"
          variant="directory"
        />
      </MemoryRouter>
    );
    expect(screen.getByText(/1[.,\s]?850 CUP/)).toBeInTheDocument();
    expect(screen.getByText('Tienda Central')).toBeInTheDocument();
    expect(screen.queryByText(/1,200 CUP/)).not.toBeInTheDocument();
    unmountDir();

    const { unmount: unmountBanner } = render(
      <MemoryRouter>
        <AdBannerCarousel ads={[productAd]} placement="store" />
      </MemoryRouter>
    );
    expect(screen.getByText(/1[.,\s]?850 CUP/)).toBeInTheDocument();
    expect(screen.getByText('Tienda Central')).toBeInTheDocument();
    expect(screen.queryByText(/1,200 CUP/)).not.toBeInTheDocument();
    unmountBanner();

    const { unmount: unmountVert } = render(
      <MemoryRouter>
        <AdVerticalRail ads={[{ ...productAd, format: 'vertical' }]} placement="store" />
      </MemoryRouter>
    );
    expect(screen.getByText(/1[.,\s]?850 CUP/)).toBeInTheDocument();
    expect(screen.getByText('Tienda Central')).toBeInTheDocument();
    expect(screen.queryByText(/1,200 CUP/)).not.toBeInTheDocument();
    unmountVert();

    render(
      <MemoryRouter>
        <AdModalPopup ad={{ ...productAd, format: 'modal' }} placement="store" delayMs={100} />
      </MemoryRouter>
    );
    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(screen.getByText(/1[.,\s]?850 CUP/)).toBeInTheDocument();
    expect(screen.getByText('Tienda Central')).toBeInTheDocument();
    expect(screen.queryByText(/1,200 CUP/)).not.toBeInTheDocument();
  });
});
