import { supabase } from './supabase';
import { getCurrentPublicUrl } from './urlHelper';
import {
  eachDayOfInterval,
  eachMonthOfInterval,
  eachWeekOfInterval,
  format,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subDays,
} from 'date-fns';
import { es } from 'date-fns/locale';

export type TrafficGranularity = 'day' | 'week' | 'month';

export interface TrafficTimePoint {
  key: string;
  label: string;
  fullLabel: string;
  storeViews: number;
  productViews: number;
  referralViews: number;
  totalViews: number;
}

export interface TrafficTimeSeries {
  byDay: TrafficTimePoint[];
  byWeek: TrafficTimePoint[];
  byMonth: TrafficTimePoint[];
}

export interface ViewEvent {
  id?: string;
  catalog_id: string;
  product_id?: string | null;
  user_id?: string | null;
  referral_code?: string | null;
  visitor_id?: string | null;
  referrer_url?: string | null;
  country_code?: string | null;
  timezone?: string | null;
  created_at?: string;
}

export interface StoreAnalyticsItem {
  catalogId: string;
  catalogName: string;
  slug: string | null;
  logoUrl: string | null;
  ownerId: string;
  ownerName: string;
  ownerPhone: string;
  storeViews: number;
  productViews: number;
  totalViews: number;
  referralViews: number;
  products: {
    id: string;
    name: string;
    price: number | null;
    currency: string;
    imageUrl: string | null;
    viewsCount: number;
  }[];
}

export interface UserAnalyticsItem {
  userId: string;
  userName: string;
  phone: string;
  plan: string;
  role: string;
  referralCode?: string | null;
  storesCount: number;
  productsCount: number;
  storeViews: number;
  productViews: number;
  totalViews: number;
  stores: {
    id: string;
    name: string;
    slug: string | null;
    views: number;
  }[];
}

export interface ReferralAnalyticsItem {
  code: string;
  isDirect: boolean;
  affiliateUserId?: string | null;
  affiliateName: string;
  affiliatePhone?: string | null;
  storeViews: number;
  productViews: number;
  totalViews: number;
  catalogsTargeted: {
    id: string;
    name: string;
    views: number;
  }[];
}

export interface ProductAnalyticsItem {
  id: string;
  name: string;
  catalogId: string;
  catalogName: string;
  catalogSlug: string | null;
  ownerName: string;
  ownerPhone: string;
  price: number | null;
  currency: string;
  imageUrl: string | null;
  viewsCount: number;
  referralViews: number;
}

export interface CountryAnalyticsItem {
  countryCode: string;
  countryName: string;
  flag: string;
  isUnknown: boolean;
  storeViews: number;
  productViews: number;
  totalViews: number;
  referralViews: number;
  uniqueVisitors: number;
  percentage: number;
  catalogsTargeted: {
    id: string;
    name: string;
    views: number;
  }[];
}

export interface OverallAnalyticsSummary {
  totalStoreViews: number;
  totalProductViews: number;
  totalCombinedViews: number;
  totalReferralViews: number;
  activeStoresCount: number;
  activeUsersCount: number;
  registeredUsersCount: number;
  newUsersInPeriodCount: number;
  countriesCount: number;
  topStore: { name: string; views: number } | null;
  topProduct: { name: string; views: number } | null;
  topReferral: { code: string; views: number } | null;
  topCountry: { code: string; name: string; flag: string; views: number } | null;
}

export interface AnalyticsData {
  summary: OverallAnalyticsSummary;
  timeSeries: TrafficTimeSeries;
  events: ViewEvent[];
  byStore: StoreAnalyticsItem[];
  byUser: UserAnalyticsItem[];
  byReferral: ReferralAnalyticsItem[];
  byCountry: CountryAnalyticsItem[];
  byProduct: ProductAnalyticsItem[];
}

