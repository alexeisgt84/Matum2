import { useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import type { Category, CategoryForm } from '../types/category';
import { toast } from 'react-hot-toast';
import {
  isOffline,
  isNetworkError,
  saveCatalogCategoriesToCache,
  getCatalogCategoriesFromCache,
} from '../lib/offlineCache';

export const useCategories = (catalogId?: string) => {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(false);

  const getCategories = useCallback(async () => {
    if (!catalogId) return;

    const cached = await getCatalogCategoriesFromCache(catalogId);
    if (cached && cached.length > 0) {
      setCategories(cached);
    }

    if (isOffline()) {
      setLoading(false);
      return;
    }

    setLoading(!cached || cached.length === 0);
    try {
      const { data, error } = await supabase
        .from('categories')
        .select('*')
        .eq('catalog_id', catalogId)
        .order('display_order', { ascending: true });

      if (error) throw error;
      const cats = data || [];
      setCategories(cats);
      await saveCatalogCategoriesToCache(catalogId, cats);
    } catch (err: any) {
      if (cached) {
        setCategories(cached);
      }
      console.error('Error al cargar categorías:', err);
      if (!isNetworkError(err)) {
        toast.error('Error al cargar categorías: ' + err.message);
      }
    } finally {
      setLoading(false);
    }
  }, [catalogId]);

  const saveCategory = async (form: CategoryForm, id?: number): Promise<Category | null> => {
    if (!catalogId) return null;
    setLoading(true);
    try {
      const categoryData = {
        name: form.name.trim(),
        icon: form.icon?.trim() || null,
        catalog_id: catalogId,
        is_active: form.is_active !== undefined ? form.is_active : true,
      };

      let result: Category | null = null;

      if (id) {
        const { data, error } = await supabase
          .from('categories')
          .update(categoryData)
          .eq('id', id)
          .select()
          .single();
        if (error) throw error;
        result = data;

        const updated = categories.map((c) => (c.id === id ? result! : c));
        setCategories(updated);
        await saveCatalogCategoriesToCache(catalogId, updated);
        toast.success('Categoría actualizada');
      } else {
        const lastOrder =
          categories.length > 0 ? Math.max(...categories.map((c) => c.display_order)) : 0;

        const { data, error } = await supabase
          .from('categories')
          .insert([
            {
              ...categoryData,
              display_order: lastOrder + 1,
            },
          ])
          .select()
          .single();
        if (error) throw error;
        result = data;

        const updated = [...categories, result!];
        setCategories(updated);
        await saveCatalogCategoriesToCache(catalogId, updated);
        toast.success('Categoría creada');
      }

      return result;
    } catch (err: any) {
      console.error('Error al guardar categoría:', err);
      toast.error('Error al guardar: ' + (err.message || 'Error desconocido'));
      return null;
    } finally {
      setLoading(false);
    }
  };

  const updateCategoriesOrder = async (newCategories: Category[]) => {
    const oldCategories = [...categories];
    const reorderedCategories = newCategories.map((c, index) => ({
      ...c,
      display_order: index,
    }));
    setCategories(reorderedCategories);

    try {
      const updates = reorderedCategories.map((c) => ({
        id: c.id,
        catalog_id: catalogId!,
        name: c.name,
        icon: c.icon,
        display_order: c.display_order,
        is_active: c.is_active,
      }));

      const { error } = await supabase.from('categories').upsert(updates);
      if (error) throw error;
      if (catalogId) {
        await saveCatalogCategoriesToCache(catalogId, reorderedCategories);
      }
    } catch (err: any) {
      console.error('Error al ordenar categorías:', err);
      setCategories(oldCategories);
      toast.error('Error al guardar el orden de categorías');
    }
  };

  const deleteCategory = async (id: number) => {
    setLoading(true);
    try {
      const { error } = await supabase.from('categories').delete().eq('id', id);

      if (error) throw error;

      const updated = categories.filter((c) => c.id !== id);
      setCategories(updated);
      if (catalogId) {
        await saveCatalogCategoriesToCache(catalogId, updated);
      }
      toast.success('Categoría eliminada');
      return true;
    } catch (err: any) {
      console.error('Error al eliminar categoría:', err);
      toast.error('Error al eliminar: ' + err.message);
      return false;
    } finally {
      setLoading(false);
    }
  };

  return {
    categories,
    loading,
    getCategories,
    saveCategory,
    deleteCategory,
    updateCategoriesOrder,
  };
};
