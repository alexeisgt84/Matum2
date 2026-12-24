import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  buildAdDestination,
  buildDefaultProductAdSubtitle,
  buildProductAdInput,
  computeAdCtr,
  fetchPromotedProductIdsForCatalog,
  filterAdsForPlacement,
  formatAdProductPrice,
  getDisplayAdSubtitle,
  isAdCurrentlyActive,
  normalizeAdRow,
  resolveAdStatus,
  shouldShowAdsForContext,
} from '../ads';
import { supabase } from '../supabase';
import type { Ad, PromoteProductCandidate } from '../../types/ad';

const createSampleAd = (overrides: Partial<Ad> = {}): Ad => ({
  id: 'ad-1',
  title: 'Promo Especial',
  subtitle: 'Descuento del 20%',
  image_url: null,
  cta_label: 'Ver oferta',
  badge_text: 'Patrocinado',
  format: 'banner',
  destination_type: 'whatsapp',
  whatsapp_phone: '51234567',
  whatsapp_message: 'Hola, vi el anuncio',
  product_url: null,
  target_catalog_id: null,
  target_product_id: null,
  show_in_store: true,
  show_in_product: true,
  show_in_directory: true,
  priority: 10,
  is_active: true,
  starts_at: null,
  ends_at: null,
  impressions_count: 100,
  clicks_count: 5,
  created_by: 'admin-1',
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
  ...overrides,
});

