import { createClient } from "jsr:@supabase/supabase-js@2";
import { isValidEvolutionServerUrl } from "../_shared/security.ts";

const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';

// Preferir variables de servidor sin prefijo VITE_ (mantener fallback por compatibilidad)
const GLOBAL_EVO_URL = Deno.env.get('EVOLUTION_DEFAULT_URL') || Deno.env.get('VITE_EVOLUTION_DEFAULT_URL') || '';
const GLOBAL_EVO_KEY = Deno.env.get('EVOLUTION_API_KEY') || Deno.env.get('VITE_EVOLUTION_API_KEY') || '';

const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  }
});

const logInfo = (msg: string) => console.log(`[INFO] ${msg}`);
const logError = (msg: string, err?: any) => console.error(`[ERROR] ${msg}`, err);

Deno.serve(async (req) => {
  try {
    logInfo('Iniciando disparador de mensajes multi-servidor...');
    const now = new Date();

    // 0. Identificar instancias manejadas por puente local para excluirlas antes del bloqueo
    const { data: localInstances } = await supabase
      .from('evolution_instances')
      .select('catalog_id, name, evolution_servers!inner(is_local_bridge)')
      .eq('evolution_servers.is_local_bridge', true);

    const localBridgeKeys = new Set<string>();
    const localBridgeInstanceNames = new Set<string>();
    for (const inst of localInstances || []) {
      if (inst.name) {
        localBridgeKeys.add(`${inst.catalog_id || ''}::${inst.name}`);
        if (!inst.catalog_id) {
          localBridgeInstanceNames.add(inst.name);
        }
      }
    }

    // 1. Obtener mensajes con JOIN para conocer el servidor y estado de programación
    // Nota: wa_message_queue.instance_name se usa para buscar en evolution_instances
    const { data: rawQueueItems, error: qError } = await supabase
      .from('wa_message_queue')
      .select(`
        *,
        catalogs(user_id, is_active, is_sequence_scheduled, is_individual_scheduled)
      `)
      .eq('status', 'pending')
      .lte('scheduled_at', now.toISOString())
      .limit(30)
      .order('scheduled_at', { ascending: true });

    if (qError) throw qError;

    const queueItems = (rawQueueItems || []).filter((item: any) => {
      const key = `${item.catalog_id || ''}::${item.instance_name}`;
      if (localBridgeKeys.has(key)) return false;
      if (!item.catalog_id && localBridgeInstanceNames.has(item.instance_name)) return false;
      return true;
    });

    if (queueItems.length === 0) {
      return new Response(JSON.stringify({ message: "No hay mensajes en cola para servidores cloud" }), { headers: { "Content-Type": "application/json" } });
    }

    logInfo(`Encontrados ${queueItems.length} mensajes pendientes.`);

    // Bloqueo preventivo: mover scheduled_at al futuro para evitar que otros crons concurrentes los tomen
    const idsToProcess = queueItems.map(item => item.id);
    const lockTime = new Date(Date.now() + 10 * 60 * 1000).toISOString(); // +10 minutos
    
    const { error: lockError } = await supabase
      .from('wa_message_queue')
      .update({ scheduled_at: lockTime, updated_at: new Date().toISOString() })
      .in('id', idsToProcess)
      .eq('status', 'pending');

    if (lockError) {
      logError('Error al bloquear mensajes:', lockError);
    }

    let processed = 0;
    let cancelled = 0;
    const startTime = Date.now();

    for (let i = 0; i < queueItems.length; i++) {
      if (Date.now() - startTime > 50000) break;

      const item = queueItems[i];

      // 1. Validar la caducidad (antigüedad máxima de 30 minutos desde created_at)
      const createdTime = new Date(item.created_at);
      const ageMins = (now.getTime() - createdTime.getTime()) / (1000 * 60);

      if (ageMins > 30) {
        logInfo(`Cancelando mensaje ${item.id} por antigüedad (${Math.round(ageMins)} min transcurridos, límite 30 min).`);
        await supabase.from('wa_message_queue')
          .update({ 
            status: 'cancelled', 
            error_message: `Expiró por retraso de envío acumulado (${Math.round(ageMins)} min desde creación)`,
            updated_at: new Date().toISOString() 
          })
          .eq('id', item.id);
        cancelled++;
        continue;
      }

      // Verificar si el catálogo está activo
      const isCatalogActive = item.catalogs?.is_active ?? true;
      if (!isCatalogActive) {
        logInfo(`Cancelando mensaje ${item.id} porque el catálogo ${item.catalog_id} está desactivado.`);
        await supabase.from('wa_message_queue')
          .update({ status: 'cancelled', updated_at: new Date().toISOString() })
          .eq('id', item.id);
        cancelled++;
        continue;
      }

      // Verificar si la programación sigue activa (solo para mensajes automatizados)
      // Si es un mensaje manual, se envía independientemente de la programación
      const isManual = item.is_manual ?? false;
      if (!isManual) {
        const isSeqScheduled = item.catalogs?.is_sequence_scheduled ?? false;
        const isIndScheduled = item.catalogs?.is_individual_scheduled ?? false;
        if (!isSeqScheduled && !isIndScheduled) {
          logInfo(`Cancelando mensaje ${item.id} porque la programación del catálogo ${item.catalog_id} está desactivada.`);
          await supabase.from('wa_message_queue')
            .update({ status: 'cancelled', updated_at: new Date().toISOString() })
            .eq('id', item.id);
          cancelled++;
          continue;
        }
      }
      
      try {
        // 2. Buscar servidor de la instancia y su estado de conexión
        let instQuery = supabase
          .from('evolution_instances')
          .select('status, server_id, evolution_servers(url, api_key, is_local_bridge)')
          .eq('name', item.instance_name);

        if (item.catalog_id) {
          instQuery = instQuery.eq('catalog_id', item.catalog_id);
        }

        const { data: instData, error: instError } = await instQuery
          .limit(1)
          .maybeSingle();

        if (instError || !instData) {
          logError(`No se encontró configuración para la instancia ${item.instance_name}`);
        }

        // Doble guarda: nunca procesar mensajes de un puente local desde la nube
        if ((instData as any)?.evolution_servers?.is_local_bridge === true) {
          logInfo(`Saltando mensaje ${item.id}: pertenece a puente local.`);
          continue;
        }

        // Validar el estado de conexión de la instancia
        const instanceStatus = instData?.status || 'disconnected';
        if (instanceStatus !== 'connected') {
          logInfo(`Pospone el mensaje ${item.id} porque la instancia ${item.instance_name} no está conectada (status: ${instanceStatus}).`);
          const retryTime = new Date(Date.now() + 5 * 60 * 1000).toISOString();
          await supabase.from('wa_message_queue')
            .update({ 
              status: 'pending', 
              scheduled_at: retryTime, 
              updated_at: new Date().toISOString(),
              error_message: `Instancia desconectada (status: ${instanceStatus}). Reintento programado.`
            })
            .eq('id', item.id);
          continue;
        }

        const evoUrl = String(instData?.evolution_servers?.url || GLOBAL_EVO_URL).trim().replace(/\/+$/, '');
        const evoKey = instData?.evolution_servers?.api_key || GLOBAL_EVO_KEY;

        if (!evoUrl || !evoKey || !isValidEvolutionServerUrl(evoUrl)) {
          throw new Error(`Configuración de Evolution API inválida o faltante para ${item.instance_name}`);
        }

        const response = await fetch(`${evoUrl}${item.endpoint}/${item.instance_name}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'apikey': evoKey
          },
          body: JSON.stringify(item.payload)
        });

        if (!response.ok) {
          const respText = await response.text();
          throw new Error(`Evolution API Error: ${response.status} - ${respText}`);
        }

        // 3. Actualizar estado y logs
        await supabase.from('wa_message_queue').update({ status: 'sent', updated_at: new Date().toISOString() }).eq('id', item.id);

        const { data: groupData } = await supabase.from('whatsapp_groups').select('name').eq('group_id', item.group_id).maybeSingle();

        await supabase.from('sending_logs').insert({
          catalog_id: item.catalog_id,
          user_id: item.catalogs?.user_id,
          group_name: groupData?.name || item.group_id || 'Grupo Desconocido',
          status: 'success'
        });

        processed++;

        if (i < queueItems.length - 1) {
          await new Promise(resolve => setTimeout(resolve, Math.floor(Math.random() * 5000) + 5000));
        }

      } catch (err: any) {
        logError(`Error enviando item ${item.id}:`, err);
        await supabase.from('wa_message_queue').update({ status: 'error', error_message: err.message, updated_at: new Date().toISOString() }).eq('id', item.id);
        await supabase.from('sending_logs').insert({
          catalog_id: item.catalog_id,
          user_id: item.catalogs?.user_id,
          group_name: item.group_id || 'Grupo Desconocido',
          status: 'failed',
          error_message: err.message
        });
      }
    }

    return new Response(JSON.stringify({ success: true, processed, cancelled }), { headers: { "Content-Type": "application/json" } });

  } catch (error: any) {
    logError('Error interno en cron-message-sender:', error?.message || error);
    return new Response(JSON.stringify({ error: 'Internal server error' }), { status: 500, headers: { "Content-Type": "application/json" } });
  }
});
