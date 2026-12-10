// Lógica pura de validación, conversión y conciliación para pagos USDT (BEP-20).
// Sin dependencias de Node ni Deno: reutilizable en tests Vitest y en Supabase Edge Functions.

export const USDT_DECIMALS = 18;
export const BSC_MAINNET_USDT_CONTRACT = '0x55d398326f99059fF775485246999027B3197955';
export const DEFAULT_REQUIRED_CONFIRMATIONS = 12;

const EVM_ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/;
const TX_HASH_RE = /^0x[a-fA-F0-9]{64}$/;

export function isValidBep20Address(address: string | null | undefined): boolean {
  if (typeof address !== 'string') return false;
  return EVM_ADDRESS_RE.test(address.trim());
}

export function isValidTxHash(txHash: string | null | undefined): boolean {
  if (typeof txHash !== 'string') return false;
  return TX_HASH_RE.test(txHash.trim());
}

export function normalizeAddress(address: string): string {
  return address.trim().toLowerCase();
}

export function normalizeTxHash(txHash: string): string {
  return txHash.trim().toLowerCase();
}

/**
 * Convierte un monto decimal (string o number) a unidades mínimas enteras (wei, 18 decimales)
 * usando aritmética de cadenas sin pérdida de precisión por punto flotante.
 */
export function parseUsdtToWei(amount: string | number, decimals = USDT_DECIMALS): bigint {
  const raw = typeof amount === 'number' ? amount.toFixed(Math.min(decimals, 8)) : String(amount).trim();
  if (!/^\d+(\.\d+)?$/.test(raw)) {
    throw new Error(`Monto USDT inválido: ${raw}`);
  }
  const [intPart, fracPartRaw = ''] = raw.split('.');
  const fracPadded = fracPartRaw.slice(0, decimals).padEnd(decimals, '0');
  return BigInt(intPart) * (10n ** BigInt(decimals)) + BigInt(fracPadded);
}

/** Formatea unidades wei (18 decimales) a cadena decimal legible. */
export function formatWeiToUsdt(wei: bigint, displayDecimals = 6, tokenDecimals = USDT_DECIMALS): string {
  const divisor = 10n ** BigInt(tokenDecimals);
  const intPart = wei / divisor;
  const rem = wei % divisor;
  if (displayDecimals <= 0) return intPart.toString();
  const fracStr = rem.toString().padStart(tokenDecimals, '0').slice(0, displayDecimals);
  const trimmed = fracStr.replace(/0+$/, '');
  return trimmed ? `${intPart.toString()}.${trimmed}` : intPart.toString();
}

export interface OrderItemInput {
  price: number | null;
  currency: string;
  price_usd?: number | null;
  quantity: number;
}

export interface CatalogRatesInput {
  usd_to_cup_rate?: number | null;
  cup_to_usd_rate?: number | null;
}

/**
 * Calcula el total del pedido en USDT (equivalente 1:1 a USD) a partir de precios autoritativos de BD.
 */
export function calculateOrderUsdtAmount(
  items: OrderItemInput[],
  rates: CatalogRatesInput
): { ok: true; amountUsdt: number } | { ok: false; error: string } {
  if (!Array.isArray(items) || items.length === 0) {
    return { ok: false, error: 'El carrito está vacío.' };
  }

  const rawCupToUsd = Number(rates.cup_to_usd_rate) || 0;
  const rawUsdToCup = Number(rates.usd_to_cup_rate) || 0;

  let cupToUsd = 1.0;
  if (rawCupToUsd > 1) {
    cupToUsd = 1 / rawCupToUsd;
  } else if (rawCupToUsd > 0 && rawCupToUsd < 1) {
    cupToUsd = rawCupToUsd;
  } else if (rawUsdToCup > 1) {
    cupToUsd = 1 / rawUsdToCup;
  }

  let totalUsd = 0;

  for (const item of items) {
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      return { ok: false, error: 'Cantidad de producto inválida.' };
    }
    if (item.price === null || item.price === undefined || Number(item.price) <= 0) {
      return { ok: false, error: 'Uno o más productos no tienen precio fijo (Consultar precio).' };
    }

    let unitUsd = 0;
    if (item.price_usd !== null && item.price_usd !== undefined && Number(item.price_usd) > 0) {
      unitUsd = Number(item.price_usd);
    } else if ((item.currency || 'CUP').toUpperCase() === 'USD') {
      unitUsd = Number(item.price);
    } else {
      unitUsd = Number(item.price) * cupToUsd;
    }

    if (!Number.isFinite(unitUsd) || unitUsd <= 0) {
      return { ok: false, error: 'No se pudo calcular el precio en USDT.' };
    }

    totalUsd += unitUsd * item.quantity;
  }

  const rounded = Number(totalUsd.toFixed(2));
  if (!Number.isFinite(rounded) || rounded <= 0) {
    return { ok: false, error: 'El monto total en USDT debe ser mayor que cero.' };
  }

  return { ok: true, amountUsdt: rounded };
}