describe('lib/ads - visibilidad, programación, destinos y métricas', () => {
  describe('shouldShowAdsForContext', () => {
    it('oculta anuncios en vista previa embebida', () => {
      expect(
        shouldShowAdsForContext({
          placement: 'store',
          user: null,
          catalog: { id: 'cat-1', user_id: 'owner-1' },
          embedded: true,
        })
      ).toBe(false);
    });

    it('oculta anuncios cuando el dueño de la tienda entra a su propia tienda o producto', () => {
      const owner = { id: 'owner-1', phone: '5355555555' };
      const catalog = { id: 'cat-1', user_id: 'owner-1' };

      expect(
        shouldShowAdsForContext({ placement: 'store', user: owner, catalog })
      ).toBe(false);

      expect(
        shouldShowAdsForContext({
          placement: 'product',
          user: owner,
          catalog,
          product: { id: 'p-1', contact_phone: null },
        })
      ).toBe(false);
    });

    it('oculta anuncios al vendedor dueño de una publicación en Marketplace', () => {
      expect(
        shouldShowAdsForContext({
          placement: 'product',
          user: { id: 'seller-2', phone: '+53 51234567' },
          catalog: { id: 'market-1', user_id: 'admin-1' },
          product: { id: 'p-1', contact_phone: '51234567' },
        })
      ).toBe(false);
    });

    it('muestra anuncios a compradores anónimos, clientes y vendedores visitando otra tienda', () => {
      const catalog = { id: 'cat-1', user_id: 'owner-1' };

      expect(
        shouldShowAdsForContext({ placement: 'store', user: null, catalog })
      ).toBe(true);

      expect(
        shouldShowAdsForContext({
          placement: 'store',
          user: { id: 'other-user', phone: '5359999999' },
          catalog,
        })
      ).toBe(true);

      expect(
        shouldShowAdsForContext({
          placement: 'product',
          user: { id: 'other-user', phone: '5359999999' },
          catalog,
          product: { id: 'p-1', contact_phone: '5351111111' },
        })
      ).toBe(true);
    });
  });

  describe('resolveAdStatus e isAdCurrentlyActive', () => {
    const now = new Date('2026-12-02T12:00:00Z');

    it('identifica estados active, paused, scheduled y expired', () => {
      expect(resolveAdStatus(createSampleAd({ is_active: true }), now)).toBe('active');
      expect(resolveAdStatus(createSampleAd({ is_active: false }), now)).toBe('paused');
      expect(
        resolveAdStatus(createSampleAd({ starts_at: '2026-12-03T00:00:00Z' }), now)
      ).toBe('scheduled');
      expect(
        resolveAdStatus(createSampleAd({ ends_at: '2026-12-01T23:59:59Z' }), now)
      ).toBe('expired');
    });

    it('valida vigencia correctamente', () => {
      expect(
        isAdCurrentlyActive(
          createSampleAd({
            starts_at: '2026-12-01T00:00:00Z',
            ends_at: '2026-12-05T00:00:00Z',
          }),
          now
        )
      ).toBe(true);
      expect(
        isAdCurrentlyActive(createSampleAd({ ends_at: '2026-12-01T00:00:00Z' }), now)
      ).toBe(false);
    });
  });

  describe('buildAdDestination', () => {
    it('construye enlace wa.me con teléfono cubano normalizado y mensaje', () => {
      const dest = buildAdDestination(
        createSampleAd({
          destination_type: 'whatsapp',
          whatsapp_phone: '51234567',
          whatsapp_message: 'Hola promo',
        })
      );
      expect(dest).toEqual({
        type: 'external',
        url: 'https://wa.me/5351234567?text=Hola%20promo',
      });
    });

    it('resuelve enlaces internos de producto y absolutos de nazaar.shop', () => {
      expect(
        buildAdDestination(
          createSampleAd({
            destination_type: 'product',
            product_url: '/mi-tienda/p/prod-123',
          })
        )
      ).toEqual({
        type: 'internal',
        path: '/mi-tienda/p/prod-123',
      });

      expect(
        buildAdDestination(
          createSampleAd({
            destination_type: 'product',
            product_url: 'https://nazaar.shop/mi-tienda/p/prod-456?ref=ABC',
          })
        )
      ).toEqual({
        type: 'internal',
        path: '/mi-tienda/p/prod-456?ref=ABC',
      });

      expect(
        buildAdDestination(
          createSampleAd({
            destination_type: 'product',
            product_url: 'https://externo.com/oferta',
          })
        )
      ).toEqual({
        type: 'external',
        url: 'https://externo.com/oferta',
      });
    });
  });

  describe('filterAdsForPlacement y computeAdCtr', () => {
    it('filtra por ubicación y formato y ordena por prioridad descendente', () => {
      const now = new Date('2026-12-02T12:00:00Z');
      const list = [
        createSampleAd({ id: 'a1', priority: 1, show_in_store: true, format: 'banner' }),
        createSampleAd({ id: 'a2', priority: 20, show_in_store: true, format: 'banner' }),
        createSampleAd({ id: 'a3', priority: 50, show_in_store: false, format: 'banner' }),
        createSampleAd({ id: 'a4', priority: 30, show_in_store: true, format: 'in_feed' }),
      ];

      const storeBanners = filterAdsForPlacement(list, 'store', 'banner', now);
      expect(storeBanners.map((a) => a.id)).toEqual(['a2', 'a1']);

      const verticalList = [
        createSampleAd({ id: 'v1', priority: 2, show_in_store: true, format: 'vertical' }),
        createSampleAd({ id: 'v2', priority: 15, show_in_store: true, format: 'vertical' }),
        createSampleAd({ id: 'v3', priority: 50, show_in_store: false, format: 'vertical' }),
        createSampleAd({ id: 'v4', priority: 30, show_in_store: true, format: 'banner' }),
      ];
      const storeVerticals = filterAdsForPlacement(verticalList, 'store', 'vertical', now);
      expect(storeVerticals.map((a) => a.id)).toEqual(['v2', 'v1']);
    });

    it('excluye anuncios cuyo producto vinculado está agotado', () => {
      const now = new Date('2026-12-02T12:00:00Z');
      const list = [
        createSampleAd({ id: 'available', show_in_store: true, product_is_out_of_stock: false }),
        createSampleAd({ id: 'out', show_in_store: true, product_is_out_of_stock: true }),
      ];

      const visible = filterAdsForPlacement(list, 'store', 'banner', now);
      expect(visible.map((a) => a.id)).toEqual(['available']);
    });

    it('calcula el CTR porcentual correctamente', () => {
      expect(computeAdCtr(0, 0)).toBe(0);
      expect(computeAdCtr(200, 15)).toBe(7.5);
    });
  });

  describe('buildDefaultProductAdSubtitle, buildProductAdInput y fetchPromotedProductIdsForCatalog', () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });

    const sampleCandidate: PromoteProductCandidate = {
      id: 'prod-10',
      name: 'Cafetera Italiana',
      description: 'Cafetera de aluminio para 6 tazas',
      price: 2500,
      currency: 'CUP',
      imagen_url: 'https://cdn.test/cafetera.jpg',
      catalog_id: 'cat-99',
      catalog_name: 'Hogar Habana',
      catalog_slug: 'hogar-habana',
      is_public: true,
    };

    it('genera subtítulo por defecto solo con el nombre de la tienda, o descripción / null como fallback', () => {
      expect(buildDefaultProductAdSubtitle(sampleCandidate)).toBe('Hogar Habana');
      expect(buildDefaultProductAdSubtitle(sampleCandidate)).not.toContain('CUP');
      expect(buildDefaultProductAdSubtitle(sampleCandidate)).not.toContain('2,500');

      expect(
        buildDefaultProductAdSubtitle({
          ...sampleCandidate,
          catalog_name: '   ',
          description: 'Producto artesanal hecho a mano',
        })
      ).toBe('Producto artesanal hecho a mano');

      expect(
        buildDefaultProductAdSubtitle({
          ...sampleCandidate,
          catalog_name: '',
          description: null,
        })
      ).toBeNull();
    });

    it('normaliza el precio en vivo desde target_product (objeto o arreglo) y limpia prefijos legados', () => {
      const normalizedFromObject = normalizeAdRow({
        ...createSampleAd({ destination_type: 'product', target_product_id: 'prod-10' }),
        subtitle: '2,500 CUP · Hogar Habana',
        target_product: { price: 3100, currency: 'CUP' },
      });
      expect(normalizedFromObject.product_price).toBe(3100);
      expect(normalizedFromObject.product_currency).toBe('CUP');
      expect('target_product' in normalizedFromObject).toBe(false);
      expect(formatAdProductPrice(normalizedFromObject)).toContain('3');
      expect(formatAdProductPrice(normalizedFromObject)).toContain('CUP');
      expect(getDisplayAdSubtitle(normalizedFromObject)).toBe('Hogar Habana');

      const normalizedFromArray = normalizeAdRow({
        ...createSampleAd({ destination_type: 'product', target_product_id: 'prod-11' }),
        subtitle: '45 USD · Tech Store',
        target_product: [{ price: 60, currency: 'USD' }],
      });
      expect(normalizedFromArray.product_price).toBe(60);
      expect(normalizedFromArray.product_currency).toBe('USD');
      expect(formatAdProductPrice(normalizedFromArray)).toBe('60 USD');
      expect(getDisplayAdSubtitle(normalizedFromArray)).toBe('Tech Store');

      const withoutLivePrice = createSampleAd({
        subtitle: '2,500 CUP · Hogar Habana',
        product_price: null,
        product_currency: null,
      });
      expect(formatAdProductPrice(withoutLivePrice)).toBeNull();
      expect(getDisplayAdSubtitle(withoutLivePrice)).toBe('2,500 CUP · Hogar Habana');
    });

    it('construye AdFormInput apuntando al producto en /slug/p/id', () => {
      const input = buildProductAdInput(sampleCandidate, {
        format: 'in_feed',
        badge_text: 'Recomendado',
        cta_label: 'Comprar ya',
        titleOverride: 'Cafetera en oferta',
        subtitleOverride: 'Envío rápido',
        show_in_store: true,
        show_in_product: false,
        show_in_directory: true,
        priority: 15,
        is_active: true,
        starts_at: null,
        ends_at: null,
      });

      expect(input).toMatchObject({
        title: 'Cafetera en oferta',
        subtitle: 'Envío rápido',
        image_url: 'https://cdn.test/cafetera.jpg',
        cta_label: 'Comprar ya',
        badge_text: 'Recomendado',
        format: 'in_feed',
        destination_type: 'product',
        whatsapp_phone: null,
        whatsapp_message: null,
        product_url: '/hogar-habana/p/prod-10',
        target_catalog_id: 'cat-99',
        target_product_id: 'prod-10',
        show_in_store: true,
        show_in_product: false,
        show_in_directory: true,
        priority: 15,
        is_active: true,
      });
    });

    it('obtiene IDs promocionados para un catálogo y tolera mocks parciales', async () => {
      const notFn = vi.fn().mockResolvedValue({
        data: [{ target_product_id: 'p1' }, { target_product_id: 'p2' }, { target_product_id: null }],
        error: null,
      });
      const eqFn = vi.fn().mockReturnValue({ not: notFn });
      const selectFn = vi.fn().mockReturnValue({ eq: eqFn });
      vi.spyOn(supabase, 'from').mockReturnValue({ select: selectFn } as any);

      const ids = await fetchPromotedProductIdsForCatalog('cat-99');
      expect(Array.from(ids)).toEqual(['p1', 'p2']);

      // Mock parcial sin `.not`
      vi.spyOn(supabase, 'from').mockReturnValue({
        select: vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({}) }),
      } as any);
      const emptyIds = await fetchPromotedProductIdsForCatalog('cat-99');
      expect(emptyIds.size).toBe(0);
    });

    it('marca product_is_out_of_stock en normalizeAdRow según is_out_of_stock o stock_status', () => {
      const outByFlag = normalizeAdRow({
        ...createSampleAd({ destination_type: 'product', target_product_id: 'prod-1' }),
        target_product: { price: 100, currency: 'USD', is_out_of_stock: true, stock_status: 'available' },
      });
      expect(outByFlag.product_is_out_of_stock).toBe(true);

      const outByStatus = normalizeAdRow({
        ...createSampleAd({ destination_type: 'product', target_product_id: 'prod-2' }),
        target_product: [{ price: 200, currency: 'CUP', is_out_of_stock: false, stock_status: 'out_of_stock' }],
      });
      expect(outByStatus.product_is_out_of_stock).toBe(true);

      const available = normalizeAdRow({
        ...createSampleAd({ destination_type: 'product', target_product_id: 'prod-3' }),
        target_product: { price: 300, currency: 'CUP', is_out_of_stock: false, stock_status: 'available' },
      });
      expect(available.product_is_out_of_stock).toBe(false);

      const withoutProduct = normalizeAdRow(createSampleAd({ destination_type: 'whatsapp', target_product_id: null }));
      expect(withoutProduct.product_is_out_of_stock).toBe(false);
    });
  });
});
