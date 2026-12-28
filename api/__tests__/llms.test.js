import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import handler from '../llms.js';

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

describe('api/llms.js handler', () => {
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

  it('genera Markdown estructurado con tiendas públicas y preguntas frecuentes', async () => {
    globalThis.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: vi.fn().mockResolvedValue([
        {
          id: 'cat-1',
          slug: 'cafe-habana',
          name: 'Café Habana',
          slogan: 'Café artesanal\ny repostería',
          footer_address: 'Vedado, La Habana',
          is_active: true,
          is_public: true,
          is_blocked: false,
        },
        {
          id: 'cat-2',
          slug: 'oculta',
          name: 'Oculta',
          is_active: true,
          is_public: false,
          is_blocked: false,
        },
      ]),
    });

    const req = { headers: { host: 'nazaar.shop', 'x-forwarded-proto': 'https' } };
    const res = createMockRes();
    await handler(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('text/markdown; charset=utf-8');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.body).toContain('# Nazaar');
    expect(res.body).toContain('## Tiendas y Catálogos Públicos');
    expect(res.body).toContain(
      '- [Café Habana](https://nazaar.shop/cafe-habana): Café artesanal y repostería — Ubicación: Vedado, La Habana'
    );
    expect(res.body).not.toContain('Oculta');
    expect(res.body).toContain('## Preguntas Frecuentes');
  });

  it('devuelve Markdown de respaldo si falla la consulta a Supabase', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    globalThis.fetch = vi.fn().mockRejectedValueOnce(new Error('Network down'));

    const req = { headers: { host: 'nazaar.shop' } };
    const res = createMockRes();
    await handler(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('# Nazaar');
    expect(res.body).toContain('https://nazaar.shop/');
    errSpy.mockRestore();
  });
});
