// Lógica centralizada de precios para las tiendas públicas.
// Sustituye las implementaciones duplicadas que existían en PublicCatalogPage y PublicProductPage.

import type { CartItem, DisplayCurrency } from '../types/store';

export interface PricingContext {
  /** Plan del vendedor. Los usuarios "free" no tienen dualidad de moneda. */
  plan: string;
  displayCurrency?: DisplayCurrency | null;
  usdToCupRate?: number | null;
  cupToUsdRate?: number | null;
}

export interface PriceableProduct {
  price: number | null;
  currency: string;
  price_cup?: number | null;
  price_usd?: number | null;
}

export interface PriceParts {
  /** Precio principal formateado, p. ej. "1 250 CUP" */
  main: string;
  /** Precio secundario (sólo en modo "both"), p. ej. "5 USD" */
  secondary?: string;
}

export const CONSULT_PRICE_LABEL = 'Consultar precio';

interface CatalogPricingFields {
  display_currency?: DisplayCurrency | null;
  usd_to_cup_rate?: number | null;
  cup_to_usd_rate?: number | null;
}

export const buildPricingContext = (
  catalog: CatalogPricingFields | null | undefined,
  plan: string
): PricingContext => ({
  plan,
  displayCurrency: catalog?.display_currency ?? 'original',
  usdToCupRate: catalog?.usd_to_cup_rate ?? null,
  cupToUsdRate: catalog?.cup_to_usd_rate ?? null,
});

export const hasCurrencyDuality = (plan: string | null | undefined) => !!plan && plan !== 'free';

export const getEffectiveDisplayCurrency = (ctx: PricingContext): DisplayCurrency =>
  hasCurrencyDuality(ctx.plan) ? ctx.displayCurrency || 'original' : 'original';

export const formatAmount = (value: number) =>
  value.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 });

const getRates = (ctx: PricingContext) => ({
  usdToCup: Number(ctx.usdToCupRate) || 1.0,
  cupToUsd: Number(ctx.cupToUsdRate) || 1.0,
});

/** Precio unitario del producto expresado en USD y en CUP. */
export const resolveUnitPrices = (product: PriceableProduct, ctx: PricingContext) => {
  const price = Number(product.price) || 0;
  const { usdToCup, cupToUsd } = getRates(ctx);
  const usd =
    product.price_usd !== null && product.price_usd !== undefined
      ? Number(product.price_usd)
      : product.currency === 'USD'
        ? price
        : price * cupToUsd;
  const cup =
    product.price_cup !== null && product.price_cup !== undefined
      ? Number(product.price_cup)
      : product.currency === 'CUP'
        ? price
        : price * usdToCup;
  return { usd, cup };
};

/**
 * Devuelve las partes del precio a mostrar (para `qty` unidades),
 * o `null` si el producto no tiene precio ("Consultar precio").
 */
export const getPriceParts = (
  product: PriceableProduct,
  ctx: PricingContext,
  qty = 1
): PriceParts | null => {
  if (product.price === null || product.price === undefined) return null;

  const mode = getEffectiveDisplayCurrency(ctx);
  const original = `${formatAmount(Number(product.price) * qty)} ${product.currency}`;
  if (mode === 'original') return { main: original };

  const { usd, cup } = resolveUnitPrices(product, ctx);
  const usdText = `${formatAmount(usd * qty)} USD`;
  const cupText = `${formatAmount(cup * qty)} CUP`;

  switch (mode) {
    case 'usd':
      return { main: usdText };
    case 'cup':
      return { main: cupText };
    case 'both':
      return product.currency === 'USD'
        ? { main: usdText, secondary: cupText }
        : { main: cupText, secondary: usdText };
    default:
      return { main: original };
  }
};

/** Precio como texto plano (para mensajes de WhatsApp, compartir, etc.). */
export const getPriceText = (product: PriceableProduct, ctx: PricingContext, qty = 1): string => {
  const parts = getPriceParts(product, ctx, qty);
  if (!parts) return CONSULT_PRICE_LABEL;
  return parts.secondary ? `${parts.main} / ${parts.secondary}` : parts.main;
};

