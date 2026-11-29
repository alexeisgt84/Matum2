-- Migración: Auto-expiración de la etiqueta 'new' tras 3 días de publicación
-- Fecha: 2026-11-28

-- 1. Columna para registrar cuándo se activó la etiqueta 'new' en un producto publicado
ALTER TABLE public.products
ADD COLUMN IF NOT EXISTS new_badge_assigned_at TIMESTAMPTZ;

-- 2. Inicializar productos existentes que actualmente tienen 'new' usando su created_at
UPDATE public.products
SET new_badge_assigned_at = COALESCE(created_at, now())
WHERE 'new' = ANY(COALESCE(badges, '{}'::TEXT[]))
  AND new_badge_assigned_at IS NULL;

-- 3. Trigger para mantener new_badge_assigned_at sincronizado al insertar o actualizar
CREATE OR REPLACE FUNCTION public.sync_new_product_badge_timestamp()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  has_new_badge BOOLEAN := 'new' = ANY(COALESCE(NEW.badges, '{}'::TEXT[]));
  had_new_badge BOOLEAN := FALSE;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    had_new_badge := 'new' = ANY(COALESCE(OLD.badges, '{}'::TEXT[]));
  END IF;

  IF NOT has_new_badge THEN
    NEW.new_badge_assigned_at := NULL;
  ELSIF TG_OP = 'INSERT' THEN
    NEW.new_badge_assigned_at := COALESCE(NEW.new_badge_assigned_at, NEW.created_at, now());
  ELSIF NOT had_new_badge THEN
    -- Se acaba de asignar la etiqueta 'new'
    NEW.new_badge_assigned_at := now();
  ELSIF COALESCE(OLD.is_active, false) = false AND COALESCE(NEW.is_active, false) = true THEN
    -- El producto pasó de borrador/inactivo a publicado teniendo 'new'
    NEW.new_badge_assigned_at := now();
  ELSIF NEW.new_badge_assigned_at IS NULL THEN
    NEW.new_badge_assigned_at := COALESCE(NEW.created_at, now());
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_sync_new_product_badge_timestamp ON public.products;
CREATE TRIGGER trigger_sync_new_product_badge_timestamp
BEFORE INSERT OR UPDATE OF badges, is_active ON public.products
FOR EACH ROW
EXECUTE FUNCTION public.sync_new_product_badge_timestamp();

-- 4. Índice parcial para que el trabajo programado consulte solo productos activos con 'new'
CREATE INDEX IF NOT EXISTS idx_products_new_badge_assigned_at
ON public.products (new_badge_assigned_at)
WHERE is_active = true AND 'new' = ANY(badges);

-- 5. Función que elimina 'new' de productos publicados hace 3 días o más
CREATE OR REPLACE FUNCTION public.expire_new_product_badges()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  updated_count INTEGER := 0;
BEGIN
  UPDATE public.products
  SET badges = array_remove(COALESCE(badges, '{}'::TEXT[]), 'new'),
      new_badge_assigned_at = NULL
  WHERE is_active = true
    AND 'new' = ANY(COALESCE(badges, '{}'::TEXT[]))
    AND COALESCE(new_badge_assigned_at, created_at) <= now() - INTERVAL '3 days';

  GET DIAGNOSTICS updated_count = ROW_COUNT;
  RETURN updated_count;
END;
$$;

-- 6. Limpieza inicial inmediata de productos que ya superaron los 3 días
SELECT public.expire_new_product_badges();

-- 7. Programar ejecución periódica cada 15 minutos con pg_cron
SELECT cron.unschedule(jobname)
FROM cron.job
WHERE jobname = 'expire-new-product-badges-job';

SELECT cron.schedule(
  'expire-new-product-badges-job',
  '*/15 * * * *',
  $$SELECT public.expire_new_product_badges();$$
);
