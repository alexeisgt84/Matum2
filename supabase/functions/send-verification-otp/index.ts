import { createClient } from "jsr:@supabase/supabase-js@2";
import { getCorsHeaders, handleCorsPreflight } from "../_shared/cors.ts";

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req, 'POST, OPTIONS');
  if (preflight) return preflight;

  const corsHeaders = getCorsHeaders(req, 'POST, OPTIONS');

  try {
    if (req.method !== 'POST') {
      return new Response(JSON.stringify({ error: 'Método no permitido' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 405
      });
    }

    const body = await req.json();
    const rawPhone = typeof body?.phone === 'string' ? body.phone.trim() : '';

    if (!rawPhone) {
      return new Response(JSON.stringify({ error: 'Número de teléfono es requerido' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200
      });
    }

    const cleanPhone = rawPhone.replace(/\D/g, '');
    if (cleanPhone.length < 8 || cleanPhone.length > 15) {
      return new Response(JSON.stringify({ error: 'Formato de teléfono inválido' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

    if (!supabaseUrl || !supabaseServiceKey) {
      console.error('Faltan variables de entorno de Supabase en send-verification-otp');
      return new Response(JSON.stringify({ error: 'Servicio temporalmente no disponible' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500
      });
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    const { data: vData, error: vError } = await supabaseAdmin
      .from('verification_codes')
      .select('code')
      .eq('phone', rawPhone)
      .gt('expires_at', new Date().toISOString())
      .order('expires_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (vError) {
      console.error('Error al consultar verification_codes:', vError.message);
      return new Response(JSON.stringify({ error: 'No se pudo validar la solicitud de verificación' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500
      });
    }

    if (!vData) {
      return new Response(JSON.stringify({ error: 'No hay un código de verificación activo para este número' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200
      });
    }

    const code = vData.code;

    const evolutionUrl = Deno.env.get('EVOLUTION_DEFAULT_URL') || Deno.env.get('VITE_EVOLUTION_DEFAULT_URL') || '';
    const apiKey = Deno.env.get('EVOLUTION_API_KEY') || Deno.env.get('VITE_EVOLUTION_API_KEY') || '';
    const instanceName = Deno.env.get('EVOLUTION_INSTANCE') || Deno.env.get('VITE_EVOLUTION_INSTANCE') || 'nazaar_instance';

    if (!evolutionUrl || !apiKey) {
      console.error('Falta la configuración de Evolution API en send-verification-otp');
      return new Response(JSON.stringify({ error: 'Servicio de mensajería no configurado' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500
      });
    }

    const cleanUrl = evolutionUrl.endsWith('/') ? evolutionUrl.slice(0, -1) : evolutionUrl;
    const url = `${cleanUrl}/message/sendText/${instanceName}`;

    console.log(`Enviando OTP por WhatsApp para teléfono terminado en ...${cleanPhone.slice(-4)}`);

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'apikey': apiKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        number: cleanPhone,
        text: `Tu código de verificación es: ${code}`,
        delay: 1200,
        linkPreview: false
      })
    });

    if (!response.ok) {
      console.error(`Error en Evolution API al enviar OTP (${response.status})`);
      let clientMessage = 'No se pudo enviar el mensaje por WhatsApp.';
      if (response.status === 400 || response.status === 404) {
        clientMessage = 'El número de teléfono no es válido o no está registrado en WhatsApp. Asegúrate de ingresar el código de país (ej. 54 para Argentina, 53 para Cuba) sin símbolos ni espacios.';
      } else {
        clientMessage = `Error de comunicación con WhatsApp (${response.status}).`;
      }
      return new Response(JSON.stringify({ error: clientMessage }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200
      });
    }

    return new Response(JSON.stringify({ success: true, message: 'Código enviado por WhatsApp' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200
    });
  } catch (error: any) {
    console.error('Error en send-verification-otp:', error?.message || error);
    return new Response(JSON.stringify({ error: 'No se pudo enviar el código de verificación' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500
    });
  }
});
