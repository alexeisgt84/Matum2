-- Migración: Añadir campo de garantía (warranty) a productos y propagación/edición en marketplace
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS warranty TEXT DEFAULT NULL;

COMMENT ON COLUMN public.products.warranty IS 'Garantía ofrecida para el producto (ej. 15 días, 3 meses, 1 año, Sin garantía)';

-- Actualizar RPC update_marketplace_product para soportar p_warranty manteniendo compatibilidad
DROP FUNCTION IF EXISTS public.update_marketplace_product(UUID, TEXT, TEXT, NUMERIC, TEXT, NUMERIC, TEXT);

CREATE OR REPLACE FUNCTION public.update_marketplace_product(
  p_product_id UUID,
  p_name TEXT DEFAULT NULL,
  p_description TEXT DEFAULT NULL,
  p_price NUMERIC DEFAULT NULL,
  p_currency TEXT DEFAULT NULL,
  p_delivery_cost NUMERIC DEFAULT NULL,
  p_delivery_currency TEXT DEFAULT NULL,
  p_warranty TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_phone TEXT;
  v_clean_user_phone TEXT;
BEGIN
  SELECT phone INTO v_user_phone FROM public.users WHERE id = auth.uid();
  IF v_user_phone IS NULL OR TRIM(v_user_phone) = '' THEN
    RETURN FALSE;
  END IF;

  v_clean_user_phone := regexp_replace(v_user_phone, '\D', '', 'g');

  UPDATE public.products
  SET 
    name = COALESCE(NULLIF(TRIM(p_name), ''), name),
    description = COALESCE(p_description, description),
    price = COALESCE(p_price, price),
    currency = COALESCE(NULLIF(TRIM(p_currency), ''), currency),
    delivery_cost = COALESCE(p_delivery_cost, delivery_cost),
    delivery_currency = COALESCE(p_delivery_currency, delivery_currency),
    warranty = CASE WHEN p_warranty IS NOT NULL THEN NULLIF(TRIM(p_warranty), '') ELSE warranty END
  WHERE id = p_product_id
    AND (
      regexp_replace(COALESCE(contact_phone, ''), '\D', '', 'g') = v_clean_user_phone
      OR regexp_replace(COALESCE(contact_phone, ''), '\D', '', 'g') LIKE '%' || RIGHT(v_clean_user_phone, 8)
    );

  RETURN FOUND;
END;
$$;

-- Actualizar trigger de sincronización de productos importados para propagar warranty
CREATE OR REPLACE FUNCTION public.sync_imported_product() RETURNS TRIGGER AS $$
DECLARE
    price_diff NUMERIC;
BEGIN
    price_diff := COALESCE(NEW.price, 0) - COALESCE(OLD.price, 0);

    UPDATE public.products
    SET 
        name = NEW.name,
        description = NEW.description,
        imagen_url = NEW.imagen_url,
        is_out_of_stock = NEW.is_out_of_stock,
        stock_status = NEW.stock_status,
        is_active = NEW.is_active,
        currency = NEW.currency,
        warranty = NEW.warranty,
        price = CASE 
            WHEN price_diff <> 0 AND price IS NOT NULL THEN price + price_diff
            ELSE price
        END,
        base_price = NEW.price,
        updated_at = now()
    WHERE parent_product_id = NEW.id;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_sync_imported_products ON public.products;

CREATE TRIGGER trigger_sync_imported_products
AFTER UPDATE ON public.products
FOR EACH ROW
WHEN (
    OLD.name IS DISTINCT FROM NEW.name OR
    OLD.description IS DISTINCT FROM NEW.description OR
    OLD.imagen_url IS DISTINCT FROM NEW.imagen_url OR
    OLD.is_out_of_stock IS DISTINCT FROM NEW.is_out_of_stock OR
    OLD.stock_status IS DISTINCT FROM NEW.stock_status OR
    OLD.price IS DISTINCT FROM NEW.price OR
    OLD.is_active IS DISTINCT FROM NEW.is_active OR
    OLD.currency IS DISTINCT FROM NEW.currency OR
    OLD.warranty IS DISTINCT FROM NEW.warranty
)
EXECUTE FUNCTION public.sync_imported_product();
