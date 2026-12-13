import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { processStudioImage, preScaleImage } from '../imageOptimizer';

describe('imageOptimizer', () => {
  const originalCreateImageBitmap = window.createImageBitmap;
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:mock-url');
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    window.createImageBitmap = originalCreateImageBitmap;
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    vi.restoreAllMocks();
  });

  it('preScaleImage retorna el archivo original si es menor a 800KB', async () => {
    const smallBlob = new Blob([new Uint8Array(100)], { type: 'image/jpeg' });
    const result = await preScaleImage(smallBlob, 1200);
    expect(result).toBe(smallBlob);
  });

  it('preScaleImage usa createImageBitmap cuando está disponible para imágenes grandes', async () => {
    // Crear cabecera JPEG SOF0 válida con dimensiones 4000x3000 (> 1200) y tamaño > 800KB
    const bytes = new Uint8Array(900 * 1024);
    bytes[0] = 0xff;
    bytes[1] = 0xd8; // SOI
    bytes[2] = 0xff;
    bytes[3] = 0xc0; // SOF0
    bytes[4] = 0x00;
    bytes[5] = 0x11;
    bytes[6] = 0x08;
    // height = 3000 (0x0BB8)
    bytes[7] = 0x0b;
    bytes[8] = 0xb8;
    // width = 4000 (0x0FA0)
    bytes[9] = 0x0f;
    bytes[10] = 0xa0;

    const largeBlob = new Blob([bytes], { type: 'image/jpeg' });
    const mockClose = vi.fn();
    const mockBitmap = { width: 1200, height: 900, close: mockClose };
    window.createImageBitmap = vi.fn().mockResolvedValue(mockBitmap as any);

    const mockCtx = {
      fillStyle: '',
      fillRect: vi.fn(),
      imageSmoothingEnabled: false,
      imageSmoothingQuality: 'low',
      drawImage: vi.fn(),
    };
    const mockToBlob = vi.fn((cb: BlobCallback) => {
      cb(new Blob(['scaled'], { type: 'image/jpeg' }));
    });

    vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      if (tag === 'canvas') {
        return {
          width: 0,
          height: 0,
          getContext: () => mockCtx,
          toBlob: mockToBlob,
        } as any;
      }
      return document.createElement(tag);
    });

    const result = await preScaleImage(largeBlob, 1200);
    expect(window.createImageBitmap).toHaveBeenCalledWith(
      largeBlob,
      expect.objectContaining({ resizeWidth: 1200, resizeHeight: 900 })
    );
    expect(mockClose).toHaveBeenCalled();
    expect(result.type).toBe('image/jpeg');
  });

  it('processStudioImage hace fallback a JPEG si canvas.toBlob devuelve null para WebP', async () => {
    const mockCtx = {
      fillStyle: '',
      fillRect: vi.fn(),
      imageSmoothingEnabled: false,
      imageSmoothingQuality: 'low',
      drawImage: vi.fn(),
      translate: vi.fn(),
      rotate: vi.fn(),
      scale: vi.fn(),
    };

    const mockToBlob = vi.fn((cb: BlobCallback, type?: string) => {
      if (type === 'image/webp') {
        cb(null);
      } else {
        cb(new Blob(['jpeg-data'], { type: 'image/jpeg' }));
      }
    });

    const origCreateElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      if (tag === 'canvas') {
        return {
          width: 0,
          height: 0,
          getContext: () => mockCtx,
          toBlob: mockToBlob,
        } as any;
      }
      return origCreateElement(tag);
    });

    // Mock Image
    class MockImage {
      width = 800;
      height = 600;
      naturalWidth = 800;
      naturalHeight = 600;
      crossOrigin: string | null = null;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_val: string) {
        setTimeout(() => this.onload?.(), 0);
      }
    }
    vi.stubGlobal('Image', MockImage);

    const { blob, metadata } = await processStudioImage('blob:mock-image', {
      pixelCrop: { x: -20, y: -10, width: 900, height: 700 },
      format: 'image/webp',
      quality: 0.85,
    });

    expect(blob.type).toBe('image/jpeg');
    expect(metadata.format).toBe('image/jpeg');
    // Debe haber hecho clamp de coordenadas fuera de rango (-20, -10, 900x700 -> 0, 0, 800x600)
    expect(mockCtx.drawImage).toHaveBeenCalledWith(
      expect.anything(),
      0,
      0,
      800,
      600,
      0,
      0,
      800,
      600
    );
  });
});
