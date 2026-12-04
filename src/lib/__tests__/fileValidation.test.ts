import { describe, it, expect } from 'vitest';
import { validateImageFile, extractReceiptStoragePath } from '../fileValidation';

describe('fileValidation (Control 18 - Carga de archivos segura)', () => {
  it('acepta una imagen JPEG y PNG válida dentro del tamaño permitido', async () => {
    const jpegBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const jpegFile = new File([jpegBytes], 'comprobante.jpg', { type: 'image/jpeg' });
    const resJpg = await validateImageFile(jpegFile);
    expect(resJpg.valid).toBe(true);
    expect(resJpg.ext).toBe('jpg');

    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const pngFile = new File([pngBytes], 'comprobante.png', { type: 'image/png' });
    const resPng = await validateImageFile(pngFile);
    expect(resPng.valid).toBe(true);
    expect(resPng.ext).toBe('png');
  });

  it('rechaza un archivo HTML/texto renombrado a .jpg (extensión y MIME falsos)', async () => {
    const htmlPayload = new TextEncoder().encode('<script>alert(1)</script>');
    const fakeJpg = new File([htmlPayload], 'evil.jpg', { type: 'image/jpeg' });
    const res = await validateImageFile(fakeJpg);
    expect(res.valid).toBe(false);
    expect(res.error).toMatch(/imagen válida/i);
  });

  it('rechaza archivos que exceden el límite máximo de tamaño o tienen MIME prohibido', async () => {
    const svgFile = new File(['<svg></svg>'], 'icon.svg', { type: 'image/svg+xml' });
    const svgRes = await validateImageFile(svgFile);
    expect(svgRes.valid).toBe(false);

    const bigFile = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], 'big.jpg', { type: 'image/jpeg' });
    Object.defineProperty(bigFile, 'size', { value: 6 * 1024 * 1024 });
    const bigRes = await validateImageFile(bigFile);
    expect(bigRes.valid).toBe(false);
    expect(bigRes.error).toMatch(/tamaño máximo/i);
  });

  it('extrae rutas internas de receipts y bloquea path traversal o URLs ajenas', () => {
    expect(extractReceiptStoragePath('receipts/user-1/123_receipt.jpg')).toBe('receipts/user-1/123_receipt.jpg');
    expect(
      extractReceiptStoragePath('https://abc.supabase.co/storage/v1/object/public/receipts/receipts/u1/r.png')
    ).toBe('receipts/u1/r.png');

    expect(extractReceiptStoragePath('receipts/../secret/file.jpg')).toBeNull();
    expect(extractReceiptStoragePath('https://evil.com/receipt.jpg')).toBeNull();
  });
});
