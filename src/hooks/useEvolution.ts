import { useCallback, useEffect, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { useAuthStore } from '../store/authStore';
import { useEvolutionStore } from '../store/evolutionStore';
import { toast } from 'react-hot-toast';

import { callEvolutionProxy } from '../lib/api';

export const useEvolution = (catalogId?: string) => {
  const { user } = useAuthStore();
  const { 
    instances, 
    loading, 
    availableServers, 
    setInstance, 
    setLoading, 
    setAvailableServers 
  } = useEvolutionStore();
  
  const key = catalogId || 'global';
  const instance = instances[key] || null;

  // Ref para evitar ciclos de renderizado con checkStatus
  const isCheckingStatus = useRef(false);

  const fetchServers = useCallback(async (force = false) => {
    if (availableServers.length > 0 && !force) return availableServers;
    try {
      const { data } = await supabase.from('available_evolution_servers').select('*');
      if (data) {
        setAvailableServers(data);
        return data;
      }
    } catch (err) {
      console.error('Error fetching servers:', err);
    }
    return availableServers;
  }, [availableServers, setAvailableServers]);

  const isLocalBridgeServer = useCallback((serverId?: string | null) => {
    if (!serverId) return false;
    return Boolean(availableServers.find((s) => s.id === serverId)?.is_local_bridge);
  }, [availableServers]);

  const fetchLocalInstance = useCallback(async (force = false) => {
    if (!user?.id) return;
    if (instance && !force) return;
    
    try {
      let query = supabase
        .from('evolution_instances')
        .select('*')
        .eq('user_id', user.id);
      
      if (catalogId) {
        query = query.eq('catalog_id', catalogId);
      } else {
        query = query.is('catalog_id', null);
      }

      const { data, error } = await query.maybeSingle();
      if (error && error.code !== 'PGRST116') throw error;
      
      setInstance(key, data || null);
    } catch (err) {
      console.error('Error fetching local instance:', err);
    }
  }, [user?.id, catalogId, key, instance, setInstance]);

  const callProxy = useCallback(async (serverId: string, endpoint: string, method: string = 'GET', body: any = null, instanceName: string | null = null) => {
    return callEvolutionProxy(serverId, endpoint, method, body, instanceName);
  }, []);

  const createInstance = async (name: string, serverId: string) => {
    if (!user || !serverId) return;
    setLoading(true);
    try {
      const cleanName = name.trim().replace(/\s+/g, '_');
      const instanceToken = catalogId ? `${user.id.slice(0, 8)}_${catalogId.slice(0, 8)}` : user.id;

      let data;
      try {
        data = await callProxy(serverId, '/instance/create', 'POST', {
          instanceName: cleanName,
          token: instanceToken,
          qrcode: true,
          integration: 'WHATSAPP-BAILEYS'
        });
      } catch (err: any) {
        const isAlreadyInUse = err.message?.includes('403') || err.message?.includes('already in use');
        
        if (isAlreadyInUse) {
          // La instancia ya existe en Evolution API. Intentar conectarse a ella directamente.
          console.log(`Instancia "${cleanName}" ya existe. Intentando conectar a la existente...`);
          try {
            const connectData = await callProxy(serverId, '/instance/connect', 'GET', null, cleanName);
            // Si la conexión funciona, usar los datos existentes
            data = { instance: { instanceName: cleanName }, hash: instanceToken };
            toast.success('Instancia existente recuperada. Escanea el QR para conectar.');
          } catch (connectErr) {
            console.warn('No se pudo conectar a la instancia existente, intentando recrear...', connectErr);
            // Solo si conectar falla, intentar delete + create
            await callProxy(serverId, `/instance/delete`, 'DELETE', null, cleanName).catch(() => {});
            // Esperar un momento para que el servidor se estabilice
            await new Promise(r => setTimeout(r, 2000));
            data = await callProxy(serverId, '/instance/create', 'POST', {
              instanceName: cleanName,
              token: instanceToken,
              qrcode: true,
              integration: 'WHATSAPP-BAILEYS'
            });
          }
        } else {
          // Error diferente (timeout, 502, etc): intentar delete + create como fallback
          console.warn('Intento de recreación por error:', err);
          await callProxy(serverId, `/instance/delete`, 'DELETE', null, cleanName).catch(() => {});
          await new Promise(r => setTimeout(r, 2000));
          data = await callProxy(serverId, '/instance/create', 'POST', {
            instanceName: cleanName,
            token: instanceToken,
            qrcode: true,
            integration: 'WHATSAPP-BAILEYS'
          });
        }
      }

      const apiKey = data?.hash || data?.instance?.token || data?.apikey;
      if (!apiKey) throw new Error('No se recibió la API Key del servidor');

      const upsertData: any = {
        user_id: user.id,
        catalog_id: catalogId || null,
        name: cleanName,
        instance_key: typeof apiKey === 'string' ? apiKey : apiKey.apikey,
        status: 'pending',
        server_id: serverId
      };

      if (instance?.id) upsertData.id = instance.id;

      const { data: dbData, error: dbError } = await supabase
        .from('evolution_instances')
        .upsert([upsertData], { onConflict: 'instance_key' })
        .select()
        .single();

      if (dbError) throw dbError;
      setInstance(key, dbData);
      toast.success('Instancia lista');
    } catch (err: any) {
      toast.error(`Error: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const linkLocalBridgeInstance = async (serverId: string, instanceName: string, connectionStatus?: string) => {
    if (!user || !serverId || !instanceName.trim()) return;
    setLoading(true);
    try {
      const cleanName = instanceName.trim();
      const instanceKey = `local_bridge:${cleanName}:${catalogId || 'global'}`;
      const status = connectionStatus === 'open' ? 'connected' : 'pending';

      const upsertData: any = {
        user_id: user.id,
        catalog_id: catalogId || null,
        name: cleanName,
        instance_key: instanceKey,
        status,
        server_id: serverId,
        updated_at: new Date().toISOString(),
      };

      if (instance?.id) upsertData.id = instance.id;

      const { data: dbData, error: dbError } = await supabase
        .from('evolution_instances')
        .upsert([upsertData], { onConflict: 'instance_key' })
        .select()
        .single();

      if (dbError) throw dbError;
      setInstance(key, dbData);
      toast.success(`Instancia local "${cleanName}" vinculada a esta tienda`);
    } catch (err: any) {
      toast.error(`Error al vincular instancia local: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const getQR = async () => {
    if (!instance?.server_id || !instance?.name) return;
    try {
      const data = await callProxy(instance.server_id, '/instance/connect', 'GET', null, instance.name);
      if (data.base64) {
        setInstance(key, { ...instance, qrcode: data.base64 });
      }
    } catch (err) {
      console.error('QR Error:', err);
    }
  };

  const getPairingCode = async (phoneNumber: string) => {
    if (!instance?.server_id || !instance?.name) return;
    setLoading(true);
    try {
      const cleanPhone = phoneNumber.replace(/\D/g, '');
      await callProxy(instance.server_id, `/instance/logout`, 'DELETE', null, instance.name).catch(() => {});
      await new Promise(r => setTimeout(r, 1000));

      const data = await callProxy(instance.server_id, `/instance/connect`, 'GET', null, `${instance.name}?number=${cleanPhone}`);
      const code = data.pairingCode || data.code;
      if (code) {
        setInstance(key, { ...instance, pairing_code: code, qrcode: null });
        toast.success('Código generado');
      }
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  const disconnectInstance = async () => {
    if (!instance?.server_id || !instance?.id) return;
    setLoading(true);
    try {
      const isLocal = isLocalBridgeServer(instance.server_id);
      if (!isLocal) {
        await callProxy(instance.server_id, `/instance/logout`, 'DELETE', null, instance.name).catch(() => {});
        await callProxy(instance.server_id, `/instance/delete`, 'DELETE', null, instance.name).catch(() => {});
      }

      const { error: dbError } = await supabase
        .from('evolution_instances')
        .delete()
        .eq('id', instance.id);

      if (dbError) throw dbError;

      setInstance(key, null);
      toast.success(isLocal ? 'Instancia local desvinculada de esta tienda' : 'Desconectado');
    } catch (err: any) {
      console.error('Error al desconectar instancia:', err);
      toast.error(err.message || 'Error al eliminar la instancia de la base de datos');
    } finally {
      setLoading(false);
    }
  };

  const checkStatus = useCallback(async () => {
    if (!instance?.server_id || !instance?.name || isCheckingStatus.current) return;
    isCheckingStatus.current = true;
    try {
      if (isLocalBridgeServer(instance.server_id)) {
        const freshServers = await fetchServers(true);
        const srv = (freshServers || []).find((s: any) => s.id === instance.server_id);
        const conn = srv?.bridge_metadata?.connection_status;
        const newStatus = conn === 'open' ? 'connected' : 'pending';
        if (newStatus !== instance.status) {
          await supabase.from('evolution_instances').update({ status: newStatus }).eq('id', instance.id);
          setInstance(key, { ...instance, status: newStatus as any });
        }
        return;
      }

      const data = await callProxy(instance.server_id, '/instance/connectionState', 'GET', null, instance.name);
      const newStatus = data.instance?.state === 'open' ? 'connected' : 'pending';
      
      if (newStatus !== instance.status) {
        await supabase.from('evolution_instances').update({ status: newStatus }).eq('id', instance.id);
        setInstance(key, { ...instance, status: newStatus as any });
      }
    } catch (err) {
      console.error('Status Error:', err);
    } finally {
      isCheckingStatus.current = false;
    }
  }, [instance, key, callProxy, setInstance, isLocalBridgeServer, fetchServers]);

  useEffect(() => {
    fetchLocalInstance();
    fetchServers();
  }, [fetchLocalInstance, fetchServers]);

  return { 
    instance, 
    loading, 
    availableServers, 
    isLocalBridgeServer,
    createInstance, 
    linkLocalBridgeInstance,
    getQR, 
    getPairingCode, 
    disconnectInstance, 
    checkStatus, 
    refresh: () => fetchLocalInstance(true) 
  };
};
