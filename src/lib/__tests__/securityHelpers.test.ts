import { describe, it, expect } from 'vitest';
import {
  getCorsHeaders,
  handleCorsPreflight,
  isOriginAllowed,
  DEFAULT_ALLOWED_ORIGINS,
} from '../../../supabase/functions/_shared/cors';
import {
  isAllowedRemoteImageUrl,
  isValidEvolutionServerUrl,
  timingSafeEqual,
  validateEvolutionProxyRequest,
  validateGeminiRequest,
} from '../../../supabase/functions/_shared/security';

describe('Edge Functions _shared/cors (Control 13 - CORS controlado)', () => {
  it('permite orígenes oficiales y de Capacitor Android, y rechaza orígenes externos', () => {
    expect(isOriginAllowed('https://nazaar.shop', DEFAULT_ALLOWED_ORIGINS)).toBe(true);
    expect(isOriginAllowed('https://localhost', DEFAULT_ALLOWED_ORIGINS)).toBe(true);
    expect(isOriginAllowed('capacitor://localhost', DEFAULT_ALLOWED_ORIGINS)).toBe(true);
    expect(isOriginAllowed('https://evil.com', DEFAULT_ALLOWED_ORIGINS)).toBe(false);

    const allowedHeaders = getCorsHeaders(
      new Request('https://fn.test', { headers: { origin: 'https://nazaar.shop' } })
    );
    expect(allowedHeaders['Access-Control-Allow-Origin']).toBe('https://nazaar.shop');

    const blockedHeaders = getCorsHeaders(
      new Request('https://fn.test', { headers: { origin: 'https://evil.com' } })
    );
    expect(blockedHeaders['Access-Control-Allow-Origin']).toBeUndefined();

    const blockedPreflight = handleCorsPreflight(
      new Request('https://fn.test', { method: 'OPTIONS', headers: { origin: 'https://evil.com' } })
    );
    expect(blockedPreflight?.status).toBe(403);
  });
});

describe('Edge Functions _shared/security (Controles 3, 6, 9, 26)', () => {
  it('valida allowlist de evolution-proxy y bloquea path traversal / endpoints peligrosos', () => {
    expect(
      validateEvolutionProxyRequest({
        endpoint: '/instance/create',
        method: 'POST',
        instanceName: null,
        body: { instanceName: 'tienda_demo_1' },
        isAdmin: false,
      })
    ).toMatchObject({ valid: true, targetInstanceName: 'tienda_demo_1' });

    expect(
      validateEvolutionProxyRequest({
        endpoint: '/group/fetchAllGroups/tienda_demo_1?getParticipants=false',
        method: 'GET',
        instanceName: null,
        isAdmin: false,
      })
    ).toMatchObject({ valid: true, targetInstanceName: 'tienda_demo_1', requiresExistingOwnership: true });

    // Usuario estándar no puede listar todas las instancias del servidor
    expect(
      validateEvolutionProxyRequest({
        endpoint: '/instance/fetchInstances',
        method: 'GET',
        instanceName: null,
        isAdmin: false,
      })
    ).toMatchObject({ valid: false, status: 403 });

    // Admin sí puede
    expect(
      validateEvolutionProxyRequest({
        endpoint: '/instance/fetchInstances',
        method: 'GET',
        instanceName: null,
        isAdmin: true,
      })
    ).toMatchObject({ valid: true });

    // Bloquea path traversal y endpoints arbitrarios (/message/sendText)
    expect(
      validateEvolutionProxyRequest({
        endpoint: '/instance/../../admin',
        method: 'GET',
        instanceName: null,
        isAdmin: true,
      })
    ).toMatchObject({ valid: false, status: 400 });

    expect(
      validateEvolutionProxyRequest({
        endpoint: '/message/sendText',
        method: 'POST',
        instanceName: 'tienda_demo_1',
        isAdmin: false,
      })
    ).toMatchObject({ valid: false, status: 403 });
  });

  it('bloquea SSRF hacia localhost o redes privadas en Evolution Server y Nemu webhook', () => {
    expect(isValidEvolutionServerUrl('https://evo.nazaar.shop')).toBe(true);
    expect(isValidEvolutionServerUrl('http://127.0.0.1:8080')).toBe(false);
    expect(isValidEvolutionServerUrl('https://169.254.169.254/latest')).toBe(false);
    expect(isValidEvolutionServerUrl('https://192.168.1.10')).toBe(false);

    expect(isAllowedRemoteImageUrl('https://vkvgdaodurgdgltgwyse.supabase.co/storage/v1/object/public/p.jpg')).toBe(true);
    expect(isAllowedRemoteImageUrl('http://10.0.0.1/secret.jpg')).toBe(false);
    expect(isAllowedRemoteImageUrl('https://evil.com/ssrf.jpg')).toBe(false);
  });

  it('valida modelos/MIME de Gemini y comparación segura timingSafeEqual', () => {
    const ok = validateGeminiRequest({
      model: 'gemini-4-neon',
      mimeType: 'image/png',
      image: 'abc123',
      productName: 'Zapatillas',
      productInfo: 'Talla 42',
    });
    expect(ok.valid).toBe(true);
    expect(ok.safeModel).toBe('gemini-4-neon');

    const okLegacy = validateGeminiRequest({
      model: 'gemini-2.5-flash',
      mimeType: 'image/jpeg',
    });
    expect(okLegacy.valid).toBe(true);
    expect(okLegacy.safeModel).toBe('gemini-2.5-flash');

    const fallbackModel = validateGeminiRequest({
      model: 'modelo-inventado/../../evil',
      mimeType: 'image/jpeg',
    });
    expect(fallbackModel.valid).toBe(true);
    expect(fallbackModel.safeModel).toBe('gemini-4-hydrogen');

    const badMime = validateGeminiRequest({ mimeType: 'text/html' });
    expect(badMime.valid).toBe(false);

    expect(timingSafeEqual('secret-123', 'secret-123')).toBe(true);
    expect(timingSafeEqual('secret-123', 'secret-124')).toBe(false);
    expect(timingSafeEqual('short', 'longer-secret')).toBe(false);
  });
});
