import { supabase } from './supabase';
import { buildWhatsAppUrl, isSamePhone } from './whatsapp';
import { optimizeImage, blobToFile } from './imageOptimizer';
import { formatAmount } from './pricing';
import type { Ad, AdFormat, AdFormInput, AdPlacement, AdStatus, PromoteProductCandidate } from '../types/ad';
import type { AuthUser } from '../types/auth';
import type { PublicCatalog, PublicProduct } from '../types/store';

export const ADS_CACHE_TTL_MS = 60_000;

const MODAL_SEEN_PREFIX = 'matum_ad_modal_seen_';
const IMPRESSION_DEBOUNCE_PREFIX = 'matum_ad_imp_';
const IMPRESSION_DEBOUNCE_MS = 5 * 60 * 1000;

let cachedAds: Ad[] | null = null;
let cachedAdsAt = 0;
let inFlightAdsPromise: Promise<Ad[]> | null = null;

export const clearActiveAdsCache = () => {
  cachedAds = null;
  cachedAdsAt = 0;
  inFlightAdsPromise = null;
};

/** Calcula el estado efectivo del anuncio según bandera activa y fechas de vigencia. */
export const resolveAdStatus = (ad: Pick<Ad, 'is_active' | 'starts_at' | 'ends_at'>, now = new Date()): AdStatus => {
  if (!ad.is_active) return 'paused';
  const nowMs = now.getTime();
  if (ad.starts_at) {
    const startMs = new Date(ad.starts_at).getTime();
    if (!Number.isNaN(startMs) && startMs > nowMs) return 'scheduled';
  }
  if (ad.ends_at) {
    const endMs = new Date(ad.ends_at).getTime();
    if (!Number.isNaN(endMs) && endMs < nowMs) return 'expired';
  }
  return 'active';
};

export const isAdCurrentlyActive = (ad: Pick<Ad, 'is_active' | 'starts_at' | 'ends_at'>, now = new Date()): boolean =>
  resolveAdStatus(ad, now) === 'active';

/** Calcula el CTR porcentual (0 a 100) con 1 decimal. */
export const computeAdCtr = (impressions: number, clicks: number): number => {
  if (!impressions || impressions <= 0 || !clicks || clicks <= 0) return 0;
  return Number(((clicks / impressions) * 100).toFixed(1));
};

export interface AdVisibilityContext {
  placement: AdPlacement;
  user?: Pick<AuthUser, 'id' | 'phone'> | null;
  catalog?: Pick<PublicCatalog, 'id' | 'user_id'> | null;
  product?: Pick<PublicProduct, 'id' | 'contact_phone'> | null;
  embedded?: boolean;
}

/**
 * Determina si los anuncios deben mostrarse en el contexto actual.
 * Nunca se muestran en vista previa embebida ni cuando el dueño de la tienda
 * (o dueño de la publicación en Marketplace) visita su propia tienda/producto.
 */
export const shouldShowAdsForContext = ({
  placement,
  user,
  catalog,
  product,
  embedded = false,
}: AdVisibilityContext): boolean => {
  if (embedded) return false;

  if (placement === 'directory') {
    return true;
  }

  if (!catalog) return false;

  if (user?.id && catalog.user_id && user.id === catalog.user_id) {
    return false;
  }

  if (placement === 'product' && user?.phone && product?.contact_phone) {
    if (isSamePhone(user.phone, product.contact_phone)) {
      return false;
    }
  }

  return true;
};

export type AdResolvedDestination =
  | { type: 'internal'; path: string }
  | { type: 'external'; url: string }
  | null;

const isInternalProductPath = (pathname: string): boolean =>
  /\/(p|producto)\/[^/]+/i.test(pathname);

