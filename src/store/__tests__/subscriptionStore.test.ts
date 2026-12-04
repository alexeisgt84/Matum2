import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useSubscriptionStore } from '../subscriptionStore';
import { supabase } from '../../lib/supabase';

vi.mock('../../lib/supabase', () => {
  const queryBuilder = {
    select: vi.fn().mockReturnThis(),
    insert: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
  };

  const storage = {
    from: vi.fn().mockReturnValue({
      upload: vi.fn().mockResolvedValue({ error: null }),
      getPublicUrl: vi.fn().mockReturnValue({ data: { publicUrl: 'https://example.com/receipt.jpg' } }),
      createSignedUrl: vi.fn().mockResolvedValue({
        data: { signedUrl: 'https://example.supabase.co/storage/v1/object/sign/receipts/signed.jpg?token=abc' },
        error: null,
      }),
    }),
  };

  return {
    supabase: {
      from: vi.fn().mockReturnValue(queryBuilder),
      storage,
      rpc: vi.fn(),
      _queryBuilder: queryBuilder,
    },
  };
});

describe('subscriptionStore', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useSubscriptionStore.setState({
      subscription: null,
      transactions: [],
      pendingTransactions: [],
      loading: false,
      error: null,
    });
  });

  it('debe obtener la suscripción del usuario correctamente', async () => {
    const mockSubscription = {
      id: 'sub-1',
      user_id: 'user-123',
      plan_id: 'pro',
      status: 'active',
      start_date: '2026-01-01',
      end_date: '2026-12-31',
    };

    const mockSelect = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        maybeSingle: vi.fn().mockResolvedValue({ data: mockSubscription, error: null }),
      }),
    });
    (supabase.from as any).mockReturnValueOnce({ select: mockSelect });

    await useSubscriptionStore.getState().fetchSubscription('user-123');

    const state = useSubscriptionStore.getState();
    expect(state.subscription).toEqual(mockSubscription);
    expect(state.loading).toBe(false);
  });

  it('debe obtener el historial de transacciones y resolver Signed URLs de comprobantes privados', async () => {
    const mockTransactions = [
      { id: 'tx-1', amount: 5000, currency: 'CUP', status: 'approved', receipt_url: 'receipts/user-123/r1.jpg' },
      { id: 'tx-2', amount: 5000, currency: 'CUP', status: 'pending', receipt_url: null },
    ];

    const mockSelect = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        order: vi.fn().mockResolvedValue({ data: mockTransactions, error: null }),
      }),
    });
    (supabase.from as any).mockReturnValueOnce({ select: mockSelect });

    await useSubscriptionStore.getState().fetchTransactions('user-123');

    const state = useSubscriptionStore.getState();
    expect(state.transactions[0].receipt_url).toContain('object/sign/receipts/signed.jpg');
    expect(state.transactions[1].receipt_url).toBeNull();
    expect(state.loading).toBe(false);
  });

  it('debe rechazar comprobantes con extensión o contenido falso antes de subirlos a Storage', async () => {
    const fakeJpg = new File([new TextEncoder().encode('<html>evil</html>')], 'fake.jpg', {
      type: 'image/jpeg',
    });

    await expect(
      useSubscriptionStore.getState().createTransaction(
        'user-123',
        {
          plan_id: 'basic',
          billing_cycle: 'monthly',
          amount: 500,
          currency: 'CUP',
          payment_method: 'transferencia_cup',
        },
        fakeJpg
      )
    ).rejects.toThrow(/imagen válida/i);
  });

  it('debe aprobar una transacción mediante RPC', async () => {
    (supabase.rpc as any).mockResolvedValueOnce({ data: true, error: null });

    vi.spyOn(useSubscriptionStore.getState(), 'fetchPendingTransactions')
      .mockResolvedValueOnce();

    await useSubscriptionStore.getState().approveTransaction('tx-100', 'admin-1');

    expect(supabase.rpc).toHaveBeenCalledWith('approve_payment_transaction', {
      target_transaction_id: 'tx-100',
      admin_id: 'admin-1',
    });
  });
});
