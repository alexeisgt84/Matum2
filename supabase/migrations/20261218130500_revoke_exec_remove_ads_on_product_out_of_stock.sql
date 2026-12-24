-- Seguridad: Revocar ejecución directa vía RPC para anon y authenticated en la función del trigger
-- Fecha: 2026-12-18

REVOKE ALL ON FUNCTION public.remove_ads_on_product_out_of_stock() FROM PUBLIC, anon, authenticated;