const TIMEZONE_TO_COUNTRY: Record<string, string> = {
  'America/Havana': 'CU',
  'America/Mexico_City': 'MX',
  'America/Cancun': 'MX',
  'America/Monterrey': 'MX',
  'America/Tijuana': 'MX',
  'America/Merida': 'MX',
  'America/Chihuahua': 'MX',
  'America/Mazatlan': 'MX',
  'America/Hermosillo': 'MX',
  'Europe/Madrid': 'ES',
  'Atlantic/Canary': 'ES',
  'America/Bogota': 'CO',
  'America/Lima': 'PE',
  'America/Santiago': 'CL',
  'Pacific/Easter': 'CL',
  'America/Buenos_Aires': 'AR',
  'America/Guayaquil': 'EC',
  'Pacific/Galapagos': 'EC',
  'America/Caracas': 'VE',
  'America/Panama': 'PA',
  'America/Santo_Domingo': 'DO',
  'America/Puerto_Rico': 'PR',
  'America/Costa_Rica': 'CR',
  'America/Guatemala': 'GT',
  'America/Tegucigalpa': 'HN',
  'America/El_Salvador': 'SV',
  'America/Managua': 'NI',
  'America/La_Paz': 'BO',
  'America/Asuncion': 'PY',
  'America/Montevideo': 'UY',
  'America/Sao_Paulo': 'BR',
  'America/Manaus': 'BR',
  'America/Fortaleza': 'BR',
  'America/Recife': 'BR',
  'America/Belem': 'BR',
  'America/Cuiaba': 'BR',
  'America/Toronto': 'CA',
  'America/Vancouver': 'CA',
  'America/Montreal': 'CA',
  'America/Edmonton': 'CA',
  'America/Winnipeg': 'CA',
  'America/Halifax': 'CA',
  'Europe/Amsterdam': 'NL',
  'Europe/London': 'GB',
  'Europe/Paris': 'FR',
  'Europe/Berlin': 'DE',
  'Europe/Rome': 'IT',
  'Europe/Lisbon': 'PT',
  'Europe/Moscow': 'RU',
  'Europe/Dublin': 'IE',
  'Europe/Stockholm': 'SE',
  'America/New_York': 'US',
  'America/Chicago': 'US',
  'America/Denver': 'US',
  'America/Los_Angeles': 'US',
  'America/Phoenix': 'US',
  'America/Detroit': 'US',
  'America/Anchorage': 'US',
  'Pacific/Honolulu': 'US',
};

const COUNTRY_NAMES_ES: Record<string, string> = {
  CU: 'Cuba',
  US: 'Estados Unidos',
  ES: 'España',
  MX: 'México',
  NL: 'Países Bajos',
  CO: 'Colombia',
  AR: 'Argentina',
  CL: 'Chile',
  PE: 'Perú',
  EC: 'Ecuador',
  VE: 'Venezuela',
  PA: 'Panamá',
  DO: 'Rep. Dominicana',
  PR: 'Puerto Rico',
  CR: 'Costa Rica',
  GT: 'Guatemala',
  HN: 'Honduras',
  SV: 'El Salvador',
  NI: 'Nicaragua',
  BO: 'Bolivia',
  PY: 'Paraguay',
  UY: 'Uruguay',
  BR: 'Brasil',
  CA: 'Canadá',
  IE: 'Irlanda',
  SE: 'Suecia',
  DE: 'Alemania',
  FR: 'Francia',
  IT: 'Italia',
  GB: 'Reino Unido',
  PT: 'Portugal',
  RU: 'Rusia',
};

const isValidIsoCountry = (code?: string | null): code is string => {
  if (!code) return false;
  const upper = code.trim().toUpperCase();
  return /^[A-Z]{2}$/.test(upper) && upper !== 'XX' && upper !== 'T1';
};

/** Obtiene la zona horaria IANA del navegador/dispositivo */
export const getVisitorTimezone = (): string | null => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
};

/** Infiere un código de país ISO-2 a partir de una zona horaria IANA */
export const inferCountryFromTimezone = (tz?: string | null): string | null => {
  const clean = tz?.trim();
  if (!clean) return null;
  if (TIMEZONE_TO_COUNTRY[clean]) {
    return TIMEZONE_TO_COUNTRY[clean];
  }
  if (clean.startsWith('America/Argentina/')) return 'AR';
  if (clean.startsWith('America/Indiana/') || clean.startsWith('America/Kentucky/')) return 'US';
  return null;
};

/** Genera el emoji de bandera para un código de país ISO-2 */
export const getCountryFlag = (countryCode?: string | null): string => {
  if (!isValidIsoCountry(countryCode)) return '🌍';
  const upper = countryCode.trim().toUpperCase();
  return String.fromCodePoint(...upper.split('').map(c => 0x1f1e6 + c.charCodeAt(0) - 65));
};

/** Devuelve el nombre del país en español a partir del código ISO-2 */
export const getCountryName = (countryCode?: string | null): string => {
  if (!isValidIsoCountry(countryCode)) {
    return 'No especificado (Histórico)';
  }
  const upper = countryCode.trim().toUpperCase();
  if (COUNTRY_NAMES_ES[upper]) {
    return COUNTRY_NAMES_ES[upper];
  }
  try {
    const displayNames = new Intl.DisplayNames(['es'], { type: 'region' });
    return displayNames.of(upper) || upper;
  } catch {
    return upper;
  }
};