/** Totales del carrito agrupados por moneda según el modo de visualización. */
export const getCartTotals = (cart: CartItem[], ctx: PricingContext): Record<string, number> => {
  const mode = getEffectiveDisplayCurrency(ctx);
  const totals: Record<string, number> = {};

  if (mode === 'original') {
    cart.forEach(item => {
      const currency = item.product.currency || 'CUP';
      const price = Number(item.product.price) || 0;
      totals[currency] = (totals[currency] || 0) + price * item.quantity;
    });
    return totals;
  }

  let totalUsd = 0;
  let totalCup = 0;
  cart.forEach(item => {
    const { usd, cup } = resolveUnitPrices(item.product, ctx);
    totalUsd += usd * item.quantity;
    totalCup += cup * item.quantity;
  });

  if (mode === 'usd' || mode === 'both') totals['USD'] = totalUsd;
  if (mode === 'cup' || mode === 'both') totals['CUP'] = totalCup;
  return totals;
};

/** Total del carrito convertido a la moneda del monto mínimo de pedido. */
export const getUnifiedTotal = (
  cart: CartItem[],
  minCurrency: string,
  rates: { usdToCup?: number | null; cupToUsd?: number | null }
): number => {
  const usdToCup = rates.usdToCup || 1.0;
  const cupToUsd = rates.cupToUsd || 1.0;

  return cart.reduce((total, item) => {
    const prodCurrency = item.product.currency || 'CUP';
    const subtotal = (Number(item.product.price) || 0) * item.quantity;
    if (prodCurrency === minCurrency) return total + subtotal;
    if (minCurrency === 'CUP' && prodCurrency === 'USD') return total + subtotal * usdToCup;
    if (minCurrency === 'USD' && prodCurrency === 'CUP') return total + subtotal * cupToUsd;
    return total + subtotal;
  }, 0);
};

export interface PriceDropSavings {
  originalMain: string;
  savedMain: string;
  percent: number;
}

const parseFormattedAmount = (text: string): { amount: number; currency: string } | null => {
  const trimmed = text.trim();
  const lastSpace = trimmed.lastIndexOf(' ');
  if (lastSpace <= 0) return null;

  const numPart = trimmed.slice(0, lastSpace).trim();
  const currency = trimmed.slice(lastSpace + 1).trim();
  if (!currency) return null;

  // Normaliza separadores comunes de miles/decimales
  const hasComma = numPart.includes(',');
  const hasDot = numPart.includes('.');
  let normalized = numPart.replace(/\s+/g, '');
  if (hasComma && hasDot) {
    normalized =
      normalized.lastIndexOf(',') > normalized.lastIndexOf('.')
        ? normalized.replace(/\./g, '').replace(',', '.')
        : normalized.replace(/,/g, '');
  } else if (hasComma) {
    const parts = normalized.split(',');
    normalized = parts[parts.length - 1]?.length === 3 ? normalized.replace(/,/g, '') : normalized.replace(',', '.');
  }

  const amount = Number(normalized);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return { amount, currency };
};

/**
 * Calcula el precio anterior tachado y el ahorro visible a partir del precio actual
 * mostrado y el porcentaje de rebaja vigente.
 */
export const getPriceDropSavings = (
  parts: PriceParts | null,
  product: Pick<PriceableProduct, 'price' | 'currency'>,
  dropPercent: number | null | undefined
): PriceDropSavings | null => {
  if (!parts || dropPercent === null || dropPercent === undefined) return null;

  const pct = Math.round(Number(dropPercent));
  if (!Number.isFinite(pct) || pct < 1 || pct >= 100) return null;

  const parsed = parseFormattedAmount(parts.main);
  if (!parsed) return null;

  const baseCurrency = (product.currency || 'USD').trim().toUpperCase();
  const currentAmount =
    parsed.currency.toUpperCase() === baseCurrency &&
    product.price !== null &&
    product.price !== undefined &&
    Number(product.price) > 0
      ? Number(product.price)
      : parsed.amount;

  const originalRaw = currentAmount / (1 - pct / 100);
  const originalAmount = Math.round(originalRaw * 100) / 100;
  const savedAmount = Math.max(0, Math.round((originalAmount - currentAmount) * 100) / 100);

  if (savedAmount <= 0) return null;

  return {
    originalMain: `${formatAmount(originalAmount)} ${parsed.currency}`,
    savedMain: `${formatAmount(savedAmount)} ${parsed.currency}`,
    percent: pct,
  };
};

export type ProfitabilityStatus = 'profit' | 'breakeven' | 'loss';

export interface ProfitabilityInput {
  price: number | string | null | undefined;
  basePrice: number | string | null | undefined;
  currency?: string | null;
  commissionAmount?: number | string | null;
  commissionCurrency?: string | null;
  usdToCupRate?: number | null;
  cupToUsdRate?: number | null;
}

