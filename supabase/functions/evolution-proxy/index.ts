import { createClient } from "jsr:@supabase/supabase-js@2";
import { getCorsHeaders, handleCorsPreflight } from "../_shared/cors.ts";
import { isValidEvolutionServerUrl, validateEvolutionProxyRequest } from "../_shared/security.ts";

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req, 'POST, OPTIONS');
  if (preflight) return preflight;

  const corsHeaders = getCorsHeaders(req, 'POST, OPTIONS');

  try {
    if (req.method !== 'POST') {
      return new Response(JSON.stringify({ error: 'Método no permitido' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 405,
      });
    }

    const authHeader = req.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'No autorizado' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 401,
      });
    }

    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );

    const token = authHeader.slice('Bearer '.length).trim();
    const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(token);

    if (authError || !user) {
      console.error('Auth Error in evolution-proxy:', authError?.message);
      return new Response(JSON.stringify({ error: 'Sesión inválida o expirada' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 401,
      });
    }

    const { data: callerProfile } = await supabaseAdmin
      .from('users')
      .select('role')
      .eq('id', user.id)
      .maybeSingle();

    const isAdmin = callerProfile?.role === 'admin';

    const payload = await req.json();
    const { server_id, endpoint, method = 'GET', body = null, instance_name = null } = payload || {};

    if (typeof server_id !== 'string' || !server_id.trim()) {
      return new Response(JSON.stringify({ error: 'server_id es requerido' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 400,
      });
    }

    const validation = validateEvolutionProxyRequest({
      endpoint,
      method,
      instanceName: instance_name,
      body,
      isAdmin,
    });

    if (!validation.valid) {
      await supabaseAdmin.from('security_audit_logs').insert({
        actor_id: user.id,
        action: 'evolution_proxy_blocked',
        target_type: 'evolution_server',
        target_id: server_id,
        metadata: {
          method: String(method || ''),
          endpoint: String(endpoint || '').slice(0, 120),
          reason: validation.error,
        },
      }).then(() => {}, () => {});

      return new Response(JSON.stringify({ error: validation.error || 'Solicitud rechazada' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: validation.status,
      });
    }

    // Verificar propiedad de la instancia para usuarios no administradores
    if (!isAdmin && validation.targetInstanceName) {
      const { data: existingInstance } = await supabaseAdmin
        .from('evolution_instances')
        .select('id, user_id, server_id')
        .eq('name', validation.targetInstanceName)
        .maybeSingle();

      if (validation.requiresExistingOwnership) {
        if (
          !existingInstance ||
          existingInstance.user_id !== user.id ||
          existingInstance.server_id !== server_id
        ) {
          await supabaseAdmin.from('security_audit_logs').insert({
            actor_id: user.id,
            action: 'evolution_proxy_idor_attempt',
            target_type: 'evolution_instance',
            target_id: validation.targetInstanceName,
            metadata: { server_id },
          }).then(() => {}, () => {});

          return new Response(JSON.stringify({ error: 'No tienes permisos sobre esta instancia.' }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            status: 403,
          });
        }
      } else if (existingInstance && existingInstance.user_id !== user.id) {
        await supabaseAdmin.from('security_audit_logs').insert({
          actor_id: user.id,
          action: 'evolution_proxy_instance_conflict',
          target_type: 'evolution_instance',
          target_id: validation.targetInstanceName,
          metadata: { server_id },
        }).then(() => {}, () => {});

        return new Response(JSON.stringify({ error: 'Instancia reservada por otro usuario.' }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 403,
        });
      }
    }

    const { data: server, error: serverError } = await supabaseAdmin
      .from('evolution_servers')
      .select('url, api_key')
      .eq('id', server_id)
      .single();

    if (serverError || !server) {
      return new Response(JSON.stringify({ error: 'Servidor no encontrado' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 404,
      });
    }

    const cleanUrl = String(server.url || '').trim().replace(/\/+$/, '');
    if (!isValidEvolutionServerUrl(cleanUrl)) {
      console.error('Blocked unsafe Evolution Server URL:', server_id);
      return new Response(JSON.stringify({ error: 'Configuración de servidor inválida' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 400,
      });
    }

    let url = `${cleanUrl}${validation.normalizedEndpoint}`;
    if (validation.normalizedInstanceName) {
      if (url.includes('?')) {
        const [base, query] = url.split('?');
        url = `${base}/${validation.normalizedInstanceName}?${query}`;
      } else {
        url = `${url}/${validation.normalizedInstanceName}`;
      }
    }

    const headers: Record<string, string> = {
      apikey: server.api_key,
    };

    const reqMethod = validation.normalizedMethod || 'GET';
    if (body && (reqMethod === 'POST' || reqMethod === 'PUT' || reqMethod === 'PATCH')) {
      headers['Content-Type'] = 'application/json';
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 90000);

    let response: Response;
    try {
      response = await fetch(url, {
        method: reqMethod,
        headers,
        body: body && reqMethod === 'POST' ? JSON.stringify(body) : null,
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
    } catch (fetchErr: any) {
      clearTimeout(timeoutId);
      if (fetchErr?.name === 'AbortError') {
        console.error(`Timeout fetching from Evolution Server ${server_id}`);
        return new Response(JSON.stringify({
          error: 'El servidor de WhatsApp no respondió a tiempo. Intenta nuevamente en unos instantes.',
        }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 504,
        });
      }
      throw fetchErr;
    }

    if (!response.ok) {
      const respText = await response.text();
      console.error(`Evolution API Error (${response.status}) on server ${server_id}:`, respText);
      const clientStatus = response.status >= 400 && response.status < 600 ? response.status : 502;
      return new Response(JSON.stringify({
        error: `Error del servicio de WhatsApp (${response.status})`,
        status: response.status,
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: clientStatus,
      });
    }

    const result = await response.json();
    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: response.status,
    });
  } catch (error: any) {
    console.error('Proxy Error:', error?.message || error);
    return new Response(JSON.stringify({
      error: 'Error al procesar la solicitud de WhatsApp.',
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 400,
    });
  }
});
