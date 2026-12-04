-- Optimización de frecuencia de pg_cron para reducir Disk IO y rotación WAL
-- y limpieza diaria automática de cron.job_run_details

SELECT cron.unschedule(jobname)
FROM cron.job
WHERE jobname IN (
  'cron-sequence-generator-job',
  'cron-message-sender-job',
  'expire-new-product-badges-job',
  'expire-price-drop-badges-job',
  'cleanup-cron-job-run-details'
);

-- Mensajería WhatsApp: bajar de 1 min / 2 min a 5 min / 10 min (80% menos ejecuciones, sin romper envíos programados)
SELECT cron.schedule(
  'cron-message-sender-job',
  '*/5 * * * *',
  $$SELECT public.trigger_cron_message_sender();$$
);

SELECT cron.schedule(
  'cron-sequence-generator-job',
  '*/10 * * * *',
  $$SELECT public.trigger_cron_sequence_generator();$$
);

-- Expiración de badges (duran 48-72h): bajar de cada 15 min a 1 vez por hora (alineado al minuto :00 para evitar switches extra de WAL)
SELECT cron.schedule(
  'expire-new-product-badges-job',
  '0 * * * *',
  $$SELECT public.expire_new_product_badges();$$
);

SELECT cron.schedule(
  'expire-price-drop-badges-job',
  '0 * * * *',
  $$SELECT public.expire_price_drop_badges();$$
);

-- Limpieza diaria automática del historial de pg_cron (retención de 3 días)
SELECT cron.schedule(
  'cleanup-cron-job-run-details',
  '0 3 * * *',
  $$DELETE FROM cron.job_run_details WHERE end_time < now() - interval '3 days';$$
);
