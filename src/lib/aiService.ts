import { supabase } from './supabase';

/**
 * Convierte un objeto File o Blob en una cadena Base64 limpia (sin el prefijo del tipo de contenido)
 */
export const fileToBase64 = (file: File | Blob): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const base64String = reader.result as string;
      const parts = base64String.split(',');
      const cleanBase64 = parts.length > 1 ? parts[1] : parts[0];
      resolve(cleanBase64);
    };
    reader.onerror = (error) => {
      reject(error);
    };
    reader.readAsDataURL(file);
  });
};

export class AIAnalysisError extends Error {
  code?: string;
  title?: string;
  details?: string;

  constructor(message: string, options?: { code?: string; title?: string; details?: string }) {
    super(message);
    this.name = 'AIAnalysisError';
    this.code = options?.code;
    this.title = options?.title;
    this.details = options?.details;
  }
}

export interface AIAnalysisResult {
  title: string;
  description: string;
  details_and_dimensions?: string;
  care_and_maintenance?: string;
  price?: number | null;
  currency?: 'USD' | 'CUP';
}

export interface AIAnalysisContext {
  name?: string | null;
  description?: string | null;
  details_and_dimensions?: string | null;
  care_and_maintenance?: string | null;
  price?: number | string | null;
  currency?: string | null;
}

/**
 * Invoca la Edge Function de Supabase para analizar e investigar el producto con IA y búsqueda en internet.
 * Funciona tanto con imagen como a partir de su nombre y especificaciones.
 */
export const analyzeProductImage = async (
  file?: File | Blob | null,
  context?: AIAnalysisContext
): Promise<AIAnalysisResult> => {
  try {
    let base64Image: string | null = null;
    let mimeType = 'image/jpeg';

    if (file) {
      base64Image = await fileToBase64(file);
      mimeType = file.type || 'image/jpeg';
    }

    // Combinar notas y especificaciones si vienen en campos separados
    const combinedInfoParts = [
      context?.description ? `Descripción / notas previas: ${context.description}` : null,
      context?.details_and_dimensions ? `Detalles y dimensiones previos: ${context.details_and_dimensions}` : null,
      context?.care_and_maintenance ? `Cuidado y mantenimiento previos: ${context.care_and_maintenance}` : null,
    ].filter(Boolean);

    const productInfo = combinedInfoParts.join('\n\n');

    const { data, error } = await supabase.functions.invoke('analyze-image-gemini', {
      body: { 
        image: base64Image, 
        mimeType,
        productName: context?.name || '',
        productInfo,
        price: context?.price || null,
        currency: context?.currency || 'USD',
      }
    });

    if (error) {
      console.error("Error al invocar analyze-image-gemini:", error);
      let errorMessage = 'No se pudo completar la solicitud con la Inteligencia Artificial.';
      let errorCode: string | undefined;
      let errorTitle: string | undefined;
      let errorDetails: string | undefined;

      if (error.context && typeof error.context.json === 'function') {
        try {
          const errorBody = await error.context.json();
          errorCode = errorBody?.error || undefined;
          errorTitle = errorBody?.title || undefined;
          errorDetails = errorBody?.details || undefined;
          if (errorBody?.message) {
            errorMessage = errorBody.message;
          }
        } catch {
          const status = (error.context as { status?: number })?.status;
          if (status === 504) {
            errorTitle = 'Tiempo de espera agotado';
            errorMessage = 'El servidor de IA tardó demasiado en responder (HTTP 504). Intenta de nuevo en unos momentos o prueba otro modelo en tu perfil.';
          } else if (status) {
            errorMessage = `El servidor de IA devolvió un error inesperado (HTTP ${status}).`;
          }
        }
      } else if (error.message) {
        if (error.message.includes('Failed to send a request to the Edge Function')) {
          errorTitle = 'Error de conexión con la Edge Function';
          errorMessage = 'No se pudo conectar con el servicio de IA o la petición superó el tiempo de espera. Verifica tu conexión a internet e intenta nuevamente.';
        } else {
          errorMessage = error.message;
        }
      }

      throw new AIAnalysisError(errorMessage, {
        code: errorCode,
        title: errorTitle,
        details: errorDetails,
      });
    }

    if (!data || !data.title) {
      throw new AIAnalysisError('La IA respondió, pero no devolvió el formato esperado para completar el producto.', {
        code: 'INVALID_RESPONSE',
        title: 'Respuesta inválida de la IA',
      });
    }

    return {
      title: data.title,
      description: data.description || '',
      details_and_dimensions: data.details_and_dimensions || '',
      care_and_maintenance: data.care_and_maintenance || '',
      price: data.price,
      currency: data.currency
    };
  } catch (err: any) {
    console.error("Error en analyzeProductImage:", err);
    throw err;
  }
};

