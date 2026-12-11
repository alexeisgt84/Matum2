const INSTANCE_NAME_RE = /^[A-Za-z0-9_-]{1,64}$/;
const INSTANCE_CONNECT_RE = /^[A-Za-z0-9_-]{1,64}(\?number=\d{6,20})?$/;
const FETCH_GROUPS_RE = /^\/group\/fetchAllGroups\/([A-Za-z0-9_-]{1,64})(\?getParticipants=(true|false))?$/;
const ALLOWED_PROXY_METHODS = new Set(['GET', 'POST', 'DELETE']);

export const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';

export const ALLOWED_GEMINI_MODELS = new Set([
  // Gemini 4 Series
  'gemini-4-hydrogen',
  'gemini-4-neon',
  'gemini-4-carbon',
  // Gemini 3 Series
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
  'gemini-3-flash-preview',
  'gemini-3.1-pro-preview',
  'gemini-3.1-flash-lite',
  // Gemini 2.5 Series (Compatibilidad)
  'gemini-2.5-flash',
  'gemini-2.5-pro',
  'gemini-2.5-flash-lite',
]);

export const ALLOWED_GEMINI_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);

export const MAX_GEMINI_IMAGE_BASE64_CHARS = 8_000_000;
export const MAX_PRODUCT_NAME_CHARS = 200;
export const MAX_PRODUCT_INFO_CHARS = 4000;

export function timingSafeEqual(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i++) {
    const ca = i < a.length ? a.charCodeAt(i) : 0;
    const cb = i < b.length ? b.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}

function hasUnsafePathChars(value: string): boolean {
  return (
    value.includes('..') ||
    value.includes('//') ||
    value.includes('://') ||
    value.includes('@') ||
    /[\r\n\0]/.test(value)
  );
}

export interface EvolutionProxyValidationInput {
  endpoint: unknown;
  method: unknown;
  instanceName: unknown;
  body?: unknown;
  isAdmin: boolean;
}

export interface EvolutionProxyValidationResult {
  valid: boolean;
  status: number;
  error?: string;
  normalizedMethod?: 'GET' | 'POST' | 'DELETE';
  normalizedEndpoint?: string;
  normalizedInstanceName?: string | null;
  targetInstanceName?: string | null;
  requiresExistingOwnership?: boolean;
}

export function validateEvolutionProxyRequest(
  input: EvolutionProxyValidationInput
): EvolutionProxyValidationResult {
  const method = String(input.method || 'GET').toUpperCase();
  if (!ALLOWED_PROXY_METHODS.has(method)) {
    return { valid: false, status: 405, error: 'Método HTTP no permitido en proxy.' };
  }

  if (typeof input.endpoint !== 'string' || !input.endpoint.trim()) {
    return { valid: false, status: 400, error: 'Endpoint requerido.' };
  }

  const endpoint = input.endpoint.trim();
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;

  if (hasUnsafePathChars(cleanEndpoint)) {
    return { valid: false, status: 400, error: 'Endpoint inválido.' };
  }

  const rawInstanceName =
    typeof input.instanceName === 'string' && input.instanceName.trim() !== ''
      ? input.instanceName.trim()
      : null;

  if (rawInstanceName && hasUnsafePathChars(rawInstanceName)) {
    return { valid: false, status: 400, error: 'Nombre de instancia inválido.' };
  }

  // 1. Listar todas las instancias de un servidor: solo administradores
  if (method === 'GET' && cleanEndpoint === '/instance/fetchInstances' && !rawInstanceName) {
    if (!input.isAdmin) {
      return { valid: false, status: 403, error: 'Solo administradores pueden listar todas las instancias.' };
    }
    return {
      valid: true,
      status: 200,
      normalizedMethod: 'GET',
      normalizedEndpoint: cleanEndpoint,
      normalizedInstanceName: null,
      targetInstanceName: null,
      requiresExistingOwnership: false,
    };
  }

  // 2. Crear instancia
  if (method === 'POST' && cleanEndpoint === '/instance/create' && !rawInstanceName) {
    const bodyObj = (input.body && typeof input.body === 'object' ? input.body : {}) as Record<string, unknown>;
    const bodyInstanceName = typeof bodyObj.instanceName === 'string' ? bodyObj.instanceName.trim() : '';
    if (!INSTANCE_NAME_RE.test(bodyInstanceName)) {
      return { valid: false, status: 400, error: 'Nombre de instancia inválido para creación.' };
    }
    return {
      valid: true,
      status: 200,
      normalizedMethod: 'POST',
      normalizedEndpoint: cleanEndpoint,
      normalizedInstanceName: null,
      targetInstanceName: bodyInstanceName,
      requiresExistingOwnership: false,
    };
  }

  // 3. Conectar instancia (QR o pairing code con ?number=...)
  if (method === 'GET' && cleanEndpoint === '/instance/connect') {
    if (!rawInstanceName || !INSTANCE_CONNECT_RE.test(rawInstanceName)) {
      return { valid: false, status: 400, error: 'Nombre de instancia inválido.' };
    }
    const baseInstanceName = rawInstanceName.split('?')[0];
    return {
      valid: true,
      status: 200,
      normalizedMethod: 'GET',
      normalizedEndpoint: cleanEndpoint,
      normalizedInstanceName: rawInstanceName,
      targetInstanceName: baseInstanceName,
      requiresExistingOwnership: false,
    };
  }

  // 4. Estado, logout o eliminación de una instancia perteneciente al usuario
  if (
    (method === 'GET' && cleanEndpoint === '/instance/connectionState') ||
    (method === 'DELETE' && (cleanEndpoint === '/instance/logout' || cleanEndpoint === '/instance/delete'))
  ) {
    if (!rawInstanceName || !INSTANCE_NAME_RE.test(rawInstanceName)) {
      return { valid: false, status: 400, error: 'Nombre de instancia inválido.' };
    }
    return {
      valid: true,
      status: 200,
      normalizedMethod: method as 'GET' | 'DELETE',
      normalizedEndpoint: cleanEndpoint,
      normalizedInstanceName: rawInstanceName,
      targetInstanceName: rawInstanceName,
      requiresExistingOwnership: true,
    };
  }

  // 5. Obtener grupos de WhatsApp de una instancia del usuario
  if (method === 'GET' && !rawInstanceName) {
    const match = cleanEndpoint.match(FETCH_GROUPS_RE);
    if (match) {
      return {
        valid: true,
        status: 200,
        normalizedMethod: 'GET',
        normalizedEndpoint: cleanEndpoint,
        normalizedInstanceName: null,
        targetInstanceName: match[1],
        requiresExistingOwnership: true,
      };
    }
  }

  return { valid: false, status: 403, error: 'Operación no permitida en el proxy.' };
}

