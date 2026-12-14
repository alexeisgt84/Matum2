// Utilidades de WhatsApp compartidas por las tiendas públicas.

/**
 * Limpia un número de teléfono para usarlo en enlaces wa.me.
 * Si es un número cubano de 8 dígitos que empieza por 5 o 6, añade el código de país 53.
 */
export const normalizeWhatsAppPhone = (phone: string | null | undefined): string => {
  let digits = (phone || '').replace(/\D/g, '');
  if (digits.length === 8 && (digits.startsWith('5') || digits.startsWith('6'))) {
    digits = '53' + digits;
  }
  return digits;
};

export const buildWhatsAppUrl = (phone: string | null | undefined, text?: string): string => {
  const base = `https://wa.me/${normalizeWhatsAppPhone(phone)}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
};

export interface StoreCatalogPhoneContext {
  catalog_type?: string | null;
  name?: string | null;
  slug?: string | null;
  footer_phone?: string | null;
}

/**
 * Determina si una tienda funciona como catálogo tipo Nazaar (marketplace colaborativo).
 */
export const isMarketplaceCatalog = (catalog?: StoreCatalogPhoneContext | null): boolean =>
  Boolean(
    catalog?.catalog_type === 'marketplace' ||
      (catalog?.name && /naz+a+r/i.test(catalog.name)) ||
      (catalog?.slug && /naz+a+r/i.test(catalog.slug))
  );

/**
 * Resuelve el teléfono de WhatsApp principal de una tienda:
 * - Tiendas que NO son tipo Nazaar: usa el teléfono del formulario de contacto de la tienda
 *   (`footer_phone`) y, de no existir, el teléfono del dueño (`ownerPhone`).
 * - Tiendas tipo Nazaar (marketplace): mantiene prioridad en `ownerPhone` y luego `footer_phone`.
 */
export const resolveStoreWhatsAppPhone = (
  catalog?: StoreCatalogPhoneContext | null,
  ownerPhone?: string | null
): string => {
  const contactPhone = catalog?.footer_phone?.trim() || '';
  const owner = ownerPhone?.trim() || '';
  const hasValidContact = Boolean(normalizeWhatsAppPhone(contactPhone));
  const hasValidOwner = Boolean(normalizeWhatsAppPhone(owner));

  if (isMarketplaceCatalog(catalog)) {
    if (hasValidOwner) return owner;
    if (hasValidContact) return contactPhone;
    return '';
  }

  if (hasValidContact) return contactPhone;
  if (hasValidOwner) return owner;
  return '';
};

/**
 * Resuelve el teléfono destino de WhatsApp para pedidos o consultas de un producto:
 * - Tiendas tipo Nazaar (marketplace): usa el `contact_phone` del producto si es válido,
 *   o en su defecto `storePhone`.
 * - Tiendas que NO son tipo Nazaar: siempre usa `storePhone` (`footer_phone` -> dueño),
 *   ignorando cualquier `contact_phone` en el producto.
 */
export const resolveProductWhatsAppPhone = (
  catalog?: StoreCatalogPhoneContext | null,
  productContactPhone?: string | null,
  storePhone?: string | null
): string => {
  if (isMarketplaceCatalog(catalog)) {
    const productPhone = productContactPhone?.trim() || '';
    if (normalizeWhatsAppPhone(productPhone)) {
      return productPhone;
    }
  }
  return storePhone?.trim() || '';
};

/**
 * Comprueba si dos números de teléfono corresponden a la misma persona
 * comparando los últimos 8 dígitos o el formato limpio normalizado.
 */
export const isSamePhone = (phoneA?: string | null, phoneB?: string | null): boolean => {
  if (!phoneA || !phoneB) return false;
  const cleanA = phoneA.replace(/\D/g, '');
  const cleanB = phoneB.replace(/\D/g, '');
  if (!cleanA || !cleanB) return false;
  if (cleanA === cleanB) return true;
  if (cleanA.length >= 8 && cleanB.length >= 8) {
    return cleanA.slice(-8) === cleanB.slice(-8);
  }
  return false;
};
