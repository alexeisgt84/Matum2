// Función Serverless de Vercel para generar dinámicamente /sitemap.xml
// incluyendo la portada, todas las tiendas públicas activas y sus productos activos.

import { resolveSafeBaseUrl } from './og.js';

const escapeXml = (value = '') =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

const formatLastMod = (rawDate) => {
  if (!rawDate) return null;
  const date = new Date(rawDate);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().split('T')[0];
};

async function fetchSupabaseList(supabaseUrl, anonKey, path) {
  const res = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
    },
  });
  if (!res.ok) return [];
  const rows = await res.json();
  return Array.isArray(rows) ? rows : [];
}

function buildUrlEntry({ loc, lastmod, changefreq, priority }) {
  const lines = ['  <url>', `    <loc>${escapeXml(loc)}</loc>`];
  if (lastmod) {
    lines.push(`    <lastmod>${escapeXml(lastmod)}</lastmod>`);
  }
  if (changefreq) {
    lines.push(`    <changefreq>${escapeXml(changefreq)}</changefreq>`);
  }
  if (priority) {
    lines.push(`    <priority>${escapeXml(priority)}</priority>`);
  }
  lines.push('  </url>');
  return lines.join('\n');
}

export default async function handler(req, res) {
  const baseUrl = resolveSafeBaseUrl(req?.headers || {});
  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY;

  const entries = [
    buildUrlEntry({
      loc: `${baseUrl}/`,
      changefreq: 'daily',
      priority: '1.0',
    }),
    buildUrlEntry({
      loc: `${baseUrl}/politica-de-devoluciones`,
      changefreq: 'monthly',
      priority: '0.4',
    }),
    buildUrlEntry({
      loc: `${baseUrl}/politica-de-garantia`,
      changefreq: 'monthly',
      priority: '0.4',
    }),
  ];

  if (supabaseUrl && anonKey) {
    try {
      const catalogs = await fetchSupabaseList(
        supabaseUrl,
        anonKey,
        'catalogs?select=id,slug,updated_at,is_active,is_public,is_blocked&is_active=eq.true&is_public=eq.true&limit=1000'
      );

      const publicCatalogs = catalogs.filter(
        (c) => c && c.id && c.is_active === true && c.is_public === true && !c.is_blocked
      );

      const catalogSlugById = new Map();
      for (const catalog of publicCatalogs) {
        const slugOrId = String(catalog.slug || catalog.id).trim();
        if (!slugOrId) continue;
        catalogSlugById.set(catalog.id, slugOrId);
        entries.push(
          buildUrlEntry({
            loc: `${baseUrl}/${encodeURIComponent(slugOrId)}`,
            lastmod: formatLastMod(catalog.updated_at),
            changefreq: 'daily',
            priority: '0.8',
          })
        );
      }

      if (catalogSlugById.size > 0) {
        const products = await fetchSupabaseList(
          supabaseUrl,
          anonKey,
          'products?select=id,catalog_id,created_at,is_active&is_active=eq.true&limit=5000'
        );

        for (const product of products) {
          if (!product || !product.id || product.is_active !== true) continue;
          const slugOrId = catalogSlugById.get(product.catalog_id);
          if (!slugOrId) continue;
          entries.push(
            buildUrlEntry({
              loc: `${baseUrl}/${encodeURIComponent(slugOrId)}/p/${encodeURIComponent(String(product.id))}`,
              lastmod: formatLastMod(product.created_at),
              changefreq: 'weekly',
              priority: '0.6',
            })
          );
        }
      }
    } catch (err) {
      console.error('Error building sitemap.xml:', err);
    }
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join('\n')}
</urlset>`;

  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
  return res.status(200).send(xml);
}
