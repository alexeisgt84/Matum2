-- Migración: Eliminar automáticamente anuncios cuando su producto vinculado se agota
-- Fecha: 2026-12-18

CREATE OR REPLACE FUNCTION public.remove_ads_on_product_out_of_stock()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF COALESCE(NEW.is_out_of_stock, false) = true OR NEW.stock_status = 'out_of_stock' THEN
    DELETE FROM public.ads
    WHERE target_product_id = NEW.id;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.remove_ads_on_product_out_of_stock() FROM PUBLIC;

DROP TRIGGER IF EXISTS trigger_remove_ads_on_product_out_of_stock ON public.products;
CREATE TRIGGER trigger_remove_ads_on_product_out_of_stock
  AFTER UPDATE OF is_out_of_stock, stock_status ON public.products
  FOR EACH ROW
  WHEN (
    (COALESCE(NEW.is_out_of_stock, false) = true OR NEW.stock_status = 'out_of_stock')
    AND NOT (COALESCE(OLD.is_out_of_stock, false) = true OR OLD.stock_status = 'out_of_stock')
  )
  EXECUTE FUNCTION public.remove_ads_on_product_out_of_stock();

-- Limpieza retroactiva de anuncios existentes cuyo producto ya esté agotado
DELETE FROM public.ads a
USING public.products p
WHERE a.target_product_id = p.id
  AND (COALESCE(p.is_out_of_stock, false) = true OR p.stock_status = 'out_of_stock');

NOTIFY pgrst, 'reload schema';
