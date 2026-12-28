import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import handler from '../sitemap.js';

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

describe('api/sitemap.js handler', () => {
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

  it('genera sitemap XML válido con portada, tiendas públicas no bloqueadas y productos activos', async () => {
    globalThis.fetch = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: vi.fn().mockResolvedValue([
          {
            id: 'cat-1',
            slug: 'mi-tienda',
            updated_at: '2026-12-20T10:30:00Z',
            is_active: true,
            is_public: true,
            is_blocked: false,
          },
          {
            id: 'cat-blocked',
            slug: 'bloqueada',
            updated_at: '2026-12-20T10:30:00Z',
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
            created_at: '2026-12-21T08:00:00Z',
            is_active: true,
          },
          {
            id: 'prod-blocked',
            catalog_id: 'cat-blocked',
            created_at: '2026-12-21T08:00:00Z',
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
    expect(res.body).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(res.body).toContain('<loc>https://nazaar.shop/</loc>');
    expect(res.body).toContain('<loc>https://nazaar.shop/mi-tienda</loc>');
    expect(res.body).toContain('<lastmod>2026-12-20</lastmod>');
    expect(res.body).toContain('<loc>https://nazaar.shop/mi-tienda/p/prod-1</loc>');
    expect(res.body).toContain('<lastmod>2026-12-21</lastmod>');
    expect(res.body).not.toContain('bloqueada');
    expect(res.body).not.toContain('prod-blocked');
  });

  it('devuelve sitemap válido con solo la portada cuando faltan variables o falla Supabase', async () => {
    delete process.env.VITE_SUPABASE_URL;
    const req = { headers: { 'x-forwarded-host': 'evil.com' } };
    const res = createMockRes();
    await handler(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('<loc>https://nazaar.shop/</loc>');
    expect(res.body).not.toContain('evil.com');
  });
});
