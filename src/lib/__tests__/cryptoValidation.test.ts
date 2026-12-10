import { describe, expect, it } from 'vitest';
import {
  BSC_MAINNET_USDT_CONTRACT,
  calculateOrderUsdtAmount,
  evaluateTransferAgainstOrders,
  formatWeiToUsdt,
  generateUniqueAmount,
  isValidBep20Address,
  parseUsdtToWei,
  type CryptoOrderCandidate,
} from '../cryptoValidation';

const WALLET_A = '0x1111111111111111111111111111111111111111';
const WALLET_B = '0x2222222222222222222222222222222222222222';
const SENDER = '0x3333333333333333333333333333333333333333';
const FAKE_CONTRACT = '0x9999999999999999999999999999999999999999';
const TX_1 = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const TX_2 = '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';

const NOW_MS = Date.parse('2026-12-06T12:00:00.000Z');
const FUTURE_ISO = '2026-12-06T12:30:00.000Z';
const PAST_ISO = '2026-12-06T11:45:00.000Z';

describe('cryptoValidation (BEP-20 USDT)', () => {
  it('valida direcciones BEP-20 correctamente', () => {
    expect(isValidBep20Address(WALLET_A)).toBe(true);
    expect(isValidBep20Address(BSC_MAINNET_USDT_CONTRACT)).toBe(true);
    expect(isValidBep20Address('0x1234')).toBe(false);
    expect(isValidBep20Address('1111111111111111111111111111111111111111')).toBe(false);
    expect(isValidBep20Address('0xZZZZ111111111111111111111111111111111111')).toBe(false);
    expect(isValidBep20Address(null)).toBe(false);
  });

  it('convierte entre USDT y wei (18 decimales) sin pérdida de precisión', () => {
    const wei = parseUsdtToWei('25.0437');
    expect(wei).toBe(25_043700000000000000n);
    expect(formatWeiToUsdt(wei, 6)).toBe('25.0437');

    const oneWei = parseUsdtToWei(0.0001);
    expect(oneWei).toBe(100000000000000n);
    expect(formatWeiToUsdt(oneWei, 6)).toBe('0.0001');
  });

  it('calcula montos en USDT desde productos USD, CUP y mixtos', () => {
    const res = calculateOrderUsdtAmount(
      [
        { price: 10, currency: 'USD', quantity: 2 },
        { price: 600, currency: 'CUP', price_usd: null, quantity: 1 },
      ],
      { usd_to_cup_rate: 300, cup_to_usd_rate: 1 / 300 }
    );
    expect(res).toEqual({ ok: true, amountUsdt: 22 });

    const missing = calculateOrderUsdtAmount(
      [{ price: null, currency: 'CUP', quantity: 1 }],
      { usd_to_cup_rate: 300, cup_to_usd_rate: 1 / 300 }
    );
    expect(missing.ok).toBe(false);
  });

  it('genera montos únicos evitando colisiones con órdenes pendientes', () => {
    const existing = [15.0001, 15.0002];
    const unique = generateUniqueAmount(15, existing, () => 0); // intenta 15.0001 -> colisiona -> pasa a 15.0003 en fallback
    expect(unique).toBe(15.0003);
    expect(existing.includes(unique)).toBe(false);
  });

  it('marca como PAID solo cuando contrato, wallet, monto exacto, 12+ confirmaciones, vigencia y tx único se cumplen', () => {
    const orders: CryptoOrderCandidate[] = [
      {
        id: 'ord-1',
        order_ref: 'USDT-111111',
        receiving_address: WALLET_A,
        unique_amount: 12.0345,
        status: 'pending',
        expires_at: FUTURE_ISO,
      },
    ];

    const result = evaluateTransferAgainstOrders(
      {
        contractAddress: BSC_MAINNET_USDT_CONTRACT,
        toAddress: WALLET_A.toLowerCase(),
        fromAddress: SENDER,
        amountWei: parseUsdtToWei('12.0345'),
        txHash: TX_1,
        confirmations: 12,
      },
      orders,
      {
        expectedContract: BSC_MAINNET_USDT_CONTRACT,
        requiredConfirmations: 12,
        usedTxHashes: new Set(),
        nowMs: NOW_MS,
      }
    );

    expect(result).toEqual({
      action: 'mark_paid',
      orderId: 'ord-1',
      orderRef: 'USDT-111111',
      receivedAmountUsdt: '12.0345',
    });
  });

  it('acepta sobrepago en una orden pendiente activa como PAID', () => {
    const orders: CryptoOrderCandidate[] = [
      {
        id: 'ord-1',
        order_ref: 'USDT-OVER',
        receiving_address: WALLET_A,
        unique_amount: 12.0345,
        status: 'pending',
        expires_at: FUTURE_ISO,
      },
    ];

    const result = evaluateTransferAgainstOrders(
      {
        contractAddress: BSC_MAINNET_USDT_CONTRACT,
        toAddress: WALLET_A,
        fromAddress: SENDER,
        amountWei: parseUsdtToWei('13.0000'),
        txHash: TX_1,
        confirmations: 15,
      },
      orders,
      {
        expectedContract: BSC_MAINNET_USDT_CONTRACT,
        requiredConfirmations: 12,
        usedTxHashes: new Set(),
        nowMs: NOW_MS,
      }
    );

    expect(result.action).toBe('mark_paid');
  });

  it('ignora transferencias de contrato falso o destinatario distinto', () => {
    const orders: CryptoOrderCandidate[] = [
      {
        id: 'ord-1',
        order_ref: 'USDT-1',
        receiving_address: WALLET_A,
        unique_amount: 10.0011,
        status: 'pending',
        expires_at: FUTURE_ISO,
      },
    ];

    const wrongContract = evaluateTransferAgainstOrders(
      {
        contractAddress: FAKE_CONTRACT,
        toAddress: WALLET_A,
        fromAddress: SENDER,
        amountWei: parseUsdtToWei('10.0011'),
        txHash: TX_1,
        confirmations: 20,
      },
      orders,
      {
        expectedContract: BSC_MAINNET_USDT_CONTRACT,
        requiredConfirmations: 12,
        usedTxHashes: new Set(),
        nowMs: NOW_MS,
      }
    );
    expect(wrongContract.action).toBe('ignore_wrong_contract');

    const wrongWallet = evaluateTransferAgainstOrders(
      {
        contractAddress: BSC_MAINNET_USDT_CONTRACT,
        toAddress: WALLET_B,
        fromAddress: SENDER,
        amountWei: parseUsdtToWei('10.0011'),
        txHash: TX_1,
        confirmations: 20,
      },
      orders,
      {
        expectedContract: BSC_MAINNET_USDT_CONTRACT,
        requiredConfirmations: 12,
        usedTxHashes: new Set(),
        nowMs: NOW_MS,
      }
    );
    expect(wrongWallet.action).toBe('ignore_wrong_recipient');
  });

  it('espera cuando hay menos de 12 confirmaciones', () => {
    const orders: CryptoOrderCandidate[] = [
      {
        id: 'ord-1',
        order_ref: 'USDT-WAIT',
        receiving_address: WALLET_A,
        unique_amount: 20.0555,
        status: 'pending',
        expires_at: FUTURE_ISO,
      },
    ];

    const result = evaluateTransferAgainstOrders(
      {
        contractAddress: BSC_MAINNET_USDT_CONTRACT,
        toAddress: WALLET_A,
        fromAddress: SENDER,
        amountWei: parseUsdtToWei('20.0555'),
        txHash: TX_1,
        confirmations: 11,
      },
      orders,
      {
        expectedContract: BSC_MAINNET_USDT_CONTRACT,
        requiredConfirmations: 12,
        usedTxHashes: new Set(),
        nowMs: NOW_MS,
      }
    );

    expect(result).toEqual({
      action: 'wait_confirmations',
      matchedOrderId: 'ord-1',
      confirmations: 11,
    });
  });

  it('rechaza tx_hash duplicados y envía pagos parciales, tardíos y sin coincidencia a revisión', () => {
    const activeOrder: CryptoOrderCandidate = {
      id: 'ord-active',
      order_ref: 'USDT-ACT',
      receiving_address: WALLET_A,
      unique_amount: 30.0123,
      status: 'pending',
      expires_at: FUTURE_ISO,
    };

    const expiredOrder: CryptoOrderCandidate = {
      id: 'ord-exp',
      order_ref: 'USDT-EXP',
      receiving_address: WALLET_A,
      unique_amount: 45.0999,
      status: 'expired',
      expires_at: PAST_ISO,
    };

    const dup = evaluateTransferAgainstOrders(
      {
        contractAddress: BSC_MAINNET_USDT_CONTRACT,
        toAddress: WALLET_A,
        fromAddress: SENDER,
        amountWei: parseUsdtToWei('30.0123'),
        txHash: TX_1,
        confirmations: 12,
      },
      [activeOrder],
      {
        expectedContract: BSC_MAINNET_USDT_CONTRACT,
        requiredConfirmations: 12,
        usedTxHashes: new Set([TX_1.toLowerCase()]),
        nowMs: NOW_MS,
      }
    );
    expect(dup.action).toBe('duplicate_tx');

    const underpaid = evaluateTransferAgainstOrders(
      {
        contractAddress: BSC_MAINNET_USDT_CONTRACT,
        toAddress: WALLET_A,
        fromAddress: SENDER,
        amountWei: parseUsdtToWei('29.9000'),
        txHash: TX_2,
        confirmations: 12,
      },
      [activeOrder],
      {
        expectedContract: BSC_MAINNET_USDT_CONTRACT,
        requiredConfirmations: 12,
        usedTxHashes: new Set(),
        nowMs: NOW_MS,
      }
    );
    expect(underpaid).toEqual({
      action: 'mark_underpaid_review',
      orderId: 'ord-active',
      orderRef: 'USDT-ACT',
      receivedAmountUsdt: '29.9',
      reason: 'underpaid',
    });

    const late = evaluateTransferAgainstOrders(
      {
        contractAddress: BSC_MAINNET_USDT_CONTRACT,
        toAddress: WALLET_A,
        fromAddress: SENDER,
        amountWei: parseUsdtToWei('45.0999'),
        txHash: TX_2,
        confirmations: 15,
      },
      [expiredOrder],
      {
        expectedContract: BSC_MAINNET_USDT_CONTRACT,
        requiredConfirmations: 12,
        usedTxHashes: new Set(),
        nowMs: NOW_MS,
      }
    );
    expect(late).toEqual({
      action: 'mark_late_review',
      orderId: 'ord-exp',
      orderRef: 'USDT-EXP',
      receivedAmountUsdt: '45.0999',
      reason: 'late_payment',
    });

    const unmatched = evaluateTransferAgainstOrders(
      {
        contractAddress: BSC_MAINNET_USDT_CONTRACT,
        toAddress: WALLET_A,
        fromAddress: SENDER,
        amountWei: parseUsdtToWei('5.0000'),
        txHash: TX_2,
        confirmations: 15,
      },
      [expiredOrder],
      {
        expectedContract: BSC_MAINNET_USDT_CONTRACT,
        requiredConfirmations: 12,
        usedTxHashes: new Set(),
        nowMs: NOW_MS,
      }
    );
    expect(unmatched).toEqual({
      action: 'unmatched_review',
      receivedAmountUsdt: '5',
      reason: 'unmatched_transfer',
    });
  });
});