/**
 * Genera un monto único sumando un sufijo de 4 decimales (0.0001 - 0.0999 USDT)
 * evitando colisiones con órdenes pendientes activas en la misma wallet.
 */
export function generateUniqueAmount(
  baseAmountUsdt: number,
  existingPendingAmounts: number[],
  randomFn: () => number = Math.random
): number {
  const baseCents = Math.round(baseAmountUsdt * 100); // precisión base a 2 decimales
  const taken = new Set(existingPendingAmounts.map((v) => Math.round(Number(v) * 10000)));

  for (let attempt = 0; attempt < 80; attempt++) {
    // 1..999 diezmilésimas de USDT -> +0.0001 a +0.0999
    const offsetUnits = Math.floor(randomFn() * 999) + 1;
    const candidateUnits = baseCents * 100 + offsetUnits;
    if (!taken.has(candidateUnits)) {
      return Number((candidateUnits / 10000).toFixed(4));
    }
  }

  // Búsqueda determinista de respaldo si el rango aleatorio está muy concurrido
  for (let offsetUnits = 1; offsetUnits <= 999; offsetUnits++) {
    const candidateUnits = baseCents * 100 + offsetUnits;
    if (!taken.has(candidateUnits)) {
      return Number((candidateUnits / 10000).toFixed(4));
    }
  }

  throw new Error('No hay montos únicos disponibles temporalmente para esta wallet. Intenta nuevamente en unos minutos.');
}

export interface IncomingTransferEvent {
  contractAddress: string;
  toAddress: string;
  fromAddress: string;
  amountWei: bigint;
  txHash: string;
  confirmations: number;
}

export interface CryptoOrderCandidate {
  id: string;
  order_ref: string;
  receiving_address: string;
  unique_amount: number | string;
  status: 'pending' | 'paid' | 'expired' | 'underpaid' | 'needs_review';
  expires_at: string;
  tx_hash?: string | null;
}

export interface TransferEvaluationConfig {
  expectedContract: string;
  requiredConfirmations: number;
  usedTxHashes: Set<string>;
  nowMs: number;
}

export type TransferEvaluationResult =
  | { action: 'ignore_wrong_contract' }
  | { action: 'ignore_wrong_recipient' }
  | { action: 'duplicate_tx'; reason: 'duplicate_tx_hash' }
  | { action: 'wait_confirmations'; matchedOrderId?: string; confirmations: number }
  | { action: 'mark_paid'; orderId: string; orderRef: string; receivedAmountUsdt: string }
  | { action: 'mark_late_review'; orderId: string; orderRef: string; receivedAmountUsdt: string; reason: 'late_payment' }
  | { action: 'mark_underpaid_review'; orderId: string; orderRef: string; receivedAmountUsdt: string; reason: 'underpaid' }
  | { action: 'unmatched_review'; receivedAmountUsdt: string; reason: 'unmatched_transfer' };

/**
 * Evalúa una transferencia BEP-20 Transfer(from, to, value) contra las órdenes registradas.
 * Marca 'mark_paid' ÚNICAMENTE cuando se cumplen TODAS las condiciones de seguridad:
 * - contrato USDT correcto,
 * - destinatario correcto,
 * - tx_hash no usado previamente,
 * - confirmaciones >= requiredConfirmations (12+),
 * - orden en estado pending y no expirada,
 * - monto recibido >= unique_amount exacto (en wei / 18 decimales).
 */
