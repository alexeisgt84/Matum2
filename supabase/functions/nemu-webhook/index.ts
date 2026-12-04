import { createClient } from "jsr:@supabase/supabase-js@2";
import { isAllowedRemoteImageUrl, timingSafeEqual } from "../_shared/security.ts";

const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';

const nemuUrl = Deno.env.get('NEMU_SUPABASE_URL') || 'https://vkvgdaodurgdgltgwyse.supabase.co';
const nemuAnonKey = Deno.env.get('NEMU_SUPABASE_ANON_KEY') || '';
const NEMU_SECRET = Deno.env.get('NEMU_WEBHOOK_SECRET') || '';
const ALLOWED_IMAGE_HOSTS = (Deno.env.get('NEMU_ALLOWED_IMAGE_HOSTS') || '*.supabase.co')
  .split(',')
  .map((h) => h.trim())
  .filter(Boolean);

const MAX_REMOTE_IMAGE_BYTES = 10 * 1024 * 1024;

const supabase = createClient(supabaseUrl, supabaseKey);
const nemuSupabase = createClient(nemuUrl, nemuAnonKey);

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405 });
    }

    if (!NEMU_SECRET) {
      console.error('NEMU_WEBHOOK_SECRET no configurado en variables de entorno del servidor.');
      return new Response(JSON.stringify({ error: 'Service unavailable' }), { status: 503 });
    }

    const authHeader = req.headers.get('x-nemu-secret') || '';
    if (!timingSafeEqual(authHeader, NEMU_SECRET)) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
    }

    const payload = await req.json();
    const { type, table, record, old_record } = payload || {};

    console.log(`Recibido evento ${type} en tabla ${table} para ID ${record?.id || old_record?.id}`);

    if (table !== 'products') {
      return new Response(JSON.stringify({ message: 'Table not handled' }), { status: 200 });
    }

    const nemuId = record?.id || old_record?.id;
    if (!nemuId) {
      return new Response(JSON.stringify({ error: 'Missing record id' }), { status: 400 });
    }

    if (type === 'DELETE') {
      const { error } = await supabase
        .from('products')
        .delete()
        .eq('nemu_product_id', nemuId);

      if (error) throw error;
      console.log(`Producto ${nemuId} eliminado en Nazaar`);
      return new Response(JSON.stringify({ success: true, action: 'deleted' }));
    }

    if (type === 'INSERT' || type === 'UPDATE') {
      const { data: nemuProd, error: nemuError } = await nemuSupabase
        .from('products')
        .select('*, product_images(url, display_order)')
        .eq('id', nemuId)
        .single();

      if (nemuError || !nemuProd) {
        console.error('Error obteniendo producto de Nemu:', nemuError?.message);
        return new Response(JSON.stringify({ error: 'Product not found in Nemu' }), { status: 404 });
      }

      const { data: localProducts, error: localError } = await supabase
        .from('products')
        .select('id, catalog_id, imagen_url')
        .eq('nemu_product_id', nemuId);

      if (localError) throw localError;

      if (!localProducts || localProducts.length === 0) {
        return new Response(JSON.stringify({ message: 'Product not linked in Nazaar' }), { status: 200 });
      }

      const images = nemuProd.product_images || [];
      const firstImageUrl = images.sort((a: any, b: any) => (a.display_order || 0) - (b.display_order || 0))[0]?.url;

      for (const localProduct of localProducts) {
        let finalImageUrl = localProduct.imagen_url;

        if (
          typeof firstImageUrl === 'string' &&
          firstImageUrl &&
          firstImageUrl !== nemuProd.old_image_url_placeholder &&
          isAllowedRemoteImageUrl(firstImageUrl, ALLOWED_IMAGE_HOSTS)
        ) {
          try {
            const response = await fetch(firstImageUrl);
            if (response.ok) {
              const contentType = (response.headers.get('content-type') || '').toLowerCase();
              const contentLength = Number(response.headers.get('content-length') || 0);
              if (contentType.startsWith('image/') && contentLength <= MAX_REMOTE_IMAGE_BYTES) {
                const buffer = await response.arrayBuffer();
                if (buffer.byteLength > 0 && buffer.byteLength <= MAX_REMOTE_IMAGE_BYTES) {
                  const fileName = `${localProduct.catalog_id}/synced_${Date.now()}.jpg`;
                  const { error: uploadError } = await supabase.storage
                    .from('products')
                    .upload(fileName, buffer, { contentType: 'image/jpeg', upsert: true });

                  if (!uploadError) {
                    const { data: { publicUrl } } = supabase.storage.from('products').getPublicUrl(fileName);
                    finalImageUrl = publicUrl;
                  }
                }
              }
            }
          } catch (imgErr) {
            console.error('Error migrando imagen en sync:', imgErr);
          }
        }

        const { error: updateError } = await supabase
          .from('products')
          .update({
            name: nemuProd.name,
            description: nemuProd.description,
            price: nemuProd.price,
            currency: nemuProd.currency || 'CUP',
            imagen_url: finalImageUrl,
            is_out_of_stock: nemuProd.stock_status === 'out_of_stock' || nemuProd.is_active === false
          })
          .eq('id', localProduct.id);

        if (updateError) console.error(`Error actualizando producto local ${localProduct.id}:`, updateError.message);
      }

      return new Response(JSON.stringify({ success: true, action: 'updated', count: localProducts.length }));
    }

    return new Response(JSON.stringify({ message: 'Event not handled' }), { status: 200 });
  } catch (error: any) {
    console.error('Error procesando webhook:', error?.message || error);
    return new Response(JSON.stringify({ error: 'Internal server error' }), { status: 500 });
  }
});
