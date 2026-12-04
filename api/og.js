// Función Edge/Serverless de Vercel para servir etiquetas Open Graph a los bots de WhatsApp,
// Telegram, Facebook, X y Discord cuando se comparte el enlace de una tienda o de un producto.

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SAFE_SLUG_RE = /^[A-Za-z0-9_-]{1,120}$/;
const SAFE_PRODUCT_ID_RE = /^[A-Za-z0-9_-]{1,80}$/;

const escapeHtml = (value = '') =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export function resolveSafeBaseUrl(headers = {}) {
  const rawProto = String(headers['x-forwarded-proto'] || 'https').split(',')[0].trim().toLowerCase();
  const rawHost = String(headers['x-forwarded-host'] || headers.host || 'nazaar.shop')
    .split(',')[0]
    .trim()
    .toLowerCase();

  const isLocal = /^localhost(:\d{1,5})?$/.test(rawHost) || /^127\.0\.0\.1(:\d{1,5})?$/.test(rawHost);
  const isOfficial = rawHost === 'nazaar.shop' || rawHost === 'www.nazaar.shop';
  const isVercelPreview = /^[a-z0-9-]{1,63}\.vercel\.app$/.test(rawHost);

  if (!isLocal && !isOfficial && !isVercelPreview) {
    return 'https://nazaar.shop';
  }

  const proto = isLocal && rawProto === 'http' ? 'http' : 'https';
  return `${proto}://${rawHost}`;
}

export function sanitizeImageUrl(rawUrl, fallbackUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return fallbackUrl;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return fallbackUrl;
  } catch {
    return fallbackUrl;
  }
}

async function fetchSupabase(supabaseUrl, anonKey, path) {
  const res = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
    },
  });
  if (!res.ok) return null;
  const rows = await res.json();
  return Array.isArray(rows) ? rows[0] || null : null;
}

export default async function handler(req, res) {
  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY;
  const rawSlug = String(req.query?.slug || '').trim();
  const rawProductId = req.query?.productId ? String(req.query.productId).trim() : null;

  const isValidSlug = UUID_RE.test(rawSlug) || SAFE_SLUG_RE.test(rawSlug);
  const isValidProductId = rawProductId === null || UUID_RE.test(rawProductId) || SAFE_PRODUCT_ID_RE.test(rawProductId);

  const slug = isValidSlug ? rawSlug : '';
  const productId = rawProductId && isValidProductId ? rawProductId : null;

  const baseUrl = resolveSafeBaseUrl(req.headers || {});
  const canonicalUrl = slug
    ? productId
      ? `${baseUrl}/${encodeURIComponent(slug)}/p/${encodeURIComponent(productId)}`
      : `${baseUrl}/${encodeURIComponent(slug)}`
    : baseUrl;

  let title = 'Tienda en Nazaar';
  let description = 'Explora el catálogo y haz tu pedido directo por WhatsApp.';
  const defaultImage = `${baseUrl}/icon.png`;
  let image = defaultImage;

  if (supabaseUrl && anonKey && slug && isValidProductId) {
    try {
      const catSelect =
        'id,slug,name,slogan,description,logo_url,cover_url,is_active,is_public';
      let catalog = await fetchSupabase(
        supabaseUrl,
        anonKey,
        `catalogs?select=${catSelect}&slug=eq.${encodeURIComponent(slug)}&limit=1`
      );
      if (!catalog && UUID_RE.test(slug)) {
        catalog = await fetchSupabase(
          supabaseUrl,
          anonKey,
          `catalogs?select=${catSelect}&id=eq.${encodeURIComponent(slug)}&limit=1`
        );
      }

      if (catalog && catalog.is_active && catalog.is_public) {
        title = catalog.name;
        description =
          catalog.slogan ||
          catalog.description ||
          `Explora los productos de ${catalog.name} y pide por WhatsApp.`;
        image = sanitizeImageUrl(catalog.logo_url || catalog.cover_url, defaultImage);

        if (productId) {
          const prodSelect = 'id,name,description,price,currency,imagen_url,is_active';
          const product = await fetchSupabase(
            supabaseUrl,
            anonKey,
            `products?select=${prodSelect}&id=eq.${encodeURIComponent(productId)}&catalog_id=eq.${encodeURIComponent(catalog.id)}&limit=1`
          );

          if (product && product.is_active) {
            const priceLabel =
              product.price !== null && product.price !== undefined
                ? `${Number(product.price).toLocaleString()} ${product.currency || 'CUP'}`
                : '';
            title = priceLabel
              ? `${product.name} · ${priceLabel} | ${catalog.name}`
              : `${product.name} | ${catalog.name}`;
            description =
              product.description ||
              `Disponible en ${catalog.name}. Haz tu pedido por WhatsApp.`;
            image = sanitizeImageUrl(product.imagen_url, image);
          }
        }
      }
    } catch (err) {
      console.error('Error building OG metadata:', err);
    }
  }

  const html = `<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <meta property="og:site_name" content="Nazaar" />
    <meta property="og:type" content="${productId ? 'product' : 'website'}" />
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
    <meta property="og:image" content="${escapeHtml(image)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(title)}" />
    <meta name="twitter:description" content="${escapeHtml(description)}" />
    <meta name="twitter:image" content="${escapeHtml(image)}" />
  </head>
  <body></body>
</html>`;

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
  return res.status(200).send(html);
}
