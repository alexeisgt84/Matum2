import { supabase } from './supabase';

export type CryptoOrderStatus = 'pending' | 'paid' | 'expired' | 'underpaid' | 'needs_review';

export interface CryptoOrderSession {
  order_id: string;
  order_ref: string;
  access_token: string;
  receiving_address: string;
  amount_usdt: number;
  unique_amount: number;
  expires_at: string;
  network: 'bsc_testnet' | 'bsc_mainnet';
  required_confirmations: number;
}

export interface CryptoOrderStatusResponse {
  order_id: string;
  order_ref: string;
  status: CryptoOrderStatus;
  receiving_address: string;
  amount_usdt: number;
  unique_amount: number;
  confirmations: number;
  required_confirmations: number;
  tx_hash: string | null;
  expires_at: string;
  paid_at: string | null;
  network: 'bsc_testnet' | 'bsc_mainnet';
  review_reason: string | null;
}

export interface CreateCryptoOrderPayload {
  catalog_id: string;
  items: Array<{ product_id: string; quantity: number }>;
  customer_info: {
    name: string;
    address: string;
    phone: string;
    differentRecipient?: boolean;
    recipientName?: string;
    recipientPhone?: string;
  };
}

export function isCryptoPaymentsFlagEnabled(): boolean {
  if (typeof import.meta !== 'undefined' && import.meta.env) {
    return String(import.meta.env.VITE_CRYPTO_PAYMENTS_ENABLED || '').toLowerCase() === 'true';
  }
  return false;
}

export async function createCryptoOrder(
  payload: CreateCryptoOrderPayload
): Promise<CryptoOrderSession> {
  const { data, error } = await supabase.functions.invoke('create-crypto-order', {
    body: payload,
  });

  if (error) {
    throw new Error(error.message || 'No se pudo crear la orden de pago en USDT');
  }
  if (!data || data.error) {
    throw new Error(data?.error || 'No se pudo crear la orden de pago en USDT');
  }
  return data as CryptoOrderSession;
}

export async function getCryptoOrderStatus(
  orderId: string,
  accessToken: string
): Promise<CryptoOrderStatusResponse> {
  const { data, error } = await supabase.functions.invoke('get-order-status', {
    body: { order_id: orderId, access_token: accessToken },
  });

  if (error) {
    throw new Error(error.message || 'No se pudo consultar el estado del pago');
  }
  if (!data || data.error) {
    throw new Error(data?.error || 'No se pudo consultar el estado del pago');
  }
  return data as CryptoOrderStatusResponse;
}
