import { create } from 'zustand';
import { toast } from 'react-hot-toast';
import { supabase } from '../lib/supabase';
import { ADS_SELECT, clearActiveAdsCache, normalizeAdRow } from '../lib/ads';
import type { Ad, AdFormInput } from '../types/ad';

const MIGRATION_HINT =
  'Falta aplicar la migración supabase/migrations/20261202140000_create_ads_system.sql en Supabase.';

const formatAdSupabaseError = (error: any, fallback: string): string => {
  const code = error?.code ? String(error.code) : '';
  const message = error?.message ? String(error.message) : '';
  if (
    code === '42P01' ||
    code === 'PGRST205' ||
    /relation\s+"?(?:public\.)?ads"?\s+does not exist/i.test(message) ||
    /could not find the table\s+'public\.ads'/i.test(message)
  ) {
    return MIGRATION_HINT;
  }
  return message || fallback;
};

interface AdminAdState {
  ads: Ad[];
  loading: boolean;
  saving: boolean;
  error: string | null;
  fetchAdminAds: () => Promise<void>;
  createAd: (input: AdFormInput, userId?: string | null) => Promise<Ad | null>;
  createAdsBulk: (inputs: AdFormInput[], userId?: string | null) => Promise<Ad[]>;
  updateAd: (id: string, input: AdFormInput) => Promise<Ad | null>;
  toggleAdActive: (id: string, isActive: boolean) => Promise<boolean>;
  deleteAd: (id: string) => Promise<boolean>;
  resetMetrics: (id: string) => Promise<boolean>;
}

export const useAdminAdStore = create<AdminAdState>((set, get) => ({
  ads: [],
  loading: false,
  saving: false,
  error: null,

  fetchAdminAds: async () => {
    set({ loading: true, error: null });
    try {
      const { data, error } = await supabase
        .from('ads')
        .select(ADS_SELECT)
        .order('priority', { ascending: false })
        .order('created_at', { ascending: false });

      if (error) throw error;
      set({ ads: (data || []).map(normalizeAdRow), loading: false });
    } catch (err: any) {
      const msg = formatAdSupabaseError(err, 'No se pudieron cargar los anuncios');
      set({ error: msg, loading: false });
    }
  },

  createAd: async (input, userId) => {
    set({ saving: true, error: null });
    try {
      const payload = {
        ...input,
        created_by: userId || null,
      };
      const { data, error } = await supabase
        .from('ads')
        .insert([payload])
        .select(ADS_SELECT)
        .single();

      if (error) throw error;

      const created = normalizeAdRow(data);
      clearActiveAdsCache();
      set({
        ads: [created, ...get().ads].sort(
          (a, b) =>
            (b.priority ?? 0) - (a.priority ?? 0) ||
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        ),
        saving: false,
      });
      toast.success('Anuncio creado correctamente');
      return created;
    } catch (err: any) {
      const msg = formatAdSupabaseError(err, 'No se pudo crear el anuncio');
      set({ error: msg, saving: false });
      toast.error(msg);
      return null;
    }
  },

  createAdsBulk: async (inputs, userId) => {
    if (inputs.length === 0) return [];
    set({ saving: true, error: null });
    try {
      const payloads = inputs.map((input) => ({
        ...input,
        created_by: userId || null,
      }));
      const { data, error } = await supabase
        .from('ads')
        .insert(payloads)
        .select(ADS_SELECT);

      if (error) throw error;

      const created = (data || []).map(normalizeAdRow);
      clearActiveAdsCache();
      set({
        ads: [...created, ...get().ads].sort(
          (a, b) =>
            (b.priority ?? 0) - (a.priority ?? 0) ||
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        ),
        saving: false,
      });
      toast.success(
        created.length === 1
          ? 'Anuncio creado correctamente'
          : `${created.length} anuncios agregados al sistema`
      );
      return created;
    } catch (err: any) {
      const msg = formatAdSupabaseError(err, 'No se pudieron crear los anuncios');
      set({ error: msg, saving: false });
      toast.error(msg);
      return [];
    }
  },

  updateAd: async (id, input) => {
    set({ saving: true, error: null });
    try {
      const { data, error } = await supabase
        .from('ads')
        .update(input)
        .eq('id', id)
        .select(ADS_SELECT)
        .single();

      if (error) throw error;

      const updated = normalizeAdRow(data);
      clearActiveAdsCache();
      set({
        ads: get()
          .ads.map((item) => (item.id === id ? updated : item))
          .sort(
            (a, b) =>
              (b.priority ?? 0) - (a.priority ?? 0) ||
              new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
          ),
        saving: false,
      });
      toast.success('Anuncio actualizado');
      return updated;
    } catch (err: any) {
      const msg = formatAdSupabaseError(err, 'No se pudo actualizar el anuncio');
      set({ error: msg, saving: false });
      toast.error(msg);
      return null;
    }
  },

  toggleAdActive: async (id, isActive) => {
    try {
      const { data, error } = await supabase
        .from('ads')
        .update({ is_active: isActive })
        .eq('id', id)
        .select(ADS_SELECT)
        .single();

      if (error) throw error;

      const updated = normalizeAdRow(data);
      clearActiveAdsCache();
      set({
        ads: get().ads.map((item) => (item.id === id ? updated : item)),
      });
      toast.success(isActive ? 'Anuncio activado' : 'Anuncio pausado');
      return true;
    } catch (err: any) {
      const msg = formatAdSupabaseError(err, 'No se pudo cambiar el estado del anuncio');
      toast.error(msg);
      return false;
    }
  },

  deleteAd: async (id) => {
    try {
      const { error } = await supabase.from('ads').delete().eq('id', id);
      if (error) throw error;

      clearActiveAdsCache();
      set({ ads: get().ads.filter((item) => item.id !== id) });
      toast.success('Anuncio eliminado');
      return true;
    } catch (err: any) {
      const msg = formatAdSupabaseError(err, 'No se pudo eliminar el anuncio');
      toast.error(msg);
      return false;
    }
  },

  resetMetrics: async (id) => {
    try {
      const { error } = await supabase.rpc('reset_ad_metrics', { p_ad_id: id });
      if (error) throw error;

      clearActiveAdsCache();
      set({
        ads: get().ads.map((item) =>
          item.id === id ? { ...item, impressions_count: 0, clicks_count: 0 } : item
        ),
      });
      toast.success('Métricas reiniciadas');
      return true;
    } catch (err: any) {
      const msg = formatAdSupabaseError(err, 'No se pudieron reiniciar las métricas');
      toast.error(msg);
      return false;
    }
  },
}));
