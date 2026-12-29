// Función Serverless de Vercel para generar dinámicamente /llms.txt
// ofreciendo a buscadores y asistentes de IA un resumen estructurado en Markdown de Nazaar.

import { resolveSafeBaseUrl } from './og.js';

const cleanText = (value = '') =>
  String(value || '')
    .replace(/\s+/g, ' ')
    .trim();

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

export default async function handler(req, res) {
  const baseUrl = resolveSafeBaseUrl(req?.headers || {});
  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY;

  let publicCatalogs = [];

  if (supabaseUrl && anonKey) {
    try {
      const rows = await fetchSupabaseList(
        supabaseUrl,
        anonKey,
        'catalogs?select=id,slug,name,slogan,description,catalog_type,footer_address,is_active,is_public,is_blocked&is_active=eq.true&is_public=eq.true&order=views_count.desc.nullslast&limit=100'
      );
      publicCatalogs = rows.filter(
        (c) => c && c.id && c.name && c.is_active === true && c.is_public === true && !c.is_blocked
      );
    } catch (err) {
      console.error('Error building llms.txt:', err);
    }
  }

  const lines = [
    '# Nazaar',
    '',
    '> Nazaar (nazaar.shop) es una plataforma de tiendas, catálogos online y marketplace donde los usuarios exploran productos y realizan pedidos directos por WhatsApp. Soporta precios en CUP y USD, envíos y un programa de afiliados.',
    '',
    '## Páginas principales',
    '',
    `- [Inicio — Directorio de tiendas y catálogos](${baseUrl}/): Explora todas las tiendas públicas y el marketplace en Nazaar.`,
    `- [Política de Devoluciones y Reembolsos](${baseUrl}/politica-de-devoluciones): Condiciones de devoluciones por error o daño en entrega, reglas de domicilio y reembolsos.`,
    `- [Reglas y Proceder de Garantía](${baseUrl}/politica-de-garantia): Reglas obligatorias, plazos por categoría, requisitos de embalaje original, causales de anulación y protocolo paso a paso.`,
    `- [Sitemap XML](${baseUrl}/sitemap.xml): Índice completo de tiendas y productos públicos.`,
    '',
    '## Tiendas y Catálogos Públicos',
    '',
  ];

  if (publicCatalogs.length > 0) {
    for (const catalog of publicCatalogs) {
      const slugOrId = String(catalog.slug || catalog.id).trim();
      const name = cleanText(catalog.name);
      const summary = cleanText(catalog.slogan || catalog.description);
      const address = cleanText(catalog.footer_address);
      const metaParts = [];
      if (summary) metaParts.push(summary);
      if (address) metaParts.push(`Ubicación: ${address}`);
      const url = `${baseUrl}/${encodeURIComponent(slugOrId)}`;
      if (metaParts.length > 0) {
        lines.push(`- [${name}](${url}): ${metaParts.join(' — ')}`);
      } else {
        lines.push(`- [${name}](${url})`);
      }
    }
  } else {
    lines.push(`- Consulta el directorio actualizado en ${baseUrl}/`);
  }

  lines.push(
    '',
    '## Preguntas Frecuentes',
    '',
    '### ¿Qué es Nazaar?',
    'Nazaar es una plataforma web y aplicación para descubrir tiendas y catálogos online, comparar productos y comprar directamente con cada vendedor por WhatsApp.',
    '',
    '### ¿Cómo comprar en una tienda de Nazaar?',
    'Ingresa a cualquier tienda pública, agrega los productos deseados al carrito y envía el pedido directo al WhatsApp del vendedor con los precios en CUP o USD.',
    '',
    '### ¿Cómo crear una tienda en Nazaar?',
    `Regístrate en ${baseUrl}/register, crea tu catálogo con logo, portada, colores y productos, y comparte tu enlace público personalizado con tus clientes.`
  );

  res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
  return res.status(200).send(lines.join('\n') + '\n');
}