/** Obtiene o genera un identificador anónimo único para el visitante */
export const getOrCreateVisitorId = (): string => {
  if (typeof window === 'undefined') return 'server';
  try {
    let vid = localStorage.getItem('matum_visitor_id');
    if (!vid) {
      vid = 'v_' + Math.random().toString(36).substring(2, 10) + Date.now().toString(36);
      localStorage.setItem('matum_visitor_id', vid);
    }
    return vid;
  } catch {
    return 'anon_' + Math.random().toString(36).substring(2, 8);
  }
};

/** Clave de debounce para evitar registrar vistas repetidas en pocos minutos */
const checkViewDebounce = (catalogId: string, productId?: string | null): boolean => {
  if (typeof window === 'undefined') return true;
  try {
    const key = `matum_last_view_${catalogId}_${productId || 'store'}`;
    const last = sessionStorage.getItem(key);
    const now = Date.now();
    // 5 minutos de debounce para el mismo navegador y pestaña/sesión
    if (last && now - Number(last) < 5 * 60 * 1000) {
      return false;
    }
    sessionStorage.setItem(key, String(now));
    return true;
  } catch {
    return true;
  }
};

/**
 * Registra una visualización de tienda o de producto de manera segura y no bloqueante.
 */
export const recordStoreView = async ({
  catalogId,
  productId,
  referralCode,
}: {
  catalogId: string;
  productId?: string | null;
  referralCode?: string | null;
}) => {
  if (!catalogId) return;

  // Evitar duplicar en recargas inmediatas
  if (!checkViewDebounce(catalogId, productId)) {
    return;
  }

  const visitorId = getOrCreateVisitorId();
  const referrerUrl = typeof document !== 'undefined' ? document.referrer || getCurrentPublicUrl() : null;
  const cleanRef = referralCode?.trim() || null;
  const timezone = getVisitorTimezone();
  const countryCode = inferCountryFromTimezone(timezone);

  try {
    // 1. Intentar registrar a través del RPC de Supabase si está disponible
    const { error: rpcError } = await supabase.rpc('record_store_view', {
      p_catalog_id: catalogId,
      p_product_id: productId || null,
      p_referral_code: cleanRef,
      p_visitor_id: visitorId,
      p_referrer_url: referrerUrl,
      p_country_code: countryCode,
      p_timezone: timezone,
    });

    if (!rpcError) {
      return;
    }

    // 2. Fallback: Si el RPC no existe o da error, intentar INSERT en analytics_views directamente
    const { error: insertError } = await supabase.from('analytics_views').insert({
      catalog_id: catalogId,
      product_id: productId || null,
      referral_code: cleanRef,
      visitor_id: visitorId,
      referrer_url: referrerUrl,
      country_code: countryCode,
      timezone,
    });

    if (!insertError) {
      // Incrementar contador directo en products si es un producto
      if (productId) {
        try {
          const { data: currentProd } = await supabase
            .from('products')
            .select('views_count')
            .eq('id', productId)
            .maybeSingle();

          const newCount = (currentProd?.views_count || 0) + 1;
          await supabase.from('products').update({ views_count: newCount }).eq('id', productId);
        } catch {
          // Silencioso
        }
      }
      return;
    }

    // 3. Fallback adicional si no existe analytics_views en la DB:
    // Actualizar directamente views_count en products
    if (productId) {
      try {
        const { data: currentProd } = await supabase
          .from('products')
          .select('views_count')
          .eq('id', productId)
          .maybeSingle();

        const newCount = (currentProd?.views_count || 0) + 1;
        await supabase.from('products').update({ views_count: newCount }).eq('id', productId);
      } catch {
        // Silencioso
      }
    }
  } catch (err) {
    console.warn('[Analytics] No se pudo guardar la vista:', err);
  }
};

const capitalizeFirst = (text: string): string =>
  text ? text.charAt(0).toUpperCase() + text.slice(1) : text;

interface BucketCounts {
  storeViews: number;
  productViews: number;
  referralViews: number;
}

const incrementBucket = (map: Map<string, BucketCounts>, key: string, ev: ViewEvent) => {
  const bucket = map.get(key) || { storeViews: 0, productViews: 0, referralViews: 0 };
  if (ev.product_id) {
    bucket.productViews += 1;
  } else {
    bucket.storeViews += 1;
  }
  if (ev.referral_code?.trim()) {
    bucket.referralViews += 1;
  }
  map.set(key, bucket);
};

