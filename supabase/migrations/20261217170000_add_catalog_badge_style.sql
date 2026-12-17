-- Migración: Estilo visual configurable de etiquetas de producto por tienda
-- Fecha: 2026-12-17

ALTER TABLE public.catalogs
  ADD COLUMN IF NOT EXISTS badge_style TEXT NOT NULL DEFAULT 'default'
    CHECK (badge_style IN (
      'default',
      'classic_corner',
      'diagonal_ribbon',
      'circular_seal',
      'top_banner',
      'inline_price',
      'bookmark_tag'
    ));

COMMENT ON COLUMN public.catalogs.badge_style IS 'Estilo visual de las etiquetas comerciales en las tarjetas de producto de la tienda';
