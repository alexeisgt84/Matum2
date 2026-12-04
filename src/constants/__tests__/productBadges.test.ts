import { describe, it, expect } from 'vitest';
import {
  PRODUCT_BADGES,
  PRICE_DROP_MAX_AGE_MS,
  normalizeBadgeId,
  normalizeProductBadges,
  getProductBadgeDefs,
  getActivePriceDropPercent,
  computePriceDropUpdate,
} from '../productBadges';

describe('productBadges constants and helpers', () => {
  it('define las 4 etiquetas comerciales con estilos distintivos y sin "featured"', () => {
    expect(PRODUCT_BADGES.map((b) => b.id)).toEqual([
      'on_sale',
      'discount',
      'new',
      'low_stock',
    ]);
    expect(PRODUCT_BADGES.map((b) => b.label)).toEqual([
      'EN OFERTA',
      'DESCUENTO',
      'NUEVO',
      'ÚLTIMAS UNIDADES',
    ]);

    const badgeClasses = new Set(PRODUCT_BADGES.map((b) => b.badgeClass));
    expect(badgeClasses.size).toBe(4);
    const foldTopClasses = new Set(PRODUCT_BADGES.map((b) => b.foldTopClass));
    expect(foldTopClasses.size).toBe(4);
  });

  it('normaliza identificadores válidos e ignora desconocidos o "featured"', () => {
    expect(normalizeBadgeId('ON_SALE')).toBe('on_sale');
    expect(normalizeBadgeId(' new ')).toBe('new');
    expect(normalizeBadgeId('featured')).toBeNull();
    expect(normalizeBadgeId('unknown')).toBeNull();
  });

  it('garantiza máximo una etiqueta por tarjeta/producto', () => {
    expect(normalizeProductBadges(['low_stock', 'on_sale', 'new'])).toEqual(['low_stock']);
    expect(normalizeProductBadges(['featured', 'discount'])).toEqual(['discount']);
    expect(normalizeProductBadges(['featured'])).toEqual([]);
    expect(normalizeProductBadges(null)).toEqual([]);
  });

  it('devuelve como máximo una definición visual activa', () => {
    const defs = getProductBadgeDefs(['discount', 'on_sale']);
    expect(defs).toHaveLength(1);
    expect(defs[0].id).toBe('discount');
  });

  it('valida la vigencia de la etiqueta de rebaja durante 48 horas', () => {
    const nowMs = Date.parse('2026-12-03T12:00:00Z');
    const expiresLater = new Date(nowMs + 1000).toISOString();
    const expiresExact = new Date(nowMs).toISOString();
    const expiredBefore = new Date(nowMs - 60_000).toISOString();

    expect(
      getActivePriceDropPercent({ price_drop_percent: 25, price_drop_expires_at: expiresLater }, nowMs)
    ).toBe(25);
    expect(
      getActivePriceDropPercent({ price_drop_percent: 25, price_drop_expires_at: expiresExact }, nowMs)
    ).toBeNull();
    expect(
      getActivePriceDropPercent({ price_drop_percent: 25, price_drop_expires_at: expiredBefore }, nowMs)
    ).toBeNull();
    expect(
      getActivePriceDropPercent({ price_drop_percent: 0, price_drop_expires_at: expiresLater }, nowMs)
    ).toBeNull();
    expect(
      getActivePriceDropPercent({ price_drop_percent: 120, price_drop_expires_at: expiresLater }, nowMs)
    ).toBeNull();
    expect(
      getActivePriceDropPercent({ price_drop_percent: 25, price_drop_expires_at: null }, nowMs)
    ).toBeNull();
  });

  it('calcula correctamente la rebaja o limpieza al cambiar el precio y moneda', () => {
    const nowMs = Date.parse('2026-12-03T12:00:00Z');
    const expectedExpiresAt = new Date(nowMs + PRICE_DROP_MAX_AGE_MS).toISOString();

    // Bajada del 25%
    expect(computePriceDropUpdate(100, 'USD', 75, 'USD', nowMs)).toEqual({
      price_drop_percent: 25,
      price_drop_expires_at: expectedExpiresAt,
    });

    // Bajada extrema limitada a 99%
    expect(computePriceDropUpdate(1000, 'CUP', 1, 'CUP', nowMs)).toEqual({
      price_drop_percent: 99,
      price_drop_expires_at: expectedExpiresAt,
    });

    // Bajada insignificante (< 0.5%) que redondea a 0%
    expect(computePriceDropUpdate(1000, 'CUP', 998, 'CUP', nowMs)).toEqual({
      price_drop_percent: null,
      price_drop_expires_at: null,
    });

    // Subida de precio limpia la etiqueta
    expect(computePriceDropUpdate(75, 'USD', 90, 'USD', nowMs)).toEqual({
      price_drop_percent: null,
      price_drop_expires_at: null,
    });

    // Mismo precio devuelve null (sin cambios)
    expect(computePriceDropUpdate(100, 'usd', 100, 'USD', nowMs)).toBeNull();

    // Cambio de moneda limpia la etiqueta
    expect(computePriceDropUpdate(100, 'USD', 75, 'CUP', nowMs)).toEqual({
      price_drop_percent: null,
      price_drop_expires_at: null,
    });

    // Precio null o 0 limpia la etiqueta
    expect(computePriceDropUpdate(100, 'USD', null, 'USD', nowMs)).toEqual({
      price_drop_percent: null,
      price_drop_expires_at: null,
    });
    expect(computePriceDropUpdate(0, 'USD', 50, 'USD', nowMs)).toEqual({
      price_drop_percent: null,
      price_drop_expires_at: null,
    });
  });

  it('prioriza REBAJA DEL X% mientras está vigente y vuelve a la etiqueta manual al expirar las 48h', () => {
    const nowMs = Date.parse('2026-12-03T12:00:00Z');
    const activeContext = {
      is_active: true,
      price_drop_percent: 30,
      price_drop_expires_at: new Date(nowMs + 60_000).toISOString(),
    };
    const expiredContext = {
      is_active: true,
      price_drop_percent: 30,
      price_drop_expires_at: new Date(nowMs - 1).toISOString(),
    };

    const activeDefs = getProductBadgeDefs(['on_sale'], activeContext, nowMs);
    expect(activeDefs).toHaveLength(1);
    expect(activeDefs[0].id).toBe('price_drop');
    expect(activeDefs[0].label).toBe('REBAJA DEL 30%');

    const fallbackDefs = getProductBadgeDefs(['on_sale'], expiredContext, nowMs);
    expect(fallbackDefs).toHaveLength(1);
    expect(fallbackDefs[0].id).toBe('on_sale');
    expect(fallbackDefs[0].label).toBe('EN OFERTA');
  });
});