/**
 * Agrupa los eventos de visualización en series temporales por días, semanas y meses.
 * Rellena con ceros los períodos intermedios para mantener continuidad en los gráficos.
 */
export const buildTrafficTimeSeries = (
  events: ViewEvent[],
  dateRange: 'all' | 'today' | '7d' | '30d' = 'all',
  now: Date = new Date(),
  catalogId?: string | null
): TrafficTimeSeries => {
  const parsedEvents: { date: Date; event: ViewEvent }[] = [];
  for (const ev of events) {
    if (catalogId && ev.catalog_id !== catalogId) continue;
    if (!ev.created_at) continue;
    const d = new Date(ev.created_at);
    if (!Number.isNaN(d.getTime())) {
      parsedEvents.push({ date: d, event: ev });
    }
  }

  if (parsedEvents.length === 0) {
    return { byDay: [], byWeek: [], byMonth: [] };
  }

  let minDate = parsedEvents[0].date;
  let maxDate = parsedEvents[0].date;
  const dayBuckets = new Map<string, BucketCounts>();
  const weekBuckets = new Map<string, BucketCounts>();
  const monthBuckets = new Map<string, BucketCounts>();

  for (const { date, event } of parsedEvents) {
    if (date < minDate) minDate = date;
    if (date > maxDate) maxDate = date;

    const dayKey = format(date, 'yyyy-MM-dd');
    incrementBucket(dayBuckets, dayKey, event);

    const weekStart = startOfWeek(date, { weekStartsOn: 1 });
    const weekKey = format(weekStart, 'yyyy-MM-dd');
    incrementBucket(weekBuckets, weekKey, event);

    const monthKey = format(date, 'yyyy-MM');
    incrementBucket(monthBuckets, monthKey, event);
  }

  const todayStart = startOfDay(now);
  const maxDayStart = startOfDay(maxDate);
  const endDay = maxDayStart > todayStart ? maxDayStart : todayStart;

  let startDay: Date;
  if (dateRange === 'today') {
    startDay = todayStart;
  } else if (dateRange === '7d') {
    startDay = subDays(todayStart, 6);
  } else if (dateRange === '30d') {
    startDay = subDays(todayStart, 29);
  } else {
    const minDayStart = startOfDay(minDate);
    const ninetyDaysAgo = subDays(endDay, 89);
    startDay = minDayStart < ninetyDaysAgo ? ninetyDaysAgo : minDayStart;
  }
  if (startDay > endDay) {
    startDay = endDay;
  }

  const byDay: TrafficTimePoint[] = eachDayOfInterval({ start: startDay, end: endDay }).map(day => {
    const key = format(day, 'yyyy-MM-dd');
    const counts = dayBuckets.get(key) || { storeViews: 0, productViews: 0, referralViews: 0 };
    return {
      key,
      label: format(day, 'd MMM', { locale: es }),
      fullLabel: capitalizeFirst(format(day, "EEEE d 'de' MMMM, yyyy", { locale: es })),
      storeViews: counts.storeViews,
      productViews: counts.productViews,
      referralViews: counts.referralViews,
      totalViews: counts.storeViews + counts.productViews,
    };
  });

  const historyStart = dateRange === 'all' ? startOfDay(minDate) : startDay;
  const startWeek = startOfWeek(historyStart, { weekStartsOn: 1 });
  const endWeek = startOfWeek(endDay, { weekStartsOn: 1 });

  const byWeek: TrafficTimePoint[] = eachWeekOfInterval(
    { start: startWeek, end: endWeek },
    { weekStartsOn: 1 }
  ).map(weekStart => {
    const key = format(weekStart, 'yyyy-MM-dd');
    const counts = weekBuckets.get(key) || { storeViews: 0, productViews: 0, referralViews: 0 };
    return {
      key,
      label: format(weekStart, 'd MMM', { locale: es }),
      fullLabel: `Semana del ${format(weekStart, "d 'de' MMM, yyyy", { locale: es })}`,
      storeViews: counts.storeViews,
      productViews: counts.productViews,
      referralViews: counts.referralViews,
      totalViews: counts.storeViews + counts.productViews,
    };
  });

  const startMonth = startOfMonth(historyStart);
  const endMonth = startOfMonth(endDay);

  const byMonth: TrafficTimePoint[] = eachMonthOfInterval({ start: startMonth, end: endMonth }).map(
    monthStart => {
      const key = format(monthStart, 'yyyy-MM');
      const counts = monthBuckets.get(key) || { storeViews: 0, productViews: 0, referralViews: 0 };
      return {
        key,
        label: capitalizeFirst(format(monthStart, 'MMM yy', { locale: es })),
        fullLabel: capitalizeFirst(format(monthStart, 'MMMM yyyy', { locale: es })),
        storeViews: counts.storeViews,
        productViews: counts.productViews,
        referralViews: counts.referralViews,
        totalViews: counts.storeViews + counts.productViews,
      };
    }
  );

  return { byDay, byWeek, byMonth };
};

