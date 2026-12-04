export const MAX_RECEIPT_FILE_BYTES = 5 * 1024 * 1024;

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
};

export interface ImageValidationResult {
  valid: boolean;
  ext: string;
  error?: string;
}

function detectImageFormatFromBytes(bytes: Uint8Array): 'jpg' | 'png' | 'webp' | 'heic' | null {
  if (bytes.length < 4) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'jpg';
  }

  // PNG: 89 50 4E 47
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return 'png';
  }

  // WebP: RIFF....WEBP
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'webp';
  }

  // HEIC / HEIF: ISO BMFF 'ftyp' at offset 4
  if (
    bytes.length >= 12 &&
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  ) {
    return 'heic';
  }

  return null;
}

async function readFileHeaderBytes(file: File): Promise<Uint8Array | null> {
  const sliced = typeof file.slice === 'function' ? file.slice(0, 16) : file;

  if (typeof (sliced as Blob).arrayBuffer === 'function') {
    const buf = await (sliced as Blob).arrayBuffer();
    return new Uint8Array(buf);
  }

  if (typeof file.arrayBuffer === 'function') {
    const buf = await file.arrayBuffer();
    return new Uint8Array(buf.slice(0, 16));
  }

  if (typeof FileReader !== 'undefined') {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (reader.result instanceof ArrayBuffer) {
          resolve(new Uint8Array(reader.result.slice(0, 16)));
        } else {
          resolve(null);
        }
      };
      reader.onerror = () => resolve(null);
      reader.readAsArrayBuffer(sliced);
    });
  }

  return null;
}

/**
 * Valida tamaño, MIME y firma real de bytes (magic numbers) para comprobantes/imágenes.
 */
export async function validateImageFile(
  file: File,
  maxBytes: number = MAX_RECEIPT_FILE_BYTES
): Promise<ImageValidationResult> {
  if (!file) {
    return { valid: false, ext: 'jpg', error: 'Archivo no proporcionado.' };
  }

  if (typeof file.size === 'number' && file.size <= 0) {
    return { valid: false, ext: 'jpg', error: 'El archivo está vacío.' };
  }

  if (typeof file.size === 'number' && file.size > maxBytes) {
    return {
      valid: false,
      ext: 'jpg',
      error: `El archivo excede el tamaño máximo permitido (${Math.round(maxBytes / (1024 * 1024))} MB).`,
    };
  }

  const mime = (file.type || '').toLowerCase();
  if (mime && !ALLOWED_IMAGE_MIMES.has(mime)) {
    return {
      valid: false,
      ext: 'jpg',
      error: 'Formato de archivo no permitido. Usa una imagen JPG, PNG o WebP.',
    };
  }

  const bytes = await readFileHeaderBytes(file);
  if (bytes && bytes.length > 0) {
    const detected = detectImageFormatFromBytes(bytes);
    if (!detected) {
      return {
        valid: false,
        ext: 'jpg',
        error: 'El contenido del archivo no corresponde a una imagen válida.',
      };
    }
    return { valid: true, ext: detected };
  }

  const fallbackExt = MIME_TO_EXT[mime] || 'jpg';
  return { valid: true, ext: fallbackExt };
}

/**
 * Extrae la ruta interna en el bucket `receipts` a partir de una ruta relativa o una URL de Storage.
 * Rechaza rutas con traversal (`..`) o URLs externas ajenas a Supabase Storage.
 */
export function extractReceiptStoragePath(urlOrPath: string | null | undefined): string | null {
  if (!urlOrPath || typeof urlOrPath !== 'string') return null;
  const trimmed = urlOrPath.trim();
  if (!trimmed || trimmed.includes('..') || trimmed.includes('\\')) return null;

  if (!/^https?:\/\//i.test(trimmed)) {
    const normalized = trimmed.replace(/^\/+/, '');
    if (normalized.startsWith('receipts/')) {
      return normalized;
    }
    return `receipts/${normalized}`;
  }

  try {
    const parsed = new URL(trimmed);
    const markerPublic = '/storage/v1/object/public/receipts/';
    const markerSign = '/storage/v1/object/sign/receipts/';
    const markerAuth = '/storage/v1/object/authenticated/receipts/';

    for (const marker of [markerPublic, markerSign, markerAuth]) {
      const idx = parsed.pathname.indexOf(marker);
      if (idx !== -1) {
        const rawPath = decodeURIComponent(parsed.pathname.slice(idx + marker.length)).replace(/^\/+/, '');
        if (!rawPath || rawPath.includes('..') || rawPath.includes('\\')) return null;
        return rawPath;
      }
    }
    return null;
  } catch {
    return null;
  }
}
