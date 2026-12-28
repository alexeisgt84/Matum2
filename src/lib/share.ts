import { Share } from '@capacitor/share';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Capacitor } from '@capacitor/core';
import { toast } from 'react-hot-toast';
import { getCachedImageBlob, isOffline } from './offlineCache';

export interface ShareStoreBanner {
  storeName?: string | null;
  storeLogoUrl?: string | null;
  storeSlogan?: string | null;
  storeUrl?: string | null;
  /** Teléfono del usuario que está compartiendo (no el de la tienda). */
  userPhone?: string | null;
  primaryColor?: string | null;
}

interface ShareOptions {
  title?: string;
  text?: string;
  url?: string;
  imageUrl?: string;
  imageUrls?: string[];
  watermark?: boolean;
  storeBanner?: ShareStoreBanner;
}

const WATERMARK_LOGO_PATH = '/icon.png';
const WATERMARK_BRAND_TEXT = 'Nazaar';
const WATERMARK_DOMAIN_TEXT = 'nazaar.shop';
const DEFAULT_ACCENT_COLOR = '#6d28d9';
const WATERMARK_FONT_FAMILY =
  '"Poppins", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
let cachedLogoPromise: Promise<HTMLImageElement> | null = null;

function formatCleanDisplayUrl(rawUrl?: string | null): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';
  return trimmed
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .split(/[?#]/)[0]
    .replace(/\/+$/, '');
}

function resolveAccentColor(color?: string | null): string {
  const trimmed = (color || '').trim();
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(trimmed)) {
    if (trimmed.length === 4) {
      return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`;
    }
    return trimmed;
  }
  return DEFAULT_ACCENT_COLOR;
}

function getContrastTextColor(hexColor: string): string {
  const hex = hexColor.replace('#', '');
  const r = parseInt(hex.substring(0, 2), 16);
  const g = parseInt(hex.substring(2, 4), 16);
  const b = parseInt(hex.substring(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#0f172a' : '#ffffff';
}

function truncateCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (!text || maxWidth <= 0) return '';
  if (ctx.measureText(text).width <= maxWidth) return text;
  const ellipsis = '…';
  const ellipsisWidth = ctx.measureText(ellipsis).width;
  if (ellipsisWidth >= maxWidth) return '';
  let result = text;
  while (result.length > 0 && ctx.measureText(result).width + ellipsisWidth > maxWidth) {
    result = result.slice(0, -1);
  }
  return `${result.trimEnd()}${ellipsis}`;
}

async function loadOptionalLogoImage(
  logoUrl?: string | null
): Promise<{ img: HTMLImageElement; objectUrl: string | null } | null> {
  if (logoUrl && logoUrl.trim()) {
    let logoObjectUrl: string | null = null;
    try {
      const blob = await fetchImageBlobWithOfflineFallback(logoUrl.trim());
      if (blob && blob.type.startsWith('image/') && typeof URL.createObjectURL === 'function') {
        logoObjectUrl = URL.createObjectURL(blob);
        const img = await loadImageFromSrc(logoObjectUrl);
        return { img, objectUrl: logoObjectUrl };
      }
    } catch {
      if (logoObjectUrl && typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(logoObjectUrl);
      }
    }
    try {
      const img = await loadImageFromSrc(logoUrl.trim());
      return { img, objectUrl: null };
    } catch {
      // Fallback al icono de Nazaar
    }
  }
  try {
    const img = await getWatermarkLogo();
    return { img, objectUrl: null };
  } catch {
    return null;
  }
}

function hasStoreBannerContent(storeBanner?: ShareStoreBanner): boolean {
  if (!storeBanner) return false;
  return Boolean(
    storeBanner.storeName?.trim() ||
      storeBanner.storeUrl?.trim() ||
      storeBanner.userPhone?.trim()
  );
}

/**
 * Extiende la imagen hacia abajo con una franja blanca limpia (Propuesta B):
 * línea superior en el color primario de la tienda, logo circular, nombre,
 * slogan opcional, enlace visible de la tienda, teléfono del usuario que
 * comparte (si existe) y sello discreto "por Nazaar".
 */
export async function applyStoreFooterBanner(
  imageBlob: Blob,
  storeBanner: ShareStoreBanner
): Promise<Blob> {
  if (
    typeof document === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return imageBlob;
  }

  let objectUrl: string | null = null;
  let logoObjectUrl: string | null = null;
  try {
    objectUrl = URL.createObjectURL(imageBlob);
    const [mainImg, loadedLogo] = await Promise.all([
      loadImageFromSrc(objectUrl),
      loadOptionalLogoImage(storeBanner.storeLogoUrl),
    ]);
    logoObjectUrl = loadedLogo?.objectUrl ?? null;

    const width = mainImg.naturalWidth || mainImg.width;
    const height = mainImg.naturalHeight || mainImg.height;
    if (!width || !height) {
      return imageBlob;
    }

    const footerHeight = Math.max(88, Math.min(260, Math.round(width * 0.145)));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height + footerHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return imageBlob;
    }

    // 1. Dibujar imagen original intacta en la parte superior
    ctx.drawImage(mainImg, 0, 0, width, height);

    const accentColor = resolveAccentColor(storeBanner.primaryColor);
    const accentTextColor = getContrastTextColor(accentColor);
    const footerTop = height;

    // 2. Fondo blanco extendido en toda la parte inferior
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, footerTop, width, footerHeight);

    // 3. Línea superior fina con el color primario de la tienda
    const accentLineHeight = Math.max(3, Math.round(footerHeight * 0.048));
    ctx.fillStyle = accentColor;
    ctx.fillRect(0, footerTop, width, accentLineHeight);

    const contentTop = footerTop + accentLineHeight;
    const contentHeight = footerHeight - accentLineHeight;
    const padX = Math.max(14, Math.round(width * 0.032));
    const centerY = contentTop + contentHeight / 2;

    // Tipografías proporcionales
    const nameFontSize = Math.max(15, Math.min(40, Math.round(contentHeight * 0.25)));
    const subFontSize = Math.max(11, Math.min(26, Math.round(contentHeight * 0.165)));
    const urlFontSize = Math.max(11, Math.min(28, Math.round(contentHeight * 0.18)));
    const brandNoteFontSize = Math.max(10, Math.min(22, Math.round(contentHeight * 0.14)));
    const lineGap = Math.max(4, Math.round(contentHeight * 0.075));

    const nameFont = `700 ${nameFontSize}px ${WATERMARK_FONT_FAMILY}`;
    const subFont = `500 ${subFontSize}px ${WATERMARK_FONT_FAMILY}`;
    const urlFont = `600 ${urlFontSize}px ${WATERMARK_FONT_FAMILY}`;
    const brandNoteFont = `500 ${brandNoteFontSize}px ${WATERMARK_FONT_FAMILY}`;

    const storeName = (storeBanner.storeName || WATERMARK_BRAND_TEXT).trim();
    const storeSlogan = (storeBanner.storeSlogan || '').trim();
    const cleanUrl = formatCleanDisplayUrl(storeBanner.storeUrl);
    const userPhone = (storeBanner.userPhone || '').trim();
    const nazaarSeal = `por ${WATERMARK_BRAND_TEXT}`;

    // 4. Logo circular a la izquierda
    const logoSize = Math.max(38, Math.min(148, Math.round(contentHeight * 0.68)));
    const logoX = padX;
    const logoY = centerY - logoSize / 2;
    const logoRadius = logoSize / 2;
    const logoCenterX = logoX + logoRadius;

    ctx.save();
    ctx.beginPath();
    ctx.arc(logoCenterX, centerY, logoRadius, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();

    if (loadedLogo?.img) {
      const lW = loadedLogo.img.naturalWidth || loadedLogo.img.width || 1;
      const lH = loadedLogo.img.naturalHeight || loadedLogo.img.height || 1;
      const scale = Math.max(logoSize / lW, logoSize / lH);
      const drawW = lW * scale;
      const drawH = lH * scale;
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(logoX, logoY, logoSize, logoSize);
      ctx.drawImage(
        loadedLogo.img,
        logoCenterX - drawW / 2,
        centerY - drawH / 2,
        drawW,
        drawH
      );
    } else {
      ctx.fillStyle = accentColor;
      ctx.fillRect(logoX, logoY, logoSize, logoSize);
      ctx.fillStyle = accentTextColor;
      ctx.font = `700 ${Math.round(logoSize * 0.45)}px ${WATERMARK_FONT_FAMILY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(storeName.charAt(0).toUpperCase() || 'N', logoCenterX, centerY);
    }
    ctx.restore();

    // Borde sutil del logo circular
    ctx.beginPath();
    ctx.arc(logoCenterX, centerY, logoRadius, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.12)';
    ctx.lineWidth = Math.max(1, Math.round(width * 0.0018));
    ctx.stroke();

    // 5. Bloque derecho: píldora con enlace de la tienda + teléfono del usuario / "por Nazaar"
    const sectionGap = Math.max(12, Math.round(width * 0.025));
    const maxRightWidth = Math.round(width * 0.46);
    const pillPadX = Math.max(10, Math.round(urlFontSize * 0.72));
    const pillPadY = Math.max(5, Math.round(urlFontSize * 0.36));

    ctx.font = urlFont;
    const displayUrl = cleanUrl
      ? truncateCanvasText(ctx, cleanUrl, maxRightWidth - pillPadX * 2)
      : '';
    const urlTextWidth = displayUrl ? ctx.measureText(displayUrl).width : 0;
    const pillWidth = displayUrl ? urlTextWidth + pillPadX * 2 : 0;
    const pillHeight = displayUrl ? urlFontSize + pillPadY * 2 : 0;

    ctx.font = subFont;
    const rightMetaText = userPhone ? `${userPhone}  ·  ${nazaarSeal}` : nazaarSeal;
    const truncatedMeta = truncateCanvasText(ctx, rightMetaText, maxRightWidth);
    const rightMetaWidth = ctx.measureText(truncatedMeta).width;

    const rightBlockWidth = Math.max(pillWidth, rightMetaWidth);
    const rightEdgeX = width - padX;

    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';

    if (displayUrl) {
      const rightTotalH = pillHeight + lineGap + brandNoteFontSize;
      const rightTopY = centerY - rightTotalH / 2;
      const pillX = rightEdgeX - pillWidth;
      const pillY = rightTopY;

      drawRoundedRectPath(ctx, pillX, pillY, pillWidth, pillHeight, pillHeight / 2);
      ctx.fillStyle = accentColor;
      ctx.fill();

      ctx.font = urlFont;
      ctx.fillStyle = accentTextColor;
      ctx.fillText(displayUrl, rightEdgeX - pillPadX, pillY + pillHeight / 2);

      // Línea inferior derecha: teléfono del usuario + "por Nazaar"
      const metaY = pillY + pillHeight + lineGap + brandNoteFontSize / 2;
      if (userPhone) {
        ctx.font = brandNoteFont;
        const sealWithSep = `  ·  ${nazaarSeal}`;
        const sealW = ctx.measureText(sealWithSep).width;
        ctx.fillStyle = '#64748b';
        ctx.fillText(sealWithSep, rightEdgeX, metaY);

        ctx.font = subFont;
        ctx.fillStyle = '#334155';
        const phoneText = truncateCanvasText(ctx, userPhone, Math.max(40, maxRightWidth - sealW));
        ctx.fillText(phoneText, rightEdgeX - sealW, metaY);
      } else {
        ctx.font = brandNoteFont;
        ctx.fillStyle = '#64748b';
        ctx.fillText(nazaarSeal, rightEdgeX, metaY);
      }
    } else {
      ctx.font = subFont;
      ctx.fillStyle = userPhone ? '#334155' : '#64748b';
      ctx.fillText(truncatedMeta, rightEdgeX, centerY);
    }

    // 6. Bloque izquierdo: nombre de la tienda + slogan corto opcional
    const leftTextX = logoX + logoSize + Math.max(10, Math.round(logoSize * 0.28));
    const maxLeftWidth = Math.max(60, rightEdgeX - rightBlockWidth - sectionGap - leftTextX);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    ctx.font = nameFont;
    const displayStoreName = truncateCanvasText(ctx, storeName, maxLeftWidth);

    ctx.font = subFont;
    const displaySlogan = storeSlogan
      ? truncateCanvasText(ctx, storeSlogan, maxLeftWidth)
      : '';

    if (displaySlogan) {
      const leftTotalH = nameFontSize + lineGap + subFontSize;
      const leftTopY = centerY - leftTotalH / 2;

      ctx.font = nameFont;
      ctx.fillStyle = '#0f172a';
      ctx.fillText(displayStoreName, leftTextX, leftTopY + nameFontSize / 2);

      ctx.font = subFont;
      ctx.fillStyle = '#475569';
      ctx.fillText(displaySlogan, leftTextX, leftTopY + nameFontSize + lineGap + subFontSize / 2);
    } else {
      ctx.font = nameFont;
      ctx.fillStyle = '#0f172a';
      ctx.fillText(displayStoreName, leftTextX, centerY);
    }

    const outputType = imageBlob.type === 'image/png' ? 'image/png' : 'image/jpeg';
    const bannerBlob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((result) => resolve(result), outputType, 0.92);
    });

    return bannerBlob || imageBlob;
  } catch (error) {
    console.warn('Error applying store footer banner, falling back to original image:', error);
    return imageBlob;
  } finally {
    if (objectUrl && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(objectUrl);
    }
    if (logoObjectUrl && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(logoObjectUrl);
    }
  }
}