const ANALYTICS_PAGE_SIZE = 1000;
const MAX_ANALYTICS_PAGES = 20;

const fetchAllAnalyticsEvents = async (startDateIso?: string): Promise<ViewEvent[]> => {
  const allEvents: ViewEvent[] = [];

  for (let page = 0; page < MAX_ANALYTICS_PAGES; page++) {
    const from = page * ANALYTICS_PAGE_SIZE;
    const to = from + ANALYTICS_PAGE_SIZE - 1;

    let query = supabase
      .from('analytics_views')
      .select('catalog_id, product_id, referral_code, visitor_id, country_code, timezone, created_at')
      .order('created_at', { ascending: false })
      .range(from, to);

    if (startDateIso) {
      query = query.gte('created_at', startDateIso);
    }

    let { data, error } = await query;
    if (error && page === 0) {
      let fallbackQuery = supabase
        .from('analytics_views')
        .select('catalog_id, product_id, referral_code, created_at')
        .order('created_at', { ascending: false })
        .range(from, to);
      if (startDateIso) {
        fallbackQuery = fallbackQuery.gte('created_at', startDateIso);
      }
      const fallbackRes = await fallbackQuery;
      data = fallbackRes.data as any;
      error = fallbackRes.error;
    }
    if (error || !data || data.length === 0) {
      break;
    }

    allEvents.push(...(data as ViewEvent[]));
    if (data.length < ANALYTICS_PAGE_SIZE) {
      break;
    }
  }

  return allEvents;
};

/**
 * Carga y computa todas las métricas de visitas organizadas por tienda, usuario y referidos.
 */
