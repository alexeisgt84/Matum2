export type ProductBadgeId = 'on_sale' | 'discount' | 'new' | 'low_stock';
export type ActiveProductBadgeId = ProductBadgeId | 'price_drop';

export type ProductBadgeStyle =
  | 'default'
  | 'classic_corner'
  | 'diagonal_ribbon'
  | 'circular_seal'
  | 'top_banner'
  | 'inline_price'
  | 'bookmark_tag';

export interface ProductBadgeStyleOption {
  id: ProductBadgeStyle;
  name: string;
  subtitle: string;
}

export const PRODUCT_BADGE_STYLES: readonly ProductBadgeStyleOption[] = [
  { id: 'default', name: 'Clásico Matum', subtitle: 'Triángulo y pliegue 3D' },
  { id: 'classic_corner', name: 'Esquina Clásica', subtitle: 'Píldora flotante' },
  { id: 'diagonal_ribbon', name: 'Cinta Diagonal', subtitle: 'Banda en esquina' },
  { id: 'circular_seal', name: 'Sello Circular', subtitle: 'Sticker flotante' },
  { id: 'top_banner', name: 'Franja Superior', subtitle: 'Barra promocional' },
  { id: 'inline_price', name: 'Integrada al Precio', subtitle: 'Imagen limpia' },
  { id: 'bookmark_tag', name: 'Etiqueta Colgante', subtitle: 'Marcador vertical' },
] as const;

const VALID_BADGE_STYLES = new Set<ProductBadgeStyle>(PRODUCT_BADGE_STYLES.map((s) => s.id));

/**
 * Normaliza un estilo de etiqueta de tienda al valor soportado o 'default'.
 */
export function normalizeBadgeStyle(raw?: string | null): ProductBadgeStyle {
  if (typeof raw !== 'string') return 'default';
  const cleaned = raw.trim().toLowerCase() as ProductBadgeStyle;
  return VALID_BADGE_STYLES.has(cleaned) ? cleaned : 'default';
}

export interface ProductBadgeDefinition {
  id: ProductBadgeId;
  label: string;
  description: string;
  badgeClass: string;
  foldTopClass: string;
  dotClass: string;
  inlineClass: string;
  chipActiveClass: string;
}

export interface ActiveProductBadgeDefinition extends Omit<ProductBadgeDefinition, 'id'> {
  id: ActiveProductBadgeId;
  percent?: number;
}

export const PRODUCT_BADGES: readonly ProductBadgeDefinition[] = [
  {
    id: 'on_sale',
    label: 'EN OFERTA',
    description: 'Para productos que forman parte de una promoción especial.',
    badgeClass: 'bg-red-600 text-white border-red-700/40',
    foldTopClass: 'border-b-red-900',
    dotClass: 'bg-red-600',
    inlineClass: 'bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30',
    chipActiveClass: 'bg-red-500/15 border-red-500/50 text-red-600 dark:text-red-400',
  },
  {
    id: 'discount',
    label: 'DESCUENTO',
    description: 'Para productos cuyo precio ha sido reducido.',
    badgeClass: 'bg-emerald-700 text-white border-emerald-800/40',
    foldTopClass: 'border-b-emerald-950',
    dotClass: 'bg-emerald-700',
    inlineClass: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
    chipActiveClass: 'bg-emerald-500/15 border-emerald-500/50 text-emerald-700 dark:text-emerald-400',
  },
  {
    id: 'new',
    label: 'NUEVO',
    description: 'Para productos recién incorporados al catálogo.',
    badgeClass: 'bg-slate-800 text-white border-slate-900/40',
    foldTopClass: 'border-b-slate-950',
    dotClass: 'bg-slate-700',
    inlineClass: 'bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/30',
    chipActiveClass: 'bg-slate-500/15 border-slate-500/50 text-slate-700 dark:text-slate-200',
  },
  {
    id: 'low_stock',
    label: 'ÚLTIMAS UNIDADES',
    description: 'Para productos con pocas existencias disponibles.',
    badgeClass: 'bg-amber-600 text-white border-amber-700/40',
    foldTopClass: 'border-b-amber-900',
    dotClass: 'bg-amber-600',
    inlineClass: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30',
    chipActiveClass: 'bg-amber-500/15 border-amber-500/50 text-amber-700 dark:text-amber-400',
  },
] as const;

const VALID_BADGE_IDS = new Set<ProductBadgeId>(PRODUCT_BADGES.map((b) => b.id));
const BADGE_DEF_MAP = new Map<ProductBadgeId, ProductBadgeDefinition>(
  PRODUCT_BADGES.map((b) => [b.id, b])
);

/**
 * Normaliza un identificador de etiqueta a uno de los valores soportados.
 */
export function normalizeBadgeId(raw: string): ProductBadgeId | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toLowerCase() as ProductBadgeId;
  return VALID_BADGE_IDS.has(cleaned) ? cleaned : null;
}

/**
 * Normaliza y garantiza que cada producto tenga como máximo una etiqueta comercial visible.
 */
export function normalizeProductBadges(badges?: string[] | null): ProductBadgeId[] {
  if (!Array.isArray(badges)) return [];

  for (const item of badges) {
    const normalized = normalizeBadgeId(item);
    if (normalized) {
      return [normalized];
    }
  }

  return [];
}

export const NEW_BADGE_MAX_AGE_DAYS = 3;
export const NEW_BADGE_MAX_AGE_MS = NEW_BADGE_MAX_AGE_DAYS * 24 * 60 * 60 * 1000;

export const PRICE_DROP_MAX_AGE_HOURS = 48;
export const PRICE_DROP_MAX_AGE_MS = PRICE_DROP_MAX_AGE_HOURS * 60 * 60 * 1000;

