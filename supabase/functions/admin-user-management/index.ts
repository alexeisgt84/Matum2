import { createClient } from "jsr:@supabase/supabase-js@2";
import { getCorsHeaders, handleCorsPreflight } from "../_shared/cors.ts";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

class HttpError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req, 'POST, OPTIONS');
  if (preflight) return preflight;

  const corsHeaders = getCorsHeaders(req, 'POST, OPTIONS');

  try {
    if (req.method !== 'POST') {
      throw new HttpError(405, 'Método no permitido.');
    }

    const authHeader = req.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new HttpError(401, 'Sesión no encontrada. Por favor, inicia sesión nuevamente.');
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token || token.split('.').length !== 3) {
      throw new HttpError(401, 'Sesión inválida o expirada. Por favor, cierra sesión e inicia sesión nuevamente.');
    }

    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );

    const { data: { user: adminUser }, error: authError } = await supabaseAdmin.auth.getUser(token);

    if (authError || !adminUser) {
      console.error('Auth Error in admin-user-management:', authError?.message);
      throw new HttpError(401, 'Tu sesión ha expirado. Por favor, cierra sesión e inicia sesión nuevamente.');
    }

    // Verificar rol admin en la tabla de perfiles
    const { data: profile, error: profileError } = await supabaseAdmin
      .from('users')
      .select('role')
      .eq('id', adminUser.id)
      .single();

    if (profileError) {
      console.error('Profile Query Error:', profileError.message);
      throw new HttpError(403, 'No se pudo verificar el rol de administrador.');
    }

    if (profile?.role !== 'admin') {
      console.warn('Unauthorized admin access attempt by:', adminUser.id);
      await supabaseAdmin.from('security_audit_logs').insert({
        actor_id: adminUser.id,
        action: 'admin_access_denied',
        target_type: 'admin_user_management',
      }).then(() => {}, () => {});
      throw new HttpError(403, 'Acceso denegado: solo los administradores pueden realizar esta acción.');
    }

    const { action, userId, password } = await req.json();

    if (typeof userId !== 'string' || !UUID_RE.test(userId.trim())) {
      throw new HttpError(400, 'El ID de usuario debe ser un UUID válido.');
    }
    const cleanUserId = userId.trim();

    let result;

    if (action === 'delete_user') {
      if (cleanUserId === adminUser.id) {
        throw new HttpError(400, 'No puedes eliminar tu propia cuenta de administrador.');
      }

      const { error: deleteAuthError } = await supabaseAdmin.auth.admin.deleteUser(cleanUserId);
      if (deleteAuthError) {
        console.error('Delete Auth User Error:', deleteAuthError.message);
        throw new HttpError(deleteAuthError.status || 400, 'No se pudo eliminar el usuario.');
      }

      await supabaseAdmin.from('users').delete().eq('id', cleanUserId);

      await supabaseAdmin.from('security_audit_logs').insert({
        actor_id: adminUser.id,
        action: 'admin_delete_user',
        target_type: 'user',
        target_id: cleanUserId,
      }).then(() => {}, () => {});

      result = { message: 'Usuario eliminado correctamente' };
    } else if (action === 'change_password') {
      if (typeof password !== 'string' || password.length < 8) {
        throw new HttpError(400, 'La contraseña debe tener al menos 8 caracteres.');
      }

      const { data, error: updateError } = await supabaseAdmin.auth.admin.updateUserById(
        cleanUserId,
        { password }
      );

      if (updateError) {
        console.error('Update Password Error:', updateError.message);
        throw new HttpError(updateError.status || 400, 'No se pudo actualizar la contraseña.');
      }

      await supabaseAdmin.from('security_audit_logs').insert({
        actor_id: adminUser.id,
        action: 'admin_change_password',
        target_type: 'user',
        target_id: cleanUserId,
      }).then(() => {}, () => {});

      result = { message: 'Contraseña actualizada correctamente', user: data.user ? { id: data.user.id } : null };
    } else {
      throw new HttpError(400, 'Acción no válida.');
    }

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    });
  } catch (error: any) {
    if (error instanceof HttpError) {
      return new Response(JSON.stringify({ error: error.message }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: error.status,
      });
    }

    console.error('Admin Management Unexpected Error:', error?.message || error);
    return new Response(JSON.stringify({
      error: 'Error inesperado en la gestión de usuarios.',
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    });
  }
});
