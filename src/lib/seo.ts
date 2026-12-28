// Gestión de etiquetas Open Graph, Twitter Card, canonical, robots y JSON-LD en las vistas públicas.

export interface StoreSeoMeta {
  title: string;
  description: string;
  image?: string | null;
  url?: string;
  canonicalUrl?: string;
  robots?: string;
  type?: 'website' | 'product';
  jsonLd?: Record<string, unknown> | Record<string, unknown>[];
}

const setMetaTag = (attr: 'property' | 'name', key: string, content: string) => {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  const prevContent = el?.getAttribute('content') ?? null;
  const created = !el;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    el.dataset.storeSeo = 'true';
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
  return { el, created, prevContent };
};

const setCanonicalLink = (href: string) => {
  let el = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  const prevHref = el?.getAttribute('href') ?? null;
  const created = !el;
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    el.dataset.storeSeo = 'true';
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
  return { el, created, prevHref };
};

export const applyStoreSeo = ({
  title,
  description,
  image,
  url,
  canonicalUrl,
  robots,
  type = 'website',
  jsonLd,
}: StoreSeoMeta) => {
  if (typeof document === 'undefined') return () => {};

  const prevTitle = document.title;
  document.title = title;

  const metaChanges = [
    setMetaTag('name', 'description', description),
    setMetaTag('property', 'og:site_name', 'Nazaar'),
    setMetaTag('property', 'og:title', title),
    setMetaTag('property', 'og:description', description),
    setMetaTag('property', 'og:type', type),
    setMetaTag('name', 'twitter:card', image ? 'summary_large_image' : 'summary'),
    setMetaTag('name', 'twitter:title', title),
    setMetaTag('name', 'twitter:description', description),
  ];

  const resolvedCanonical = canonicalUrl || url;
  if (url) metaChanges.push(setMetaTag('property', 'og:url', url));
  if (robots) metaChanges.push(setMetaTag('name', 'robots', robots));
  if (image) {
    metaChanges.push(setMetaTag('property', 'og:image', image));
    metaChanges.push(setMetaTag('name', 'twitter:image', image));
  }

  const canonicalChange = resolvedCanonical ? setCanonicalLink(resolvedCanonical) : null;

  let ldEl: HTMLScriptElement | null = null;
  if (jsonLd) {
    ldEl = document.createElement('script');
    ldEl.type = 'application/ld+json';
    ldEl.id = 'store-jsonld';
    const payload = Array.isArray(jsonLd)
      ? { '@context': 'https://schema.org', '@graph': jsonLd }
      : { '@context': 'https://schema.org', ...jsonLd };
    ldEl.textContent = JSON.stringify(payload);
    document.getElementById('store-jsonld')?.remove();
    document.head.appendChild(ldEl);
  }

  return () => {
    document.title = prevTitle;
    for (const change of metaChanges) {
      if (change.created) {
        change.el.remove();
      } else if (change.prevContent !== null) {
        change.el.setAttribute('content', change.prevContent);
      }
    }
    if (canonicalChange) {
      if (canonicalChange.created) {
        canonicalChange.el.remove();
      } else if (canonicalChange.prevHref !== null) {
        canonicalChange.el.setAttribute('href', canonicalChange.prevHref);
      }
    }
    ldEl?.remove();
  };
};