/** Resuelve la URL o ruta interna a la que redirige el anuncio al hacer clic. */
export const buildAdDestination = (
  ad: Pick<Ad, 'destination_type' | 'whatsapp_phone' | 'whatsapp_message' | 'product_url'>
): AdResolvedDestination => {
  if (ad.destination_type === 'whatsapp') {
    const cleanDigits = (ad.whatsapp_phone || '').replace(/\D/g, '');
    if (!cleanDigits) return null;
    return {
      type: 'external',
      url: buildWhatsAppUrl(ad.whatsapp_phone, ad.whatsapp_message?.trim() || undefined),
    };
  }

  const rawUrl = (ad.product_url || '').trim();
  if (!rawUrl) return null;

  if (rawUrl.startsWith('/')) {
    return { type: 'internal', path: rawUrl };
  }

  try {
    const candidate = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    const parsed = new URL(candidate);
    const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
    const hostname = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    const isSameHost = Boolean(currentOrigin && parsed.origin === currentOrigin);
    const isNazaarHost = hostname === 'nazaar.shop';

    if ((isSameHost || isNazaarHost) && isInternalProductPath(parsed.pathname)) {
      return {
        type: 'internal',
        path: `${parsed.pathname}${parsed.search}${parsed.hash}`,
      };
    }

    return { type: 'external', url: candidate };
  } catch {
    return { type: 'external', url: rawUrl };
  }
};

