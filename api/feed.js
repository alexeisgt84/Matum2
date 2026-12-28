// Función Serverless de Vercel para generar dinámicamente /feed.xml (RSS 2.0 + Google Merchant)
// con los productos activos con precio de tiendas públicas no bloqueadas.

import { resolveSafeBaseUrl, sanitizeImageUrl } from './og.js';

const escapeXml = (value = '') =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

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

const isProductOutOfStock = (product) =>
  Boolean(product && (product.is_out_of_stock || product.stock_status === 'out_of_stock'));

export default async function handler(req, res) {
  const baseUrl = resolveSafeBaseUrl(req?.headers || {});
  const defaultImage = `${baseUrl}/icon.png`;
  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY;

  const itemsXml = [];

  if (supabaseUrl && anonKey) {
    try {
      const catalogs = await fetchSupabaseList(
        supabaseUrl,
        anonKey,
        'catalogs?select=id,slug,name,logo_url,cover_url,is_active,is_public,is_blocked&is_active=eq.true&is_public=eq.true&limit=500'
      );

      const publicCatalogById = new Map();
      for (const catalog of catalogs) {
        if (!catalog || !catalog.id || !catalog.name) continue;
        if (catalog.is_active !== true || catalog.is_public !== true || catalog.is_blocked) continue;
        publicCatalogById.set(catalog.id, catalog);
      }

      if (publicCatalogById.size > 0) {
        const products = await fetchSupabaseList(
          supabaseUrl,
          anonKey,
          'products?select=id,catalog_id,name,description,price,currency,imagen_url,is_active,is_out_of_stock,stock_status&is_active=eq.true&limit=2000'
        );

        for (const product of products) {
          if (!product || !product.id || !product.name || product.is_active !== true) continue;
          if (product.price === null || product.price === undefined) continue;
          const numericPrice = Number(product.price);
          if (Number.isNaN(numericPrice) || !Number.isFinite(numericPrice)) continue;

          const catalog = publicCatalogById.get(product.catalog_id);
          if (!catalog) continue;

          const slugOrId = String(catalog.slug || catalog.id).trim();
          if (!slugOrId) continue;

          const link = `${baseUrl}/${encodeURIComponent(slugOrId)}/p/${encodeURIComponent(String(product.id))}`;
          const fallbackImg = sanitizeImageUrl(catalog.logo_url || catalog.cover_url, defaultImage);
          const imageLink = sanitizeImageUrl(product.imagen_url, fallbackImg);
          const description =
            String(product.description || '').trim() ||
            `Disponible en ${catalog.name}. Haz tu pedido directo por WhatsApp.`;
          const availability = isProductOutOfStock(product) ? 'out_of_stock' : 'in_stock';
          const currency = String(product.currency || 'CUP').trim().toUpperCase();
          const priceStr = `${numericPrice.toFixed(2)} ${currency}`;

          itemsXml.push(
            [
              '    <item>',
              `      <g:id>${escapeXml(product.id)}</g:id>`,
              `      <g:title>${escapeXml(product.name)}</g:title>`,
              `      <g:description>${escapeXml(description)}</g:description>`,
              `      <g:link>${escapeXml(link)}</g:link>`,
              `      <g:image_link>${escapeXml(imageLink)}</g:image_link>`,
              `      <g:availability>${availability}</g:availability>`,
              `      <g:price>${escapeXml(priceStr)}</g:price>`,
              '      <g:condition>new</g:condition>',
              `      <g:brand>${escapeXml(catalog.name)}</g:brand>`,
              '    </item>',
            ].join('\n')
          );
        }
      }
    } catch (err) {
      console.error('Error building feed.xml:', err);
    }
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>Nazaar — Catálogo de Productos</title>
    <link>${escapeXml(`${baseUrl}/`)}</link>
    <description>Productos de tiendas y catálogos públicos en Nazaar con pedidos directos por WhatsApp.</description>
${itemsXml.join('\n')}
  </channel>
</rss>`;

  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
  return res.status(200).send(xml);
}