export function evaluateTransferAgainstOrders(
  transfer: IncomingTransferEvent,
  orders: CryptoOrderCandidate[],
  config: TransferEvaluationConfig
): TransferEvaluationResult {
  if (!isValidBep20Address(transfer.contractAddress) || !isValidBep20Address(config.expectedContract)) {
    return { action: 'ignore_wrong_contract' };
  }

  if (normalizeAddress(transfer.contractAddress) !== normalizeAddress(config.expectedContract)) {
    return { action: 'ignore_wrong_contract' };
  }

  if (!isValidBep20Address(transfer.toAddress)) {
    return { action: 'ignore_wrong_recipient' };
  }

  const targetAddr = normalizeAddress(transfer.toAddress);
  const walletOrders = orders.filter((o) => normalizeAddress(o.receiving_address) === targetAddr);

  if (walletOrders.length === 0) {
    return { action: 'ignore_wrong_recipient' };
  }

  const normalizedHash = normalizeTxHash(transfer.txHash);
  if (config.usedTxHashes.has(normalizedHash)) {
    return { action: 'duplicate_tx', reason: 'duplicate_tx_hash' };
  }

  const receivedAmountUsdt = formatWeiToUsdt(transfer.amountWei, 6);

  // Buscar primero coincidencia exacta entre órdenes pending activas (no expiradas)
  const activePending = walletOrders.filter(
    (o) => o.status === 'pending' && Date.parse(o.expires_at) >= config.nowMs
  );

  const exactActiveMatch = activePending.find(
    (o) => parseUsdtToWei(o.unique_amount) === transfer.amountWei
  );

  if (transfer.confirmations < config.requiredConfirmations) {
    return {
      action: 'wait_confirmations',
      matchedOrderId: exactActiveMatch?.id,
      confirmations: transfer.confirmations,
    };
  }

  if (exactActiveMatch) {
    return {
      action: 'mark_paid',
      orderId: exactActiveMatch.id,
      orderRef: exactActiveMatch.order_ref,
      receivedAmountUsdt,
    };
  }

  // Sobrepago sobre una orden activa pendiente:
  // Si hay una sola orden activa cuyo unique_amount <= monto recibido (o tomamos la menor diferencia positiva)
  const overpaidCandidates = activePending
    .map((o) => ({ order: o, expectedWei: parseUsdtToWei(o.unique_amount) }))
    .filter((x) => transfer.amountWei > x.expectedWei)
    .sort((a, b) => Number(b.expectedWei - a.expectedWei));

  if (overpaidCandidates.length === 1) {
    const { order } = overpaidCandidates[0];
    return {
      action: 'mark_paid',
      orderId: order.id,
      orderRef: order.order_ref,
      receivedAmountUsdt,
    };
  }

  // Verificar si coincide con una orden expirada (pago tardío -> needs_review)
  const expiredOrOverdue = walletOrders.filter(
    (o) => o.status === 'expired' || (o.status === 'pending' && Date.parse(o.expires_at) < config.nowMs)
  );
  const lateMatch = expiredOrOverdue.find(
    (o) => transfer.amountWei >= parseUsdtToWei(o.unique_amount)
  );
  if (lateMatch) {
    return {
      action: 'mark_late_review',
      orderId: lateMatch.id,
      orderRef: lateMatch.order_ref,
      receivedAmountUsdt,
      reason: 'late_payment',
    };
  }

  // Pago parcial sobre una orden activa pendiente (cuando hay una única orden activa candidata con monto menor)
  if (activePending.length === 1 && transfer.amountWei < parseUsdtToWei(activePending[0].unique_amount)) {
    return {
      action: 'mark_underpaid_review',
      orderId: activePending[0].id,
      orderRef: activePending[0].order_ref,
      receivedAmountUsdt,
      reason: 'underpaid',
    };
  }

  // No coincide con ninguna orden clara -> needs_review
  return {
    action: 'unmatched_review',
    receivedAmountUsdt,
    reason: 'unmatched_transfer',
  };
}
