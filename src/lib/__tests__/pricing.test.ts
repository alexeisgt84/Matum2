import { describe, expect, it } from 'vitest';
import {
  CONSULT_PRICE_LABEL,
  buildPricingContext,
  calculateProductProfitability,
  getCartTotals,
  getPriceParts,
  getPriceText,
  getUnifiedTotal,
} from '../pricing';
import type { CartItem, PublicProduct } from '../../types/store';

const baseProduct: PublicProduct = {
  id: 'p1',
  name: 'Café Molido 250g',
  description: null,
  price: 1000,
  currency: 'CUP',
  imagen_url: null,
  is_out_of_stock: false,
  stock_status: 'in_stock',
};

describe('pricing (tiendas públicas)', () => {
  it('muestra "Consultar precio" cuando price es null', () => {
    const ctx = buildPricingContext({ display_currency: 'both', usd_to_cup_rate: 300 }, 'pro');
    expect(getPriceParts({ ...baseProduct, price: null }, ctx)).toBeNull();
    expect(getPriceText({ ...baseProduct, price: null }, ctx)).toBe(CONSULT_PRICE_LABEL);
  });

  it('ignora la dualidad de moneda cuando el vendedor está en plan free', () => {
    const ctx = buildPricingContext(
      { display_currency: 'usd', cup_to_usd_rate: 0.01, usd_to_cup_rate: 100 },
      'free'
    );
    const parts = getPriceParts(baseProduct, ctx);
    expect(parts?.main).toContain('CUP');
    expect(parts?.secondary).toBeUndefined();
  });

  it('calcula moneda principal y equivalente en modo "both" para planes de pago', () => {
    const ctx = buildPricingContext(
      { display_currency: 'both', cup_to_usd_rate: 0.01, usd_to_cup_rate: 100 },
      'pro'
    );
    const parts = getPriceParts(baseProduct, ctx, 2);
    expect(parts?.main).toMatch(/2[.,\s]?000 CUP/);
    expect(parts?.secondary).toBe('20 USD');
  });

  it('suma los totales del carrito según la moneda configurada y el total unificado para pedido mínimo', () => {
    const cart: CartItem[] = [
      { product: baseProduct, quantity: 2 }, // 2000 CUP
      {
        product: { ...baseProduct, id: 'p2', price: 10, currency: 'USD' },
        quantity: 1,
      },
    ];
    const ctx = buildPricingContext(
      { display_currency: 'both', cup_to_usd_rate: 0.01, usd_to_cup_rate: 100 },
      'pro'
    );

    const totals = getCartTotals(cart, ctx);
    expect(totals.USD).toBeCloseTo(30);
    expect(totals.CUP).toBeCloseTo(3000);

    const unifiedCup = getUnifiedTotal(cart, 'CUP', { usdToCup: 100, cupToUsd: 0.01 });
    expect(unifiedCup).toBe(3000);
  });
});

describe('calculateProductProfitability', () => {
  it('calcula ganancia positiva, margen y descuento máximo correctamente', () => {
    const res = calculateProductProfitability({
      price: 100,
      basePrice: 70,
      currency: 'USD',
    });
    expect(res).not.toBeNull();
    expect(res).toMatchObject({
      sellPrice: 100,
      basePrice: 70,
      currency: 'USD',
      profit: 30,
      marginPercent: 30,
      markupPercent: 42.86,
      maxDiscountAmount: 30,
      maxDiscountPercent: 30,
      minBreakEvenPrice: 70,
      status: 'profit',
    });
  });

  it('detecta punto de equilibrio cuando precio es igual al costo base', () => {
    const res = calculateProductProfitability({
      price: 50,
      basePrice: 50,
      currency: 'usd',
    });
    expect(res).toMatchObject({
      profit: 0,
      marginPercent: 0,
      markupPercent: 0,
      maxDiscountAmount: 0,
      maxDiscountPercent: 0,
      minBreakEvenPrice: 50,
      currency: 'USD',
      status: 'breakeven',
    });
  });

  it('detecta pérdida cuando el precio es menor al costo base', () => {
    const res = calculateProductProfitability({
      price: 40,
      basePrice: 50,
      currency: 'USD',
    });
    expect(res).toMatchObject({
      profit: -10,
      marginPercent: -25,
      markupPercent: -20,
      maxDiscountAmount: 0,
      maxDiscountPercent: 0,
      minBreakEvenPrice: 50,
      status: 'loss',
    });
  });

  it('maneja precio base 0 devolviendo markupPercent null y margen 100%', () => {
    const res = calculateProductProfitability({
      price: 25,
      basePrice: 0,
      currency: 'USD',
    });
    expect(res).toMatchObject({
      profit: 25,
      marginPercent: 100,
      markupPercent: null,
      maxDiscountAmount: 25,
      maxDiscountPercent: 100,
      minBreakEvenPrice: 0,
      status: 'profit',
    });
  });

  it('devuelve null con entradas vacías, nulas o inválidas', () => {
    expect(calculateProductProfitability({ price: '', basePrice: 10 })).toBeNull();
    expect(calculateProductProfitability({ price: 100, basePrice: '' })).toBeNull();
    expect(calculateProductProfitability({ price: null, basePrice: 10 })).toBeNull();
    expect(calculateProductProfitability({ price: 100, basePrice: undefined })).toBeNull();
    expect(calculateProductProfitability({ price: 0, basePrice: 10 })).toBeNull();
    expect(calculateProductProfitability({ price: 100, basePrice: -5 })).toBeNull();
    expect(calculateProductProfitability({ price: 'abc', basePrice: 10 })).toBeNull();
  });

  it('calcula ganancia neta y margen neto con comisión en la misma moneda y en moneda distinta', () => {
    const sameCurr = calculateProductProfitability({
      price: 100,
      basePrice: 70,
      currency: 'USD',
      commissionAmount: 10,
      commissionCurrency: 'USD',
    });
    expect(sameCurr).toMatchObject({
      commissionInProductCurrency: 10,
      netProfitAfterCommission: 20,
      netMaxDiscountAmount: 20,
      netMaxDiscountPercent: 20,
      minPriceWithCommission: 80,
    });

    const diffCurrCupToUsd = calculateProductProfitability({
      price: 100,
      basePrice: 70,
      currency: 'USD',
      commissionAmount: 3000,
      commissionCurrency: 'CUP',
      cupToUsdRate: 0.005,
    });
    expect(diffCurrCupToUsd).toMatchObject({
      commissionInProductCurrency: 15,
      netProfitAfterCommission: 15,
      netMaxDiscountAmount: 15,
      netMaxDiscountPercent: 15,
      minPriceWithCommission: 85,
    });

    const diffCurrUsdToCup = calculateProductProfitability({
      price: 5000,
      basePrice: 3000,
      currency: 'CUP',
      commissionAmount: 2,
      commissionCurrency: 'USD',
      usdToCupRate: 300,
    });
    expect(diffCurrUsdToCup).toMatchObject({
      commissionInProductCurrency: 600,
      netProfitAfterCommission: 1400,
      netMaxDiscountAmount: 1400,
      netMaxDiscountPercent: 28,
      minPriceWithCommission: 3600,
    });
  });
});
