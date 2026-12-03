import { isNetworkError } from './offlineCache';

export const phoneToEmail = (phone: string): string => {
  const cleanPhone = phone.replace(/\D/g, '');
  return `${cleanPhone}@wcatalog.app`;
};

export const generateCode = (): string => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};

const TRANSIENT_AUTH_ERROR_CODES = new Set([
  'over_request_rate_limit',
  'request_timeout',
  'unexpected_failure',
  'rate_limit_cooldown',
]);

/**
 * Determina si un error de autenticación es transitorio (red, rate limit, timeout,
 * lock ocupado o 5xx) y no debe cerrar ni borrar la sesión local del dispositivo.
 */
export const isTransientAuthError = (err: unknown): boolean => {
  if (!err) return false;
  if (isNetworkError(err)) return true;

  const e = err as Record<string, any>;
  if (e?.isAcquireTimeout === true) return true;
  if (e?.name === 'AuthRetryableFetchError') return true;
  if (e?.status === 429 || (typeof e?.status === 'number' && e.status >= 500)) {
    return true;
  }
  if (typeof e?.code === 'string' && TRANSIENT_AUTH_ERROR_CODES.has(e.code)) {
    return true;
  }

  const msg = String(e?.message || '').toLowerCase();
  return (
    msg.includes('rate limit') ||
    msg.includes('too many requests') ||
    msg.includes('context deadline exceeded') ||
    msg.includes('temporarily') ||
    msg.includes('502') ||
    msg.includes('503') ||
    msg.includes('504')
  );
};
