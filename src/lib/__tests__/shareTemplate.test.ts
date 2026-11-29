import { describe, it, expect } from 'vitest';
import {
  formatMultiProductShareText,
  formatProductShareText,
  getProductSharePriceInfo,
} from '../shareTemplate';

describe('formatProductShareText', () => {
  const baseParams = {
    productName: 'Zapatilla Pro',
    productDescription: 'Muy cómoda para correr',
    priceText: '2500 CUP',
    currencyText: '',
    catalogName: 'Mi Tienda',
    contactNumber: '5355555555',
    productUrl: 'https://nazaar.shop/mi-tienda/p/p1?ref=PROMO',
    storeUrl: 'https://nazaar.shop/mi-tienda?ref=PROMO',
  };

  it('no inserta ningún enlace si la plantilla del usuario no incluye etiquetas de URL', () => {
    const result = formatProductShareText({
      ...baseParams,
      shareTemplate: '🔥 *{product_name}* a solo {product_price}\n\n{product_description}\n\nTienda: {catalog_name}',
    });

    expect(result).toBe('🔥 *Zapatilla Pro* a solo 2500 CUP\n\nMuy cómoda para correr\n\nTienda: Mi Tienda');
    expect(result).not.toContain('https://');
    expect(result).not.toContain('nazaar.shop');
  });

  it('inserta el enlace del producto exactamente una vez cuando la plantilla usa {product_url} o {product_referral_url}', () => {
    const withProductUrl = formatProductShareText({
      ...baseParams,
      shareTemplate: '*{product_name}* · {product_price}\n🔗 {product_url}',
    });

    expect(withProductUrl).toBe('*Zapatilla Pro* · 2500 CUP\n🔗 https://nazaar.shop/mi-tienda/p/p1?ref=PROMO');
    expect(withProductUrl.match(/nazaar\.shop/g)).toHaveLength(1);

    const withReferralTag = formatProductShareText({
      ...baseParams,
      shareTemplate: '*{product_name}*\n{product_referral_url}',
    });

    expect(withReferralTag).toBe('*Zapatilla Pro*\nhttps://nazaar.shop/mi-tienda/p/p1?ref=PROMO');
  });

  it('inserta el enlace de la tienda (no del producto) cuando la plantilla usa {store_url}', () => {
    const result = formatProductShareText({
      ...baseParams,
      shareTemplate: '*{product_name}*\nVisita la tienda: {store_url}',
    });

    expect(result).toBe('*Zapatilla Pro*\nVisita la tienda: https://nazaar.shop/mi-tienda?ref=PROMO');
    expect(result).not.toContain('/p/p1');
  });

  it('genera nombre, precio y descripción sin inyectar enlaces automáticamente cuando no hay shareTemplate', () => {
    const result = formatProductShareText({
      ...baseParams,
      priceText: '2500',
      currencyText: 'CUP',
      shareTemplate: null,
    });

    expect(result).toBe('*Zapatilla Pro*\n\nPrecio: 2500 CUP\n\nMuy cómoda para correr');
    expect(result).not.toContain('https://');
    expect(result).not.toContain('nazaar.shop');
  });
});

