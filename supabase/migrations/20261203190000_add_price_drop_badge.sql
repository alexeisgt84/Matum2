-- Migración: Etiqueta automática de rebaja de precio ('REBAJA DEL X%') con expiración a las 48 horas
-- Fecha: 2026-12-03

-- 1. Columnas para porcentaje de rebaja y fecha de expiración en public.products
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS price_drop_percent SMALLINT DEFAULT NULL
    CHECK (price_drop_percent IS NULL OR (price_drop_percent >= 1 AND price_drop_percent <= 99)),
  ADD COLUMN IF NOT EXISTS price_drop_expires_at TIMESTAMPTZ DEFAULT NULL;

COMMENT ON COLUMN public.products.price_drop_percent IS 'Porcentaje entero de rebaja (1-99) calculado automáticamente al bajar el precio del producto';
COMMENT ON COLUMN public.products.price_drop_expires_at IS 'Fecha y hora en la que expira automáticamente la etiqueta de rebaja (48 horas desde la bajada de precio)';

-- 2. Función y trigger BEFORE UPDATE OF price, currency para calcular o limpiar la rebaja
CREATE OR REPLACE FUNCTION public.sync_price_drop_badge()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_old_currency TEXT := UPPER(COALESCE(OLD.currency, 'USD'));
  v_new_currency TEXT := UPPER(COALESCE(NEW.currency, 'USD'));
  v_drop_pct INTEGER;
BEGIN
  IF OLD.price IS NOT DISTINCT FROM NEW.price AND v_old_currency = v_new_currency THEN
    RETURN NEW;
  END IF;

  IF v_old_currency <> v_new_currency
     OR OLD.price IS NULL OR OLD.price <= 0
     OR NEW.price IS NULL OR NEW.price <= 0 THEN
    NEW.price_drop_percent := NULL;
    NEW.price_drop_expires_at := NULL;
    RETURN NEW;
  END IF;

  IF NEW.price < OLD.price THEN
    v_drop_pct := ROUND(((OLD.price::NUMERIC - NEW.price::NUMERIC) / OLD.price::NUMERIC) * 100)::INTEGER;
    IF v_drop_pct >= 1 THEN
      NEW.price_drop_percent := LEAST(99, v_drop_pct)::SMALLINT;
      NEW.price_drop_expires_at := now() + INTERVAL '48 hours';
    ELSE
      NEW.price_drop_percent := NULL;
      NEW.price_drop_expires_at := NULL;
    END IF;
  ELSIF NEW.price > OLD.price THEN
    NEW.price_drop_percent := NULL;
    NEW.price_drop_expires_at := NULL;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_sync_price_drop_badge ON public.products;
CREATE TRIGGER trigger_sync_price_drop_badge
BEFORE UPDATE OF price, currency ON public.products
FOR EACH ROW
EXECUTE FUNCTION public.sync_price_drop_badge();

-- 3. Índice parcial para que el cron consulte solo productos con rebaja activa
CREATE INDEX IF NOT EXISTS idx_products_price_drop_expires_at
ON public.products (price_drop_expires_at)
WHERE price_drop_expires_at IS NOT NULL;

-- 4. Función que limpia la etiqueta de rebaja una vez transcurridas 48 horas
CREATE OR REPLACE FUNCTION public.expire_price_drop_badges()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  updated_count INTEGER := 0;
BEGIN
  UPDATE public.products
  SET price_drop_percent = NULL,
      price_drop_expires_at = NULL
  WHERE price_drop_expires_at IS NOT NULL
    AND price_drop_expires_at <= now();

  GET DIAGNOSTICS updated_count = ROW_COUNT;
  RETURN updated_count;
END;
$$;

-- 5. Programar ejecución periódica cada 15 minutos con pg_cron
SELECT cron.unschedule(jobname)
FROM cron.job
WHERE jobname = 'expire-price-drop-badges-job';

SELECT cron.schedule(
  'expire-price-drop-badges-job',
  '*/15 * * * *',
  $$SELECT public.expire_price_drop_badges();$$
);
