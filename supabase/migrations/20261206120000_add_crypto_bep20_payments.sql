-- Migración: Pagos opcionales en USDT (BNB Smart Chain / BEP-20)
-- 100% aditiva y por catálogo, con RLS estricto, auditoría y pg_cron + Vault

-- 1. Columnas por catálogo para habilitar BEP-20 y configurar wallet receptora
ALTER TABLE public.catalogs
  ADD COLUMN IF NOT EXISTS enable_crypto_payments BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS bep20_wallet_address TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_catalogs_bep20_wallet_format'
      AND conrelid = 'public.catalogs'::regclass
  ) THEN
    ALTER TABLE public.catalogs
      ADD CONSTRAINT chk_catalogs_bep20_wallet_format
      CHECK (bep20_wallet_address IS NULL OR bep20_wallet_address ~ '^0x[a-fA-F0-9]{40}$');
  END IF;
END $$;

-- 2. Tabla principal de órdenes crypto
CREATE TABLE IF NOT EXISTS public.crypto_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_ref TEXT NOT NULL UNIQUE,
  catalog_id UUID NOT NULL REFERENCES public.catalogs(id) ON DELETE CASCADE,
  amount_usdt NUMERIC(18, 6) NOT NULL CHECK (amount_usdt > 0),
  unique_amount NUMERIC(18, 6) NOT NULL CHECK (unique_amount > 0),
  receiving_address TEXT NOT NULL CHECK (receiving_address ~ '^0x[a-fA-F0-9]{40}$'),
  network TEXT NOT NULL DEFAULT 'bsc_testnet' CHECK (network IN ('bsc_testnet', 'bsc_mainnet')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'expired', 'underpaid', 'needs_review')),
  tx_hash TEXT,
  confirmations INTEGER NOT NULL DEFAULT 0,
  received_amount NUMERIC(18, 6),
  review_reason TEXT,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  customer_info JSONB NOT NULL DEFAULT '{}'::jsonb,
  access_token_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  paid_at TIMESTAMPTZ
);

-- Garantía atómica: un monto único por wallet receptora mientras la orden está pendiente
CREATE UNIQUE INDEX IF NOT EXISTS uq_crypto_orders_pending_amount
  ON public.crypto_orders (LOWER(receiving_address), unique_amount)
  WHERE status = 'pending';

-- Garantía atómica: un tx_hash nunca se reutiliza en dos órdenes
CREATE UNIQUE INDEX IF NOT EXISTS uq_crypto_orders_tx_hash
  ON public.crypto_orders (LOWER(tx_hash))
  WHERE tx_hash IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_crypto_orders_status_expires
  ON public.crypto_orders (status, expires_at);

CREATE INDEX IF NOT EXISTS idx_crypto_orders_catalog_created
  ON public.crypto_orders (catalog_id, created_at DESC);

