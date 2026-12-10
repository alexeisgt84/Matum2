import { createClient } from "jsr:@supabase/supabase-js@2";
import { getCorsHeaders, handleCorsPreflight } from "../_shared/cors.ts";
import { timingSafeEqual } from "../_shared/security.ts";
import { DEFAULT_REQUIRED_CONFIRMATIONS } from "../_shared/cryptoValidation.ts";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req, "POST, OPTIONS");
  if (preflight) return preflight;

  const corsHeaders = getCorsHeaders(req, "POST, OPTIONS");
  const jsonHeaders = { ...corsHeaders, "Content-Type": "application/json" };

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Método no permitido" }), {
      status: 405,
      headers: jsonHeaders,
    });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!supabaseUrl || !serviceRoleKey) {
    return new Response(JSON.stringify({ error: "Configuración de servidor incompleta" }), {
      status: 500,
      headers: jsonHeaders,
    });
  }

  try {
    const body = await req.json().catch(() => null);
    const orderId = typeof body?.order_id === "string" ? body.order_id.trim() : "";
    const accessToken = typeof body?.access_token === "string" ? body.access_token.trim() : "";

    if (!UUID_RE.test(orderId) || !accessToken || accessToken.length < 32) {
      return new Response(JSON.stringify({ error: "Parámetros de consulta inválidos" }), {
        status: 400,
        headers: jsonHeaders,
      });
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: order, error } = await supabaseAdmin
      .from("crypto_orders")
      .select(
        "id, order_ref, status, receiving_address, amount_usdt, unique_amount, confirmations, tx_hash, expires_at, paid_at, network, review_reason, access_token_hash"
      )
      .eq("id", orderId)
      .maybeSingle();

    if (error || !order) {
      return new Response(JSON.stringify({ error: "Orden no encontrada" }), {
        status: 404,
        headers: jsonHeaders,
      });
    }

    const providedHash = await sha256Hex(accessToken);
    if (!timingSafeEqual(providedHash, order.access_token_hash)) {
      return new Response(JSON.stringify({ error: "No autorizado para consultar esta orden" }), {
        status: 403,
        headers: jsonHeaders,
      });
    }

    let effectiveStatus = order.status;
    if (effectiveStatus === "pending" && Date.parse(order.expires_at) < Date.now()) {
      effectiveStatus = "expired";
      await supabaseAdmin
        .from("crypto_orders")
        .update({ status: "expired" })
        .eq("id", order.id)
        .eq("status", "pending");
    }

    const requiredConfirmations = Math.max(
      1,
      Number(Deno.env.get("CRYPTO_REQUIRED_CONFIRMATIONS")) || DEFAULT_REQUIRED_CONFIRMATIONS
    );

    return new Response(
      JSON.stringify({
        order_id: order.id,
        order_ref: order.order_ref,
        status: effectiveStatus,
        receiving_address: order.receiving_address,
        amount_usdt: Number(order.amount_usdt),
        unique_amount: Number(order.unique_amount),
        confirmations: order.confirmations ?? 0,
        required_confirmations: requiredConfirmations,
        tx_hash: order.tx_hash,
        expires_at: order.expires_at,
        paid_at: order.paid_at,
        network: order.network,
        review_reason: order.review_reason,
      }),
      { status: 200, headers: jsonHeaders }
    );
  } catch (err: any) {
    console.error("Error en get-order-status:", err);
    return new Response(JSON.stringify({ error: "Error consultando estado de la orden" }), {
      status: 500,
      headers: jsonHeaders,
    });
  }
});