function loadImageFromSrc(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`No se pudo cargar la imagen: ${src}`));
    img.src = src;
  });
}

function getWatermarkLogo(): Promise<HTMLImageElement> {
  if (!cachedLogoPromise) {
    cachedLogoPromise = loadImageFromSrc(WATERMARK_LOGO_PATH).catch((err) => {
      cachedLogoPromise = null;
      throw err;
    });
  }
  return cachedLogoPromise;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

/**
 * Estampa una marca de agua discreta con el logo de Nazaar en la esquina inferior derecha.
 * Si el entorno o el canvas fallan, devuelve el Blob original como fallback seguro.
 */
export async function applyLogoWatermark(imageBlob: Blob): Promise<Blob> {
  if (
    typeof document === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return imageBlob;
  }

  let objectUrl: string | null = null;
  try {
    objectUrl = URL.createObjectURL(imageBlob);
    const [mainImg, logoImg] = await Promise.all([
      loadImageFromSrc(objectUrl),
      getWatermarkLogo(),
    ]);

    const width = mainImg.naturalWidth || mainImg.width;
    const height = mainImg.naturalHeight || mainImg.height;
    if (!width || !height) {
      return imageBlob;
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return imageBlob;
    }

    ctx.drawImage(mainImg, 0, 0, width, height);

    const minSide = Math.min(width, height);
    const logoSize = Math.max(24, Math.min(120, Math.round(minSide * 0.085)));
    const fontSize = Math.max(13, Math.round(logoSize * 0.48));
    const subFontSize = Math.max(9, Math.round(fontSize * 0.62));
    const lineGap = Math.max(2, Math.round(logoSize * 0.06));
    const paddingX = Math.max(10, Math.round(logoSize * 0.32));
    const paddingY = Math.max(6, Math.round(logoSize * 0.22));
    const gap = Math.max(6, Math.round(logoSize * 0.22));
    const margin = Math.max(12, Math.round(minSide * 0.028));

    const brandFont = `700 ${fontSize}px ${WATERMARK_FONT_FAMILY}`;
    const domainFont = `500 ${subFontSize}px ${WATERMARK_FONT_FAMILY}`;

    ctx.font = brandFont;
    const brandWidth = ctx.measureText(WATERMARK_BRAND_TEXT).width;
    ctx.font = domainFont;
    const domainWidth = ctx.measureText(WATERMARK_DOMAIN_TEXT).width;
    const textWidth = Math.max(brandWidth, domainWidth);

    const textBlockHeight = fontSize + lineGap + subFontSize;
    const contentHeight = Math.max(logoSize, textBlockHeight);
    const badgeWidth = paddingX * 2 + logoSize + gap + textWidth;
    const badgeHeight = contentHeight + paddingY * 2;
    const badgeX = Math.max(margin, width - badgeWidth - margin);
    const badgeY = Math.max(margin, height - badgeHeight - margin);
    const radius = badgeHeight / 2;

    drawRoundedRectPath(ctx, badgeX, badgeY, badgeWidth, badgeHeight, radius);
    ctx.fillStyle = 'rgba(12, 10, 24, 0.68)';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
    ctx.shadowBlur = Math.max(4, Math.round(logoSize * 0.15));
    ctx.shadowOffsetY = 2;
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = Math.max(1, Math.round(minSide * 0.002));
    ctx.stroke();

    const logoY = badgeY + (badgeHeight - logoSize) / 2;
    ctx.drawImage(logoImg, badgeX + paddingX, logoY, logoSize, logoSize);

    const textX = badgeX + paddingX + logoSize + gap;
    const textBlockTop = badgeY + (badgeHeight - textBlockHeight) / 2;

    ctx.textBaseline = 'middle';
    ctx.font = brandFont;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.fillText(WATERMARK_BRAND_TEXT, textX, textBlockTop + fontSize / 2);

    ctx.font = domainFont;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.fillText(
      WATERMARK_DOMAIN_TEXT,
      textX,
      textBlockTop + fontSize + lineGap + subFontSize / 2
    );

    const outputType = imageBlob.type === 'image/png' ? 'image/png' : 'image/jpeg';
    const watermarkedBlob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((result) => resolve(result), outputType, 0.92);
    });

    return watermarkedBlob || imageBlob;
  } catch (error) {
    console.warn('Error applying logo watermark, using original image:', error);
    return imageBlob;
  } finally {
    if (objectUrl && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

async function prepareShareImageBlob(
  imgUrl: string,
  watermark: boolean,
  storeBanner?: ShareStoreBanner
): Promise<Blob | null> {
  const rawBlob = await fetchImageBlobWithOfflineFallback(imgUrl);
  if (!rawBlob || !rawBlob.type.startsWith('image/')) {
    return null;
  }
  if (!watermark) {
    return rawBlob;
  }
  if (hasStoreBannerContent(storeBanner) && storeBanner) {
    return await applyStoreFooterBanner(rawBlob, storeBanner);
  }
  return await applyLogoWatermark(rawBlob);
}

async function fetchImageBlobWithOfflineFallback(imgUrl: string): Promise<Blob | null> {
  // Primero intentar desde la caché local si estamos sin conexión
  if (isOffline()) {
    const cached = await getCachedImageBlob(imgUrl);
    if (cached) return cached;
  }

  try {
    const response = await fetch(imgUrl);
    if (response.ok) {
      return await response.blob();
    }

    // Si un Service Worker previo devolvió una respuesta opaca (no-cors) en caché,
    // reintentar saltando la caché para obtener una respuesta CORS legible.
    if (response.type === 'opaque') {
      const sep = imgUrl.includes('?') ? '&' : '?';
      const freshResponse = await fetch(`${imgUrl}${sep}_cb=${Date.now()}`, {
        mode: 'cors',
        cache: 'no-store',
      });
      if (freshResponse.ok) {
        return await freshResponse.blob();
      }
    }
  } catch {
    // Fallback a caché offline si falla la red
  }

  return await getCachedImageBlob(imgUrl);
}

function buildTextWithUrl(text?: string, url?: string): string {
  const baseText = text || '';
  if (!url) return baseText;
  if (baseText.includes(url)) return baseText;
  return baseText ? `${baseText}\n\n${url}` : url;
}

/**
 * Utility to share content using Capacitor Share plugin (native) or Web Share API.
 * Fallbacks to clipboard if neither is available.
 */
export const shareContent = async (options: ShareOptions) => {
  const { title, text, url, imageUrl, imageUrls = [], watermark = true, storeBanner } = options;

  // Combine single imageUrl and imageUrls array
  const allImageUrls = [...(imageUrl ? [imageUrl] : []), ...imageUrls];

  // Prepare full text for clipboard and sharing
  const fullText = buildTextWithUrl(text, url);

  // Copy to clipboard automatically as fallback (useful for Facebook/Instagram which ignore text in share intents)
  if (fullText) {
    try {
      await navigator.clipboard.writeText(fullText);
      if (Capacitor.isNativePlatform() || (navigator as any).share) {
        toast.success('Texto copiado (listo para pegar)', { duration: 2000 });
      }
    } catch (err) {
      console.warn('Failed to auto-copy to clipboard:', err);
    }
  }

  try {
    const isNative = Capacitor.isNativePlatform();

    if (isNative) {
      const fileUris: string[] = [];

      if (allImageUrls.length > 0) {
        await Promise.all(
          allImageUrls.map(async (imgUrl) => {
            try {
              const blob = await prepareShareImageBlob(imgUrl, watermark, storeBanner);
              if (!blob) throw new Error('No se pudo obtener una imagen válida');

              const base64Data = await new Promise<string>((resolve, reject) => {
                const reader = new FileReader();
                reader.onloadend = () => {
                  const result = reader.result as string;
                  if (!result) return reject(new Error('Failed to read blob as data URL'));
                  const commaIndex = result.indexOf(',');
                  if (commaIndex === -1) return reject(new Error('Invalid data URL format'));
                  const base64 = result.substring(commaIndex + 1);
                  resolve(base64);
                };
                reader.onerror = () => reject(new Error('FileReader error'));
                reader.readAsDataURL(blob);
              });

              const extension = blob.type.split('/')[1]?.split(';')[0] || 'jpg';
              const fileName = `share_${Date.now()}_${Math.random().toString(36).substring(7)}.${extension}`;

              const savedFile = await Filesystem.writeFile({
                path: fileName,
                data: base64Data,
                directory: Directory.Cache,
              });

              fileUris.push(savedFile.uri);
            } catch (error) {
              console.warn(`Error processing image ${imgUrl} for native share:`, error);
            }
          })
        );
      }

      const nativeShareOptions: any = {
        title: title || 'Nazaar',
        text: buildTextWithUrl(text, url),
      };

      if (fileUris.length > 0) {
        nativeShareOptions.files = fileUris;
      }

      await Share.share(nativeShareOptions);
    } else {
      // Browser logic (Web Share API)
      const shareData: any = {
        title: title || 'Nazaar',
        text: text || '',
      };

      if (url) {
        shareData.url = url;
      }

      if (allImageUrls.length > 0 && (navigator as any).canShare) {
        try {
          const files: File[] = [];

          await Promise.all(
            allImageUrls.map(async (imgUrl) => {
              try {
                const blob = await prepareShareImageBlob(imgUrl, watermark, storeBanner);
                if (blob) {
                  const extension = blob.type.split('/')[1]?.split(';')[0] || 'jpg';
                  const file = new File(
                    [blob],
                    `share-image-${Date.now()}-${Math.random().toString(36).substring(7)}.${extension}`,
                    { type: blob.type }
                  );
                  files.push(file);
                }
              } catch (err) {
                console.warn(`Could not fetch image ${imgUrl} for web share:`, err);
              }
            })
          );

          if (files.length > 0) {
            if (navigator.canShare({ ...shareData, files })) {
              shareData.files = files;
            } else if (
              navigator.canShare({
                title: shareData.title,
                text: buildTextWithUrl(text, url),
                files,
              })
            ) {
              // Muchos navegadores móviles no permiten url + files juntos; priorizar la imagen e incluir la URL en el texto
              delete shareData.url;
              shareData.text = buildTextWithUrl(text, url);
              shareData.files = files;
            }
          }
        } catch (error) {
          console.warn('Error processing images for web share:', error);
        }
      }

      if ((navigator as any).share) {
        try {
          await navigator.share(shareData);
        } catch (shareError: any) {
          if (shareError.name === 'AbortError') return;

          if (shareData.files && shareData.url) {
            const filesOnlyData = {
              title: shareData.title,
              text: buildTextWithUrl(text, url),
              files: shareData.files,
            };
            try {
              await navigator.share(filesOnlyData);
              return;
            } catch (filesRetryError: any) {
              if (filesRetryError.name === 'AbortError') return;
            }
          }

          if (shareData.files) {
            const fallbackData: any = {
              title: shareData.title,
              text: text || '',
            };
            if (url) fallbackData.url = url;
            try {
              await navigator.share(fallbackData);
            } catch (retryError: any) {
              if (retryError.name !== 'AbortError') throw retryError;
            }
          } else {
            throw shareError;
          }
        }
      } else {
        const parts = [];
        if (title) parts.push(`*${title}*`);
        const bodyWithUrl = buildTextWithUrl(text, url);
        if (bodyWithUrl) parts.push(bodyWithUrl);

        const contentToCopy = parts.join('\n\n');
        try {
          await navigator.clipboard.writeText(contentToCopy);
          toast.success('Contenido copiado al portapapeles');
        } catch (clipErr) {
          console.error('Clipboard fallback failed:', clipErr);
          toast.error('No se pudo copiar al portapapeles');
        }
      }
    }
  } catch (err: any) {
    if (err.name !== 'AbortError') {
      console.error('Share failed detailed error:', err);
      const errorMsg = err.message || 'Error desconocido';
      toast.error(`No se pudo compartir: ${errorMsg}`);
    }
  }
};
