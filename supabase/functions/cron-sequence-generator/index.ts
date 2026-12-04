import { createClient } from "jsr:@supabase/supabase-js@2";

const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';

const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  }
});

const logInfo = (msg: string) => console.log(`[INFO] ${msg}`);
const logError = (msg: string, err?: any) => console.error(`[ERROR] ${msg}`, err);

const SHORT_CODE_RE = /^[A-Za-z0-9]{4,16}$/;
const DEFAULT_APP_BASE_URL = 'https://nazaar.shop';

function normalizeBaseUrl(rawUrl?: string | null): string {
  const trimmed = (rawUrl || '').trim().replace(/\/+$/, '');
  if (!trimmed) return DEFAULT_APP_BASE_URL;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function templateUsesProductUrl(template?: string | null): boolean {
  return Boolean(template && /\{(product_url|product_referral_url)\}/.test(template));
}

async function fetchAppBaseUrl(): Promise<string> {
  try {
    const { data } = await supabase
      .from('system_settings')
      .select('value')
      .eq('key', 'app_url')
      .maybeSingle();
    return normalizeBaseUrl(data?.value);
  } catch {
    return DEFAULT_APP_BASE_URL;
  }
}

async function resolveProductUrl(
  baseUrl: string,
  catalogId: string,
  catalogSlug: string | null | undefined,
  productId: string,
  template?: string | null
): Promise<string> {
  if (!catalogSlug || !templateUsesProductUrl(template)) {
    return '';
  }
  const fallbackUrl = `${baseUrl}/${catalogSlug}/p/${productId}`;
  try {
    const { data, error } = await supabase.rpc('get_or_create_short_link', {
      p_catalog_id: catalogId,
      p_product_id: productId,
      p_referral_code: null,
    });
    if (error) {
      logError(`Error generando short link para producto ${productId}:`, error);
      return fallbackUrl;
    }
    const code = typeof data === 'string' ? data.trim() : '';
    if (!SHORT_CODE_RE.test(code)) {
      return fallbackUrl;
    }
    return `${baseUrl}/s/${code}`;
  } catch (err) {
    logError(`Error inesperado generando short link para producto ${productId}:`, err);
    return fallbackUrl;
  }
}

Deno.serve(async (req) => {
  try {
    console.log('Iniciando generador de secuencias y programados...');
    
    // Obtener todos los catálogos activos
    const { data: catalogs, error: cError } = await supabase
      .from('catalogs')
      .select('*, evolution_instances(name, status)')
      .eq('is_active', true);

    if (cError) throw cError;
    if (!catalogs || catalogs.length === 0) {
      logInfo("No hay catálogos activos.");
      return new Response(JSON.stringify({ message: "No hay catálogos activos" }), { headers: { "Content-Type": "application/json" } });
    }

    const now = new Date();
    const offset = -4; // Ajuste a zona horaria local de Cuba (UTC-4)
    const cubaTime = new Date(now.getTime() + (offset * 60 * 60 * 1000));
    const currentHH = String(cubaTime.getUTCHours()).padStart(2, '0');
    const currentMM = String(cubaTime.getUTCMinutes()).padStart(2, '0');
    const currentTimeStr = `${currentHH}:${currentMM}`;
    const currentLocalDayStr = cubaTime.toISOString().split('T')[0];

    console.log(`Hora actual evaluada (UTC${offset}): ${currentTimeStr} del ${currentLocalDayStr}`);

    let generatedCount = 0;
    const baseUrl = await fetchAppBaseUrl();

    const isSameDayLocal = (dateStringISO: string | null) => {
      if (!dateStringISO) return false;
      const date = new Date(dateStringISO);
      const localDate = new Date(date.getTime() + (offset * 60 * 60 * 1000));
      return localDate.toISOString().split('T')[0] === currentLocalDayStr;
    };

    for (const catalog of catalogs) {
      // Instancia vinculada al catálogo (para Evolution)
      let instanceName = '';
      if (Array.isArray(catalog.evolution_instances)) {
         instanceName = catalog.evolution_instances.length > 0 ? catalog.evolution_instances[0].name : '';
      } else if (catalog.evolution_instances) {
         instanceName = (catalog.evolution_instances as any).name;
      }
      
      if (!instanceName) {
        logInfo(`Catálogo ${catalog.id} no tiene instancia vinculada, se omite.`);
        continue;
      }
      
      const { data: userData } = await supabase
        .from('users')
        .select('phone')
        .eq('id', catalog.user_id)
        .single();
      const contactNumber = userData?.phone || '';
      const storeUrl = catalog.slug ? `${baseUrl}/${catalog.slug}` : '';
      const productUrlCache = new Map<string, string>();
      const getSequenceProductUrl = async (productId: string): Promise<string> => {
        if (!productUrlCache.has(productId)) {
          productUrlCache.set(
            productId,
            await resolveProductUrl(baseUrl, catalog.id, catalog.slug, productId, catalog.template)
          );
        }
        return productUrlCache.get(productId) || '';
      };

      // Obtener todos los grupos vinculados
      const { data: groups } = await supabase
        .from('whatsapp_groups')
        .select('*')
        .eq('catalog_id', catalog.id)
        .eq('is_active', true);

      if (!groups?.length) {
        logInfo(`Saltando catálogo ${catalog.id}: No hay grupos activos.`);
        continue;
      }

      logInfo(`Catálogo "${catalog.name}" (${catalog.id}): ${groups.length} grupos activos: [${groups.map(g => g.name || g.group_id).join(', ')}]`);
      logInfo(`  is_sequence_scheduled=${catalog.is_sequence_scheduled}, is_individual_scheduled=${catalog.is_individual_scheduled}`);

      const queueItems: any[] = [];
      let cumulativeDelayMs = 0;

      // ============================================
      // 1. EVALUAR SECUENCIA DEL CATÁLOGO
      // ============================================
      if (catalog.is_sequence_scheduled) {
        let schedules = catalog.sequence_schedules || [];
        
        // Si no hay horarios en el nuevo formato pero sí en el viejo, añadirlo como fallback
        if (schedules.length === 0 && catalog.sequence_start_time) {
          schedules = [{ 
            time: catalog.sequence_start_time, 
            enabled: true, 
            last_sent_at: catalog.last_sequence_sent_at 
          }];
        }

        for (let i = 0; i < schedules.length; i++) {
          const schedule = schedules[i];
          if (!schedule.enabled) continue;

          const scheduleTime = schedule.time.substring(0, 5);
          const alreadySentToday = isSameDayLocal(schedule.last_sent_at);

          if (!alreadySentToday && currentTimeStr >= scheduleTime) {
            logInfo(`[Secuencia] Generando para catálogo ${catalog.name} (Horario ${i+1}: ${scheduleTime}).`);
            
            // 1. Obtener mensajes, productos y categorías
            const [{ data: messages }, { data: rawProducts }, { data: catalogCategories }] = await Promise.all([
              supabase.from('whatsapp_messages').select('*').eq('catalog_id', catalog.id).eq('is_sequence', true).order('sequence_order', { ascending: true }),
              supabase.from('products').select('*').eq('catalog_id', catalog.id).eq('is_active', true).neq('is_out_of_stock', true).order('is_featured', { ascending: false }).order('position', { ascending: true }),
              supabase.from('categories').select('id, display_order').eq('catalog_id', catalog.id).eq('is_active', true).order('display_order', { ascending: true }),
            ]);

            const categoryOrderMap = new Map<number, number>();
            (catalogCategories || []).forEach((c: any, idx: number) => {
              categoryOrderMap.set(Number(c.id), idx);
            });
            const products = [...(rawProducts || [])].sort((a: any, b: any) => {
              const featDiff = Number(Boolean(b.is_featured)) - Number(Boolean(a.is_featured));
              if (featDiff !== 0) return featDiff;
              const orderA = a.category_id != null ? (categoryOrderMap.get(Number(a.category_id)) ?? Number.MAX_SAFE_INTEGER) : Number.MAX_SAFE_INTEGER;
              const orderB = b.category_id != null ? (categoryOrderMap.get(Number(b.category_id)) ?? Number.MAX_SAFE_INTEGER) : Number.MAX_SAFE_INTEGER;
              if (orderA !== orderB) return orderA - orderB;
              return (a.position ?? 0) - (b.position ?? 0);
            });

            if (messages && messages.length > 0) {
              // Actualizar el last_sent_at de este horario específico
              const updatedSchedules = [...schedules];
              updatedSchedules[i] = { ...schedule, last_sent_at: now.toISOString() };

              // Intentar bloquear el envío actualizando el catálogo
              // Solo actualizamos si el array de schedules sigue siendo el mismo (evita race conditions)
              const { data: lockResult, error: lockError } = await supabase
                .from('catalogs')
                .update({ 
                  sequence_schedules: updatedSchedules,
                  last_sequence_sent_at: now.toISOString() 
                })
                .eq('id', catalog.id)
                .select();

              if (lockError || !lockResult || lockResult.length === 0) {
                logInfo(`[Secuencia] Catálogo ${catalog.name} saltado por seguridad (posible envío duplicado o error).`);
                continue;
              }

              // Actualizamos la variable local por si hay más horarios que procesar
              schedules = updatedSchedules;

              const productsListText = products && products.length > 0
                ? products.map((p: any) => `- ${p.name.trim()} (${p.price ? `${p.price} ${p.currency || '$'}` : 'Consultar'})`).join('\n')
                : 'Sin productos';

              logInfo(`[Secuencia] Procesando ${messages.length} mensajes y ${products?.length || 0} productos para ${groups.length} grupos.`);

              // Loop: mensajes → (productos → grupos) para distribuir equitativamente
              // Así cada producto/mensaje se envía a TODOS los grupos antes de pasar al siguiente,
              // garantizando distribución justa si el sender tiene límite de procesamiento.
              for (const item of messages) {
                if (item.type === 'catalog_products') {
                  if (products && products.length > 0) {
                    for (const product of products) {
                      const productUrl = await getSequenceProductUrl(product.id);
                      for (const group of groups) {
                        cumulativeDelayMs += Math.floor(Math.random() * (20000 - 10000 + 1)) + 10000;
                        const productCaption = (catalog.template || '')
                          .replace(/\\n/g, '\n')
                          .replace(/{product_name}/g, (product.name || '').trim())
                          .replace(/{product_description}/g, (product.description || '').trim())
                          .replace(/{product_price}/g, product.price ? `${product.price}`.trim() : 'Consultar')
                          .replace(/{product_currency}/g, (product.currency || '$').trim())
                          .replace(/{catalog_name}/g, (catalog.name || '').trim())
                          .replace(/{{nombre_catalogo}}/g, (catalog.name || '').trim())
                          .replace(/{products_list}/g, productsListText)
                          .replace(/{product_list}/g, productsListText)
                          .replace(/{contact_number}/g, contactNumber)
                          .replace(/{store_url}/g, storeUrl)
                          .replace(/{product_url}/g, productUrl)
                          .replace(/{product_referral_url}/g, productUrl);

                        const scheduleDate = new Date(now.getTime() + cumulativeDelayMs);
                        queueItems.push({
                          catalog_id: catalog.id,
                          group_id: group.group_id,
                          instance_name: instanceName,
                          endpoint: product.imagen_url ? '/message/sendMedia' : '/message/sendText',
                          payload: product.imagen_url ? {
                            number: group.group_id,
                            media: product.imagen_url,
                            mediatype: 'image',
                            caption: productCaption,
                            delay: 1000
                          } : {
                            number: group.group_id,
                            text: productCaption
                          },
                          scheduled_at: scheduleDate.toISOString()
                        });
                      }
                    }
                  }
                } else {
                  for (const group of groups) {
                    cumulativeDelayMs += Math.floor(Math.random() * (20000 - 10000 + 1)) + 10000;
                    const processedContent = (item.content || '')
                      .replace(/\\n/g, '\n')
                      .replace(/{catalog_name}/g, (catalog.name || '').trim())
                      .replace(/{{nombre_catalogo}}/g, (catalog.name || '').trim())
                      .replace(/{products_list}/g, productsListText)
                      .replace(/{product_list}/g, productsListText)
                      .replace(/{contact_number}/g, contactNumber)
                      .replace(/{store_url}/g, storeUrl);

                    const scheduleDate = new Date(now.getTime() + cumulativeDelayMs);
                    queueItems.push({
                      catalog_id: catalog.id,
                      group_id: group.group_id,
                      instance_name: instanceName,
                      endpoint: item.image_url ? '/message/sendMedia' : '/message/sendText',
                      payload: item.image_url ? {
                        number: group.group_id,
                        media: item.image_url,
                        mediatype: 'image',
                        caption: processedContent,
                        delay: 1000
                      } : {
                        number: group.group_id,
                        text: processedContent
                      },
                      scheduled_at: scheduleDate.toISOString()
                    });
                  }
                }
              }

              // Log de distribución por grupo
              const groupCounts: Record<string, number> = {};
              for (const qi of queueItems) {
                groupCounts[qi.group_id] = (groupCounts[qi.group_id] || 0) + 1;
              }
              for (const [gid, count] of Object.entries(groupCounts)) {
                const gName = groups.find(g => g.group_id === gid)?.name || gid;
                logInfo(`  → ${gName}: ${count} mensajes encolados`);
              }
            }
          }
        }
      }

      // ============================================
      // 2. EVALUAR MENSAJES INDIVIDUALES PROGRAMADOS
      // ============================================
      if (catalog.is_individual_scheduled) {
        const { data: individualMsgs } = await supabase
          .from('whatsapp_messages')
          .select('*')
          .eq('catalog_id', catalog.id)
          .eq('is_sequence', false)
          .eq('is_individual', true);

        if (individualMsgs && individualMsgs.length > 0) {
          for (const item of individualMsgs) {
            let shouldSend = false;
            let updatedFixedSchedules = null;

            const scheduleType = item.schedule_type || 'fixed';

            if (scheduleType === 'interval') {
              // Programación por Intervalo
              const interval = item.schedule_interval;
              if (interval && interval > 0) {
                if (!item.last_sent_at) {
                  // Si nunca se ha enviado, toca enviar
                  shouldSend = true;
                } else {
                  // Calcular diferencia en minutos
                  const lastSent = new Date(item.last_sent_at);
                  const diffMs = now.getTime() - lastSent.getTime();
                  const diffMins = diffMs / (1000 * 60);
                  if (diffMins >= interval) {
                    shouldSend = true;
                  }
                }
              }
            } else {
              // Programación por Horarios Fijos ('fixed')
              let schedules = item.fixed_schedules || [];
              
              // Compatibilidad hacia atrás
              if (schedules.length === 0 && item.scheduled_time) {
                schedules = [{ 
                  time: item.scheduled_time, 
                  last_sent_at: item.last_sent_at 
                }];
              }

              let fixedScheduleUpdated = false;
              const nextSchedules = [...schedules];

              for (let idx = 0; idx < nextSchedules.length; idx++) {
                const sched = nextSchedules[idx];
                const schedTime = sched.time.substring(0, 5);
                const alreadySentToday = isSameDayLocal(sched.last_sent_at);

                if (!alreadySentToday && currentTimeStr >= schedTime) {
                  shouldSend = true;
                  nextSchedules[idx] = { 
                    ...sched, 
                    last_sent_at: now.toISOString() 
                  };
                  fixedScheduleUpdated = true;
                  logInfo(`[Individual] Horario ${idx+1} (${schedTime}) del mensaje "${item.name}" califica para envío.`);
                }
              }

              if (fixedScheduleUpdated) {
                updatedFixedSchedules = nextSchedules;
              }
            }

            if (shouldSend) {
              logInfo(`[Individual] Generando mensaje programado "${item.name}" (ID: ${item.id}, tipo: ${scheduleType}).`);
              
              // 1. Marcar mensaje individual como enviado (antes de encolar) de forma atómica
              let updatePayload: any = { last_sent_at: now.toISOString() };
              let lockQuery = supabase
                .from('whatsapp_messages')
                .update(updatePayload)
                .eq('id', item.id);

              if (scheduleType === 'interval') {
                if (item.last_sent_at) {
                  lockQuery = lockQuery.eq('last_sent_at', item.last_sent_at);
                } else {
                  lockQuery = lockQuery.is('last_sent_at', null);
                }
              } else {
                if (updatedFixedSchedules) {
                  updatePayload.fixed_schedules = updatedFixedSchedules;
                  lockQuery = supabase
                    .from('whatsapp_messages')
                    .update(updatePayload)
                    .eq('id', item.id);
                }
              }

              const { data: indLockResult } = await lockQuery.select();

              if (!indLockResult || indLockResult.length === 0) {
                logInfo(`[Individual] Mensaje ${item.id} ya fue procesado por otra instancia o está bloqueado.`);
                continue;
              }

              for (const group of groups) {
                cumulativeDelayMs += Math.floor(Math.random() * (20000 - 10000 + 1)) + 10000;
                const processedContent = (item.content || '')
                  .replace(/\\n/g, '\n')
                  .replace(/{catalog_name}/g, (catalog.name || '').trim())
                  .replace(/{{nombre_catalogo}}/g, (catalog.name || '').trim())
                  .replace(/{contact_number}/g, contactNumber)
                  .replace(/{store_url}/g, storeUrl);

                const scheduleDate = new Date(now.getTime() + cumulativeDelayMs);
                queueItems.push({
                  catalog_id: catalog.id,
                  group_id: group.group_id,
                  instance_name: instanceName,
                  endpoint: item.image_url ? '/message/sendMedia' : '/message/sendText',
                  payload: item.image_url ? {
                    number: group.group_id,
                    media: item.image_url,
                    mediatype: 'image',
                    caption: processedContent,
                    delay: 1000
                  } : {
                    number: group.group_id,
                    text: processedContent
                  },
                  scheduled_at: scheduleDate.toISOString()
                });
              }
            }
          }
        }
      }

      // ============================================
      // 3. INSERTAR EN LA COLA
      // ============================================
      if (queueItems.length > 0) {
        // Deduplicar: verificar si ya existen items similares en los últimos 5 minutos
        const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
        const { data: existingItems } = await supabase
          .from('wa_message_queue')
          .select('group_id, endpoint, payload')
          .eq('catalog_id', catalog.id)
          .in('status', ['pending', 'sent'])
          .gte('created_at', fiveMinAgo);

        let itemsToInsert = queueItems;
        if (existingItems && existingItems.length > 0) {
          const existingFingerprints = new Set<string>();
          for (const existing of existingItems) {
            const payload = existing.payload as any;
            const contentKey = payload?.text || payload?.caption || payload?.media || '';
            existingFingerprints.add(`${existing.group_id}|${existing.endpoint}|${contentKey}`);
          }

          itemsToInsert = queueItems.filter(item => {
            const payload = item.payload as any;
            const contentKey = payload?.text || payload?.caption || payload?.media || '';
            return !existingFingerprints.has(`${item.group_id}|${item.endpoint}|${contentKey}`);
          });

          const skipped = queueItems.length - itemsToInsert.length;
          if (skipped > 0) {
            logInfo(`[Dedup] Se omitieron ${skipped} mensajes duplicados para catálogo ${catalog.name}.`);
          }
        }

        if (itemsToInsert.length > 0) {
          const { error: iErr } = await supabase.from('wa_message_queue').insert(itemsToInsert);
          if (iErr) {
            logError('Error insertando a la cola combinada:', iErr);
          } else {
            generatedCount += itemsToInsert.length;
          }
        }
      }
    }

    return new Response(JSON.stringify({ 
      success: true, 
      message: `Generador ejecutado. Elementos encolados: ${generatedCount}` 
    }), { headers: { "Content-Type": "application/json" } });

  } catch (error: any) {
    console.error('Error interno en cron-sequence-generator:', error?.message || error);
    return new Response(JSON.stringify({ error: 'Internal server error' }), { 
      status: 500, 
      headers: { "Content-Type": "application/json" } 
    });
  }
});
