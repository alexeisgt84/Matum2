import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';

type SupabaseModule = typeof import('../supabase');

describe('supabase auth hardening', () => {
  let mod: SupabaseModule;
  const originalFetch = globalThis.fetch;
  const originalLocks = navigator.locks;

  beforeAll(async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://test-project.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'test-anon-key');
    mod = await import('../supabase');
  });

  beforeEach(() => {
    vi.restoreAllMocks();
    mod.resetAuthFetchStateForTests();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    Object.defineProperty(navigator, 'locks', {
      configurable: true,
      value: originalLocks,
    });
  });

  describe('normalizeSessionPayloadExpiresAt', () => {
    const nowMs = 1_700_000_000_000;
    const nowSec = Math.floor(nowMs / 1000);

    it('no modifica expires_at cuando el reloj está sincronizado', () => {
      const payload = {
        access_token: 'tok',
        expires_in: 3600,
        expires_at: nowSec + 3590,
      };
      const res = mod.normalizeSessionPayloadExpiresAt(payload, nowMs);
      expect(res.changed).toBe(false);
      expect(res.normalized).toBe(payload);
    });

    it('normaliza expires_at cuando el reloj local está adelantado +1h', () => {
      const serverNowSec = nowSec - 3600;
      const payload = {
        access_token: 'tok',
        expires_in: 3600,
        expires_at: serverNowSec + 3600,
      };
      const res = mod.normalizeSessionPayloadExpiresAt(payload, nowMs);
      expect(res.changed).toBe(true);
      expect((res.normalized as any).expires_at).toBe(nowSec + 3590);
    });

    it('normaliza expires_at cuando el reloj local está atrasado -1h', () => {
      const serverNowSec = nowSec + 3600;
      const payload = {
        access_token: 'tok',
        expires_in: 3600,
        expires_at: serverNowSec + 3600,
      };
      const res = mod.normalizeSessionPayloadExpiresAt(payload, nowMs);
      expect(res.changed).toBe(true);
      expect((res.normalized as any).expires_at).toBe(nowSec + 3590);
    });

    it('normaliza expires_at en formato anidado { session: {...} }', () => {
      const payload = {
        user: { id: 'u1' },
        session: {
          access_token: 'tok',
          expires_in: 3600,
          expires_at: nowSec - 100,
        },
      };
      const res = mod.normalizeSessionPayloadExpiresAt(payload, nowMs);
      expect(res.changed).toBe(true);
      expect((res.normalized as any).session.expires_at).toBe(nowSec + 3590);
    });
  });

  describe('customFetch', () => {
    it('convierte 429 en 503 y activa cooldown sin golpear la red en la siguiente llamada', async () => {
      const fetchMock = vi.fn().mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'over_request_rate_limit' }), {
          status: 429,
          headers: { 'content-type': 'application/json', 'retry-after': '20' },
        })
      );
      globalThis.fetch = fetchMock as any;

      const refreshUrl = 'https://test-project.supabase.co/auth/v1/token?grant_type=refresh_token';
      const firstRes = await mod.customFetch(refreshUrl, { method: 'POST' });
      expect(firstRes.status).toBe(503);
      expect(fetchMock).toHaveBeenCalledTimes(1);

      const secondRes = await mod.customFetch(refreshUrl, { method: 'POST' });
      expect(secondRes.status).toBe(503);
      const secondBody = await secondRes.json();
      expect(secondBody.error).toBe('rate_limit_cooldown');
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('convierte 500 de refresh_token en 503 para evitar borrado de sesión', async () => {
      globalThis.fetch = vi.fn().mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'unexpected_failure' }), {
          status: 500,
          headers: { 'content-type': 'application/json' },
        })
      ) as any;

      const res = await mod.customFetch(
        'https://test-project.supabase.co/auth/v1/token?grant_type=refresh_token',
        { method: 'POST' }
      );
      expect(res.status).toBe(503);
    });

    it('mantiene 400 sin alterar en refresh_token', async () => {
      globalThis.fetch = vi.fn().mockResolvedValueOnce(
        new Response(JSON.stringify({ error_code: 'refresh_token_not_found' }), {
          status: 400,
          headers: { 'content-type': 'application/json' },
        })
      ) as any;

      const res = await mod.customFetch(
        'https://test-project.supabase.co/auth/v1/token?grant_type=refresh_token',
        { method: 'POST' }
      );
      expect(res.status).toBe(400);
    });

    it('normaliza expires_at en respuestas 200 de /auth/v1/token cuando hay desfase de reloj', async () => {
      const skewedExpiresAt = Math.floor(Date.now() / 1000) + 10_000;
      globalThis.fetch = vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            access_token: 'eyJ.test.sig',
            expires_in: 3600,
            expires_at: skewedExpiresAt,
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        )
      ) as any;

      const res = await mod.customFetch(
        'https://test-project.supabase.co/auth/v1/token?grant_type=password',
        { method: 'POST' }
      );
      expect(res.status).toBe(200);
      const body = await res.json();
      const expectedApprox = Math.floor(Date.now() / 1000) + 3590;
      expect(Math.abs(body.expires_at - expectedApprox)).toBeLessThanOrEqual(5);
    });
  });

  describe('crossTabAuthLock', () => {
    it('usa ifAvailable: true cuando acquireTimeout === 0 y lanza isAcquireTimeout si está ocupado sin ejecutar fn', async () => {
      const requestMock = vi.fn(async (_name: string, options: any, cb: (lock: any) => Promise<any>) => {
        expect(options.ifAvailable).toBe(true);
        return cb(null);
      });
      Object.defineProperty(navigator, 'locks', {
        configurable: true,
        value: { request: requestMock },
      });

      const fn = vi.fn();
      await expect(mod.crossTabAuthLock('token', 0, fn)).rejects.toMatchObject({
        isAcquireTimeout: true,
      });
      expect(fn).not.toHaveBeenCalled();
    });

    it('lanza isAcquireTimeout ante AbortError sin ejecutar fn', async () => {
      const requestMock = vi.fn().mockRejectedValueOnce(new DOMException('Aborted', 'AbortError'));
      Object.defineProperty(navigator, 'locks', {
        configurable: true,
        value: { request: requestMock },
      });

      const fn = vi.fn();
      await expect(mod.crossTabAuthLock('token', 5000, fn)).rejects.toMatchObject({
        isAcquireTimeout: true,
      });
      expect(fn).not.toHaveBeenCalled();
    });
  });
});
