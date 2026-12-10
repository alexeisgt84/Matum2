-- 1. Nuevas columnas en evolution_servers para nodo puente local
ALTER TABLE public.evolution_servers
  ADD COLUMN IF NOT EXISTS is_local_bridge boolean NOT NULL DEFAULT false;

ALTER TABLE public.evolution_servers
  ADD COLUMN IF NOT EXISTS bridge_metadata jsonb NOT NULL DEFAULT '{}'::jsonb;

-- 2. Recrear vista available_evolution_servers con security_invoker y visibilidad solo admin para nodos locales
CREATE OR REPLACE VIEW public.available_evolution_servers
WITH (security_invoker = true) AS
SELECT
  s.id,
  s.name,
  s.capacity_limit,
  (
    SELECT count(*) AS count
    FROM public.evolution_instances i
    WHERE i.server_id = s.id
      AND i.status = 'connected'::public.instance_status
  ) AS active_instances,
  s.is_local_bridge,
  s.bridge_metadata
FROM public.evolution_servers s
WHERE s.is_active = true
  AND (
    s.is_local_bridge = false
    OR EXISTS (
      SELECT 1
      FROM public.users u
      WHERE u.id = (SELECT auth.uid())
        AND u.role = 'admin'::public.user_role
    )
  );

GRANT SELECT ON public.available_evolution_servers TO authenticated;

-- 3. Nueva tabla public.evolution_bridge_groups
CREATE TABLE IF NOT EXISTS public.evolution_bridge_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  server_id uuid NOT NULL REFERENCES public.evolution_servers(id) ON DELETE CASCADE,
  instance_name text NOT NULL,
  group_jid text NOT NULL,
  subject text NOT NULL,
  size integer DEFAULT 0,
  picture_url text,
  synced_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT evolution_bridge_groups_unique UNIQUE (server_id, instance_name, group_jid)
);

CREATE INDEX IF NOT EXISTS idx_evolution_bridge_groups_server_instance
  ON public.evolution_bridge_groups (server_id, instance_name);

ALTER TABLE public.evolution_bridge_groups ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.evolution_bridge_groups TO authenticated;

DROP POLICY IF EXISTS "Admins can manage evolution_bridge_groups" ON public.evolution_bridge_groups;
CREATE POLICY "Admins can manage evolution_bridge_groups"
  ON public.evolution_bridge_groups
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.users
      WHERE users.id = (SELECT auth.uid())
        AND users.role = 'admin'::public.user_role
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.users
      WHERE users.id = (SELECT auth.uid())
        AND users.role = 'admin'::public.user_role
    )
  );

-- 4. Corregir índice único en whatsapp_groups para permitir vincular el mismo grupo en múltiples tiendas
ALTER TABLE public.whatsapp_groups
  DROP CONSTRAINT IF EXISTS whatsapp_groups_user_id_group_jid_key;

DROP INDEX IF EXISTS public.whatsapp_groups_user_id_group_jid_key;

CREATE UNIQUE INDEX IF NOT EXISTS whatsapp_groups_user_catalog_group_key
  ON public.whatsapp_groups (user_id, catalog_id, group_jid);

-- 5. Registrar el nodo puente local de forma idempotente (sin guardar API key real)
INSERT INTO public.evolution_servers (
  name,
  url,
  api_key,
  is_active,
  is_local_bridge,
  capacity_limit,
  bridge_metadata
)
SELECT
  'Evolution Local (Matum)',
  'local://evolution-bridge',
  'local-bridge-managed',
  true,
  true,
  100,
  '{"instance_name":"Matum","connection_status":"open","owner_jid":"5350762889@s.whatsapp.net","profile_name":"Eko&Mile"}'::jsonb
WHERE NOT EXISTS (
  SELECT 1 FROM public.evolution_servers WHERE is_local_bridge = true
);