/** Filtra anuncios vigentes por ubicación y formato opcional, ordenados por prioridad. */
export const filterAdsForPlacement = (
  ads: Ad[],
  placement: AdPlacement,
  format?: AdFormat,
  now = new Date()
): Ad[] => {
  return ads
    .filter((ad) => {
      if (!isAdCurrentlyActive(ad, now)) return false;
      if (ad.product_is_out_of_stock) return false;
      if (placement === 'store' && !ad.show_in_store) return false;
      if (placement === 'product' && !ad.show_in_product) return false;
      if (placement === 'directory' && !ad.show_in_directory) return false;
      if (format && ad.format !== format) return false;
      return true;
    })
    .sort((a, b) => {
      const priorityDiff = (b.priority ?? 0) - (a.priority ?? 0);
      if (priorityDiff !== 0) return priorityDiff;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
};

export const hasSeenModalAdInSession = (adId: string): boolean => {
  if (typeof window === 'undefined' || !adId) return false;
  try {
    return sessionStorage.getItem(`${MODAL_SEEN_PREFIX}${adId}`) === '1';
  } catch {
    return false;
  }
};

export const markModalAdSeenInSession = (adId: string): void => {
  if (typeof window === 'undefined' || !adId) return;
  try {
    sessionStorage.setItem(`${MODAL_SEEN_PREFIX}${adId}`, '1');
  } catch {
    // ignore storage errors
  }
};

export const shouldTrackAdImpression = (adId: string, placement: AdPlacement): boolean => {
  if (typeof window === 'undefined' || !adId) return true;
  try {
    const key = `${IMPRESSION_DEBOUNCE_PREFIX}${placement}_${adId}`;
    const last = sessionStorage.getItem(key);
    const now = Date.now();
    if (last && now - Number(last) < IMPRESSION_DEBOUNCE_MS) {
      return false;
    }
    sessionStorage.setItem(key, String(now));
    return true;
  } catch {
    return true;
  }
};

export const ADS_SELECT =
  'id, title, subtitle, image_url, cta_label, badge_text, format, destination_type, whatsapp_phone, whatsapp_message, product_url, target_catalog_id, target_product_id, show_in_store, show_in_product, show_in_directory, priority, is_active, starts_at, ends_at, impressions_count, clicks_count, created_by, created_at, updated_at, target_product:products!target_product_id(price, currency, is_out_of_stock, stock_status)';

const LEGACY_PRICE_PREFIX_RE = /^\s*\d[\d.,\s]*\s*(?:CUP|USD|MLC|EUR|USDT)\s*·\s*/i;

/** Normaliza una fila de `ads` extrayendo el precio, moneda y disponibilidad en vivo del producto vinculado. */
export const normalizeAdRow = (row: any): Ad => {
  const rawProduct = Array.isArray(row?.target_product)
    ? row.target_product[0]
    : row?.target_product;
  const { target_product: _ignored, ...rest } = row || {};
  const productIsOutOfStock =
    rawProduct !== undefined && rawProduct !== null
      ? Boolean(rawProduct.is_out_of_stock) || rawProduct.stock_status === 'out_of_stock'
      : Boolean(rest?.product_is_out_of_stock);
  return {
    ...(rest as Ad),
    product_price:
      rawProduct?.price !== undefined ? rawProduct.price : (rest?.product_price ?? null),
    product_currency:
      rawProduct?.currency !== undefined ? rawProduct.currency : (rest?.product_currency ?? null),
    product_is_out_of_stock: productIsOutOfStock,
  };
};

/** Formatea el precio en vivo de un anuncio vinculado a un producto, o null si no aplica. */
export const formatAdProductPrice = (
  ad: Pick<Ad, 'product_price' | 'product_currency'>
): string | null => {
  if (ad.product_price === null || ad.product_price === undefined) return null;
  const numeric = Number(ad.product_price);
  if (!Number.isFinite(numeric)) return null;
  const currency = (ad.product_currency || 'CUP').trim() || 'CUP';
  return `${formatAmount(numeric)} ${currency}`;
};

/** Devuelve el subtítulo para mostrar, limpiando el prefijo legado de precio cuando hay precio en vivo. */
export const getDisplayAdSubtitle = (
  ad: Pick<Ad, 'subtitle' | 'product_price' | 'product_currency'>
): string | null => {
  const trimmed = ad.subtitle?.trim();
  if (!trimmed) return null;
  if (formatAdProductPrice(ad) !== null) {
    const cleaned = trimmed.replace(LEGACY_PRICE_PREFIX_RE, '').trim();
    return cleaned || null;
  }
  return trimmed;
};

/**
 * Obtiene los anuncios activos desde Supabase usando caché en memoria con TTL
 * y manejo defensivo para no romper entornos de prueba con mocks parciales.
 */
export const fetchActiveAds = async (forceRefresh = false): Promise<Ad[]> => {
  const now = Date.now();
  if (!forceRefresh && cachedAds && now - cachedAdsAt < ADS_CACHE_TTL_MS) {
    return cachedAds;
  }

  if (!forceRefresh && inFlightAdsPromise) {
    return inFlightAdsPromise;
  }

  const runFetch = async (): Promise<Ad[]> => {
    try {
      if (typeof supabase?.from !== 'function') {
        return cachedAds ?? [];
      }
      const table = supabase.from('ads');
      if (!table || typeof table.select !== 'function') {
        return cachedAds ?? [];
      }
      const selected = table.select(ADS_SELECT);
      if (!selected || typeof selected.eq !== 'function') {
        return cachedAds ?? [];
      }
      const eqActive = selected.eq('is_active', true);
      if (!eqActive || typeof eqActive.order !== 'function') {
        return cachedAds ?? [];
      }
      const ordered = eqActive.order('priority', { ascending: false });
      const finalQuery =
        ordered && typeof ordered.order === 'function'
          ? ordered.order('created_at', { ascending: false })
          : ordered;

      const result = await Promise.resolve(finalQuery);
      if (!result || result.error || !Array.isArray(result.data)) {
        return cachedAds ?? [];
      }

      cachedAds = result.data.map(normalizeAdRow);
      cachedAdsAt = Date.now();
      return cachedAds;
    } catch {
      return cachedAds ?? [];
    } finally {
      inFlightAdsPromise = null;
    }
  };

  inFlightAdsPromise = runFetch();
  return inFlightAdsPromise;
};

export const trackAdImpression = async (adId: string, placement: AdPlacement): Promise<void> => {
  if (!adId || !shouldTrackAdImpression(adId, placement)) return;
  try {
    if (typeof supabase?.rpc !== 'function') return;
    await supabase.rpc('record_ad_impression', { p_ad_id: adId });
  } catch {
    // Registro no bloqueante
  }
};

export const trackAdClick = async (adId: string): Promise<void> => {
  if (!adId) return;
  try {
    if (typeof supabase?.rpc !== 'function') return;
    await supabase.rpc('record_ad_click', { p_ad_id: adId });
  } catch {
    // Registro no bloqueante
  }
};

/** Sube y optimiza una imagen de anuncio al bucket público `products` bajo `ads/`. */
export const uploadAdImage = async (file: File): Promise<string> => {
  const isPng = file.type === 'image/png';
  const isWebp = file.type === 'image/webp';
  const extension = isWebp ? 'webp' : isPng ? 'png' : 'jpg';
  const format = isWebp ? 'image/webp' : isPng ? 'image/png' : 'image/jpeg';

  const optimizedBlob = await optimizeImage(file, {
    maxWidth: 1200,
    maxHeight: 1200,
    quality: 0.85,
    format,
  });

  const fileName = `ads/ad_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.${extension}`;
  const optimizedFile = blobToFile(optimizedBlob, fileName);

  const { error: uploadError } = await supabase.storage
    .from('products')
    .upload(fileName, optimizedFile, {
      contentType: format,
      upsert: true,
    });

  if (uploadError) throw uploadError;

  const {
    data: { publicUrl },
  } = supabase.storage.from('products').getPublicUrl(fileName);

  return publicUrl;
};

/** Genera un subtítulo breve por defecto usando el nombre de la tienda (sin precio estático). */
export const buildDefaultProductAdSubtitle = (
  product: Pick<PromoteProductCandidate, 'description' | 'catalog_name'>
): string | null => {
  const catalogName = product.catalog_name?.trim();
  if (catalogName) {
    return catalogName;
  }
  const desc = product.description?.trim();
  if (desc) {
    return desc.length > 90 ? `${desc.slice(0, 90).trimEnd()}…` : desc;
  }
  return null;
};

export interface BuildProductAdInputOptions {
  format: AdFormat;
  badge_text?: string;
  cta_label?: string;
  titleOverride?: string;
  subtitleOverride?: string | null;
  show_in_store: boolean;
  show_in_product: boolean;
  show_in_directory: boolean;
  priority: number;
  is_active: boolean;
  starts_at: string | null;
  ends_at: string | null;
}

/** Construye un `AdFormInput` listo para publicar a partir de un producto de catálogo. */
export const buildProductAdInput = (
  product: PromoteProductCandidate,
  options: BuildProductAdInputOptions
): AdFormInput => {
  const catalogSegment = product.catalog_slug || product.catalog_id;
  const resolvedTitle = (options.titleOverride ?? product.name).trim() || product.name;
  const resolvedSubtitle =
    options.subtitleOverride !== undefined
      ? options.subtitleOverride?.trim() || null
      : buildDefaultProductAdSubtitle(product);

  return {
    title: resolvedTitle,
    subtitle: resolvedSubtitle,
    image_url: product.imagen_url?.trim() || null,
    cta_label: options.cta_label?.trim() || 'Ver producto',
    badge_text: options.badge_text?.trim() || 'Patrocinado',
    format: options.format,
    destination_type: 'product',
    whatsapp_phone: null,
    whatsapp_message: null,
    product_url: `/${catalogSegment}/p/${product.id}`,
    target_catalog_id: product.catalog_id,
    target_product_id: product.id,
    show_in_store: options.show_in_store,
    show_in_product: options.show_in_product,
    show_in_directory: options.show_in_directory,
    priority: Number.isFinite(Number(options.priority)) ? Number(options.priority) : 0,
    is_active: options.is_active,
    starts_at: options.starts_at,
    ends_at: options.ends_at,
  };
};

/**
 * Obtiene los IDs de productos de un catálogo que ya cuentan con al menos un anuncio asociado.
 * Implementado de forma defensiva para no fallar con mocks parciales en tests.
 */
export const fetchPromotedProductIdsForCatalog = async (catalogId: string): Promise<Set<string>> => {
  if (!catalogId) return new Set<string>();
  try {
    if (typeof supabase?.from !== 'function') {
      return new Set<string>();
    }
    const table = supabase.from('ads');
    if (!table || typeof table.select !== 'function') {
      return new Set<string>();
    }
    const selected = table.select('target_product_id');
    if (!selected || typeof selected.eq !== 'function') {
      return new Set<string>();
    }
    const eqCatalog = selected.eq('target_catalog_id', catalogId);
    if (!eqCatalog || typeof eqCatalog.not !== 'function') {
      return new Set<string>();
    }
    const query = eqCatalog.not('target_product_id', 'is', null);
    const result = await Promise.resolve(query);
    if (!result || result.error || !Array.isArray(result.data)) {
      return new Set<string>();
    }
    const ids = new Set<string>();
    for (const row of result.data) {
      const targetId = row?.target_product_id;
      if (typeof targetId === 'string' && targetId.trim().length > 0) {
        ids.add(targetId);
      }
    }
    return ids;
  } catch {
    return new Set<string>();
  }
};
