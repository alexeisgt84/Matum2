import { describe, it, expect, afterEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import {
  STORE_THEME_PRESETS,
  checkThemeContrast,
  computeStoreTheme,
  sanitizeHexColor,
  useStoreTheme,
} from '../useStoreTheme';

describe('useStoreTheme y sanitizeHexColor (Protección XSS/CSS injection)', () => {
  afterEach(() => {
    document.getElementById('test-store-theme')?.remove();
  });

  it('acepta colores hex válidos (#RRGGBB y #RGB) y calcula tokens', () => {
    expect(sanitizeHexColor('#6C38FF', '#000000')).toBe('#6c38ff');
    expect(sanitizeHexColor('#f0a', '#000000')).toBe('#ff00aa');

    const tokens = computeStoreTheme({
      primary_color: '#abc',
      background_color: '#112233',
      surface_color: '#ffffff',
      text_color: '#121212',
      title_color: '#000000',
    });

    expect(tokens['--accent']).toBe('#aabbcc');
    expect(tokens['--background']).toBe('#112233');
    expect(tokens['--title-color']).toBe('#000000');
  });

  it('rechaza payloads maliciosos XSS / CSS injection y usa fallback seguro vía textContent', () => {
    const xssPayload = '#000; } </style><img src=x onerror=alert(1)>';
    expect(sanitizeHexColor(xssPayload, '#6c38ff')).toBe('#6c38ff');

    renderHook(() =>
      useStoreTheme(
        {
          primary_color: xssPayload,
          background_color: 'expression(alert(1))',
          surface_color: 'url(javascript:alert(1))',
          text_color: '#fff; background: red',
          title_color: '<script>alert(1)</script>',
        },
        { applyToRoot: true, styleId: 'test-store-theme' }
      )
    );

    const styleEl = document.getElementById('test-store-theme');
    expect(styleEl).not.toBeNull();
    expect(styleEl?.querySelector('img')).toBeNull();
    expect(styleEl?.querySelector('script')).toBeNull();
    expect(styleEl?.textContent).not.toContain('onerror');
    expect(styleEl?.textContent).not.toContain('expression(');
    expect(styleEl?.textContent).toContain('--accent: #6c38ff !important;');
  });

  it('incluye al menos 12 temas predefinidos únicos y con contraste WCAG válido', () => {
    expect(STORE_THEME_PRESETS.length).toBeGreaterThanOrEqual(12);

    const ids = new Set(STORE_THEME_PRESETS.map(p => p.id));
    expect(ids.size).toBe(STORE_THEME_PRESETS.length);

    const combos = new Set(
      STORE_THEME_PRESETS.map(
        p =>
          `${p.colors.primary_color}|${p.colors.background_color}|${p.colors.surface_color}`.toLowerCase()
      )
    );
    expect(combos.size).toBe(STORE_THEME_PRESETS.length);

    for (const preset of STORE_THEME_PRESETS) {
      expect(checkThemeContrast(preset.colors)).toEqual([]);
    }
  });
});