export function isPrivateOrLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) {
    return true;
  }
  if (host === '::1' || host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80')) {
    return true;
  }

  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [, a, b] = ipv4Match.map(Number);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  return false;
}

export function isValidEvolutionServerUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    if (isPrivateOrLocalHostname(parsed.hostname)) return false;
    return true;
  } catch {
    return false;
  }
}

export function isAllowedRemoteImageUrl(urlStr: string, allowedHosts: string[] = []): boolean {
  try {
    const parsed = new URL(urlStr);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    if (isPrivateOrLocalHostname(host)) return false;

    if (allowedHosts.length === 0) {
      return host.endsWith('.supabase.co');
    }

    return allowedHosts.some((pattern) => {
      const p = pattern.trim().toLowerCase();
      if (!p) return false;
      if (p.startsWith('*.')) {
        return host.endsWith(p.slice(1)) && host.length > p.slice(1).length;
      }
      return host === p;
    });
  } catch {
    return false;
  }
}

export interface GeminiValidationInput {
  model?: unknown;
  mimeType?: unknown;
  image?: unknown;
  productName?: unknown;
  productInfo?: unknown;
}

export interface GeminiValidationResult {
  valid: boolean;
  error?: string;
  safeModel: string;
  safeMimeType: string;
  safeImage: string;
  safeProductName: string;
  safeProductInfo: string;
}

export function validateGeminiRequest(input: GeminiValidationInput): GeminiValidationResult {
  const rawModel = typeof input.model === 'string' ? input.model.trim() : '';
  const safeModel = ALLOWED_GEMINI_MODELS.has(rawModel) ? rawModel : DEFAULT_GEMINI_MODEL;

  const rawMime = typeof input.mimeType === 'string' ? input.mimeType.trim().toLowerCase() : 'image/jpeg';
  if (!ALLOWED_GEMINI_MIME_TYPES.has(rawMime)) {
    return {
      valid: false,
      error: 'Tipo MIME de imagen no soportado.',
      safeModel,
      safeMimeType: 'image/jpeg',
      safeImage: '',
      safeProductName: '',
      safeProductInfo: '',
    };
  }

  const rawImage = typeof input.image === 'string' ? input.image.trim() : '';
  if (rawImage.length > MAX_GEMINI_IMAGE_BASE64_CHARS) {
    return {
      valid: false,
      error: 'La imagen enviada excede el tamaño máximo permitido.',
      safeModel,
      safeMimeType: rawMime,
      safeImage: '',
      safeProductName: '',
      safeProductInfo: '',
    };
  }

  const safeProductName =
    typeof input.productName === 'string' ? input.productName.trim().slice(0, MAX_PRODUCT_NAME_CHARS) : '';
  const safeProductInfo =
    typeof input.productInfo === 'string' ? input.productInfo.trim().slice(0, MAX_PRODUCT_INFO_CHARS) : '';

  return {
    valid: true,
    safeModel,
    safeMimeType: rawMime,
    safeImage: rawImage,
    safeProductName,
    safeProductInfo,
  };
}
