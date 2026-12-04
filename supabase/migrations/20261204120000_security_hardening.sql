-- ============================================================================
-- Migración de Endurecimiento de Seguridad (Controles 2, 3, 6, 8, 9, 10, 18, 26)
-- Fecha: 2026-12-04
-- ============================================================================

-- 1. Tabla de auditoría de eventos de seguridad y acciones administrativas (Control 8)
CREATE TABLE IF NOT EXISTS public.security_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    target_type TEXT,
    target_id TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_security_audit_logs_created_at
    ON public.security_audit_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_security_audit_logs_actor_action
    ON public.security_audit_logs (actor_id, action);

ALTER TABLE public.security_audit_logs ENABLE ROW LEVEL SECURITY;

-- 2. Corregir public.is_admin_user: nunca confiar en parámetros enviados por el cliente (Control 9)
CREATE OR REPLACE FUNCTION public.is_admin_user(p_user_id UUID DEFAULT NULL)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid UUID;
    v_role TEXT;
BEGIN
    -- Ignoramos intencionalmente p_user_id (solo conservado por compatibilidad de firma)
    v_uid := auth.uid();
    IF v_uid IS NULL THEN
        RETURN false;
    END IF;

    SELECT role::text
    INTO v_role
    FROM public.users
    WHERE id = v_uid;

    RETURN COALESCE(v_role, 'user') = 'admin';
END;
$$;

DROP POLICY IF EXISTS "Admins can view security audit logs" ON public.security_audit_logs;
CREATE POLICY "Admins can view security audit logs"
    ON public.security_audit_logs FOR SELECT
    TO authenticated
    USING (public.is_admin_user());

-- Nadie escribe directamente por REST en security_audit_logs; solo RPCs SECURITY DEFINER o service_role
REVOKE INSERT, UPDATE, DELETE ON public.security_audit_logs FROM anon, authenticated;