describe('formatMultiProductShareText', () => {
  const sampleItems = [
    {
      name: 'Zapatilla Pro',
      description: 'Muy cómoda para correr',
      priceText: '2,500',
      currencyText: 'CUP',
    },
    {
      name: 'Camiseta DryFit',
      description: '',
      priceText: '15',
      currencyText: 'USD',
    },
  ];

  it('reemplaza {products_list}, {product_list}, {products_count}, {catalog_name}, {contact_number} y {store_url}', () => {
    const result = formatMultiProductShareText({
      multiShareTemplate:
        '🔥 *{catalog_name}* ({products_count} productos)\n\n{products_list}\n\n📞 {contact_number}\n🔗 {store_url}',
      products: sampleItems,
      catalogName: 'Mi Tienda',
      contactNumber: '5355555555',
      storeUrl: 'https://nazaar.shop/mi-tienda?ref=PROMO',
    });

    expect(result).toBe(
      '🔥 *Mi Tienda* (2 productos)\n\n' +
        '🛍️ *Zapatilla Pro*\n💵 2,500 CUP\nMuy cómoda para correr\n\n' +
        '🛍️ *Camiseta DryFit*\n💵 15 USD\n\n' +
        '📞 5355555555\n🔗 https://nazaar.shop/mi-tienda?ref=PROMO'
    );

    const withSingularTag = formatMultiProductShareText({
      multiShareTemplate: '{product_list}',
      products: [sampleItems[0]],
    });
    expect(withSingularTag).toBe('🛍️ *Zapatilla Pro*\n💵 2,500 CUP\nMuy cómoda para correr');
  });

  it('no inserta store_url si la plantilla no incluye {store_url}', () => {
    const result = formatMultiProductShareText({
      multiShareTemplate: 'Catálogo *{catalog_name}*:\n\n{products_list}',
      products: sampleItems,
      catalogName: 'Mi Tienda',
      storeUrl: 'https://nazaar.shop/mi-tienda',
    });

    expect(result).not.toContain('https://');
    expect(result).not.toContain('nazaar.shop');
  });

  it('genera solo la lista de productos sin URLs cuando multiShareTemplate es null o vacío', () => {
    const withNull = formatMultiProductShareText({
      multiShareTemplate: null,
      products: sampleItems,
      catalogName: 'Mi Tienda',
      storeUrl: 'https://nazaar.shop/mi-tienda',
    });
    const withEmpty = formatMultiProductShareText({
      multiShareTemplate: '   ',
      products: sampleItems,
      catalogName: 'Mi Tienda',
      storeUrl: 'https://nazaar.shop/mi-tienda',
    });

    const expected =
      '🛍️ *Zapatilla Pro*\n💵 2,500 CUP\nMuy cómoda para correr\n\n' +
      '🛍️ *Camiseta DryFit*\n💵 15 USD';
    expect(withNull).toBe(expected);
    expect(withEmpty).toBe(expected);
    expect(withNull).not.toContain('nazaar.shop');
  });
});

describe('getProductSharePriceInfo', () => {
  const product = {
    price: 10,
    currency: 'USD',
    price_usd: 10,
    price_cup: 3500,
  };

  it('devuelve Consultar cuando el precio es null', () => {
    expect(getProductSharePriceInfo({ price: null, currency: 'CUP' })).toEqual({
      priceText: 'Consultar',
      currencyText: '',
    });
  });

  it('respeta los modos original, usd, cup y both para planes con dualidad y usa original en plan free', () => {
    expect(
      getProductSharePriceInfo(product, { ownerPlan: 'free', displayCurrency: 'cup' })
    ).toEqual({
      priceText: (10).toLocaleString(),
      currencyText: 'USD',
    });

    expect(
      getProductSharePriceInfo(product, { ownerPlan: 'pro', displayCurrency: 'original' })
    ).toEqual({
      priceText: (10).toLocaleString(),
      currencyText: 'USD',
    });

    expect(
      getProductSharePriceInfo(product, { ownerPlan: 'pro', displayCurrency: 'usd' })
    ).toEqual({
      priceText: (10).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 }),
      currencyText: 'USD',
    });

    expect(
      getProductSharePriceInfo(product, { ownerPlan: 'pro', displayCurrency: 'cup' })
    ).toEqual({
      priceText: (3500).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 }),
      currencyText: 'CUP',
    });

    expect(
      getProductSharePriceInfo(product, { ownerPlan: 'pro', displayCurrency: 'both' })
    ).toEqual({
      priceText: `${(10).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })} USD / ${(3500).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`,
      currencyText: 'CUP',
    });
  });
});
