import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import handler from '../og.js';

function createMockRes() {
  const headers = {};
  const res = {
    statusCode: 200,
    body: undefined,
    headers,
    setHeader(name, value) {
      headers[String(name).toLowerCase()] = value;
    },
    status(code) {
      res.statusCode = code;
      return res;
    },
    send(payload) {
      res.body = payload;
      return res;
    },
  };
  return res;
}

describe('api/og.js handler (XSS, Host spoofing y validación de parámetros)', () => {
  const originalFetch = globalThis.fetch;
  const originalEnvUrl = process.env.VITE_SUPABASE_URL;
  const originalEnvAnon = process.env.VITE_SUPABASE_ANON_KEY;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.VITE_SUPABASE_URL = 'https://example.supabase.co';
    process.env.VITE_SUPABASE_ANON_KEY = 'anon-key';
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    process.env.VITE_SUPABASE_URL = originalEnvUrl;
    process.env.VITE_SUPABASE_ANON_KEY = originalEnvAnon;
  });

  it('sirve metadatos OG escapados y cabeceras de seguridad para un slug válido', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: vi.fn().mockResolvedValue([
        {
          id: 'cat-1',
          slug: 'mi-tienda',
          name: 'Tienda <script>alert(1)</script>',
          slogan: 'Ofertas "top" & más',
          logo_url: 'https://cdn.example.com/logo.png',
          is_active: true,
          is_public: true,
        },
      ]),
    });

    const req = {
      query: { slug: 'mi-tienda' },
      headers: { host: 'nazaar.shop', 'x-forwarded-proto': 'https' },
    };
    const res = createMockRes();

    await handler(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(res.body).not.toContain('<script>alert(1)</script>');
    expect(res.body).toContain('Tienda &lt;script&gt;alert(1)&lt;/script&gt;');
    expect(res.body).toContain('https://nazaar.shop/mi-tienda');
  });

  it('neutraliza Host Header Injection, URLs javascript: en imágenes y slugs con operadores PostgREST', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: vi.fn().mockResolvedValue([
        {
          id: 'cat-1',
          slug: 'tienda-segura',
          name: 'Tienda Segura',
          logo_url: 'javascript:alert(1)',
          is_active: true,
          is_public: true,
        },
      ]),
    });

    const reqEvilHost = {
      query: { slug: 'tienda-segura' },
      headers: { 'x-forwarded-host': 'evil.attacker.com', 'x-forwarded-proto': 'http' },
    };
    const res1 = createMockRes();
    await handler(reqEvilHost, res1);

    expect(res1.body).toContain('https://nazaar.shop/tienda-segura');
    expect(res1.body).not.toContain('evil.attacker.com');
    expect(res1.body).not.toContain('javascript:alert');
    expect(res1.body).toContain('https://nazaar.shop/icon.png');

    // Slug inválido con operadores PostgREST no debe consultar Supabase
    globalThis.fetch.mockClear();
    const reqBadSlug = {
      query: { slug: 'a&or=(id.neq.0)' },
      headers: { host: 'nazaar.shop' },
    };
    const res2 = createMockRes();
    await handler(reqBadSlug, res2);
    expect(globalThis.fetch).not.toHaveBeenCalled();
    expect(res2.body).toContain('Tienda en Nazaar');
  });
});