-- 3. Corregir aprobación/rechazo de pagos para verificar auth.uid() real y registrar auditoría (Controles 8, 9)
CREATE OR REPLACE FUNCTION public.approve_payment_transaction(
    target_transaction_id UUID,
    admin_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller_id UUID;
    v_user_id UUID;
    v_plan_id TEXT;
    v_billing_cycle TEXT;
    v_duration INTERVAL;
BEGIN
    v_caller_id := auth.uid();
    IF v_caller_id IS NULL OR NOT public.is_admin_user() THEN
        RAISE EXCEPTION 'Acceso denegado: Solo administradores pueden aprobar pagos.';
    END IF;

    SELECT user_id, plan_id, billing_cycle
    INTO v_user_id, v_plan_id, v_billing_cycle
    FROM public.payment_transactions
    WHERE id = target_transaction_id AND status = 'pending';

    IF NOT FOUND THEN
        RETURN FALSE;
    END IF;

    CASE v_billing_cycle
        WHEN 'semesterly' THEN v_duration := INTERVAL '6 months';
        WHEN 'annually' THEN v_duration := INTERVAL '12 months';
        ELSE v_duration := INTERVAL '1 month';
    END CASE;

    UPDATE public.payment_transactions
    SET status = 'approved',
        validated_by = v_caller_id,
        validated_at = NOW()
    WHERE id = target_transaction_id;

    INSERT INTO public.user_subscriptions (user_id, plan_id, status, billing_cycle, starts_at, expires_at)
    VALUES (
        v_user_id,
        v_plan_id,
        'active',
        v_billing_cycle,
        NOW(),
        NOW() + v_duration
    )
    ON CONFLICT (user_id) DO UPDATE SET
        plan_id = EXCLUDED.plan_id,
        status = 'active',
        billing_cycle = EXCLUDED.billing_cycle,
        starts_at = NOW(),
        expires_at = NOW() + v_duration,
        updated_at = NOW();

    UPDATE public.users
    SET plan = v_plan_id
    WHERE id = v_user_id;

    INSERT INTO public.security_audit_logs (actor_id, action, target_type, target_id, metadata)
    VALUES (
        v_caller_id,
        'approve_payment',
        'payment_transaction',
        target_transaction_id::text,
        jsonb_build_object('user_id', v_user_id, 'plan_id', v_plan_id, 'billing_cycle', v_billing_cycle)
    );

    RETURN TRUE;
END;
$$;

CREATE OR REPLACE FUNCTION public.reject_payment_transaction(
    target_transaction_id UUID,
    admin_id UUID,
    reason TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller_id UUID;
    v_user_id UUID;
BEGIN
    v_caller_id := auth.uid();
    IF v_caller_id IS NULL OR NOT public.is_admin_user() THEN
        RAISE EXCEPTION 'Acceso denegado: Solo administradores pueden rechazar pagos.';
    END IF;

    UPDATE public.payment_transactions
    SET status = 'rejected',
        rejection_reason = reason,
        validated_by = v_caller_id,
        validated_at = NOW()
    WHERE id = target_transaction_id AND status = 'pending'
    RETURNING user_id INTO v_user_id;

    IF NOT FOUND THEN
        RETURN FALSE;
    END IF;

    INSERT INTO public.security_audit_logs (actor_id, action, target_type, target_id, metadata)
    VALUES (
        v_caller_id,
        'reject_payment',
        'payment_transaction',
        target_transaction_id::text,
        jsonb_build_object('user_id', v_user_id, 'reason_length', COALESCE(length(reason), 0))
    );

    RETURN TRUE;
END;
$$;

-- Restringir ejecución de RPCs administrativas solo a usuarios autenticados (no anon/PUBLIC)
REVOKE EXECUTE ON FUNCTION public.approve_payment_transaction(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_payment_transaction(UUID, UUID) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.reject_payment_transaction(UUID, UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reject_payment_transaction(UUID, UUID, TEXT) TO authenticated;

DO $$
BEGIN
    IF to_regprocedure('public.admin_update_system_setting(text,text,text,uuid)') IS NOT NULL THEN
        REVOKE EXECUTE ON FUNCTION public.admin_update_system_setting(TEXT, TEXT, TEXT, UUID) FROM PUBLIC, anon;
        GRANT EXECUTE ON FUNCTION public.admin_update_system_setting(TEXT, TEXT, TEXT, UUID) TO authenticated;
    END IF;
    IF to_regprocedure('public.admin_toggle_user_catalog_creation(uuid,boolean,uuid)') IS NOT NULL THEN
        REVOKE EXECUTE ON FUNCTION public.admin_toggle_user_catalog_creation(UUID, BOOLEAN, UUID) FROM PUBLIC, anon;
        GRANT EXECUTE ON FUNCTION public.admin_toggle_user_catalog_creation(UUID, BOOLEAN, UUID) TO authenticated;
    END IF;
    IF to_regprocedure('public.admin_toggle_block_catalog(uuid,boolean,text)') IS NOT NULL THEN
        REVOKE EXECUTE ON FUNCTION public.admin_toggle_block_catalog(UUID, BOOLEAN, TEXT) FROM PUBLIC, anon;
        GRANT EXECUTE ON FUNCTION public.admin_toggle_block_catalog(UUID, BOOLEAN, TEXT) TO authenticated;
    END IF;
    IF to_regprocedure('public.admin_delete_catalog(uuid)') IS NOT NULL THEN
        REVOKE EXECUTE ON FUNCTION public.admin_delete_catalog(UUID) FROM PUBLIC, anon;
        GRANT EXECUTE ON FUNCTION public.admin_delete_catalog(UUID) TO authenticated;
    END IF;
END $$;

-- 4. Aislar credenciales de Gemini en tabla privada con RLS estricto (Controles 3, 26)
CREATE TABLE IF NOT EXISTS public.user_ai_credentials (
    user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
    gemini_api_key TEXT,
    gemini_model TEXT DEFAULT 'gemini-2.5-flash',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.user_ai_credentials ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own AI credentials" ON public.user_ai_credentials;
CREATE POLICY "Users can view own AI credentials"
    ON public.user_ai_credentials FOR SELECT
    TO authenticated
    USING (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "Users can insert own AI credentials" ON public.user_ai_credentials;
CREATE POLICY "Users can insert own AI credentials"
    ON public.user_ai_credentials FOR INSERT
    TO authenticated
    WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "Users can update own AI credentials" ON public.user_ai_credentials;
CREATE POLICY "Users can update own AI credentials"
    ON public.user_ai_credentials FOR UPDATE
    TO authenticated
    USING (user_id = (select auth.uid()))
    WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "Users can delete own AI credentials" ON public.user_ai_credentials;
CREATE POLICY "Users can delete own AI credentials"
    ON public.user_ai_credentials FOR DELETE
    TO authenticated
    USING (user_id = (select auth.uid()));

-- Migrar claves existentes desde public.users hacia public.user_ai_credentials y limpiar public.users
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'gemini_api_key'
    ) THEN
        INSERT INTO public.user_ai_credentials (user_id, gemini_api_key, gemini_model, updated_at)
        SELECT id, gemini_api_key, COALESCE(gemini_model, 'gemini-2.5-flash'), NOW()
        FROM public.users
        WHERE gemini_api_key IS NOT NULL AND TRIM(gemini_api_key) <> ''
        ON CONFLICT (user_id) DO UPDATE SET
            gemini_api_key = EXCLUDED.gemini_api_key,
            gemini_model = COALESCE(EXCLUDED.gemini_model, public.user_ai_credentials.gemini_model),
            updated_at = NOW();

        UPDATE public.users
        SET gemini_api_key = NULL
        WHERE gemini_api_key IS NOT NULL;
    END IF;
END $$;

-- 5. Prevenir escalada de privilegios en public.users y redirigir escritura legacy de gemini_api_key (Controles 3, 9)
CREATE OR REPLACE FUNCTION public.prevent_user_privilege_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_admin BOOLEAN;
BEGIN
    v_is_admin := (auth.uid() IS NULL) OR public.is_admin_user();

    IF NOT v_is_admin THEN
        IF TG_OP = 'INSERT' THEN
            NEW.role := 'user';
            NEW.plan := 'free';
        ELSIF TG_OP = 'UPDATE' THEN
            IF (NEW.role IS DISTINCT FROM OLD.role)
                OR (NEW.plan IS DISTINCT FROM OLD.plan)
                OR (NEW.can_create_catalogs IS DISTINCT FROM OLD.can_create_catalogs) THEN
                RAISE EXCEPTION 'Acceso denegado: no puedes modificar rol, plan ni permisos administrativos';
            END IF;
        END IF;
    END IF;

    -- Si un cliente antiguo escribe gemini_api_key en public.users, sincronizarlo a user_ai_credentials y anularlo en users
    IF NEW.gemini_api_key IS NOT NULL AND TRIM(NEW.gemini_api_key) <> '' THEN
        INSERT INTO public.user_ai_credentials (user_id, gemini_api_key, gemini_model, updated_at)
        VALUES (NEW.id, NEW.gemini_api_key, COALESCE(NEW.gemini_model, 'gemini-2.5-flash'), NOW())
        ON CONFLICT (user_id) DO UPDATE SET
            gemini_api_key = EXCLUDED.gemini_api_key,
            gemini_model = COALESCE(EXCLUDED.gemini_model, public.user_ai_credentials.gemini_model),
            updated_at = NOW();
        NEW.gemini_api_key := NULL;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_prevent_user_privilege_escalation ON public.users;
CREATE TRIGGER tr_prevent_user_privilege_escalation
    BEFORE INSERT OR UPDATE ON public.users
    FOR EACH ROW
    EXECUTE FUNCTION public.prevent_user_privilege_escalation();

-- 6. Validación de precios, planes y ciclo de facturación en servidor para payment_transactions (Control 6)
CREATE OR REPLACE FUNCTION public.validate_payment_transaction_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_plan RECORD;
    v_multiplier NUMERIC := 1;
    v_discount NUMERIC := 0;
BEGIN
    IF NEW.plan_id IS NULL OR NEW.plan_id = 'free' THEN
        RAISE EXCEPTION 'Plan inválido para transacción de pago';
    END IF;

    SELECT id, price_cup, price_usd, is_active
    INTO v_plan
    FROM public.subscription_plans
    WHERE id = NEW.plan_id;

    IF NOT FOUND OR COALESCE(v_plan.is_active, false) = false THEN
        RAISE EXCEPTION 'El plan seleccionado no existe o no está activo';
    END IF;

    IF NEW.billing_cycle NOT IN ('monthly', 'semesterly', 'annually') THEN
        RAISE EXCEPTION 'Ciclo de facturación inválido';
    END IF;

    IF NEW.payment_method NOT IN ('transferencia_cup', 'zelle', 'crypto', 'stripe') THEN
        RAISE EXCEPTION 'Método de pago no permitido';
    END IF;

    IF NEW.billing_cycle = 'semesterly' THEN
        v_multiplier := 6;
        v_discount := 0.15;
    ELSIF NEW.billing_cycle = 'annually' THEN
        v_multiplier := 12;
        v_discount := 0.30;
    END IF;

    IF NEW.currency = 'CUP' THEN
        IF COALESCE(v_plan.price_cup, 0) <= 0 THEN
            RAISE EXCEPTION 'El plan no tiene tarifa CUP configurada';
        END IF;
        NEW.amount := ROUND((v_plan.price_cup * v_multiplier) * (1 - v_discount));
    ELSE
        IF COALESCE(NEW.amount, 0) <= 0 THEN
            RAISE EXCEPTION 'El monto de la transacción debe ser mayor que cero';
        END IF;
    END IF;

    NEW.status := 'pending';
    NEW.validated_by := NULL;
    NEW.validated_at := NULL;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_validate_payment_transaction ON public.payment_transactions;
CREATE TRIGGER tr_validate_payment_transaction
    BEFORE INSERT ON public.payment_transactions
    FOR EACH ROW
    EXECUTE FUNCTION public.validate_payment_transaction_insert();

-- 7. Endurecer Storage Buckets y volver privado el bucket receipts (Control 18)
UPDATE storage.buckets
SET public = false,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']
WHERE id = 'receipts';

UPDATE storage.buckets
SET file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']
WHERE id = 'avatars';

UPDATE storage.buckets
SET file_size_limit = 10485760,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
WHERE id = 'products';

DROP POLICY IF EXISTS "Authenticated users can upload receipts" ON storage.objects;
DROP POLICY IF EXISTS "Users can read their own receipts and admins can read all" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete their own receipts" ON storage.objects;

CREATE POLICY "Authenticated users can upload receipts"
    ON storage.objects FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'receipts'
        AND (storage.foldername(name))[1] = 'receipts'
        AND (storage.foldername(name))[2] = (select auth.uid())::text
    );

CREATE POLICY "Users can read their own receipts and admins can read all"
    ON storage.objects FOR SELECT
    TO authenticated
    USING (
        bucket_id = 'receipts'
        AND (
            (storage.foldername(name))[2] = (select auth.uid())::text
            OR owner = (select auth.uid())
            OR public.is_admin_user()
        )
    );

CREATE POLICY "Users can delete their own receipts"
    ON storage.objects FOR DELETE
    TO authenticated
    USING (
        bucket_id = 'receipts'
        AND (
            (storage.foldername(name))[2] = (select auth.uid())::text
            OR owner = (select auth.uid())
            OR public.is_admin_user()
        )
    );

-- 8. Eliminar service_role JWT hardcodeado en funciones cron y usar Supabase Vault (Controles 2, 24)
CREATE OR REPLACE FUNCTION public.trigger_cron_sequence_generator()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_service_key TEXT;
    v_base_url TEXT := 'https://auehpfkkcvgdjsbyioya.supabase.co';
BEGIN
    IF pg_try_advisory_xact_lock(746391) THEN
        IF EXISTS (
            SELECT 1 FROM public.catalogs
            WHERE is_active = true AND (is_sequence_scheduled = true OR is_individual_scheduled = true)
        ) THEN
            SELECT decrypted_secret
            INTO v_service_key
            FROM vault.decrypted_secrets
            WHERE name = 'supabase_service_role_key'
            LIMIT 1;

            IF v_service_key IS NULL OR TRIM(v_service_key) = '' THEN
                RAISE WARNING 'Falta el secreto supabase_service_role_key en Vault para trigger_cron_sequence_generator';
                RETURN;
            END IF;

            PERFORM net.http_post(
                url := v_base_url || '/functions/v1/cron-sequence-generator',
                headers := jsonb_build_object(
                    'Content-Type', 'application/json',
                    'Authorization', 'Bearer ' || v_service_key
                ),
                body := '{}'::jsonb
            );
        END IF;
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.trigger_cron_message_sender()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_service_key TEXT;
    v_base_url TEXT := 'https://auehpfkkcvgdjsbyioya.supabase.co';
BEGIN
    IF pg_try_advisory_xact_lock(746392) THEN
        IF EXISTS (
            SELECT 1 FROM public.wa_message_queue
            WHERE status = 'pending' AND scheduled_at <= now()
        ) THEN
            SELECT decrypted_secret
            INTO v_service_key
            FROM vault.decrypted_secrets
            WHERE name = 'supabase_service_role_key'
            LIMIT 1;

            IF v_service_key IS NULL OR TRIM(v_service_key) = '' THEN
                RAISE WARNING 'Falta el secreto supabase_service_role_key en Vault para trigger_cron_message_sender';
                RETURN;
            END IF;

            PERFORM net.http_post(
                url := v_base_url || '/functions/v1/cron-message-sender',
                headers := jsonb_build_object(
                    'Content-Type', 'application/json',
                    'Authorization', 'Bearer ' || v_service_key
                ),
                body := '{}'::jsonb
            );
        END IF;
    END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.trigger_cron_sequence_generator() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.trigger_cron_message_sender() FROM PUBLIC, anon, authenticated;

-- 9. Recargar esquema PostgREST
NOTIFY pgrst, 'reload schema';