export interface CategorizeAssignment {
  productId: string;
  productName: string;
  categoryId?: number;
  categoryName: string;
  icon: string;
  source: 'catalog' | 'other_store' | 'new';
}

export interface CategorizeProductsResult {
  totalUncategorized: number;
  categorizedCount: number;
  createdCategoriesCount: number;
  reusedCatalogCategoriesCount: number;
  reusedOtherStoreCategoriesCount: number;
  createdNewCategoriesCount: number;
  createdCategories: Array<{
    id?: number;
    name: string;
    icon: string;
    source: 'other_store' | 'new';
  }>;
  assignments: CategorizeAssignment[];
  dryRun: boolean;
}

export interface CategorizeProductsOptions {
  dryRun?: boolean;
  productIds?: string[];
}

async function extractEdgeFunctionErrorMessage(error: any, fallback: string): Promise<string> {
  if (error?.context && typeof error.context.json === 'function') {
    try {
      const errorBody = await error.context.json();
      const serverMessage = errorBody?.message || '';
      const serverError = errorBody?.error || '';
      if (serverError) {
        return `[${serverError}] ${serverMessage}`.trim();
      }
      if (serverMessage) return serverMessage;
    } catch {
      // Si no se puede parsear JSON, usar el fallback
    }
  }
  return error?.message || fallback;
}

/**
 * Categoriza con IA los productos sin categoría de un catálogo determinado.
 * Prioriza categorías ya existentes en el catálogo, luego categorías existentes en otras tiendas
 * y crea nuevas categorías únicamente en última instancia.
 */
export const categorizeUncategorizedProducts = async (
  catalogId: string,
  options?: CategorizeProductsOptions
): Promise<CategorizeProductsResult> => {
  if (!catalogId || !catalogId.trim()) {
    throw new Error('Se requiere un ID de catálogo válido.');
  }

  const { data, error } = await supabase.functions.invoke('categorize-catalog-products', {
    body: {
      catalogId: catalogId.trim(),
      dryRun: Boolean(options?.dryRun),
      productIds: options?.productIds,
    },
  });

  if (error) {
    console.error('Error al invocar categorize-catalog-products:', error);
    const errorMessage = await extractEdgeFunctionErrorMessage(
      error,
      'Error al categorizar productos con Inteligencia Artificial.'
    );
    throw new Error(errorMessage);
  }

  if (!data || typeof data.categorizedCount !== 'number') {
    throw new Error('La IA no devolvió una respuesta válida de categorización.');
  }

  return data as CategorizeProductsResult;
};

/**
 * Realiza un test de conexión ultra liviano con la Edge Function para validar la clave API y modelo seleccionados
 */
export const validateGeminiConfiguration = async (): Promise<{ success: boolean; error?: string }> => {
  try {
    const { data, error } = await supabase.functions.invoke('analyze-image-gemini', {
      body: { 
        testConnection: true
      }
    });

    if (error) {
      console.error("Error al invocar analyze-image-gemini (test):", error);
      const errorMessage = await extractEdgeFunctionErrorMessage(
        error,
        'Error al conectar con la Inteligencia Artificial.'
      );
      return { success: false, error: errorMessage };
    }

    return { success: !!data?.success };
  } catch (err: any) {
    console.error("Error en validateGeminiConfiguration:", err);
    return { success: false, error: err.message || 'Error de red' };
  }
};
