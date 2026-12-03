import { createClient } from '@supabase/supabase-js';

const supabaseUrl = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_URL) || (typeof process !== 'undefined' ? process.env.VITE_SUPABASE_URL : undefined);
const supabaseAnonKey = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_ANON_KEY) || (typeof process !== 'undefined' ? process.env.VITE_SUPABASE_ANON_KEY : undefined);

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Faltan las variables de entorno de Supabase. ' +
      'Asegúrate de configurar VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en tu panel de Vercel.'
  );
}

let lastNetworkSuccessAt = 0;
let consecutiveNetworkFailures = 0;
let refreshRateLimitedUntil = 0;

export const resetAuthFetchStateForTests = () => {
  refreshRateLimitedUntil = 0;
  lastNetworkSuccessAt = 0;
  consecutiveNetworkFailures = 0;
};

const normalizeSessionObject = (
  obj: Record<string, unknown>,
  nowSec: number
): { obj: Record<string, unknown>; changed: boolean } => {
  if (
    typeof obj.access_token === 'string' &&
    typeof obj.expires_in === 'number' &&
    obj.expires_in > 0
  ) {
    const localExpiresAt = nowSec + Math.max(Math.floor(obj.expires_in) - 10, 0);
    const serverExpiresAt = typeof obj.expires_at === 'number' ? obj.expires_at : null;
    if (serverExpiresAt === null || Math.abs(serverExpiresAt - localExpiresAt) > 60) {
      return {
        obj: { ...obj, expires_at: localExpiresAt },
        changed: true,
      };
    }
  }
  return { obj, changed: false };
};

/**
 * Normaliza `expires_at` contra el reloj local usando `expires_in` cuando el reloj
 * del dispositivo difiere del reloj del servidor (>60s), evitando bucles infinitos
 * de refresh_token.
 */
export const normalizeSessionPayloadExpiresAt = (
  payload: unknown,
  nowMs = Date.now()
): { normalized: unknown; changed: boolean } => {
  if (!payload || typeof payload !== 'object') {
    return { normalized: payload, changed: false };
  }

  const nowSec = Math.floor(nowMs / 1000);
  const record = payload as Record<string, unknown>;

  const rootRes = normalizeSessionObject(record, nowSec);
  if (rootRes.changed) {
    return { normalized: rootRes.obj, changed: true };
  }

  if (record.session && typeof record.session === 'object') {
    const nestedRes = normalizeSessionObject(record.session as Record<string, unknown>, nowSec);
    if (nestedRes.changed) {
      return {
        normalized: { ...record, session: nestedRes.obj },
        changed: true,
      };
    }
  }

  return { normalized: payload, changed: false };
};

const dispatchNetworkStatus = (online: boolean) => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('matum:network-status', { detail: { online } }));
  }
};

