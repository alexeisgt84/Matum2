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

describe('api/og.js handler (XSS, Host spoofing, SEO y bots de IA)', () => {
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
    globalThis.fetch = vi.fn()
      .mockResolvedValueOnce({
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
            is_blocked: false,
          },
        ]),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: vi.fn().mockResolvedValue([
          {
            id: 'prod-1',
            name: 'Zapatos </script><script>alert(2)</script>',
            description: 'Calzado cómodo',
            price: 1500,
            currency: 'CUP',
            imagen_url: 'https://cdn.example.com/zapatos.png',
            is_active: true,
            is_out_of_stock: false,
            stock_status: 'available',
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
    expect(res.body).not.toContain('</script><script>alert(2)</script>');
    expect(res.body).toContain('Tienda &lt;script&gt;alert(1)&lt;/script&gt;');
    expect(res.body).toContain('<link rel="canonical" href="https://nazaar.shop/mi-tienda" />');
    expect(res.body).toContain('href="https://nazaar.shop/mi-tienda/p/prod-1"');
    expect(res.body).toContain('"@type":"Store"');
    expect(res.body).toContain('"@type":"BreadcrumbList"');
    expect(res.body).toContain('"@type":"ItemList"');
    expect(res.body).toContain('\\u003c/script>');
  });

  it('neutraliza Host Header Injection, URLs javascript: en imágenes y slugs con operadores PostgREST', async () => {
    globalThis.fetch = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: vi.fn().mockResolvedValue([
          {
            id: 'cat-1',
            slug: 'tienda-segura',
            name: 'Tienda Segura',
            logo_url: 'javascript:alert(1)',
            is_active: true,
            is_public: true,
            is_blocked: false,
          },
        ]),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: vi.fn().mockResolvedValue([]),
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

  it('sirve HTML semántico y JSON-LD en modo portada (home=1)', async () => {
    globalThis.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: vi.fn().mockResolvedValue([
        {
          id: 'cat-1',
          slug: 'bodega-central',
          name: 'Bodega Central',
          slogan: 'Todo para tu hogar',
          is_active: true,
          is_public: true,
          is_blocked: false,
        },
      ]),
    });

    const req = {
      query: { home: '1' },
      headers: { host: 'nazaar.shop', 'x-forwarded-proto': 'https' },
    };
    const res = createMockRes();
    await handler(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('<link rel="canonical" href="https://nazaar.shop/" />');
    expect(res.body).toContain('<h1>Nazaar — Tiendas y Catálogos Online</h1>');
    expect(res.body).toContain('href="https://nazaar.shop/bodega-central"');
    expect(res.body).toContain('"@type":"Organization"');
    expect(res.body).toContain('"@type":"WebSite"');
    expect(res.body).toContain('"@type":"FAQPage"');
    expect(res.body).toContain('"@type":"ItemList"');
  });

  it('sirve JSON-LD Product, Offer, BreadcrumbList y canonical /p/ para un producto válido', async () => {
    globalThis.fetch = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: vi.fn().mockResolvedValue([
          {
            id: 'cat-1',
            slug: 'tech-store',
            name: 'Tech Store',
            is_active: true,
            is_public: true,
            is_blocked: false,
          },
        ]),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: vi.fn().mockResolvedValue([
          {
            id: 'prod-42',
            name: 'Audífonos Pro',
            description: 'Cancelación de ruido',
            price: 45,
            currency: 'USD',
            imagen_url: 'https://cdn.example.com/audifonos.png',
            is_active: true,
            is_out_of_stock: false,
            stock_status: 'available',
            warranty: '6 meses',
          },
        ]),
      });

    const req = {
      query: { slug: 'tech-store', productId: 'prod-42' },
      headers: { host: 'nazaar.shop', 'x-forwarded-proto': 'https' },
    };
    const res = createMockRes();
    await handler(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('<link rel="canonical" href="https://nazaar.shop/tech-store/p/prod-42" />');
    expect(res.body).toContain('<h1>Audífonos Pro</h1>');
    expect(res.body).toContain('6 meses');
    expect(res.body).toContain('"@type":"Product"');
    expect(res.body).toContain('"@type":"Offer"');
    expect(res.body).toContain('"priceCurrency":"USD"');
    expect(res.body).toContain('https://schema.org/InStock');
    expect(res.body).toContain('"@type":"BreadcrumbList"');
  });

  it('sirve HTML semántico y JSON-LD para la página de Política de Devoluciones y Reembolsos (page=return-policy)', async () => {
    const req = {
      query: { page: 'return-policy' },
      headers: { host: 'nazaar.shop', 'x-forwarded-proto': 'https' },
    };
    const res = createMockRes();
    await handler(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('<link rel="canonical" href="https://nazaar.shop/politica-de-devoluciones" />');
    expect(res.body).toContain('Política de Devoluciones y Reembolsos');
    expect(res.body).toContain('arrepentimiento');
    expect(res.body).toContain('domicilio');
    expect(res.body).toContain('href="https://nazaar.shop/politica-de-garantia"');
    expect(res.body).toContain('"@type":"WebPage"');
  });

  it('sirve HTML semántico y JSON-LD para la página de Reglas y Proceder de Garantía (page=warranty-policy)', async () => {
    const req = {
      query: { page: 'warranty-policy' },
      headers: { host: 'nazaar.shop', 'x-forwarded-proto': 'https' },
    };
    const res = createMockRes();
    await handler(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('<link rel="canonical" href="https://nazaar.shop/politica-de-garantia" />');
    expect(res.body).toContain('Reglas y Proceder de Garantía');
    expect(res.body).toContain('15 días naturales');
    expect(res.body).toContain('embalaje original');
    expect(res.body).toContain('Paso 1');
    expect(res.body).toContain('Felicity Solar');
    expect(res.body).toContain('"@type":"WebPage"');
  });
});
