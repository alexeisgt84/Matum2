-- Migración: Agregar formato 'vertical' al sistema de anuncios
-- Fecha: 2026-12-03

ALTER TABLE public.ads
  DROP CONSTRAINT IF EXISTS ads_format_check;

ALTER TABLE public.ads
  ADD CONSTRAINT ads_format_check
  CHECK (format IN ('banner', 'vertical', 'in_feed', 'modal'));

NOTIFY pgrst, 'reload schema';
