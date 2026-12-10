import { createClient } from "jsr:@supabase/supabase-js@2";
import { getCorsHeaders, handleCorsPreflight } from "../_shared/cors.ts";
import {
  calculateOrderUsdtAmount,
  generateUniqueAmount,
  isValidBep20Address,
  normalizeAddress,
  DEFAULT_REQUIRED_CONFIRMATIONS,
} from "../_shared/cryptoValidation.ts";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function generateRandomTokenHex(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function generateOrderRef(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let code = "";
  for (const b of bytes) {
    code += alphabet[b % alphabet.length];
  }
  return `USDT-${code}`;
}

function getClientIp(req: Request): string {
  const cfIp = req.headers.get("cf-connecting-ip");
  if (cfIp) return cfIp.trim();
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  const realIp = req.headers.get("x-real-ip");
  if (realIp) return realIp.trim();
  return "unknown";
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

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  try {
    // 1. Rate limiting por IP
    const clientIp = getClientIp(req);
    const rateKey = `ip:${clientIp}`;
    const windowStartIso = new Date(Date.now() - RATE_LIMIT_WINDOW_MS).toISOString();

    const { count: recentCount, error: rlCountError } = await supabaseAdmin
      .from("crypto_rate_limits")
      .select("id", { count: "exact", head: true })
      .eq("rate_key", rateKey)
      .gte("created_at", windowStartIso);

    if (rlCountError) {
      console.error("Error consultando rate limit:", rlCountError);
    } else if ((recentCount ?? 0) >= RATE_LIMIT_MAX) {
      return new Response(
        JSON.stringify({
          error: "Demasiadas solicitudes de pago seguidas. Espera unos minutos antes de crear otra orden.",
        }),
        { status: 429, headers: jsonHeaders }
      );
    }

    // 2. Validar payload de entrada
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return new Response(JSON.stringify({ error: "Cuerpo de solicitud inválido" }), {
        status: 400,
        headers: jsonHeaders,
      });
    }

    const catalogId = typeof body.catalog_id === "string" ? body.catalog_id.trim() : "";
    if (!UUID_RE.test(catalogId)) {
      return new Response(JSON.stringify({ error: "Catálogo inválido" }), {
        status: 400,
        headers: jsonHeaders,
      });
    }

    const rawItems = Array.isArray(body.items) ? body.items : [];
    if (rawItems.length === 0 || rawItems.length > 50) {
      return new Response(JSON.stringify({ error: "El carrito debe contener entre 1 y 50 productos" }), {
        status: 400,
        headers: jsonHeaders,
      });
    }

    const requestedItems: Array<{ product_id: string; quantity: number }> = [];
    for (const item of rawItems) {
      const pid = typeof item?.product_id === "string" ? item.product_id.trim() : "";
      const qty = Number(item?.quantity);
      if (!UUID_RE.test(pid) || !Number.isInteger(qty) || qty <= 0 || qty > 100) {
        return new Response(JSON.stringify({ error: "Artículo o cantidad inválida en el pedido" }), {
          status: 400,
          headers: jsonHeaders,
        });
      }
      requestedItems.push({ product_id: pid, quantity: qty });
    }

    const cust = body.customer_info && typeof body.customer_info === "object" ? body.customer_info : {};
    const custName = typeof cust.name === "string" ? cust.name.trim().slice(0, 120) : "";
    const custAddress = typeof cust.address === "string" ? cust.address.trim().slice(0, 300) : "";
    const custPhone = typeof cust.phone === "string" ? cust.phone.trim().slice(0, 40) : "";
    if (!custName || !custAddress || !custPhone) {
      return new Response(JSON.stringify({ error: "Completa nombre, dirección y teléfono de contacto" }), {
        status: 400,
        headers: jsonHeaders,
      });
    }

    const customerInfo = {
      name: custName,
      address: custAddress,
      phone: custPhone,
      differentRecipient: Boolean(cust.differentRecipient),
      recipientName:
        typeof cust.recipientName === "string" ? cust.recipientName.trim().slice(0, 120) : "",
      recipientPhone:
        typeof cust.recipientPhone === "string" ? cust.recipientPhone.trim().slice(0, 40) : "",
    };

    // Registrar intento en rate limit (y limpiar entradas de > 1h)
    await supabaseAdmin.from("crypto_rate_limits").insert({ rate_key: rateKey });
    await supabaseAdmin
      .from("crypto_rate_limits")
      .delete()
      .lt("created_at", new Date(Date.now() - 60 * 60 * 1000).toISOString());

    // 3. Verificar catálogo y su wallet BEP-20 configurada
    const { data: catalog, error: catError } = await supabaseAdmin
      .from("catalogs")
      .select(
        "id, name, is_active, is_public, is_blocked, enable_crypto_payments, bep20_wallet_address, usd_to_cup_rate, cup_to_usd_rate, min_order_amount, min_order_currency"
      )
      .eq("id", catalogId)
      .maybeSingle();

    if (catError || !catalog) {
      return new Response(JSON.stringify({ error: "Catálogo no encontrado" }), {
        status: 404,
        headers: jsonHeaders,
      });
    }

    if (!catalog.is_active || !catalog.is_public || catalog.is_blocked) {
      return new Response(JSON.stringify({ error: "Este catálogo no está disponible actualmente" }), {
        status: 403,
        headers: jsonHeaders,
      });
    }

    if (!catalog.enable_crypto_payments || !isValidBep20Address(catalog.bep20_wallet_address)) {
      return new Response(
        JSON.stringify({ error: "Este catálogo no tiene habilitados los pagos con USDT (BEP-20)" }),
        { status: 400, headers: jsonHeaders }
      );
    }

    const receivingAddress = catalog.bep20_wallet_address!.trim();

    // 4. Consultar productos en BD y recalcular el total autoritativo
    const productIds = Array.from(new Set(requestedItems.map((i) => i.product_id)));
    const { data: products, error: prodError } = await supabaseAdmin
      .from("products")
      .select("id, catalog_id, name, price, currency, price_usd, price_cup, is_active, is_out_of_stock, stock_status")
      .eq("catalog_id", catalog.id)
      .in("id", productIds);

    if (prodError || !products || products.length !== productIds.length) {
      return new Response(
        JSON.stringify({ error: "Uno o más productos ya no existen en este catálogo" }),
        { status: 400, headers: jsonHeaders }
      );
    }

    const productMap = new Map(products.map((p) => [p.id, p]));
    const calcInputs = [];
    const itemsSnapshot = [];

    for (const reqItem of requestedItems) {
      const prod = productMap.get(reqItem.product_id);
      if (!prod || prod.is_active === false || prod.is_out_of_stock || prod.stock_status === "out_of_stock") {
        return new Response(
          JSON.stringify({
            error: `El producto "${prod?.name || "desconocido"}" no está disponible o está agotado`,
          }),
          { status: 400, headers: jsonHeaders }
        );
      }

      calcInputs.push({
        price: prod.price,
        currency: prod.currency,
        price_usd: prod.price_usd,
        quantity: reqItem.quantity,
      });

      itemsSnapshot.push({
        product_id: prod.id,
        name: prod.name,
        quantity: reqItem.quantity,
        unit_price: prod.price,
        currency: prod.currency,
        price_usd: prod.price_usd,
      });
    }

    const calc = calculateOrderUsdtAmount(calcInputs, {
      usd_to_cup_rate: catalog.usd_to_cup_rate,
      cup_to_usd_rate: catalog.cup_to_usd_rate,
    });

    if (!calc.ok) {
      return new Response(JSON.stringify({ error: calc.error }), {
        status: 400,
        headers: jsonHeaders,
      });
    }

    // Validar monto mínimo si está configurado en USD o CUP
    const minAmount = Number(catalog.min_order_amount) || 0;
    if (minAmount > 0) {
      const minCurr = (catalog.min_order_currency || "CUP").toUpperCase();
      const usdToCup = Number(catalog.usd_to_cup_rate) || 1.0;
      const minInUsd = minCurr === "USD" ? minAmount : minAmount / (usdToCup > 1 ? usdToCup : 1);
      if (calc.amountUsdt + 0.01 < minInUsd) {
        return new Response(
          JSON.stringify({
            error: `El pedido no alcanza el monto mínimo requerido (${minAmount} ${minCurr}).`,
          }),
          { status: 400, headers: jsonHeaders }
        );
      }
    }

    // 5. Configurar red, expiración y confirmaciones desde secretos de Supabase
    const networkRaw = (Deno.env.get("CRYPTO_NETWORK") || "bsc_testnet").trim();
    const network = networkRaw === "bsc_mainnet" ? "bsc_mainnet" : "bsc_testnet";
    const expirationMinutes = Math.max(5, Number(Deno.env.get("CRYPTO_EXPIRATION_MINUTES")) || 30);
    const requiredConfirmations = Math.max(
      1,
      Number(Deno.env.get("CRYPTO_REQUIRED_CONFIRMATIONS")) || DEFAULT_REQUIRED_CONFIRMATIONS
    );

    const expiresAt = new Date(Date.now() + expirationMinutes * 60 * 1000).toISOString();

    // Expirar primero órdenes vencidas de esa wallet para liberar sus montos únicos
    await supabaseAdmin
      .from("crypto_orders")
      .update({ status: "expired" })
      .eq("status", "pending")
      .lt("expires_at", new Date().toISOString());

    // Consultar montos únicos en uso para la wallet receptora
    const { data: pendingRows } = await supabaseAdmin
      .from("crypto_orders")
      .select("unique_amount, receiving_address")
      .eq("status", "pending");

    const normalizedTarget = normalizeAddress(receivingAddress);
    const existingPendingAmounts = (pendingRows || [])
      .filter((r) => normalizeAddress(r.receiving_address) === normalizedTarget)
      .map((r) => Number(r.unique_amount));

    const accessToken = generateRandomTokenHex(32);
    const accessTokenHash = await sha256Hex(accessToken);

    let createdOrder: any = null;
    let lastInsertError: any = null;

    for (let attempt = 0; attempt < 5; attempt++) {
      const uniqueAmount = generateUniqueAmount(calc.amountUsdt, existingPendingAmounts);
      existingPendingAmounts.push(uniqueAmount);
      const orderRef = generateOrderRef();

      const { data: inserted, error: insertError } = await supabaseAdmin
        .from("crypto_orders")
        .insert({
          order_ref: orderRef,
          catalog_id: catalog.id,
          amount_usdt: calc.amountUsdt,
          unique_amount: uniqueAmount,
          receiving_address: receivingAddress,
          network,
          status: "pending",
          confirmations: 0,
          items: itemsSnapshot,
          customer_info: customerInfo,
          access_token_hash: accessTokenHash,
          expires_at: expiresAt,
        })
        .select("id, order_ref, amount_usdt, unique_amount, receiving_address, network, status, expires_at")
        .single();

      if (!insertError && inserted) {
        createdOrder = inserted;
        break;
      }

      lastInsertError = insertError;
      if (insertError?.code !== "23505") {
        break;
      }
    }

    if (!createdOrder) {
      console.error("No se pudo crear crypto_order:", lastInsertError);
      return new Response(
        JSON.stringify({ error: "No se pudo generar la orden de pago. Intenta de nuevo." }),
        { status: 500, headers: jsonHeaders }
      );
    }

    return new Response(
      JSON.stringify({
        order_id: createdOrder.id,
        order_ref: createdOrder.order_ref,
        access_token: accessToken,
        receiving_address: createdOrder.receiving_address,
        amount_usdt: Number(createdOrder.amount_usdt),
        unique_amount: Number(createdOrder.unique_amount),
        expires_at: createdOrder.expires_at,
        network: createdOrder.network,
        required_confirmations: requiredConfirmations,
      }),
      { status: 201, headers: jsonHeaders }
    );
  } catch (err: any) {
    console.error("Error en create-crypto-order:", err);
    return new Response(JSON.stringify({ error: "Error interno al crear la orden crypto" }), {
      status: 500,
      headers: jsonHeaders,
    });
  }
});
