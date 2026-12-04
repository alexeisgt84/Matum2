export const DEFAULT_ALLOWED_ORIGINS = [
  'https://nazaar.shop',
  'https://www.nazaar.shop',
  'https://localhost',
  'capacitor://localhost',
  'http://localhost:5173',
  'http://localhost:4173',
  'http://localhost:3000',
];

const DEFAULT_FALLBACK_ORIGIN = 'https://nazaar.shop';
const ALLOW_HEADERS = 'authorization, x-client-info, apikey, content-type';

function readEnv(key: string): string | undefined {
  const denoEnv = (globalThis as { Deno?: { env?: { get?: (k: string) => string | undefined } } }).Deno?.env;
  if (denoEnv && typeof denoEnv.get === 'function') {
    return denoEnv.get(key);
  }
  return undefined;
}

export function getAllowedOrigins(extraOriginsRaw?: string): string[] {
  const raw = extraOriginsRaw !== undefined ? extraOriginsRaw : readEnv('ALLOWED_ORIGINS');
  if (!raw || !raw.trim()) {
    return DEFAULT_ALLOWED_ORIGINS;
  }

  const parsed = raw
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  return Array.from(new Set([...DEFAULT_ALLOWED_ORIGINS, ...parsed]));
}

export function isOriginAllowed(origin: string | null | undefined, allowedOrigins: string[]): boolean {
  if (!origin) return false;
  const normalized = origin.trim();
  if (allowedOrigins.includes(normalized)) return true;

  // Permite comodines explícitos de preview configurados en ALLOWED_ORIGINS (ej: https://*.vercel.app)
  for (const pattern of allowedOrigins) {
    if (pattern.startsWith('https://*.')) {
      const suffix = pattern.slice('https://*'.length); // ".vercel.app"
      if (normalized.startsWith('https://') && normalized.endsWith(suffix)) {
        const hostPart = normalized.slice('https://'.length, normalized.length - suffix.length);
        if (hostPart.length > 0 && /^[a-z0-9-]+$/i.test(hostPart)) {
          return true;
        }
      }
    }
  }

  return false;
}

export function getCorsHeaders(
  req: Request,
  methods = 'POST, OPTIONS',
  allowedOrigins: string[] = getAllowedOrigins()
): Record<string, string> {
  const origin = req.headers.get('origin');
  const allowed = isOriginAllowed(origin, allowedOrigins);

  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers': ALLOW_HEADERS,
    'Access-Control-Allow-Methods': methods,
    Vary: 'Origin',
  };

  if (allowed && origin) {
    headers['Access-Control-Allow-Origin'] = origin.trim();
  } else if (!origin) {
    headers['Access-Control-Allow-Origin'] = DEFAULT_FALLBACK_ORIGIN;
  }

  return headers;
}

export function handleCorsPreflight(
  req: Request,
  methods = 'POST, OPTIONS',
  allowedOrigins: string[] = getAllowedOrigins()
): Response | null {
  if (req.method !== 'OPTIONS') return null;

  const origin = req.headers.get('origin');
  if (origin && !isOriginAllowed(origin, allowedOrigins)) {
    return new Response(JSON.stringify({ error: 'Origen no autorizado' }), {
      status: 403,
      headers: {
        'Content-Type': 'application/json',
        Vary: 'Origin',
      },
    });
  }

  return new Response('ok', {
    status: 200,
    headers: getCorsHeaders(req, methods, allowedOrigins),
  });
}
