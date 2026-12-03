-- Migración: Sistema de anuncios administrado por el administrador
-- Fecha: 2026-12-02

-- 1. Tabla principal de anuncios
CREATE TABLE IF NOT EXISTS public.ads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  subtitle text,
  image_url text,
  cta_label text NOT NULL DEFAULT 'Ver más',
  badge_text text NOT NULL DEFAULT 'Patrocinado',
  format text NOT NULL DEFAULT 'banner' CHECK (format IN ('banner', 'in_feed', 'modal')),
  destination_type text NOT NULL DEFAULT 'whatsapp' CHECK (destination_type IN ('whatsapp', 'product')),
  whatsapp_phone text,
  whatsapp_message text,
  product_url text,
  target_catalog_id uuid REFERENCES public.catalogs(id) ON DELETE SET NULL,
  target_product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  show_in_store boolean NOT NULL DEFAULT true,
  show_in_product boolean NOT NULL DEFAULT true,
  show_in_directory boolean NOT NULL DEFAULT false,
  priority integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  starts_at timestamptz,
  ends_at timestamptz,
  impressions_count bigint NOT NULL DEFAULT 0 CHECK (impressions_count >= 0),
  clicks_count bigint NOT NULL DEFAULT 0 CHECK (clicks_count >= 0),
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ads_valid_schedule CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at >= starts_at)
);

-- 2. Índices
CREATE INDEX IF NOT EXISTS idx_ads_active_priority
  ON public.ads (priority DESC, created_at DESC)
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_ads_target_catalog_id
  ON public.ads (target_catalog_id)
  WHERE target_catalog_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_ads_target_product_id
  ON public.ads (target_product_id)
  WHERE target_product_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_ads_created_by
  ON public.ads (created_by)
  WHERE created_by IS NOT NULL;

-- 3. Trigger para updated_at
CREATE OR REPLACE FUNCTION public.set_ads_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_ads_updated_at ON public.ads;
CREATE TRIGGER trg_ads_updated_at
  BEFORE UPDATE ON public.ads
  FOR EACH ROW
  EXECUTE FUNCTION public.set_ads_updated_at();

-- 4. Row Level Security y permisos
ALTER TABLE public.ads ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.ads TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.ads TO authenticated;

DROP POLICY IF EXISTS "Public can view active scheduled ads" ON public.ads;
DROP POLICY IF EXISTS "Admins can view all ads" ON public.ads;
DROP POLICY IF EXISTS "Anon can view active scheduled ads" ON public.ads;
CREATE POLICY "Anon can view active scheduled ads"
  ON public.ads FOR SELECT
  TO anon
  USING (
    is_active = true
    AND (starts_at IS NULL OR starts_at <= now())
    AND (ends_at IS NULL OR ends_at >= now())
  );

DROP POLICY IF EXISTS "Authenticated can view active ads or all as admin" ON public.ads;
CREATE POLICY "Authenticated can view active ads or all as admin"
  ON public.ads FOR SELECT
  TO authenticated
  USING (
    public.is_admin_user()
    OR (
      is_active = true
      AND (starts_at IS NULL OR starts_at <= now())
      AND (ends_at IS NULL OR ends_at >= now())
    )
  );

DROP POLICY IF EXISTS "Admins can insert ads" ON public.ads;
CREATE POLICY "Admins can insert ads"
  ON public.ads FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin_user());

DROP POLICY IF EXISTS "Admins can update ads" ON public.ads;
CREATE POLICY "Admins can update ads"
  ON public.ads FOR UPDATE
  TO authenticated
  USING (public.is_admin_user())
  WITH CHECK (public.is_admin_user());

DROP POLICY IF EXISTS "Admins can delete ads" ON public.ads;
CREATE POLICY "Admins can delete ads"
  ON public.ads FOR DELETE
  TO authenticated
  USING (public.is_admin_user());

-- 5. Funciones RPC atómicas para métricas
CREATE OR REPLACE FUNCTION public.record_ad_impression(p_ad_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.ads
  SET impressions_count = impressions_count + 1
  WHERE id = p_ad_id
    AND is_active = true
    AND (starts_at IS NULL OR starts_at <= now())
    AND (ends_at IS NULL OR ends_at >= now());
END;
$$;

REVOKE ALL ON FUNCTION public.record_ad_impression(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_ad_impression(uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.record_ad_click(p_ad_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.ads
  SET clicks_count = clicks_count + 1
  WHERE id = p_ad_id
    AND is_active = true
    AND (starts_at IS NULL OR starts_at <= now())
    AND (ends_at IS NULL OR ends_at >= now());
END;
$$;

REVOKE ALL ON FUNCTION public.record_ad_click(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_ad_click(uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.reset_ad_metrics(p_ad_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin_user() THEN
    RAISE EXCEPTION 'Acceso denegado';
  END IF;

  UPDATE public.ads
  SET impressions_count = 0,
      clicks_count = 0
  WHERE id = p_ad_id;
END;
$$;

REVOKE ALL ON FUNCTION public.reset_ad_metrics(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reset_ad_metrics(uuid) TO authenticated;

-- 6. Recargar esquema PostgREST
NOTIFY pgrst, 'reload schema';
