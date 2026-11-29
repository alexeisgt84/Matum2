-- Migración: Añadir plantilla para compartir múltiples productos en catalogs
ALTER TABLE public.catalogs
ADD COLUMN IF NOT EXISTS multi_share_template TEXT DEFAULT E'✨ *¡Mira estos productos!* ✨\n\n{products_list}\n\n🔗 *Ver catálogo:* {store_url}\n\n💬 Escríbenos para ordenarlos o ver más detalles en *{catalog_name}*';

COMMENT ON COLUMN public.catalogs.multi_share_template IS 'Plantilla para compartir múltiples productos seleccionados desde el catálogo';

NOTIFY pgrst, 'reload schema';
