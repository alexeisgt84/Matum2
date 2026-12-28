import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import handler from '../feed.js';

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

describe('api/feed.js handler', () => {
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

  it('genera feed RSS/Merchant XML válido filtrando catálogos bloqueados y productos sin precio', async () => {
    globalThis.fetch = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: vi.fn().mockResolvedValue([
          {
            id: 'cat-1',
            slug: 'tienda-uno',
            name: 'Tienda Uno & Co',
            logo_url: 'https://cdn.example.com/logo.png',
            is_active: true,
            is_public: true,
            is_blocked: false,
          },
          {
            id: 'cat-blocked',
            slug: 'bloqueada',
            name: 'Bloqueada',
            is_active: true,
            is_public: true,
            is_blocked: true,
          },
        ]),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: vi.fn().mockResolvedValue([
          {
            id: 'prod-1',
            catalog_id: 'cat-1',
            name: 'Camisa <XL>',
            description: 'Algodón "100%"',
            price: 1200,
            currency: 'CUP',
            imagen_url: 'https://cdn.example.com/camisa.png',
            is_active: true,
            is_out_of_stock: false,
            stock_status: 'available',
          },
          {
            id: 'prod-no-price',
            catalog_id: 'cat-1',
            name: 'Sin Precio',
            price: null,
            currency: 'CUP',
            is_active: true,
          },
          {
            id: 'prod-blocked',
            catalog_id: 'cat-blocked',
            name: 'De Tienda Bloqueada',
            price: 50,
            currency: 'USD',
            is_active: true,
          },
        ]),
      });

    const req = { headers: { host: 'nazaar.shop', 'x-forwarded-proto': 'https' } };
    const res = createMockRes();
    await handler(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('application/xml; charset=utf-8');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.body).toContain('xmlns:g="http://base.google.com/ns/1.0"');
    expect(res.body).toContain('<g:id>prod-1</g:id>');
    expect(res.body).toContain('<g:title>Camisa &lt;XL&gt;</g:title>');
    expect(res.body).toContain('<g:description>Algodón &quot;100%&quot;</g:description>');
    expect(res.body).toContain('<g:link>https://nazaar.shop/tienda-uno/p/prod-1</g:link>');
    expect(res.body).toContain('<g:availability>in_stock</g:availability>');
    expect(res.body).toContain('<g:price>1200.00 CUP</g:price>');
    expect(res.body).toContain('<g:condition>new</g:condition>');
    expect(res.body).toContain('<g:brand>Tienda Uno &amp; Co</g:brand>');
    expect(res.body).not.toContain('Sin Precio');
    expect(res.body).not.toContain('De Tienda Bloqueada');
  });

  it('devuelve canal RSS vacío y seguro cuando faltan variables de entorno o hay host malicioso', async () => {
    delete process.env.VITE_SUPABASE_URL;
    const req = { headers: { 'x-forwarded-host': 'evil.com' } };
    const res = createMockRes();
    await handler(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('<link>https://nazaar.shop/</link>');
    expect(res.body).not.toContain('evil.com');
    expect(res.body).not.toContain('<item>');
  });
});
