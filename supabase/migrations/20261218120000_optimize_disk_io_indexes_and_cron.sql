-- Optimización de Disk IO y rendimiento en Postgres:
-- 1) Reducir frecuencia de crypto-check-payments-job de cada 1 min a cada 3 min
-- 2) Crear índices faltantes sobre foreign keys reportados por Performance Advisor

SELECT cron.unschedule(jobname)
FROM cron.job
WHERE jobname = 'crypto-check-payments-job';

SELECT cron.schedule(
  'crypto-check-payments-job',
  '*/3 * * * *',
  $$SELECT public.trigger_crypto_check_payments();$$
);

CREATE INDEX IF NOT EXISTS idx_automation_sequences_catalog_id
  ON public.automation_sequences (catalog_id);

CREATE INDEX IF NOT EXISTS idx_catalog_members_user_id
  ON public.catalog_members (user_id);

CREATE INDEX IF NOT EXISTS idx_catalogs_user_id
  ON public.catalogs (user_id);

CREATE INDEX IF NOT EXISTS idx_categories_catalog_id
  ON public.categories (catalog_id);

CREATE INDEX IF NOT EXISTS idx_evolution_instances_server_id
  ON public.evolution_instances (server_id);

CREATE INDEX IF NOT EXISTS idx_evolution_instances_user_id
  ON public.evolution_instances (user_id);

CREATE INDEX IF NOT EXISTS idx_followed_catalogs_catalog_id
  ON public.followed_catalogs (catalog_id);

CREATE INDEX IF NOT EXISTS idx_messages_catalog_id
  ON public.messages (catalog_id);

CREATE INDEX IF NOT EXISTS idx_payment_transactions_plan_id
  ON public.payment_transactions (plan_id);

CREATE INDEX IF NOT EXISTS idx_payment_transactions_user_id
  ON public.payment_transactions (user_id);

CREATE INDEX IF NOT EXISTS idx_payment_transactions_validated_by
  ON public.payment_transactions (validated_by);

CREATE INDEX IF NOT EXISTS idx_product_images_product_id
  ON public.product_images (product_id);

CREATE INDEX IF NOT EXISTS idx_products_catalog_id
  ON public.products (catalog_id);

CREATE INDEX IF NOT EXISTS idx_products_category_id
  ON public.products (category_id);

CREATE INDEX IF NOT EXISTS idx_products_parent_product_id
  ON public.products (parent_product_id);

CREATE INDEX IF NOT EXISTS idx_scheduled_sends_catalog_id
  ON public.scheduled_sends (catalog_id);

CREATE INDEX IF NOT EXISTS idx_scheduled_sends_instance_id
  ON public.scheduled_sends (instance_id);

CREATE INDEX IF NOT EXISTS idx_scheduled_sends_user_id
  ON public.scheduled_sends (user_id);

CREATE INDEX IF NOT EXISTS idx_send_logs_scheduled_send_id
  ON public.send_logs (scheduled_send_id);

CREATE INDEX IF NOT EXISTS idx_sending_logs_catalog_id
  ON public.sending_logs (catalog_id);

CREATE INDEX IF NOT EXISTS idx_sending_logs_user_id
  ON public.sending_logs (user_id);

CREATE INDEX IF NOT EXISTS idx_store_members_user_id
  ON public.store_members (user_id);

CREATE INDEX IF NOT EXISTS idx_store_purchased_packs_pack_id
  ON public.store_purchased_packs (pack_id);

CREATE INDEX IF NOT EXISTS idx_store_purchased_packs_store_id
  ON public.store_purchased_packs (store_id);

CREATE INDEX IF NOT EXISTS idx_store_whatsapp_messages_store_id
  ON public.store_whatsapp_messages (store_id);

CREATE INDEX IF NOT EXISTS idx_stores_owner_id
  ON public.stores (owner_id);

CREATE INDEX IF NOT EXISTS idx_trusted_senders_catalog_id
  ON public.trusted_senders (catalog_id);

CREATE INDEX IF NOT EXISTS idx_user_subscriptions_plan_id
  ON public.user_subscriptions (plan_id);

CREATE INDEX IF NOT EXISTS idx_wa_share_history_store_id
  ON public.wa_share_history (store_id);

CREATE INDEX IF NOT EXISTS idx_whatsapp_groups_catalog_id
  ON public.whatsapp_groups (catalog_id);
