export interface FormatProductShareTextParams {
  shareTemplate?: string | null;
  productName?: string | null;
  productDescription?: string | null;
  priceText: string;
  currencyText?: string;
  catalogName?: string | null;
  contactNumber?: string | null;
  productUrl?: string;
  storeUrl?: string;
}

export const DEFAULT_MULTI_SHARE_TEMPLATE =
  '✨ *¡Mira estos productos!* ✨\n\n{products_list}\n\n🔗 *Ver catálogo:* {store_url}\n\n💬 Escríbenos para ordenarlos o ver más detalles en *{catalog_name}*';

export interface ProductSharePriceOptions {
  ownerPlan?: string | null;
  displayCurrency?: string | null;
  usdToCupRate?: number | null;
  cupToUsdRate?: number | null;
}

export interface MultiShareProductItem {
  name?: string | null;
  description?: string | null;
  priceText: string;
  currencyText?: string;
}

export interface FormatMultiProductShareTextParams {
  multiShareTemplate?: string | null;
  products: MultiShareProductItem[];
  catalogName?: string | null;
  contactNumber?: string | null;
  storeUrl?: string;
}

/**
 * Calcula el precio y moneda a mostrar al compartir un producto,
 * respetando la dualidad de monedas según el plan y configuración del catálogo.
 */
export function getProductSharePriceInfo(
  product: {
    price: number | null;
    currency: string;
    price_usd?: number | null;
    price_cup?: number | null;
  },
  options: ProductSharePriceOptions = {}
): { priceText: string; currencyText: string } {
  const { price, currency } = product;
  if (price === null || price === undefined) {
    return { priceText: 'Consultar', currencyText: '' };
  }

  const hasDuality = Boolean(options.ownerPlan && options.ownerPlan !== 'free');
  if (!hasDuality || !options.displayCurrency || options.displayCurrency === 'original') {
    return { priceText: `${price.toLocaleString()}`, currencyText: currency };
  }

  const usdToCup = Number(options.usdToCupRate) || 1.0;
  const cupToUsd = Number(options.cupToUsdRate) || 1.0;

  const pUsd =
    product.price_usd !== null && product.price_usd !== undefined
      ? product.price_usd
      : currency === 'USD'
        ? price
        : price * cupToUsd;
  const pCup =
    product.price_cup !== null && product.price_cup !== undefined
      ? product.price_cup
      : currency === 'CUP'
        ? price
        : price * usdToCup;

  const formatConverted = (value: number) =>
    value.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 });

  switch (options.displayCurrency) {
    case 'usd':
      return { priceText: `${formatConverted(pUsd)}`, currencyText: 'USD' };
    case 'cup':
      return { priceText: `${formatConverted(pCup)}`, currencyText: 'CUP' };
    case 'both':
      return {
        priceText: `${formatConverted(pUsd)} USD / ${formatConverted(pCup)}`,
        currencyText: 'CUP',
      };
    default:
      return { priceText: `${price.toLocaleString()}`, currencyText: currency };
  }
}

export function shareTemplateUsesProductUrl(shareTemplate?: string | null): boolean {
  return Boolean(shareTemplate && /\{(product_url|product_referral_url)\}/.test(shareTemplate));
}

export function shareTemplateUsesStoreUrl(shareTemplate?: string | null): boolean {
  return Boolean(shareTemplate && /\{store_url\}/.test(shareTemplate));
}

/**
 * Formatea el texto para compartir un producto individual respetando las etiquetas
 * definidas por el usuario en su plantilla (`share_template`).
 * Solo incluye enlaces cuando el usuario utiliza `{product_url}`, `{product_referral_url}`
 * o `{store_url}`.
 */
export function formatProductShareText({
  shareTemplate,
  productName,
  productDescription,
  priceText,
  currencyText,
  catalogName,
  contactNumber,
  productUrl = '',
  storeUrl = '',
}: FormatProductShareTextParams): string {
  const cleanName = (productName || '').trim();
  const cleanDesc = (productDescription || '').trim();
  const cleanPrice = (priceText || '').trim();
  const cleanCurrency = (currencyText || '').trim();
  const cleanCatalog = (catalogName || '').trim();
  const cleanContact = (contactNumber || '').trim();

  if (shareTemplate && shareTemplate.trim()) {
    return shareTemplate
      .replace(/{product_name}/g, cleanName)
      .replace(/{product_description}/g, cleanDesc)
      .replace(/{product_price}/g, cleanPrice)
      .replace(/{product_currency}/g, cleanCurrency)
      .replace(/{catalog_name}/g, cleanCatalog)
      .replace(/{contact_number}/g, cleanContact)
      .replace(/{store_url}/g, storeUrl)
      .replace(/{product_url}/g, productUrl)
      .replace(/{product_referral_url}/g, productUrl)
      .trim();
  }

  const priceLine = cleanCurrency ? `${cleanPrice} ${cleanCurrency}`.trim() : cleanPrice;
  const lines = [`*${cleanName}*`, `Precio: ${priceLine}`];
  if (cleanDesc) {
    lines.push(cleanDesc);
  }
  return lines.join('\n\n').trim();
}

/**
 * Formatea el texto para compartir múltiples productos usando la plantilla
 * `multi_share_template` sin repetir encabezados ni despedidas por cada ítem.
 * Solo incluye `{store_url}` si el usuario utiliza la etiqueta en su plantilla.
 */
export function formatMultiProductShareText({
  multiShareTemplate,
  products,
  catalogName,
  contactNumber,
  storeUrl = '',
}: FormatMultiProductShareTextParams): string {
  const cleanCatalog = (catalogName || '').trim();
  const cleanContact = (contactNumber || '').trim();

  const productsList = products
    .map((item) => {
      const cleanName = (item.name || '').trim();
      const cleanDesc = (item.description || '').trim();
      const cleanPrice = (item.priceText || '').trim();
      const cleanCurrency = (item.currencyText || '').trim();
      const priceLine = cleanCurrency ? `${cleanPrice} ${cleanCurrency}`.trim() : cleanPrice;

      const lines = [`🛍️ *${cleanName}*`];
      if (priceLine) {
        lines.push(`💵 ${priceLine}`);
      }
      if (cleanDesc) {
        lines.push(cleanDesc);
      }
      return lines.join('\n');
    })
    .filter(Boolean)
    .join('\n\n');

  if (multiShareTemplate && multiShareTemplate.trim()) {
    return multiShareTemplate
      .replace(/{products_list}/g, productsList)
      .replace(/{product_list}/g, productsList)
      .replace(/{products_count}/g, String(products.length))
      .replace(/{catalog_name}/g, cleanCatalog)
      .replace(/{{nombre_catalogo}}/g, cleanCatalog)
      .replace(/{contact_number}/g, cleanContact)
      .replace(/{store_url}/g, storeUrl)
      .trim();
  }

  return productsList.trim();
}