export const fetchViewsAnalytics = async (dateRange: 'all' | 'today' | '7d' | '30d' = 'all'): Promise<AnalyticsData> => {
  let startDateIso: string | undefined;
  if (dateRange !== 'all') {
    const now = new Date();
    const startDate = new Date();
    if (dateRange === 'today') {
      startDate.setHours(0, 0, 0, 0);
    } else if (dateRange === '7d') {
      startDate.setDate(now.getDate() - 7);
    } else if (dateRange === '30d') {
      startDate.setDate(now.getDate() - 30);
    }
    startDateIso = startDate.toISOString();
  }

  // 1. Cargar catálogos, productos y usuarios en paralelo
  const [catalogsRes, productsRes, initialUsersRes, newUsersRes] = await Promise.all([
    supabase
      .from('catalogs')
      .select('id, user_id, name, slug, logo_url, views_count, created_at, is_active')
      .order('created_at', { ascending: false }),
    supabase
      .from('products')
      .select('id, catalog_id, name, price, currency, imagen_url, views_count, is_active')
      .order('views_count', { ascending: false }),
    supabase
      .from('users')
      .select('id, phone, full_name, plan, role, referral_code, created_at', { count: 'exact' }),
    startDateIso
      ? supabase
          .from('users')
          .select('id', { count: 'exact', head: true })
          .gte('created_at', startDateIso)
      : Promise.resolve({ count: null, error: null }),
  ]);

  let usersRes = initialUsersRes;
  if (usersRes.error) {
    usersRes = await supabase
      .from('users')
      .select('id, phone, full_name, plan, role, referral_code', { count: 'exact' });
  }

  const catalogs = catalogsRes.data || [];
  const products = productsRes.data || [];
  const users = (usersRes.data || []) as any[];
  const usersCount = usersRes.count;

  const registeredUsersCount = typeof usersCount === 'number' ? usersCount : users.length;
  let newUsersInPeriodCount = registeredUsersCount;
  if (dateRange !== 'all' && startDateIso) {
    if (!newUsersRes.error && typeof newUsersRes.count === 'number') {
      newUsersInPeriodCount = newUsersRes.count;
    } else {
      const startTimestamp = new Date(startDateIso).getTime();
      newUsersInPeriodCount = users.filter(
        (u) => u.created_at && new Date(u.created_at).getTime() >= startTimestamp
      ).length;
    }
  }

  // Mapeos rápidos por ID
  const userMap = new Map<string, any>();
  const userByRefCodeMap = new Map<string, any>();
  users.forEach(u => {
    userMap.set(u.id, u);
    if (u.referral_code) {
      userByRefCodeMap.set(u.referral_code.trim().toLowerCase(), u);
    }
  });

  const catalogMap = new Map<string, any>();
  catalogs.forEach(c => catalogMap.set(c.id, c));

  // 2. Intentar leer eventos detallados de analytics_views
  const events: ViewEvent[] = await fetchAllAnalyticsEvents(startDateIso);
  const timeSeries = buildTrafficTimeSeries(events, dateRange);

  // Estructuras de acumulación
  // Tiendas
  const storeMap = new Map<string, {
    storeViews: number;
    productViews: number;
    referralViews: number;
    productViewsMap: Map<string, number>;
  }>();

  catalogs.forEach(cat => {
    storeMap.set(cat.id, {
      storeViews: Number(cat.views_count) || 0,
      productViews: 0,
      referralViews: 0,
      productViewsMap: new Map<string, number>(),
    });
  });

  // Referidos
  const referralMap = new Map<string, {
    code: string;
    isDirect: boolean;
    storeViews: number;
    productViews: number;
    catalogsMap: Map<string, number>;
  }>();

  // Asegurar entrada directa
  referralMap.set('direct', {
    code: 'Directo / Sin Referido',
    isDirect: true,
    storeViews: 0,
    productViews: 0,
    catalogsMap: new Map(),
  });

  // Países
  const countryMap = new Map<string, {
    countryCode: string;
    isUnknown: boolean;
    storeViews: number;
    productViews: number;
    referralViews: number;
    visitorsSet: Set<string>;
    catalogsMap: Map<string, number>;
  }>();

  // Procesar eventos de la tabla si existen
  if (events.length > 0) {
    events.forEach(ev => {
      const catId = ev.catalog_id;
      if (!catId) return;

      if (!storeMap.has(catId)) {
        storeMap.set(catId, {
          storeViews: 0,
          productViews: 0,
          referralViews: 0,
          productViewsMap: new Map(),
        });
      }
      const st = storeMap.get(catId)!;

      const isProd = !!ev.product_id;
      if (isProd) {
        st.productViews += 1;
        if (ev.product_id) {
          const prev = st.productViewsMap.get(ev.product_id) || 0;
          st.productViewsMap.set(ev.product_id, prev + 1);
        }
      } else {
        st.storeViews += 1;
      }

      const refCode = ev.referral_code?.trim() || 'direct';
      const refKey = refCode.toLowerCase();

      if (refCode !== 'direct') {
        st.referralViews += 1;
      }

      if (!referralMap.has(refKey)) {
        referralMap.set(refKey, {
          code: refCode,
          isDirect: false,
          storeViews: 0,
          productViews: 0,
          catalogsMap: new Map(),
        });
      }

      const refEntry = referralMap.get(refKey)!;
      if (isProd) {
        refEntry.productViews += 1;
      } else {
        refEntry.storeViews += 1;
      }

      const catCount = refEntry.catalogsMap.get(catId) || 0;
      refEntry.catalogsMap.set(catId, catCount + 1);

      // Acumulación por país
      const resolvedCode = isValidIsoCountry(ev.country_code)
        ? ev.country_code.trim().toUpperCase()
        : inferCountryFromTimezone(ev.timezone) || 'UNKNOWN';
      const isUnknownCountry = resolvedCode === 'UNKNOWN';

      if (!countryMap.has(resolvedCode)) {
        countryMap.set(resolvedCode, {
          countryCode: resolvedCode,
          isUnknown: isUnknownCountry,
          storeViews: 0,
          productViews: 0,
          referralViews: 0,
          visitorsSet: new Set<string>(),
          catalogsMap: new Map<string, number>(),
        });
      }
      const cEntry = countryMap.get(resolvedCode)!;
      if (isProd) {
        cEntry.productViews += 1;
      } else {
        cEntry.storeViews += 1;
      }
      if (refCode !== 'direct') {
        cEntry.referralViews += 1;
      }
      if (ev.visitor_id) {
        cEntry.visitorsSet.add(ev.visitor_id);
      }
      cEntry.catalogsMap.set(catId, (cEntry.catalogsMap.get(catId) || 0) + 1);
    });
  } else {
    // Si la tabla analytics_views aún no tiene registros (por ejemplo en ambiente local previo a eventos),
    // usamos los contadores existentes en products.views_count y catalogs.views_count
    products.forEach(p => {
      if (!p.catalog_id) return;
      const st = storeMap.get(p.catalog_id);
      if (st) {
        const v = Number(p.views_count) || 0;
        st.productViews += v;
        st.productViewsMap.set(p.id, v);
      }
    });
  }

  // 3. Construir lista organizada POR TIENDA
  const byStore: StoreAnalyticsItem[] = catalogs.map(cat => {
    const st = storeMap.get(cat.id) || {
      storeViews: 0,
      productViews: 0,
      referralViews: 0,
      productViewsMap: new Map(),
    };

    const owner = userMap.get(cat.user_id);
    const catProds = products.filter(p => p.catalog_id === cat.id);

    const prodsAnalytics = catProds.map(p => ({
      id: p.id,
      name: p.name || 'Sin nombre',
      price: p.price,
      currency: p.currency || 'CUP',
      imageUrl: p.imagen_url,
      viewsCount: Math.max(Number(p.views_count) || 0, st.productViewsMap.get(p.id) || 0),
    })).sort((a, b) => b.viewsCount - a.viewsCount);

    const computedProductViews = Math.max(
      st.productViews,
      prodsAnalytics.reduce((acc, curr) => acc + curr.viewsCount, 0)
    );

    return {
      catalogId: cat.id,
      catalogName: cat.name || 'Sin nombre',
      slug: cat.slug,
      logoUrl: cat.logo_url,
      ownerId: cat.user_id,
      ownerName: owner?.full_name || (owner as any)?.nombre || 'Desconocido',
      ownerPhone: owner?.phone || '',
      storeViews: st.storeViews,
      productViews: computedProductViews,
      totalViews: st.storeViews + computedProductViews,
      referralViews: st.referralViews,
      products: prodsAnalytics,
    };
  }).sort((a, b) => b.totalViews - a.totalViews);

  // 4. Construir lista organizada POR USUARIOS
  const userStoresMap = new Map<string, StoreAnalyticsItem[]>();
  byStore.forEach(s => {
    if (!userStoresMap.has(s.ownerId)) {
      userStoresMap.set(s.ownerId, []);
    }
    userStoresMap.get(s.ownerId)!.push(s);
  });

  const byUser: UserAnalyticsItem[] = users.map(u => {
    const userStores = userStoresMap.get(u.id) || [];
    const storesCount = userStores.length;
    const productsCount = userStores.reduce((acc, st) => acc + st.products.length, 0);
    const storeViews = userStores.reduce((acc, st) => acc + st.storeViews, 0);
    const productViews = userStores.reduce((acc, st) => acc + st.productViews, 0);

    return {
      userId: u.id,
      userName: u.full_name || (u as any).nombre || 'Usuario sin nombre',
      phone: u.phone || '',
      plan: u.plan || 'free',
      role: u.role || 'user',
      referralCode: u.referral_code,
      storesCount,
      productsCount,
      storeViews,
      productViews,
      totalViews: storeViews + productViews,
      stores: userStores.map(st => ({
        id: st.catalogId,
        name: st.catalogName,
        slug: st.slug,
        views: st.totalViews,
      })),
    };
  }).sort((a, b) => b.totalViews - a.totalViews);

  // 5. Construir lista organizada POR REFERIDOS
  // Aseguramos que aparezcan usuarios con código de referido incluso si aún tienen 0 vistas
  users.forEach(u => {
    if (u.referral_code) {
      const codeKey = u.referral_code.trim().toLowerCase();
      if (!referralMap.has(codeKey)) {
        referralMap.set(codeKey, {
          code: u.referral_code,
          isDirect: false,
          storeViews: 0,
          productViews: 0,
          catalogsMap: new Map(),
        });
      }
    }
  });

  const byReferral: ReferralAnalyticsItem[] = Array.from(referralMap.values()).map(ref => {
    const associatedUser = userByRefCodeMap.get(ref.code.toLowerCase());
    const catalogsTargeted = Array.from(ref.catalogsMap.entries()).map(([cId, count]) => {
      const cat = catalogMap.get(cId);
      return {
        id: cId,
        name: cat?.name || 'Tienda no encontrada',
        views: count,
      };
    }).sort((a, b) => b.views - a.views);

    return {
      code: ref.code,
      isDirect: ref.isDirect,
      affiliateUserId: associatedUser?.id || null,
      affiliateName: associatedUser
        ? (associatedUser.full_name || (associatedUser as any).nombre || associatedUser.phone)
        : (ref.isDirect ? 'Acceso Directo' : 'Afiliado Externo / No registrado'),
      affiliatePhone: associatedUser?.phone || null,
      storeViews: ref.storeViews,
      productViews: ref.productViews,
      totalViews: ref.storeViews + ref.productViews,
      catalogsTargeted,
    };
  }).sort((a, b) => {
    // Si uno es directo y el otro no, ordenamos primero por total de vistas
    return b.totalViews - a.totalViews;
  });

  // 6. Construir lista organizada POR PRODUCTO (Ranking global de productos)
  const byProduct: ProductAnalyticsItem[] = [];
  byStore.forEach(store => {
    store.products.forEach(p => {
      byProduct.push({
        id: p.id,
        name: p.name,
        catalogId: store.catalogId,
        catalogName: store.catalogName,
        catalogSlug: store.slug,
        ownerName: store.ownerName,
        ownerPhone: store.ownerPhone,
        price: p.price,
        currency: p.currency,
        imageUrl: p.imageUrl,
        viewsCount: p.viewsCount,
        referralViews: 0,
      });
    });
  });
  byProduct.sort((a, b) => b.viewsCount - a.viewsCount);

  // 6.5 Construir lista organizada POR PAÍS
  const totalGeoEvents = events.length;
  const byCountry: CountryAnalyticsItem[] = Array.from(countryMap.values())
    .map(c => {
      const totalViews = c.storeViews + c.productViews;
      const catalogsTargeted = Array.from(c.catalogsMap.entries())
        .map(([cId, count]) => {
          const cat = catalogMap.get(cId);
          return {
            id: cId,
            name: cat?.name || 'Tienda no encontrada',
            views: count,
          };
        })
        .sort((a, b) => b.views - a.views);

      return {
        countryCode: c.countryCode,
        countryName: getCountryName(c.isUnknown ? null : c.countryCode),
        flag: getCountryFlag(c.isUnknown ? null : c.countryCode),
        isUnknown: c.isUnknown,
        storeViews: c.storeViews,
        productViews: c.productViews,
        totalViews,
        referralViews: c.referralViews,
        uniqueVisitors: c.visitorsSet.size,
        percentage: totalGeoEvents > 0 ? Math.round((totalViews / totalGeoEvents) * 1000) / 10 : 0,
        catalogsTargeted,
      };
    })
    .sort((a, b) => {
      if (a.isUnknown !== b.isUnknown) return a.isUnknown ? 1 : -1;
      return b.totalViews - a.totalViews;
    });

  // 7. Calcular resumen global
  const totalStoreViews = byStore.reduce((acc, s) => acc + s.storeViews, 0);
  const totalProductViews = byStore.reduce((acc, s) => acc + s.productViews, 0);
  const totalReferralViews = byReferral
    .filter(r => !r.isDirect)
    .reduce((acc, r) => acc + r.totalViews, 0);

  const topStore = byStore.length > 0 && byStore[0].totalViews > 0
    ? { name: byStore[0].catalogName, views: byStore[0].totalViews }
    : null;

  const topProduct = byProduct.length > 0 && byProduct[0].viewsCount > 0
    ? { name: byProduct[0].name, views: byProduct[0].viewsCount }
    : null;

  const validTopReferrals = byReferral.filter(r => !r.isDirect && r.totalViews > 0);
  const topReferral = validTopReferrals.length > 0
    ? { code: validTopReferrals[0].code, views: validTopReferrals[0].totalViews }
    : null;

  const knownCountries = byCountry.filter(c => !c.isUnknown && c.totalViews > 0);
  const topCountry = knownCountries.length > 0
    ? {
        code: knownCountries[0].countryCode,
        name: knownCountries[0].countryName,
        flag: knownCountries[0].flag,
        views: knownCountries[0].totalViews,
      }
    : null;

  return {
    summary: {
      totalStoreViews,
      totalProductViews,
      totalCombinedViews: totalStoreViews + totalProductViews,
      totalReferralViews,
      activeStoresCount: catalogs.filter(c => c.is_active).length,
      activeUsersCount: registeredUsersCount,
      registeredUsersCount,
      newUsersInPeriodCount,
      countriesCount: knownCountries.length,
      topStore,
      topProduct,
      topReferral,
      topCountry,
    },
    timeSeries,
    events,
    byStore,
    byUser,
    byReferral,
    byCountry,
    byProduct,
  };
};