export interface ProductProfitability {
  sellPrice: number;
  basePrice: number;
  currency: string;
  /** Ganancia bruta por unidad (sellPrice - basePrice). Negativa si hay pérdida. */
  profit: number;
  /** Margen sobre precio de venta (%). Coincide con el descuento máximo (%) posible sin perder. */
  marginPercent: number;
  /** Rentabilidad / recargo sobre costo (%). null si basePrice === 0. */
  markupPercent: number | null;
  /** Monto máximo que se puede rebajar el precio sin perder dinero (>= 0). */
  maxDiscountAmount: number;
  /** Porcentaje máximo que se puede rebajar el precio sin perder dinero (>= 0). */
  maxDiscountPercent: number;
  /** Precio mínimo sin pérdida (= basePrice). */
  minBreakEvenPrice: number;
  status: ProfitabilityStatus;
  /** Datos netos si el producto tiene comisión de afiliado convertible a la moneda del producto. */
  commissionInProductCurrency?: number | null;
  netProfitAfterCommission?: number | null;
  netMaxDiscountAmount?: number | null;
  netMaxDiscountPercent?: number | null;
  minPriceWithCommission?: number | null;
}

const parseOptionalFiniteNumber = (value: number | string | null | undefined): number | null => {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
};

const round2 = (n: number): number => Math.round(n * 100) / 100;

/**
 * Calcula ganancia por venta y margen de operación para bajar el precio a partir
 * del precio de venta y el precio base (costo privado).
 */
export const calculateProductProfitability = (
  input: ProfitabilityInput
): ProductProfitability | null => {
  const sellPrice = parseOptionalFiniteNumber(input.price);
  const costPrice = parseOptionalFiniteNumber(input.basePrice);

  if (sellPrice === null || costPrice === null || sellPrice <= 0 || costPrice < 0) {
    return null;
  }

  const prodCurr = (input.currency || 'USD').trim().toUpperCase();
  const profit = round2(sellPrice - costPrice);
  const marginPercent = round2((profit / sellPrice) * 100);
  const markupPercent = costPrice > 0 ? round2((profit / costPrice) * 100) : null;
  const maxDiscountAmount = Math.max(0, profit);
  const maxDiscountPercent = profit > 0 ? round2((profit / sellPrice) * 100) : 0;
  const minBreakEvenPrice = round2(costPrice);
  const status: ProfitabilityStatus =
    profit > 0 ? 'profit' : profit < 0 ? 'loss' : 'breakeven';

  const result: ProductProfitability = {
    sellPrice: round2(sellPrice),
    basePrice: round2(costPrice),
    currency: prodCurr,
    profit,
    marginPercent,
    markupPercent,
    maxDiscountAmount,
    maxDiscountPercent,
    minBreakEvenPrice,
    status,
  };

  const rawCommission = parseOptionalFiniteNumber(input.commissionAmount);
  if (rawCommission !== null && rawCommission > 0) {
    const commCurr = (input.commissionCurrency || 'CUP').trim().toUpperCase();
    let commissionInProductCurrency: number | null = null;

    if (commCurr === prodCurr) {
      commissionInProductCurrency = round2(rawCommission);
    } else if (
      commCurr === 'USD' &&
      prodCurr === 'CUP' &&
      input.usdToCupRate &&
      Number(input.usdToCupRate) > 0
    ) {
      commissionInProductCurrency = round2(rawCommission * Number(input.usdToCupRate));
    } else if (
      commCurr === 'CUP' &&
      prodCurr === 'USD' &&
      input.cupToUsdRate &&
      Number(input.cupToUsdRate) > 0
    ) {
      commissionInProductCurrency = round2(rawCommission * Number(input.cupToUsdRate));
    }

    if (commissionInProductCurrency !== null) {
      const netProfitAfterCommission = round2(profit - commissionInProductCurrency);
      result.commissionInProductCurrency = commissionInProductCurrency;
      result.netProfitAfterCommission = netProfitAfterCommission;
      result.netMaxDiscountAmount = Math.max(0, netProfitAfterCommission);
      result.netMaxDiscountPercent =
        netProfitAfterCommission > 0 ? round2((netProfitAfterCommission / sellPrice) * 100) : 0;
      result.minPriceWithCommission = round2(costPrice + commissionInProductCurrency);
    }
  }

  return result;
};
