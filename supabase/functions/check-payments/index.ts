import { createClient } from "jsr:@supabase/supabase-js@2";
import { ethers } from "npm:ethers@6";
import { timingSafeEqual } from "../_shared/security.ts";
import {
  DEFAULT_REQUIRED_CONFIRMATIONS,
  evaluateTransferAgainstOrders,
  formatWeiToUsdt,
  isValidBep20Address,
  normalizeAddress,
  normalizeTxHash,
  type CryptoOrderCandidate,
} from "../_shared/cryptoValidation.ts";

const ERC20_TRANSFER_ABI = [
  "event Transfer(address indexed from, address indexed to, uint256 value)",
];
const TRANSFER_TOPIC = ethers.id("Transfer(address,address,uint256)");
const MAX_BLOCKS_PER_RUN = 500;
const INITIAL_LOOKBACK_BLOCKS = 50;
const WALLET_CHUNK_SIZE = 40;

Deno.serve(async (req: Request) => {
  const startTime = Date.now();

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Método no permitido" }), {
      status: 405,
      headers: { "Content-Type": "application/json" },
    });
  }

  // Verificar secreto compartido de cron (nunca invocable públicamente)
  const expectedCronSecret = Deno.env.get("CRYPTO_CRON_SECRET") ?? "";
  const providedCronSecret = req.headers.get("x-cron-secret") ?? "";

  if (!expectedCronSecret || !timingSafeEqual(providedCronSecret, expectedCronSecret)) {
    return new Response(JSON.stringify({ error: "No autorizado" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const rpcUrl = Deno.env.get("CRYPTO_RPC_URL") ?? "";
  const usdtContract = Deno.env.get("CRYPTO_USDT_CONTRACT") ?? "";
  const networkRaw = (Deno.env.get("CRYPTO_NETWORK") || "bsc_testnet").trim();
  const network = networkRaw === "bsc_mainnet" ? "bsc_mainnet" : "bsc_testnet";
  const requiredConfirmations = Math.max(
    1,
    Number(Deno.env.get("CRYPTO_REQUIRED_CONFIRMATIONS")) || DEFAULT_REQUIRED_CONFIRMATIONS
  );

  if (!supabaseUrl || !serviceRoleKey || !rpcUrl || !isValidBep20Address(usdtContract)) {
    return new Response(
      JSON.stringify({ error: "Faltan secretos de configuración crypto (RPC / contrato USDT)" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const contractNormalized = normalizeAddress(usdtContract);
  const syncKey = `${network}:${contractNormalized}`;

  let fromBlock: number | null = null;
  let toBlock: number | null = null;
  let walletsMonitored = 0;
  let eventsFound = 0;
  let ordersPaid = 0;
  let ordersExpired = 0;
  let ordersNeedsReview = 0;
  let logStatus: "ok" | "error" = "ok";
  let errorMessage: string | null = null;

  try {
    const nowIso = new Date().toISOString();
    const nowMs = Date.now();

    // 1. Marcar como expiradas las órdenes vencidas
    const { data: expiredRows, error: expireError } = await supabaseAdmin
      .from("crypto_orders")
      .update({ status: "expired" })
      .eq("status", "pending")
      .lt("expires_at", nowIso)
      .select("id");

    if (expireError) {
      throw new Error(`Error expirando órdenes: ${expireError.message}`);
    }
    ordersExpired = expiredRows?.length ?? 0;

    // 2. Recopilar wallets activas a monitorear (órdenes recientes + catálogos habilitados)
    const lookback24hIso = new Date(nowMs - 24 * 60 * 60 * 1000).toISOString();

    const [{ data: candidateOrders }, { data: enabledCatalogs }] = await Promise.all([
      supabaseAdmin
        .from("crypto_orders")
        .select("id, order_ref, receiving_address, unique_amount, status, expires_at, tx_hash")
        .eq("network", network)
        .or(`status.eq.pending,and(status.eq.expired,expires_at.gte.${lookback24hIso})`),
      supabaseAdmin
        .from("catalogs")
        .select("bep20_wallet_address")
        .eq("enable_crypto_payments", true)
        .not("bep20_wallet_address", "is", null),
    ]);

    const orders: CryptoOrderCandidate[] = (candidateOrders || []) as CryptoOrderCandidate[];
    const walletSet = new Set<string>();
    for (const o of orders) {
      if (isValidBep20Address(o.receiving_address)) {
        walletSet.add(ethers.getAddress(o.receiving_address));
      }
    }
    for (const c of enabledCatalogs || []) {
      if (isValidBep20Address(c.bep20_wallet_address)) {
        walletSet.add(ethers.getAddress(c.bep20_wallet_address));
      }
    }

    const wallets = Array.from(walletSet);
    walletsMonitored = wallets.length;

    // 3. Conectar al nodo RPC de BSC
    const provider = new ethers.JsonRpcProvider(rpcUrl);
    const latestBlock = await provider.getBlockNumber();

    const { data: syncState } = await supabaseAdmin
      .from("crypto_sync_state")
      .select("last_checked_block")
      .eq("id", syncKey)
      .maybeSingle();

    const lastChecked = Number(syncState?.last_checked_block ?? 0);
    fromBlock =
      lastChecked > 0 ? lastChecked + 1 : Math.max(0, latestBlock - INITIAL_LOOKBACK_BLOCKS);

    if (fromBlock > latestBlock) {
      fromBlock = latestBlock;
    }
    toBlock = Math.min(latestBlock, fromBlock + MAX_BLOCKS_PER_RUN - 1);

    if (wallets.length > 0 && fromBlock <= toBlock) {
      // Cargar hashes ya usados para prevenir doble gasto / reutilización
      const [{ data: usedOrderHashes }, { data: usedUnmatchedHashes }] = await Promise.all([
        supabaseAdmin.from("crypto_orders").select("tx_hash").not("tx_hash", "is", null),
        supabaseAdmin.from("crypto_unmatched_transfers").select("tx_hash"),
      ]);

      const usedTxHashes = new Set<string>();
      for (const row of usedOrderHashes || []) {
        if (row.tx_hash) usedTxHashes.add(normalizeTxHash(row.tx_hash));
      }
      for (const row of usedUnmatchedHashes || []) {
        if (row.tx_hash) usedTxHashes.add(normalizeTxHash(row.tx_hash));
      }

      const iface = new ethers.Interface(ERC20_TRANSFER_ABI);
      const checksumContract = ethers.getAddress(usdtContract);
      const allLogs: ethers.Log[] = [];

      // Consultar getLogs en bloques de wallets para respetar límites del RPC
      for (let i = 0; i < wallets.length; i += WALLET_CHUNK_SIZE) {
        const chunk = wallets.slice(i, i + WALLET_CHUNK_SIZE);
        const paddedToTopics = chunk.map((w) => ethers.zeroPadValue(w, 32));
        const logs = await provider.getLogs({
          address: checksumContract,
          fromBlock,
          toBlock,
          topics: [TRANSFER_TOPIC, null, paddedToTopics],
        });
        allLogs.push(...logs);
      }

      eventsFound = allLogs.length;
      let minUnconfirmedBlock: number | null = null;

      for (const log of allLogs) {
        let parsed: ethers.LogDescription | null = null;
        try {
          parsed = iface.parseLog({ topics: [...log.topics], data: log.data });
        } catch {
          continue;
        }
        if (!parsed || parsed.name !== "Transfer") continue;

        const fromAddress = String(parsed.args[0]);
        const toAddress = String(parsed.args[1]);
        const amountWei = BigInt(parsed.args[2]);
        const confirmations = Math.max(0, latestBlock - log.blockNumber + 1);

        const evaluation = evaluateTransferAgainstOrders(
          {
            contractAddress: log.address,
            toAddress,
            fromAddress,
            amountWei,
            txHash: log.transactionHash,
            confirmations,
          },
          orders,
          {
            expectedContract: contractNormalized,
            requiredConfirmations,
            usedTxHashes,
            nowMs,
          }
        );

        if (evaluation.action === "wait_confirmations") {
          minUnconfirmedBlock =
            minUnconfirmedBlock === null
              ? log.blockNumber
              : Math.min(minUnconfirmedBlock, log.blockNumber);

          if (evaluation.matchedOrderId) {
            await supabaseAdmin
              .from("crypto_orders")
              .update({ confirmations })
              .eq("id", evaluation.matchedOrderId)
              .eq("status", "pending");
          }
          continue;
        }

        if (evaluation.action === "mark_paid") {
          const { error: updErr } = await supabaseAdmin
            .from("crypto_orders")
            .update({
              status: "paid",
              tx_hash: log.transactionHash,
              confirmations,
              received_amount: Number(evaluation.receivedAmountUsdt),
              paid_at: new Date().toISOString(),
            })
            .eq("id", evaluation.orderId)
            .eq("status", "pending");

          if (!updErr) {
            ordersPaid++;
            usedTxHashes.add(normalizeTxHash(log.transactionHash));
            const target = orders.find((o) => o.id === evaluation.orderId);
            if (target) target.status = "paid";
          }
          continue;
        }

        if (
          evaluation.action === "mark_underpaid_review" ||
          evaluation.action === "mark_late_review"
        ) {
          const { error: revErr } = await supabaseAdmin
            .from("crypto_orders")
            .update({
              status: "needs_review",
              review_reason: evaluation.reason,
              tx_hash: log.transactionHash,
              confirmations,
              received_amount: Number(evaluation.receivedAmountUsdt),
            })
            .eq("id", evaluation.orderId)
            .in("status", ["pending", "expired"]);

          if (!revErr) {
            ordersNeedsReview++;
            usedTxHashes.add(normalizeTxHash(log.transactionHash));
            const target = orders.find((o) => o.id === evaluation.orderId);
            if (target) target.status = "needs_review";
          }
          continue;
        }

        if (evaluation.action === "duplicate_tx" || evaluation.action === "unmatched_review") {
          const { error: unmErr } = await supabaseAdmin
            .from("crypto_unmatched_transfers")
            .upsert(
              {
                network,
                contract_address: contractNormalized,
                receiving_address: normalizeAddress(toAddress),
                from_address: normalizeAddress(fromAddress),
                tx_hash: normalizeTxHash(log.transactionHash),
                log_index: log.index ?? 0,
                amount_usdt: Number(formatWeiToUsdt(amountWei, 6)),
                block_number: log.blockNumber,
                confirmations,
                reason: evaluation.reason,
                status: "needs_review",
              },
              { onConflict: "tx_hash,log_index", ignoreDuplicates: true }
            );

          if (!unmErr) {
            ordersNeedsReview++;
          }
        }
      }

      // No avanzar last_checked_block más allá de transferencias que aún esperan 12 confirmaciones
      const safeNextBlock =
        minUnconfirmedBlock !== null ? Math.max(0, minUnconfirmedBlock - 1) : toBlock;

      await supabaseAdmin.from("crypto_sync_state").upsert({
        id: syncKey,
        network,
        contract_address: contractNormalized,
        last_checked_block: safeNextBlock,
        updated_at: new Date().toISOString(),
      });
    } else if (toBlock !== null) {
      await supabaseAdmin.from("crypto_sync_state").upsert({
        id: syncKey,
        network,
        contract_address: contractNormalized,
        last_checked_block: toBlock,
        updated_at: new Date().toISOString(),
      });
    }
  } catch (err: any) {
    logStatus = "error";
    errorMessage = err?.message ? String(err.message).slice(0, 500) : "Error desconocido en check-payments";
    console.error("Error en check-payments:", err);
  } finally {
    await supabaseAdmin.from("crypto_check_logs").insert({
      network,
      contract_address: contractNormalized,
      from_block: fromBlock,
      to_block: toBlock,
      wallets_monitored: walletsMonitored,
      events_found: eventsFound,
      orders_paid: ordersPaid,
      orders_expired: ordersExpired,
      orders_needs_review: ordersNeedsReview,
      status: logStatus,
      error_message: errorMessage,
      duration_ms: Date.now() - startTime,
    });
  }

  return new Response(
    JSON.stringify({
      status: logStatus,
      network,
      from_block: fromBlock,
      to_block: toBlock,
      wallets_monitored: walletsMonitored,
      events_found: eventsFound,
      orders_paid: ordersPaid,
      orders_expired: ordersExpired,
      orders_needs_review: ordersNeedsReview,
      error: errorMessage,
    }),
    {
      status: logStatus === "ok" ? 200 : 500,
      headers: { "Content-Type": "application/json" },
    }
  );
});