export const customFetch: typeof fetch = async (input, init) => {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    dispatchNetworkStatus(false);
    throw new TypeError('Failed to fetch: device is offline');
  }

  const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
  const method = (init?.method || 'GET').toUpperCase();
  const isStorageUpload = url.includes('/storage/v1/object/') && method !== 'GET';
  const isEdgeFunction = url.includes('/functions/v1/');
  const isAuthRequest = url.includes('/auth/v1/');
  const isWriteRequest = method !== 'GET' && method !== 'HEAD';
  const isRefreshTokenRequest =
    isAuthRequest &&
    method === 'POST' &&
    url.includes('/auth/v1/token') &&
    url.includes('grant_type=refresh_token');

  if (isRefreshTokenRequest && Date.now() < refreshRateLimitedUntil) {
    return new Response(
      JSON.stringify({
        error: 'rate_limit_cooldown',
        message: 'Temporarily rate limited, retry later',
      }),
      { status: 503, headers: { 'content-type': 'application/json' } }
    );
  }

  const timeoutMs =
    isStorageUpload || isEdgeFunction
      ? 45000
      : isAuthRequest || isWriteRequest
        ? 30000
        : 25000;

  const controller = new AbortController();
  let abortedByCaller = false;
  let abortedByTimeout = false;

  const handleCallerAbort = () => {
    abortedByCaller = true;
    const reason = init?.signal?.reason || new DOMException('The user aborted a request.', 'AbortError');
    try {
      controller.abort(reason);
    } catch {
      controller.abort();
    }
  };

  if (init?.signal) {
    if (init.signal.aborted) {
      handleCallerAbort();
    } else {
      init.signal.addEventListener('abort', handleCallerAbort, { once: true });
    }
  }

  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      abortedByTimeout = true;
      const timeoutErr = new DOMException('Failed to fetch: network timeout', 'TimeoutError');
      try {
        controller.abort(timeoutErr);
      } catch {
        controller.abort();
      }
      reject(timeoutErr);
    }, timeoutMs);
  });

  try {
    const response = await Promise.race([
      fetch(input, { ...init, signal: controller.signal }),
      timeoutPromise,
    ]);
    consecutiveNetworkFailures = 0;
    lastNetworkSuccessAt = Date.now();
    dispatchNetworkStatus(true);

    if (isRefreshTokenRequest && response.status === 429) {
      const retryAfter = response.headers.get('retry-after');
      const parsedRetry = retryAfter ? Number(retryAfter) : NaN;
      const cooldownMs =
        Number.isFinite(parsedRetry) && parsedRetry > 0
          ? Math.min(Math.max(parsedRetry * 1000, 15_000), 60_000)
          : 35_000;
      refreshRateLimitedUntil = Date.now() + cooldownMs;
      return new Response(
        JSON.stringify({
          error: 'over_request_rate_limit',
          message: 'Too many refresh requests, retrying later',
        }),
        { status: 503, headers: { 'content-type': 'application/json' } }
      );
    }

    if (isRefreshTokenRequest && response.status === 500) {
      return new Response(
        JSON.stringify({
          error: 'unexpected_failure',
          message: 'Temporary auth server error',
        }),
        { status: 503, headers: { 'content-type': 'application/json' } }
      );
    }

    if (
      isAuthRequest &&
      response.ok &&
      (url.includes('/auth/v1/token') ||
        url.includes('/auth/v1/signup') ||
        url.includes('/auth/v1/verify'))
    ) {
      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('application/json')) {
        try {
          const payload = await response.clone().json();
          const { normalized, changed } = normalizeSessionPayloadExpiresAt(payload);
          if (changed) {
            const headers = new Headers(response.headers);
            headers.delete('content-length');
            return new Response(JSON.stringify(normalized), {
              status: response.status,
              statusText: response.statusText,
              headers,
            });
          }
        } catch {
          // ignore non-parseable body and return original response
        }
      }
    }

    return response;
  } catch (err: any) {
    if (abortedByCaller || (!abortedByTimeout && err?.name === 'AbortError')) {
      throw err;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      consecutiveNetworkFailures++;
      dispatchNetworkStatus(false);
    } else {
      consecutiveNetworkFailures++;
      const recentlySucceeded = Date.now() - lastNetworkSuccessAt < 10000;
      if (!recentlySucceeded && consecutiveNetworkFailures >= 3) {
        dispatchNetworkStatus(false);
      }
    }
    throw err;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
    if (init?.signal) {
      init.signal.removeEventListener('abort', handleCallerAbort);
    }
  }
};

const authLocks = new Map<string, Promise<unknown>>();

const createLockAcquireTimeoutError = (name: string): Error => {
  const err = new Error(`Acquiring auth lock "${name}" timed out`);
  (err as any).isAcquireTimeout = true;
  return err;
};

/**
 * Lock en memoria por nombre para serializar operaciones concurrentes de Auth
 * dentro de la misma pestaña o WebView.
 */
const inMemoryAuthLock = async <R>(
  name: string,
  fn: () => Promise<R>
): Promise<R> => {
  const prev = authLocks.get(name) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = prev.then(() => current, () => current);
  authLocks.set(name, chained);
  await prev.catch(() => {});
  try {
    return await fn();
  } finally {
    release();
    if (authLocks.get(name) === chained) {
      authLocks.delete(name);
    }
  }
};

/**
 * Lock híbrido multi-pestaña: usa navigator.locks para coordinar
 * refresh_token entre pestañas del mismo navegador y evitar revocaciones por doble uso,
 * con fallback a inMemoryAuthLock en entornos sin LockManager o si el navegador lo bloquea.
 */
export const crossTabAuthLock = async <R>(
  name: string,
  acquireTimeout: number,
  fn: () => Promise<R>
): Promise<R> => {
  if (typeof navigator === 'undefined' || !navigator.locks?.request) {
    return inMemoryAuthLock(name, fn);
  }

  const lockName = `matum-auth:${name}`;

  if (acquireTimeout === 0) {
    try {
      return await navigator.locks.request(
        lockName,
        { mode: 'exclusive', ifAvailable: true },
        async (lock) => {
          if (!lock) {
            throw createLockAcquireTimeoutError(lockName);
          }
          return fn();
        }
      );
    } catch (err: any) {
      if (err?.name === 'NotSupportedError' || err?.name === 'SecurityError') {
        return inMemoryAuthLock(name, fn);
      }
      throw err;
    }
  }

  const timeoutMs =
    typeof acquireTimeout === 'number' && acquireTimeout > 0
      ? Math.max(acquireTimeout, 15000)
      : 35000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await navigator.locks.request(
      lockName,
      { mode: 'exclusive', signal: controller.signal },
      async () => {
        clearTimeout(timer);
        return fn();
      }
    );
  } catch (err: any) {
    clearTimeout(timer);
    if (err?.name === 'AbortError') {
      throw createLockAcquireTimeoutError(lockName);
    }
    if (err?.name === 'NotSupportedError' || err?.name === 'SecurityError') {
      return inMemoryAuthLock(name, fn);
    }
    throw err;
  }
};

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    lock: crossTabAuthLock,
  },
  global: {
    fetch: customFetch,
  },
});
