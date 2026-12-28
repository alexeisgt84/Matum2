// Función Edge/Serverless de Vercel para servir etiquetas Open Graph, JSON-LD y HTML semántico
// a los bots de redes sociales, buscadores (Google, Bing, DuckDuckGo) e IA (ChatGPT, Perplexity, Claude).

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

const safeJsonLd = (data) => JSON.stringify(data).replace(/</g, '\\u003c');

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

async function fetchSupabaseRows(supabaseUrl, anonKey, path) {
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

async function fetchSupabase(supabaseUrl, anonKey, path) {
  const rows = await fetchSupabaseRows(supabaseUrl, anonKey, path);
  return rows[0] || null;
}

const isProductOutOfStock = (product) =>
  Boolean(product && (product.is_out_of_stock || product.stock_status === 'out_of_stock'));

const formatPriceLabel = (product) => {
  if (!product || product.price === null || product.price === undefined) return '';
  const numeric = Number(product.price);
  if (Number.isNaN(numeric)) return '';
  return `${numeric.toLocaleString('es-ES')} ${product.currency || 'CUP'}`;
};

function renderHtmlDocument({
  title,
  description,
  canonicalUrl,
  image,
  ogType = 'website',
  robots = 'index, follow',
  jsonLd = null,
  bodyHtml = '',
}) {
  const jsonLdScript = jsonLd
    ? `\n    <script type="application/ld+json">${safeJsonLd(jsonLd)}</script>`
    : '';

  return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <meta name="robots" content="${escapeHtml(robots)}" />
    <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
    <meta property="og:site_name" content="Nazaar" />
    <meta property="og:locale" content="es_ES" />
    <meta property="og:type" content="${escapeHtml(ogType)}" />
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
    <meta property="og:image" content="${escapeHtml(image)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(title)}" />
    <meta name="twitter:description" content="${escapeHtml(description)}" />
    <meta name="twitter:image" content="${escapeHtml(image)}" />${jsonLdScript}
  </head>
  <body>${bodyHtml}</body>
</html>`;
}

function sendHtml(res, html) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
  return res.status(200).send(html);
}

export default async function handler(req, res) {
  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY;
  const rawHome = String(req.query?.home || '').trim();
  const rawPage = String(req.query?.page || '').trim();
  const rawSlug = req.query?.slug !== undefined ? String(req.query.slug).trim() : '';
  const rawProductId = req.query?.productId ? String(req.query.productId).trim() : null;

  const baseUrl = resolveSafeBaseUrl(req.headers || {});
  const defaultImage = `${baseUrl}/icon.png`;

  // Modo página legal: Política de Devoluciones y Reembolsos (Google Merchant Center)
  if (rawPage === 'return-policy') {
    const policyTitle = 'Política de Devoluciones y Reembolsos · Nazaar';
    const policyDescription =
      'Conoce las condiciones, plazos y proceso de devoluciones, cambios y reembolsos para compras realizadas en las tiendas de Nazaar (nazaar.shop).';
    const policyUrl = `${baseUrl}/politica-de-devoluciones`;
    const bodyHtml = `
    <nav aria-label="Ruta de navegación">
      <a href="${escapeHtml(`${baseUrl}/`)}">Nazaar</a> /
      <span>Política de Devoluciones y Reembolsos</span>
    </nav>
    <main>
      <header>
        <h1>Política de Devoluciones y Reembolsos</h1>
        <p>Esta política aplica a las compras realizadas en las tiendas y catálogos públicos de Nazaar (nazaar.shop). Última actualización: diciembre de 2026.</p>
      </header>
      <section>
        <h2>1. Plazo de devolución</h2>
        <p>Tienes un plazo de 7 días naturales a partir de la recepción del producto para solicitar una devolución o cambio. Si la ficha del producto indica una garantía superior, prevalecerá el plazo de garantía especificado por la tienda.</p>
      </section>
      <section>
        <h2>2. Condiciones para aceptar una devolución</h2>
        <ul>
          <li>El producto debe encontrarse sin uso, en su empaque original y con todos sus accesorios y etiquetas.</li>
          <li>También se aceptan devoluciones cuando el producto llega con defecto de fábrica, dañado durante el transporte o distinto al artículo solicitado.</li>
        </ul>
      </section>
      <section>
        <h2>3. Productos no elegibles</h2>
        <p>Por razones de seguridad e higiene, no aplican devoluciones por cambio de opinión en artículos perecederos, productos de higiene personal abiertos ni artículos hechos bajo pedido personalizado, salvo que presenten defecto de origen o error en la entrega.</p>
      </section>
      <section>
        <h2>4. Cómo solicitar una devolución</h2>
        <p>Escríbenos directamente al WhatsApp de la tienda donde realizaste tu pedido indicando el nombre del producto, la fecha de compra y el motivo de la devolución. Si el artículo presenta un defecto o daño, adjunta fotos o un video breve para agilizar la validación.</p>
      </section>
      <section>
        <h2>5. Costos de envío de devolución</h2>
        <ul>
          <li>Sin costo para el cliente cuando el producto llegue defectuoso, dañado o incorrecto.</li>
          <li>En devoluciones por cambio de opinión, el costo del envío de regreso corre por cuenta del comprador (o puede coordinarse la entrega directa con la tienda).</li>
        </ul>
      </section>
      <section>
        <h2>6. Reembolsos y cambios</h2>
        <p>Una vez recibido y verificado el estado del producto, podrás elegir entre un cambio por un artículo igual o un reembolso por el mismo medio de pago acordado con la tienda (efectivo, transferencia o USDT) en un plazo de 3 a 7 días hábiles.</p>
      </section>
      <section>
        <h2>7. Contacto</h2>
        <p>Para iniciar cualquier solicitud o resolver dudas sobre un pedido, contacta directamente a la tienda correspondiente dentro de <a href="${escapeHtml(`${baseUrl}/`)}">nazaar.shop</a>.</p>
      </section>
    </main>`;

    return sendHtml(
      res,
      renderHtmlDocument({
        title: policyTitle,
        description: policyDescription,
        canonicalUrl: policyUrl,
        image: defaultImage,
        ogType: 'website',
        robots: 'index, follow',
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: policyTitle,
          url: policyUrl,
          inLanguage: 'es',
          description: policyDescription,
        },
        bodyHtml,
      })
    );
  }

  // Modo portada: se activa explícitamente con home=1 o cuando no se pasa slug ni productId
  const isHomeMode = rawHome === '1' || (!rawSlug && !rawProductId);

  if (isHomeMode) {
    const homeTitle = 'Nazaar — Tiendas, Catálogos Online y Marketplace con Pedidos por WhatsApp';
    const homeDescription =
      'Explora tiendas y catálogos online en Nazaar. Descubre productos con precios en CUP y USD y realiza tus pedidos directos por WhatsApp.';
    const homeUrl = `${baseUrl}/`;

    let publicCatalogs = [];
    if (supabaseUrl && anonKey) {
      try {
        const rows = await fetchSupabaseRows(
          supabaseUrl,
          anonKey,
          'catalogs?select=id,slug,name,slogan,description,logo_url,cover_url,is_active,is_public,is_blocked&is_active=eq.true&is_public=eq.true&order=views_count.desc.nullslast&limit=50'
        );
        publicCatalogs = rows.filter(
          (c) => c && c.id && c.name && c.is_active === true && c.is_public === true && !c.is_blocked
        );
      } catch (err) {
        console.error('Error building homepage SEO:', err);
      }
    }

    const faqItems = [
      {
        q: '¿Qué es Nazaar?',
        a: 'Nazaar es una plataforma de tiendas, catálogos online y marketplace que permite descubrir productos y hacer pedidos directos al vendedor por WhatsApp.',
      },
      {
        q: '¿Cómo comprar en una tienda de Nazaar?',
        a: 'Elige una tienda del directorio, agrega los productos al carrito y envía tu pedido directamente por WhatsApp con soporte para CUP y USD.',
      },
      {
        q: '¿Cómo crear mi propia tienda en Nazaar?',
        a: 'Crea una cuenta, configura tu catálogo con logo, portada y productos, y comparte tu enlace personalizado en redes sociales y WhatsApp.',
      },
    ];

    const storeListHtml =
      publicCatalogs.length > 0
        ? `<ul>${publicCatalogs
            .map((cat) => {
              const slugOrId = String(cat.slug || cat.id).trim();
              const href = `${baseUrl}/${encodeURIComponent(slugOrId)}`;
              const desc = cat.slogan || cat.description || '';
              return `<li><a href="${escapeHtml(href)}">${escapeHtml(cat.name)}</a>${
                desc ? ` — ${escapeHtml(desc)}` : ''
              }</li>`;
            })
            .join('')}</ul>`
        : '<p>Explora las tiendas y catálogos disponibles en Nazaar.</p>';

    const faqHtml = faqItems
      .map((item) => `<h3>${escapeHtml(item.q)}</h3><p>${escapeHtml(item.a)}</p>`)
      .join('');

    const bodyHtml = `
    <header>
      <h1>Nazaar — Tiendas y Catálogos Online</h1>
      <p>${escapeHtml(homeDescription)}</p>
    </header>
    <main>
      <section>
        <h2>Tiendas y Catálogos Públicos</h2>
        ${storeListHtml}
      </section>
      <section>
        <h2>Preguntas Frecuentes</h2>
        ${faqHtml}
      </section>
    </main>`;

    const jsonLdGraph = [
      {
        '@type': 'Organization',
        name: 'Nazaar',
        url: homeUrl,
        logo: defaultImage,
        description: homeDescription,
      },
      {
        '@type': 'WebSite',
        name: 'Nazaar',
        url: homeUrl,
        inLanguage: 'es',
        potentialAction: {
          '@type': 'SearchAction',
          target: `${homeUrl}?q={search_term_string}`,
          'query-input': 'required name=search_term_string',
        },
      },
      {
        '@type': 'FAQPage',
        mainEntity: faqItems.map((item) => ({
          '@type': 'Question',
          name: item.q,
          acceptedAnswer: {
            '@type': 'Answer',
            text: item.a,
          },
        })),
      },
    ];

    if (publicCatalogs.length > 0) {
      jsonLdGraph.push({
        '@type': 'ItemList',
        name: 'Tiendas y Catálogos Públicos en Nazaar',
        itemListElement: publicCatalogs.map((cat, idx) => {
          const slugOrId = String(cat.slug || cat.id).trim();
          return {
            '@type': 'ListItem',
            position: idx + 1,
            name: cat.name,
            url: `${baseUrl}/${encodeURIComponent(slugOrId)}`,
          };
        }),
      });
    }

    return sendHtml(
      res,
      renderHtmlDocument({
        title: homeTitle,
        description: homeDescription,
        canonicalUrl: homeUrl,
        image: defaultImage,
        ogType: 'website',
        robots: 'index, follow',
        jsonLd: {
          '@context': 'https://schema.org',
          '@graph': jsonLdGraph,
        },
        bodyHtml,
      })
    );
  }

  // Modo tienda / producto
  const isValidSlug = UUID_RE.test(rawSlug) || SAFE_SLUG_RE.test(rawSlug);
  const isValidProductId =
    rawProductId === null || UUID_RE.test(rawProductId) || SAFE_PRODUCT_ID_RE.test(rawProductId);

  const slug = isValidSlug ? rawSlug : '';
  const productId = rawProductId && isValidProductId ? rawProductId : null;

  let canonicalUrl = slug
    ? productId
      ? `${baseUrl}/${encodeURIComponent(slug)}/p/${encodeURIComponent(productId)}`
      : `${baseUrl}/${encodeURIComponent(slug)}`
    : `${baseUrl}/`;

  let title = 'Tienda en Nazaar';
  let description = 'Explora el catálogo y haz tu pedido directo por WhatsApp.';
  let image = defaultImage;
  let ogType = productId ? 'product' : 'website';
  let jsonLd = null;
  let bodyHtml = '';

  if (supabaseUrl && anonKey && slug && isValidProductId) {
    try {
      const catSelect =
        'id,slug,name,slogan,description,logo_url,cover_url,footer_address,footer_schedule,is_active,is_public,is_blocked';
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

      if (catalog && catalog.is_active && catalog.is_public && !catalog.is_blocked) {
        const canonicalSlug = String(catalog.slug || catalog.id).trim();
        const storeUrl = `${baseUrl}/${encodeURIComponent(canonicalSlug)}`;

        title = catalog.name;
        description =
          catalog.slogan ||
          catalog.description ||
          `Explora los productos de ${catalog.name} y pide por WhatsApp.`;
        image = sanitizeImageUrl(catalog.logo_url || catalog.cover_url, defaultImage);

        if (productId) {
          canonicalUrl = `${storeUrl}/p/${encodeURIComponent(productId)}`;
          const prodSelect =
            'id,name,description,price,currency,imagen_url,is_active,is_out_of_stock,stock_status,warranty';
          const product = await fetchSupabase(
            supabaseUrl,
            anonKey,
            `products?select=${prodSelect}&id=eq.${encodeURIComponent(productId)}&catalog_id=eq.${encodeURIComponent(catalog.id)}&limit=1`
          );

          if (product && product.is_active) {
            const priceLabel = formatPriceLabel(product);
            const outOfStock = isProductOutOfStock(product);
            const availabilityLabel = outOfStock ? 'Agotado' : 'Disponible';
            const availabilitySchema = outOfStock
              ? 'https://schema.org/OutOfStock'
              : 'https://schema.org/InStock';

            title = priceLabel
              ? `${product.name} · ${priceLabel} | ${catalog.name}`
              : `${product.name} | ${catalog.name}`;
            description =
              product.description ||
              `Disponible en ${catalog.name}. Haz tu pedido por WhatsApp.`;
            image = sanitizeImageUrl(product.imagen_url, image);
            ogType = 'product';

            const productSchema = {
              '@type': 'Product',
              name: product.name,
              description,
              image,
              url: canonicalUrl,
              seller: {
                '@type': 'Store',
                name: catalog.name,
                url: storeUrl,
              },
            };

            if (product.price !== null && product.price !== undefined && !Number.isNaN(Number(product.price))) {
              productSchema.offers = {
                '@type': 'Offer',
                price: Number(product.price),
                priceCurrency: product.currency || 'CUP',
                availability: availabilitySchema,
                url: canonicalUrl,
                seller: {
                  '@type': 'Store',
                  name: catalog.name,
                  url: storeUrl,
                },
              };
            }

            jsonLd = {
              '@context': 'https://schema.org',
              '@graph': [
                productSchema,
                {
                  '@type': 'BreadcrumbList',
                  itemListElement: [
                    {
                      '@type': 'ListItem',
                      position: 1,
                      name: 'Nazaar',
                      item: `${baseUrl}/`,
                    },
                    {
                      '@type': 'ListItem',
                      position: 2,
                      name: catalog.name,
                      item: storeUrl,
                    },
                    {
                      '@type': 'ListItem',
                      position: 3,
                      name: product.name,
                      item: canonicalUrl,
                    },
                  ],
                },
              ],
            };

            bodyHtml = `
    <nav aria-label="Ruta de navegación">
      <a href="${escapeHtml(`${baseUrl}/`)}">Nazaar</a> /
      <a href="${escapeHtml(storeUrl)}">${escapeHtml(catalog.name)}</a> /
      <span>${escapeHtml(product.name)}</span>
    </nav>
    <main>
      <article>
        <h1>${escapeHtml(product.name)}</h1>
        <p>${escapeHtml(description)}</p>
        ${priceLabel ? `<p><strong>Precio:</strong> ${escapeHtml(priceLabel)}</p>` : ''}
        <p><strong>Disponibilidad:</strong> ${escapeHtml(availabilityLabel)}</p>
        ${
          product.warranty
            ? `<p><strong>Garantía:</strong> ${escapeHtml(product.warranty)}</p>`
            : ''
        }
        <p><a href="${escapeHtml(storeUrl)}">Ver más productos de ${escapeHtml(catalog.name)}</a></p>
      </article>
    </main>`;
          }
        } else {
          canonicalUrl = storeUrl;
          const products = await fetchSupabaseRows(
            supabaseUrl,
            anonKey,
            `products?select=id,name,description,price,currency,imagen_url,is_active,is_out_of_stock,stock_status&catalog_id=eq.${encodeURIComponent(catalog.id)}&is_active=eq.true&order=position.asc&limit=100`
          );

          const activeProducts = products.filter((p) => p && p.id && p.name && p.is_active !== false);

          const productsHtml =
            activeProducts.length > 0
              ? `<ul>${activeProducts
                  .map((p) => {
                    const pUrl = `${storeUrl}/p/${encodeURIComponent(String(p.id))}`;
                    const pPrice = formatPriceLabel(p);
                    const pStatus = isProductOutOfStock(p) ? 'Agotado' : 'Disponible';
                    return `<li><a href="${escapeHtml(pUrl)}">${escapeHtml(p.name)}</a>${
                      pPrice ? ` — ${escapeHtml(pPrice)}` : ''
                    } (${escapeHtml(pStatus)})</li>`;
                  })
                  .join('')}</ul>`
              : '';

          bodyHtml = `
    <nav aria-label="Ruta de navegación">
      <a href="${escapeHtml(`${baseUrl}/`)}">Nazaar</a> /
      <span>${escapeHtml(catalog.name)}</span>
    </nav>
    <main>
      <header>
        <h1>${escapeHtml(catalog.name)}</h1>
        <p>${escapeHtml(description)}</p>
        ${
          catalog.footer_address
            ? `<p><strong>Dirección:</strong> ${escapeHtml(catalog.footer_address)}</p>`
            : ''
        }
        ${
          catalog.footer_schedule
            ? `<p><strong>Horario:</strong> ${escapeHtml(catalog.footer_schedule)}</p>`
            : ''
        }
      </header>
      ${
        productsHtml
          ? `<section><h2>Productos</h2>${productsHtml}</section>`
          : ''
      }
    </main>`;

          const storeSchema = {
            '@type': 'Store',
            name: catalog.name,
            description,
            image,
            url: storeUrl,
          };
          if (catalog.footer_address) storeSchema.address = catalog.footer_address;
          if (catalog.footer_schedule) storeSchema.openingHours = catalog.footer_schedule;

          const graph = [
            storeSchema,
            {
              '@type': 'BreadcrumbList',
              itemListElement: [
                {
                  '@type': 'ListItem',
                  position: 1,
                  name: 'Nazaar',
                  item: `${baseUrl}/`,
                },
                {
                  '@type': 'ListItem',
                  position: 2,
                  name: catalog.name,
                  item: storeUrl,
                },
              ],
            },
          ];

          if (activeProducts.length > 0) {
            graph.push({
              '@type': 'ItemList',
              name: `Productos de ${catalog.name}`,
              itemListElement: activeProducts.map((p, idx) => {
                const pUrl = `${storeUrl}/p/${encodeURIComponent(String(p.id))}`;
                const item = {
                  '@type': 'Product',
                  name: p.name,
                  url: pUrl,
                };
                if (p.description) item.description = p.description;
                if (p.imagen_url) item.image = sanitizeImageUrl(p.imagen_url, image);
                if (p.price !== null && p.price !== undefined && !Number.isNaN(Number(p.price))) {
                  item.offers = {
                    '@type': 'Offer',
                    price: Number(p.price),
                    priceCurrency: p.currency || 'CUP',
                    availability: isProductOutOfStock(p)
                      ? 'https://schema.org/OutOfStock'
                      : 'https://schema.org/InStock',
                    url: pUrl,
                  };
                }
                return {
                  '@type': 'ListItem',
                  position: idx + 1,
                  item,
                };
              }),
            });
          }

          jsonLd = {
            '@context': 'https://schema.org',
            '@graph': graph,
          };
        }
      }
    } catch (err) {
      console.error('Error building OG metadata:', err);
    }
  }

  return sendHtml(
    res,
    renderHtmlDocument({
      title,
      description,
      canonicalUrl,
      image,
      ogType,
      robots: 'index, follow',
      jsonLd,
      bodyHtml,
    })
  );
}