export interface ProductBadgeTimingContext {
  is_active?: boolean | null;
  created_at?: string | null;
  new_badge_assigned_at?: string | null;
  price_drop_percent?: number | null;
  price_drop_expires_at?: string | null;
}

/**
 * Devuelve el porcentaje de rebaja vigente si existe y aún no han transcurrido 48 horas.
 */
export function getActivePriceDropPercent(
  context?: ProductBadgeTimingContext | null,
  nowMs: number = Date.now()
): number | null {
  if (!context) return null;

  const rawPercent = context.price_drop_percent;
  if (rawPercent === null || rawPercent === undefined) return null;

  const percent = Math.round(Number(rawPercent));
  if (!Number.isFinite(percent) || percent < 1 || percent > 99) return null;

  if (!context.price_drop_expires_at) return null;
  const expiresAtMs = Date.parse(context.price_drop_expires_at);
  if (Number.isNaN(expiresAtMs) || nowMs >= expiresAtMs) return null;

  return percent;
}

/**
 * Construye la definición visual de la etiqueta automática de rebaja de precio.
 */
export function buildPriceDropBadgeDef(percent: number): ActiveProductBadgeDefinition {
  return {
    id: 'price_drop',
    percent,
    label: `REBAJA DEL ${percent}%`,
    description: 'Precio rebajado recientemente (se elimina automáticamente tras 48 horas).',
    badgeClass: 'bg-rose-600 text-white border-rose-700/40',
    foldTopClass: 'border-b-rose-900',
    dotClass: 'bg-rose-600',
    inlineClass: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30',
    chipActiveClass: 'bg-rose-500/15 border-rose-500/50 text-rose-600 dark:text-rose-400',
  };
}

/**
 * Calcula los campos de etiqueta de rebaja al cambiar el precio de un artículo.
 * Devuelve null si ni el precio ni la moneda cambiaron.
 */
export function computePriceDropUpdate(
  oldPrice: number | null | undefined,
  oldCurrency: string | null | undefined,
  newPrice: number | null | undefined,
  newCurrency: string | null | undefined,
  nowMs: number = Date.now()
): { price_drop_percent: number | null; price_drop_expires_at: string | null } | null {
  const prevPrice = oldPrice === null || oldPrice === undefined ? null : Number(oldPrice);
  const nextPrice = newPrice === null || newPrice === undefined ? null : Number(newPrice);
  const prevCurrency = (oldCurrency || 'USD').trim().toUpperCase();
  const nextCurrency = (newCurrency || 'USD').trim().toUpperCase();

  const samePrice =
    (prevPrice === null && nextPrice === null) ||
    (prevPrice !== null && nextPrice !== null && Number.isFinite(prevPrice) && Number.isFinite(nextPrice) && prevPrice === nextPrice);

  if (samePrice && prevCurrency === nextCurrency) {
    return null;
  }

  if (
    prevCurrency !== nextCurrency ||
    prevPrice === null ||
    nextPrice === null ||
    !Number.isFinite(prevPrice) ||
    !Number.isFinite(nextPrice) ||
    prevPrice <= 0 ||
    nextPrice <= 0
  ) {
    return { price_drop_percent: null, price_drop_expires_at: null };
  }

  if (nextPrice < prevPrice) {
    const pct = Math.round(((prevPrice - nextPrice) / prevPrice) * 100);
    if (pct >= 1) {
      return {
        price_drop_percent: Math.min(99, pct),
        price_drop_expires_at: new Date(nowMs + PRICE_DROP_MAX_AGE_MS).toISOString(),
      };
    }
    return { price_drop_percent: null, price_drop_expires_at: null };
  }

  return { price_drop_percent: null, price_drop_expires_at: null };
}

/**
 * Determina si la etiqueta 'new' ya cumplió 3 días desde que el producto fue publicado.
 */
export function isNewBadgeExpired(
  context?: ProductBadgeTimingContext | null,
  nowMs: number = Date.now()
): boolean {
  if (!context || context.is_active === false) return false;

  const referenceDate = context.new_badge_assigned_at || context.created_at;
  if (!referenceDate) return false;

  const publishedAtMs = Date.parse(referenceDate);
  if (Number.isNaN(publishedAtMs)) return false;

  return nowMs - publishedAtMs >= NEW_BADGE_MAX_AGE_MS;
}

/**
 * Devuelve las etiquetas efectivas del producto, omitiendo 'new' si ya expiró tras 3 días publicado.
 */
export function getEffectiveProductBadges(
  badges?: string[] | null,
  context?: ProductBadgeTimingContext | null,
  nowMs: number = Date.now()
): ProductBadgeId[] {
  const normalized = normalizeProductBadges(badges);
  if (normalized.length === 0) return [];

  if (normalized[0] === 'new' && isNewBadgeExpired(context, nowMs)) {
    return [];
  }

  return normalized;
}

/**
 * Obtiene la definición visual de la etiqueta activa del producto (máximo 1).
 * Prioriza la etiqueta automática de rebaja ('REBAJA DEL X%') mientras esté vigente.
 */
export function getProductBadgeDefs(
  badges?: string[] | null,
  context?: ProductBadgeTimingContext | null,
  nowMs: number = Date.now()
): ActiveProductBadgeDefinition[] {
  const activeDropPercent = getActivePriceDropPercent(context, nowMs);
  if (activeDropPercent !== null) {
    return [buildPriceDropBadgeDef(activeDropPercent)];
  }

  return getEffectiveProductBadges(badges, context, nowMs)
    .map((id) => BADGE_DEF_MAP.get(id))
    .filter((def): def is ProductBadgeDefinition => Boolean(def));
}