-- 3. Estado de sincronización de bloques para no reprocesar historial
CREATE TABLE IF NOT EXISTS public.crypto_sync_state (
  id TEXT PRIMARY KEY,
  network TEXT NOT NULL,
  contract_address TEXT NOT NULL,
  last_checked_block BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Bitácora de auditoría de verificaciones blockchain
CREATE TABLE IF NOT EXISTS public.crypto_check_logs (
  id BIGSERIAL PRIMARY KEY,
  network TEXT NOT NULL,
  contract_address TEXT NOT NULL,
  from_block BIGINT,
  to_block BIGINT,
  wallets_monitored INTEGER NOT NULL DEFAULT 0,
  events_found INTEGER NOT NULL DEFAULT 0,
  orders_paid INTEGER NOT NULL DEFAULT 0,
  orders_expired INTEGER NOT NULL DEFAULT 0,
  orders_needs_review INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ok' CHECK (status IN ('ok', 'error')),
  error_message TEXT,
  duration_ms INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_crypto_check_logs_created
  ON public.crypto_check_logs (created_at DESC);

-- 5. Transferencias entrantes sin coincidencia / duplicadas para revisión manual
CREATE TABLE IF NOT EXISTS public.crypto_unmatched_transfers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  network TEXT NOT NULL,
  contract_address TEXT NOT NULL,
  receiving_address TEXT NOT NULL,
  from_address TEXT NOT NULL,
  tx_hash TEXT NOT NULL,
  log_index INTEGER NOT NULL DEFAULT 0,
  amount_usdt NUMERIC(18, 6) NOT NULL,
  block_number BIGINT NOT NULL,
  confirmations INTEGER NOT NULL DEFAULT 0,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'needs_review' CHECK (status IN ('needs_review', 'resolved')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tx_hash, log_index)
);

-- 6. Tabla auxiliar de rate limiting por IP para create-crypto-order
CREATE TABLE IF NOT EXISTS public.crypto_rate_limits (
  id BIGSERIAL PRIMARY KEY,
  rate_key TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_crypto_rate_limits_key_created
  ON public.crypto_rate_limits (rate_key, created_at DESC);

-- 7. Row Level Security estricto: solo service_role puede escribir; anon nunca lee directamente
ALTER TABLE public.crypto_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crypto_sync_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crypto_check_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crypto_unmatched_transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crypto_rate_limits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "crypto_orders_owner_or_admin_select" ON public.crypto_orders;
CREATE POLICY "crypto_orders_owner_or_admin_select"
  ON public.crypto_orders
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin_user()
    OR EXISTS (
      SELECT 1
      FROM public.catalogs c
      WHERE c.id = crypto_orders.catalog_id
        AND c.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "crypto_check_logs_admin_select" ON public.crypto_check_logs;
CREATE POLICY "crypto_check_logs_admin_select"
  ON public.crypto_check_logs
  FOR SELECT
  TO authenticated
  USING (public.is_admin_user());

-- 8. Cron cada minuto con pg_cron + pg_net autenticado desde Supabase Vault
CREATE OR REPLACE FUNCTION public.trigger_crypto_check_payments()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, vault, net
AS $$
DECLARE
  v_url TEXT;
  v_secret TEXT;
BEGIN
  IF pg_try_advisory_xact_lock(746401) THEN
    -- Solo invocar si hay órdenes activas o catálogos con BEP-20 habilitado
    IF EXISTS (SELECT 1 FROM public.crypto_orders WHERE status = 'pending')
       OR EXISTS (SELECT 1 FROM public.catalogs WHERE enable_crypto_payments = true AND bep20_wallet_address IS NOT NULL) THEN

      SELECT decrypted_secret INTO v_url
      FROM vault.decrypted_secrets
      WHERE name IN ('crypto_check_payments_url', 'supabase_url')
      ORDER BY CASE WHEN name = 'crypto_check_payments_url' THEN 0 ELSE 1 END
      LIMIT 1;

      SELECT decrypted_secret INTO v_secret
      FROM vault.decrypted_secrets
      WHERE name = 'crypto_cron_secret'
      LIMIT 1;

      IF v_url IS NULL OR v_secret IS NULL OR length(trim(v_url)) = 0 OR length(trim(v_secret)) = 0 THEN
        RETURN;
      END IF;

      -- Si se guardó solo el base URL de Supabase, construir la ruta de la función
      IF v_url NOT LIKE '%/functions/v1/%' THEN
        v_url := rtrim(v_url, '/') || '/functions/v1/check-payments';
      END IF;

      PERFORM net.http_post(
        url := v_url,
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-cron-secret', v_secret
        ),
        body := '{}'::jsonb
      );
    END IF;
  END IF;
END;
$$;

DO $$
BEGIN
  PERFORM cron.unschedule(jobname)
  FROM cron.job
  WHERE jobname = 'crypto-check-payments-job';
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

SELECT cron.schedule(
  'crypto-check-payments-job',
  '* * * * *',
  $$SELECT public.trigger_crypto_check_payments();$$
);
