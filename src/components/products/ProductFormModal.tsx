import React, { useState, useEffect, useRef } from 'react';
import { BottomSheet } from '../ui/BottomSheet';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import type { Product, ProductForm } from '../../types/product';
import type { Category } from '../../types/category';
import { Save, Tag, Send, Coins, Sparkles, Crown, Calculator, Link2Off, Plus, Check, ChevronDown, Settings, Package, Truck, Clock, Star, ShoppingBag, X, Ruler, FileText, ShieldCheck, ChevronUp, Search, Lock, TrendingUp, TrendingDown, AlertTriangle } from 'lucide-react';
import { calculateProductProfitability, formatAmount } from '../../lib/pricing';
import { CalculatorModal } from '../ui/CalculatorModal';
import { ImageUpload } from '../ui/ImageUpload';
import { toast } from 'react-hot-toast';
import { useProfile } from '../../hooks/useProfile';
import { analyzeProductImage, AIAnalysisError } from '../../lib/aiService';
import { AlertDialog } from '../ui/AlertDialog';
import { supabase } from '../../lib/supabase';
import { CategoryIcon } from '../ui/CategoryIcon';
import { ManageCategoriesModal } from './ManageCategoriesModal';
import { filterCategoriesByQuery, normalizeCategorySearchText } from '../../lib/productCategories';
import { parseProductText, type DetectedPrice } from '../../lib/priceParser';
import {
  PRODUCT_BADGES,
  computePriceDropUpdate,
  getActivePriceDropPercent,
  getEffectiveProductBadges,
  normalizeProductBadges,
  type ProductBadgeId,
  type ProductBadgeTimingContext,
} from '../../constants/productBadges';
import { ProductBadgesOverlay } from './ProductBadges';

interface ProductFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (form: ProductForm, id?: string, file?: File, shouldSend?: boolean) => Promise<boolean>;
  onSaveBadges?: (product: Product, badges: string[]) => Promise<boolean>;
  product?: Product | null;
  loading?: boolean;
  prefilledData?: { description?: string; file?: File; preview?: string } | null;
  categories?: Category[];
  catalogId?: string;
  usdToCupRate?: number | null;
  cupToUsdRate?: number | null;
  onUnlink?: (product: Product) => Promise<boolean>;
  onCategoryCreated?: (category: Category) => void;
}

const EMPTY_CATEGORIES: Category[] = [];

export const ProductFormModal: React.FC<ProductFormModalProps> = ({
  isOpen,
  onClose,
  onSave,
  onSaveBadges,
  product,
  loading,
  prefilledData,
  categories = EMPTY_CATEGORIES,
  catalogId,
  usdToCupRate,
  cupToUsdRate,
  onUnlink,
  onCategoryCreated,
}) => {
  const { profile } = useProfile();
  const [form, setForm] = useState<ProductForm>({
    name: '',
    description: '',
    details_and_dimensions: '',
    care_and_maintenance: '',
    price: '',
    base_price: '',
    currency: 'USD',
    imagen_url: null,
    category_id: null,
    is_active: true,
    is_featured: false,
    badges: [],
    commission_amount: '',
    commission_currency: 'CUP',
    delivery_cost: '',
    delivery_currency: 'CUP',
    delivery_time_value: '',
    delivery_time_unit: 'hours',
    warranty: '',
  });
  const [savedBadges, setSavedBadges] = useState<ProductBadgeId[]>([]);
  const [isSavingBadges, setIsSavingBadges] = useState(false);
  const [priceDropDismissed, setPriceDropDismissed] = useState(false);
  const [localCategories, setLocalCategories] = useState<Category[]>(categories);
  const [isManageCategoriesOpen, setIsManageCategoriesOpen] = useState(false);
  const [isCategoryDropdownOpen, setIsCategoryDropdownOpen] = useState(false);
  const [aiErrorAlert, setAiErrorAlert] = useState<{
    title: string;
    message: string;
    details?: string;
  } | null>(null);
  const [categorySearchQuery, setCategorySearchQuery] = useState('');
  const categoryDropdownRef = useRef<HTMLDivElement>(null);
  const categorySearchInputRef = useRef<HTMLInputElement>(null);

  const [file, setFile] = useState<File | undefined>(undefined);
  const [preview, setPreview] = useState<string | null>(null);
  const [calculatorOpen, setCalculatorOpen] = useState(false);
  const [calculatorTarget, setCalculatorTarget] = useState<'price' | 'base_price'>('price');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [parentProductId, setParentProductId] = useState<string | null>(null);
  const [detectedPrices, setDetectedPrices] = useState<DetectedPrice[]>([]);

  useEffect(() => {
    setLocalCategories(categories);
  }, [categories]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (categoryDropdownRef.current && !categoryDropdownRef.current.contains(event.target as Node)) {
        setIsCategoryDropdownOpen(false);
      }
    };
    if (isCategoryDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      const timer = window.setTimeout(() => {
        categorySearchInputRef.current?.focus();
      }, 0);
      return () => {
        window.clearTimeout(timer);
        document.removeEventListener('mousedown', handleClickOutside);
      };
    } else {
      setCategorySearchQuery('');
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isCategoryDropdownOpen]);

  const handleCategoriesChanged = async () => {
    if (!catalogId) return;
    try {
      const { data } = await supabase
        .from('categories')
        .select('*')
        .eq('catalog_id', catalogId)
        .order('display_order', { ascending: true });
      if (data) {
        setLocalCategories(data);
        if (form.category_id && !data.some(c => c.id === form.category_id)) {
          setForm(prev => ({ ...prev, category_id: null }));
        }
      }
    } catch (e) {
      console.error(e);
    }
    if (onCategoryCreated) {
      onCategoryCreated({} as any);
    }
  };

  const handleCategoryCreatedFromModal = (newCategory: Category) => {
    setLocalCategories(prev => {
      if (prev.some(c => c.id === newCategory.id)) {
        return prev.map(c => c.id === newCategory.id ? newCategory : c);
      }
      return [...prev, newCategory];
    });
    setForm(prev => ({ ...prev, category_id: newCategory.id }));
    if (onCategoryCreated) {
      onCategoryCreated(newCategory);
    }
  };

  const selectedCategory = localCategories.find(c => c.id === form.category_id);

  const handleUnlink = async () => {
    if (!product || !onUnlink) return;
    const success = await onUnlink(product);
    if (success) {
      setParentProductId(null);
    }
  };

  const isPremium = profile?.plan === 'premium';
  const canSaveAndSend = !product && isPremium;

  const runAIAnalysis = async () => {
    let imageBlob: Blob | File | null = file || null;

    // Si no hay archivo local pero hay una URL de preview remota
    if (!imageBlob && preview) {
      setIsAnalyzing(true);
      const toastId = toast.loading('Descargando imagen para análisis...');
      try {
        const response = await fetch(preview);
        const blob = await response.blob();
        imageBlob = blob;
        toast.dismiss(toastId);
      } catch (err) {
        console.warn("No se pudo descargar la imagen remota, continuando con texto:", err);
        toast.dismiss(toastId);
      }
    }

    const hasName = Boolean(form.name && form.name.trim().length > 0);
    const hasDesc = Boolean(form.description && form.description.trim().length > 0);
    const hasDetails = Boolean(form.details_and_dimensions && form.details_and_dimensions.trim().length > 0);

    if (!imageBlob && !hasName && !hasDesc && !hasDetails) {
      toast.error('Escribe el nombre del producto, añade notas o sube una foto para completar con IA.');
      return;
    }

    if (!profile?.gemini_api_key || profile.gemini_api_key.trim() === '') {
      toast.error('Configura tu API Key de Gemini en tu perfil para usar la IA.');
      return;
    }

    setIsAnalyzing(true);
    const toastId = toast.loading('IA buscando en internet y analizando producto...');
    try {
      const result = await analyzeProductImage(imageBlob, {
        name: form.name,
        description: form.description,
        details_and_dimensions: form.details_and_dimensions,
        care_and_maintenance: form.care_and_maintenance,
        price: form.price,
        currency: form.currency,
      });
      
      // Auto-completar título, descripción, detalles/dimensiones y cuidado/mantenimiento
      setForm(prev => {
        const updated = {
          ...prev,
          name: result.title || prev.name,
          description: result.description || prev.description,
          details_and_dimensions: result.details_and_dimensions || prev.details_and_dimensions,
          care_and_maintenance: result.care_and_maintenance || prev.care_and_maintenance,
        };
        if (result.price && (!prev.price || prev.price === '' || prev.price === '0')) {
          updated.price = result.price.toString();
          if (result.currency) updated.currency = result.currency;
        }
        return updated;
      });
      
      toast.success('¡Ficha técnica y cuidados completados con IA! ✨', { id: toastId });
    } catch (err: any) {
      console.error("AI Analysis failed:", err);
      toast.dismiss(toastId);
      const isAIError = err instanceof AIAnalysisError;
      setAiErrorAlert({
        title: (isAIError && err.title) ? err.title : 'Error al completar con IA',
        message: err?.message || 'No se pudo completar la ficha técnica con la Inteligencia Artificial.',
        details: isAIError ? err.details : undefined,
      });
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleAIClick = (e: React.MouseEvent) => {
    e.preventDefault();
    if (!isPremium) {
      toast.error('👑 Esta función es exclusiva para usuarios Premium. ¡Actualiza tu plan en tu perfil!', { duration: 5000 });
      return;
    }
    runAIAnalysis();
  };

  useEffect(() => {
    if (product) {
      const initialBadges = getEffectiveProductBadges(product.badges, product);
      setForm({
        name: product.name,
        description: product.description || '',
        details_and_dimensions: product.details_and_dimensions || '',
        care_and_maintenance: product.care_and_maintenance || '',
        price: product.price?.toString() || '',
        base_price: product.base_price !== null && product.base_price !== undefined ? product.base_price.toString() : '',
        currency: product.currency || 'USD',
        imagen_url: product.imagen_url,
        category_id: product.category_id || null,
        is_active: product.is_active ?? true,
        is_featured: Boolean(product.is_featured),
        badges: initialBadges,
        clear_price_drop: false,
        commission_amount: product.commission_amount !== null && product.commission_amount !== undefined ? product.commission_amount.toString() : '',
        commission_currency: (product.commission_currency as 'CUP' | 'USD') || 'CUP',
        delivery_cost: product.delivery_cost !== null && product.delivery_cost !== undefined ? product.delivery_cost.toString() : '',
        delivery_currency: (product.delivery_currency as 'CUP' | 'USD') || 'CUP',
        delivery_time_value: product.delivery_time_value !== null && product.delivery_time_value !== undefined ? product.delivery_time_value.toString() : '',
        delivery_time_unit: (product.delivery_time_unit as 'hours' | 'days') || 'hours',
        warranty: product.warranty || '',
      });
      setSavedBadges(initialBadges);
      setDetectedPrices([]);
      setPreview(product.imagen_url);
      setParentProductId(product.parent_product_id || null);
    } else if (prefilledData) {
      const parsed = parseProductText(prefilledData.description || '');
      setForm({
        name: parsed.suggestedTitle || '',
        description: prefilledData.description || '',
        details_and_dimensions: '',
        care_and_maintenance: '',
        price: parsed.bestPrice ? parsed.bestPrice.price.toString() : '',
        base_price: '',
        currency: parsed.bestPrice ? parsed.bestPrice.currency : 'USD',
        imagen_url: null,
        category_id: null,
        is_active: true,
        is_featured: false,
        badges: [],
        commission_amount: '',
        commission_currency: 'CUP',
        delivery_cost: parsed.delivery && parsed.delivery.cost !== null ? parsed.delivery.cost.toString() : '',
        delivery_currency: parsed.delivery ? parsed.delivery.currency : 'CUP',
        delivery_time_value: parsed.deliveryTime ? parsed.deliveryTime.value.toString() : '',
        delivery_time_unit: parsed.deliveryTime ? parsed.deliveryTime.unit : 'hours',
        warranty: '',
      });
      setSavedBadges([]);
      setDetectedPrices(parsed.allPrices);
      setPreview(prefilledData.preview || null);
      setFile(prefilledData.file);
      setParentProductId(null);
    } else {
      setForm({
        name: '',
        description: '',
        details_and_dimensions: '',
        care_and_maintenance: '',
        price: '',
        base_price: '',
        currency: 'USD',
        imagen_url: null,
        category_id: null,
        is_active: true,
        is_featured: false,
        badges: [],
        commission_amount: '',
        commission_currency: 'CUP',
        delivery_cost: '',
        delivery_currency: 'CUP',
        delivery_time_value: '',
        delivery_time_unit: 'hours',
        warranty: '',
      });
      setSavedBadges([]);
      setDetectedPrices([]);
      setPreview(null);
      setFile(undefined);
      setParentProductId(null);
    }
    setIsSavingBadges(false);
    setPriceDropDismissed(false);
    setIsCategoryDropdownOpen(false);
    setIsManageCategoriesOpen(false);
  }, [product, prefilledData, isOpen]);

  useEffect(() => {
    return () => {
      if (preview && preview.startsWith('blob:')) {
        URL.revokeObjectURL(preview);
      }
    };
  }, [preview]);

  const handleQuickAddPrice = (amount: number) => {
    const currentVal = parseFloat(String(form.price));
    const base = isNaN(currentVal) || currentVal < 0 ? 0 : currentVal;
    const newVal = Math.round((base + amount) * 100) / 100;
    setForm((prev) => ({ ...prev, price: newVal.toString() }));
  };

  const currentBadges = normalizeProductBadges(form.badges);
  const parsedFormPrice =
    form.price !== '' && form.price !== null && form.price !== undefined && !Number.isNaN(Number(form.price))
      ? Number(form.price)
      : null;
  const pendingPriceDrop = product
    ? computePriceDropUpdate(product.price, product.currency, parsedFormPrice, form.currency)
    : null;
  const hasExistingPriceDrop = getActivePriceDropPercent(product) !== null;

  const profitability = calculateProductProfitability({
    price: form.price,
    basePrice: form.base_price,
    currency: form.currency,
    commissionAmount: form.commission_amount,
    commissionCurrency: form.commission_currency,
    usdToCupRate,
    cupToUsdRate,
  });

  const isSelectingNewNow = currentBadges.includes('new') && !savedBadges.includes('new');
  const basePreviewContext: ProductBadgeTimingContext | null = product
    ? pendingPriceDrop !== null
      ? { ...product, ...pendingPriceDrop }
      : priceDropDismissed
      ? { ...product, price_drop_percent: null, price_drop_expires_at: null }
      : product
    : null;
  const previewBadgeContext: ProductBadgeTimingContext | null = basePreviewContext
    ? isSelectingNewNow
      ? { ...basePreviewContext, new_badge_assigned_at: new Date().toISOString() }
      : basePreviewContext
    : null;
  const previewPriceDropPercent = getActivePriceDropPercent(previewBadgeContext);

  const hasBadgesChanged =
    currentBadges.length !== savedBadges.length ||
    currentBadges.some((b, idx) => b !== savedBadges[idx]) ||
    (hasExistingPriceDrop && priceDropDismissed && pendingPriceDrop === null);

  const handleToggleBadge = (badgeId: ProductBadgeId) => {
    if (hasExistingPriceDrop) {
      setPriceDropDismissed(true);
    }
    setForm((prev) => {
      const existing = normalizeProductBadges(prev.badges);
      const next: ProductBadgeId[] = existing.includes(badgeId) ? [] : [badgeId];
      return {
        ...prev,
        badges: next,
        ...(hasExistingPriceDrop ? { clear_price_drop: true } : {}),
      };
    });
  };

  const handleClearBadges = () => {
    if (hasExistingPriceDrop) {
      setPriceDropDismissed(true);
    }
    setForm((prev) => ({
      ...prev,
      badges: [],
      ...(hasExistingPriceDrop ? { clear_price_drop: true } : {}),
    }));
  };

  const handleQuickSaveBadges = async () => {
    if (!product || !onSaveBadges || isSavingBadges) return;
    setIsSavingBadges(true);
    try {
      const success = await onSaveBadges(product, currentBadges);
      if (success) {
        setSavedBadges(currentBadges);
        setPriceDropDismissed(true);
      }
    } finally {
      setIsSavingBadges(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent, shouldSend = false) => {
    e?.preventDefault();
    const success = await onSave(form, product?.id, file, shouldSend && canSaveAndSend);
    if (success) onClose();
  };

  return (
    <>
      <BottomSheet
        isOpen={isOpen}
        onClose={onClose}
        icon={Package}
        title={
          <div className="flex items-center gap-2">
            <span>{product ? 'Editar Producto' : 'Nuevo Producto'}</span>
            <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${
              product 
                ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20' 
                : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
            }`}>
              {product ? 'Edición' : 'Nuevo'}
            </span>
          </div>
        }
        subtitle={product ? 'Modifica los detalles, precios o visibilidad' : 'Completa los datos del nuevo producto para tu catálogo'}
        maxWidth="sm:max-w-xl"
        footer={
          <div className="flex flex-col sm:flex-row gap-2.5 w-full">
            <Button 
              type="button"
              variant={canSaveAndSend ? "secondary" : "primary"}
              className="flex-1 font-bold py-3 text-sm shadow-md" 
              loading={loading}
              icon={Save}
              onClick={(e) => handleSubmit(e as any, false)}
            >
              {product ? 'Guardar Cambios' : 'Aceptar'}
            </Button>
            {canSaveAndSend && (
              <Button 
                type="button"
                className="flex-1 font-bold py-3 text-sm shadow-md" 
                loading={loading}
                icon={Send}
                onClick={(e) => handleSubmit(e as any, true)}
              >
                Aceptar y enviar
              </Button>
            )}
          </div>
        }
      >
        <form id="product-form" onSubmit={(e) => handleSubmit(e, false)} className="space-y-5 pb-2">
          {/* Sección de Imagen */}
          <div className="p-3.5 rounded-2xl bg-surface-hover/40 border border-border">
            <ImageUpload
              value={preview}
              onChange={(newFile, newPreview) => {
                setFile(newFile);
                setPreview(newPreview);
              }}
              onRemove={() => {
                if (preview && preview.startsWith('blob:')) {
                  URL.revokeObjectURL(preview);
                }
                setFile(undefined);
                setPreview(null);
              }}
              disabled={isAnalyzing}
              label="Añadir Foto"
              filePrefix="product"
              className="mb-1"
              extraActions={
                profile?.gemini_api_key && preview ? (
                  isPremium ? (
                    <button
                      type="button"
                      onClick={handleAIClick}
                      disabled={isAnalyzing}
                      className="flex items-center gap-1.5 py-2 px-4 rounded-xl text-xs font-bold bg-gradient-to-r from-purple-500 to-indigo-500 hover:from-purple-600 hover:to-indigo-600 text-white shadow-md shadow-purple-500/15 active:scale-95 transition-all"
                    >
                      <Sparkles size={13} className="text-purple-200 animate-pulse" />
                      <span>Autocompletar con IA ✨</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleAIClick}
                      className="flex items-center gap-1.5 py-2 px-4 rounded-xl text-xs font-bold bg-surface border border-border hover:bg-surface-hover text-secondary transition-all"
                    >
                      <Crown size={13} className="text-amber-400" />
                      <span>Autocompletar con IA (Premium 👑)</span>
                    </button>
                  )
                ) : null
              }
              bottomContent={
                profile?.gemini_api_key ? (
                  <div className="mt-2 py-1 px-3 rounded-full bg-purple-500/10 border border-purple-500/20 text-[10px] text-purple-300 font-medium flex items-center gap-1.5 justify-center">
                    <Sparkles size={12} className="text-purple-400 animate-pulse" />
                    <span>Autocompleta con IA buscando en internet por foto o nombre ✨</span>
                  </div>
                ) : null
              }
            />
          </div>

          <div className="relative space-y-4">
            {/* Overlay de Carga Premium de la IA */}
            {isAnalyzing && (
              <div className="absolute inset-0 bg-black/75 backdrop-blur-[6px] z-30 rounded-2xl flex flex-col items-center justify-center border border-purple-500/30 shadow-2xl p-6">
                <div className="p-3.5 bg-gradient-to-br from-purple-500/20 to-indigo-500/20 text-purple-400 rounded-2xl border border-purple-500/40 mb-3 shadow-lg shadow-purple-500/20 animate-bounce">
                  <Sparkles size={28} className="animate-pulse" />
                </div>
                <span className="text-xs font-bold text-white uppercase tracking-widest bg-gradient-to-r from-purple-400 to-indigo-400 bg-clip-text text-transparent text-center">
                  La IA está investigando en internet...
                </span>
                <span className="text-[10px] text-gray-300 mt-1.5 tracking-wide text-center max-w-[280px]">
                  Buscando especificaciones oficiales, dimensiones y cuidados recomendados para tu producto
                </span>
              </div>
            )}

            {/* Alerta de Producto Vinculado */}
            {parentProductId && (
              <div className="p-3 rounded-2xl bg-blue-500/10 border border-blue-500/20 flex flex-col sm:flex-row gap-2.5 items-start sm:items-center justify-between animate-in fade-in duration-300">
                <div className="flex-1">
                  <span className="text-[9px] bg-blue-500/20 text-blue-400 px-2 py-0.5 rounded-full font-black uppercase tracking-wider">
                    Importado
                  </span>
                  <p className="text-secondary text-[11px] mt-1 leading-relaxed font-medium">
                    Este producto está vinculado a un catálogo de origen. Las actualizaciones se sincronizan automáticamente.
                  </p>
                </div>
                {onUnlink && (
                  <button
                    type="button"
                    onClick={handleUnlink}
                    className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-orange-400 hover:text-orange-500 bg-orange-500/10 hover:bg-orange-500/20 px-3 py-1.5 rounded-xl border border-orange-500/20 transition-colors shrink-0 shadow-sm"
                  >
                    <Link2Off size={12} />
                    <span>Desvincular</span>
                  </button>
                )}
              </div>
            )}

            {/* Nombre del Producto */}
            <Input
              label="Nombre del Producto"
              placeholder="Ej: Pizza Margherita Especial"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
              autoFocus
              disabled={isAnalyzing}
            />

            {/* Precio, Moneda y Calculadora */}
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <Input
                  label="Precio"
                  type="text"
                  inputMode="decimal"
                  placeholder="0.00"
                  value={form.price}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '' || /^\d*\.?\d*$/.test(val)) {
                      setForm({ ...form, price: val });
                    }
                  }}
                  icon={Tag}
                  disabled={isAnalyzing}
                  rightElement={
                    <button
                      type="button"
                      onClick={() => {
                        setCalculatorTarget('price');
                        setCalculatorOpen(true);
                      }}
                      className="w-8 h-8 flex items-center justify-center rounded-lg bg-surface hover:bg-surface-hover border border-border text-secondary hover:text-primary transition-colors active:scale-95 shadow-sm"
                      title="Abrir calculadora"
                    >
                      <Calculator size={16} />
                    </button>
                  }
                />
              </div>
              <div>
                <Select
                  label="Moneda"
                  value={form.currency}
                  onChange={(e) => setForm({ ...form, currency: e.target.value })}
                  disabled={isAnalyzing}
                >
                  <option value="USD" className="bg-surface text-primary">USD</option>
                  <option value="CUP" className="bg-surface text-primary">CUP</option>
                </Select>
              </div>
            </div>

            {/* Botones de acceso rápido debajo del precio */}
            <div className="flex items-center gap-2 -mt-1">
              <span className="text-[11px] text-secondary font-medium">Sumar al precio:</span>
              <div className="flex items-center gap-1.5 flex-1">
                {[10, 20, 50, 100].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => handleQuickAddPrice(val)}
                    className="flex-1 py-1 px-2 text-xs font-bold rounded-lg bg-surface hover:bg-surface-hover border border-border text-primary hover:text-emerald-400 hover:border-emerald-500/40 transition-all shadow-sm active:scale-95 flex items-center justify-center gap-0.5"
                    title={`Sumar ${val} al precio actual`}
                  >
                    <Plus size={12} className="text-emerald-500" />
                    <span>{val}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Precio Base (Costo Privado) y Margen de Operación */}
            <div className="p-3.5 rounded-2xl bg-surface-hover/40 border border-border space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-primary uppercase tracking-wider">
                  <Lock size={13} className="text-secondary" />
                  <span>Precio base / costo (Privado)</span>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-surface border border-border text-secondary">
                  {form.currency}
                </span>
              </div>

              <Input
                label="Precio base / costo"
                aria-label="Precio base / costo (Privado)"
                type="text"
                inputMode="decimal"
                placeholder="Opcional (costo real)"
                value={form.base_price ?? ''}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === '' || /^\d*\.?\d*$/.test(val)) {
                    setForm((prev) => ({ ...prev, base_price: val }));
                  }
                }}
                icon={Lock}
                disabled={isAnalyzing || Boolean(parentProductId)}
                rightElement={
                  !parentProductId && !isAnalyzing ? (
                    <button
                      type="button"
                      onClick={() => {
                        setCalculatorTarget('base_price');
                        setCalculatorOpen(true);
                      }}
                      className="w-8 h-8 flex items-center justify-center rounded-lg bg-surface hover:bg-surface-hover border border-border text-secondary hover:text-primary transition-colors active:scale-95 shadow-sm"
                      title="Abrir calculadora para precio base"
                      aria-label="Abrir calculadora para precio base"
                    >
                      <Calculator size={16} />
                    </button>
                  ) : undefined
                }
              />

              <p className="text-[11px] text-secondary leading-relaxed -mt-1">
                {parentProductId
                  ? 'Sincronizado automáticamente con el precio del catálogo origen.'
                  : `Solo visible para ti (no se muestra a tus clientes). Se usa en la misma moneda del precio de venta (${form.currency}).`}
              </p>

              {profitability && (
                <div
                  data-testid="profitability-summary"
                  className={`p-3 rounded-xl border space-y-2 text-xs transition-colors ${
                    profitability.status === 'profit'
                      ? 'bg-emerald-500/10 border-emerald-500/25'
                      : profitability.status === 'breakeven'
                        ? 'bg-amber-500/10 border-amber-500/25'
                        : 'bg-red-500/10 border-red-500/25'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-bold">
                      {profitability.status === 'profit' ? (
                        <TrendingUp size={15} className="text-emerald-400 shrink-0" />
                      ) : profitability.status === 'breakeven' ? (
                        <AlertTriangle size={15} className="text-amber-400 shrink-0" />
                      ) : (
                        <TrendingDown size={15} className="text-red-400 shrink-0" />
                      )}
                      <span
                        className={
                          profitability.status === 'profit'
                            ? 'text-emerald-400'
                            : profitability.status === 'breakeven'
                              ? 'text-amber-400'
                              : 'text-red-400'
                        }
                      >
                        {profitability.profit < 0 ? 'Pérdida por venta' : 'Ganancia por venta'}
                      </span>
                    </div>
                    <div className="text-right">
                      <div
                        className={`font-extrabold tabular-nums text-sm ${
                          profitability.status === 'profit'
                            ? 'text-emerald-400'
                            : profitability.status === 'breakeven'
                              ? 'text-amber-400'
                              : 'text-red-400'
                        }`}
                      >
                        {profitability.profit > 0 ? '+' : ''}
                        {formatAmount(profitability.profit)} {profitability.currency}
                      </div>
                      {profitability.markupPercent !== null && (
                        <div className="text-[10px] text-secondary font-medium tabular-nums">
                          {profitability.markupPercent > 0 ? '+' : ''}
                          {profitability.markupPercent}% sobre costo
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-border/40 space-y-1 text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-secondary font-medium">Margen para bajar precio:</span>
                      <span
                        className={`font-bold tabular-nums text-right ${
                          profitability.status === 'profit'
                            ? 'text-primary'
                            : profitability.status === 'breakeven'
                              ? 'text-amber-400'
                              : 'text-red-400'
                        }`}
                      >
                        {profitability.profit > 0
                          ? `Hasta -${formatAmount(profitability.maxDiscountAmount)} ${profitability.currency} (-${profitability.maxDiscountPercent}%)`
                          : profitability.profit === 0
                            ? `0 ${profitability.currency} (0%) · En punto de equilibrio`
                            : 'Sin margen · Estás vendiendo por debajo del costo'}
                      </span>
                    </div>
                    {profitability.profit > 0 && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-secondary">Precio mínimo sin pérdida:</span>
                        <span className="font-bold text-primary tabular-nums">
                          {formatAmount(profitability.minBreakEvenPrice)} {profitability.currency}
                        </span>
                      </div>
                    )}
                  </div>

                  {profitability.commissionInProductCurrency !== null &&
                    profitability.commissionInProductCurrency !== undefined &&
                    profitability.commissionInProductCurrency > 0 && (
                      <div className="pt-2 border-t border-border/40 space-y-1 text-[11px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-amber-400 font-bold flex items-center gap-1">
                            <Coins size={11} />
                            Con comisión de afiliado ({formatAmount(profitability.commissionInProductCurrency)} {profitability.currency}):
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-secondary">Ganancia neta:</span>
                          <span
                            className={`font-bold tabular-nums ${
                              (profitability.netProfitAfterCommission ?? 0) > 0
                                ? 'text-emerald-400'
                                : (profitability.netProfitAfterCommission ?? 0) === 0
                                  ? 'text-amber-400'
                                  : 'text-red-400'
                            }`}
                          >
                            {(profitability.netProfitAfterCommission ?? 0) > 0 ? '+' : ''}
                            {formatAmount(profitability.netProfitAfterCommission ?? 0)} {profitability.currency}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-secondary">Margen neto para bajar:</span>
                          <span className="font-bold text-primary tabular-nums">
                            {(profitability.netMaxDiscountAmount ?? 0) > 0
                              ? `Hasta -${formatAmount(profitability.netMaxDiscountAmount ?? 0)} ${profitability.currency} (-${profitability.netMaxDiscountPercent ?? 0}%)`
                              : `0 ${profitability.currency} (0%)`}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-secondary">Precio mínimo con comisión:</span>
                          <span className="font-bold text-primary tabular-nums">
                            {formatAmount(profitability.minPriceWithCommission ?? 0)} {profitability.currency}
                          </span>
                        </div>
                      </div>
                    )}
                </div>
              )}
            </div>

            {/* Sugerencias de Precios Detectados */}
            {detectedPrices.length > 0 && (
              <div className="flex flex-col gap-2 p-3 rounded-2xl bg-purple-500/10 border border-purple-500/20 text-xs animate-in fade-in duration-200">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-purple-300 font-bold text-[11px]">
                    <Sparkles size={13} className="text-purple-400" />
                    Precios detectados en el texto:
                  </span>
                  <span className="text-[10px] text-gray-400 font-medium">Toca para aplicar</span>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {detectedPrices.map((item, idx) => {
                    const isSelected = form.price.toString() === item.price.toString() && form.currency === item.currency;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setForm(prev => ({
                            ...prev,
                            price: item.price.toString(),
                            currency: item.currency,
                          }));
                        }}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer active:scale-95 ${
                          isSelected
                            ? 'bg-purple-500 text-white shadow-sm shadow-purple-500/30 ring-2 ring-purple-400/50'
                            : 'bg-surface hover:bg-surface-hover text-secondary border border-border'
                        }`}
                      >
                        <span>{item.price.toLocaleString()} {item.currency}</span>
                        {isSelected && <Check size={12} className="stroke-[3]" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Comisión de Afiliado por Producto */}
            <div className="p-3.5 bg-amber-500/5 border border-amber-500/20 rounded-2xl space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-500 uppercase tracking-wider">
                <Coins size={14} className="text-amber-500" />
                <span>Comisión de Afiliado (Opcional)</span>
              </div>
              <p className="text-[11px] text-secondary leading-relaxed">
                Monto que ganará el promotor al vender este producto. <strong className="text-primary">No se le suma al cliente</strong>, sale de tu margen de venta.
              </p>
              <div className="grid grid-cols-3 gap-2 pt-1">
                <div className="col-span-2">
                  <Input
                    type="number"
                    min={0}
                    step={form.commission_currency === 'USD' ? 0.25 : 10}
                    placeholder="0"
                    value={form.commission_amount || ''}
                    onChange={(e) => setForm(prev => ({ ...prev, commission_amount: e.target.value }))}
                    disabled={isAnalyzing}
                  />
                </div>
                <div>
                  <Select
                    value={form.commission_currency || 'CUP'}
                    onChange={(e) => setForm(prev => ({ ...prev, commission_currency: e.target.value as 'CUP' | 'USD' }))}
                    disabled={isAnalyzing}
                  >
                    <option value="CUP" className="bg-surface text-primary">CUP</option>
                    <option value="USD" className="bg-surface text-primary">USD</option>
                  </Select>
                </div>
              </div>
            </div>

            {/* Costo del Domicilio y Tiempo de Entrega */}
            <div className="p-3.5 bg-sky-500/5 border border-sky-500/20 rounded-2xl space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-bold text-sky-400 uppercase tracking-wider">
                  <Truck size={14} className="text-sky-400" />
                  <span>Domicilio y Tiempo de Entrega</span>
                </div>
                {form.delivery_cost === '0' ? (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                    Envío Gratis
                  </span>
                ) : !form.delivery_cost ? (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-400 border border-sky-500/30">
                    A coordinar
                  </span>
                ) : null}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                {/* Costo de Domicilio */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-semibold text-secondary">Costo del Domicilio</label>
                    <button
                      type="button"
                      onClick={() => setForm(prev => ({ ...prev, delivery_cost: prev.delivery_cost === '0' ? '' : '0' }))}
                      className="text-[10px] text-sky-400 hover:text-sky-300 underline cursor-pointer"
                    >
                      {form.delivery_cost === '0' ? 'Costo normal' : 'Marcar Gratis'}
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <div className="col-span-2">
                      <Input
                        type="number"
                        min={0}
                        step={form.delivery_currency === 'USD' ? 0.25 : 10}
                        placeholder="Vacío = A coordinar (0 = Gratis)"
                        value={form.delivery_cost || ''}
                        onChange={(e) => setForm(prev => ({ ...prev, delivery_cost: e.target.value }))}
                        disabled={isAnalyzing}
                      />
                    </div>
                    <div>
                      <Select
                        value={form.delivery_currency || 'CUP'}
                        onChange={(e) => setForm(prev => ({ ...prev, delivery_currency: e.target.value as 'CUP' | 'USD' }))}
                        disabled={isAnalyzing}
                      >
                        <option value="CUP" className="bg-surface text-primary">CUP</option>
                        <option value="USD" className="bg-surface text-primary">USD</option>
                      </Select>
                    </div>
                  </div>
                </div>

                {/* Tiempo de Entrega */}
                <div className="space-y-1">
                  <div className="flex items-center gap-1">
                    <Clock size={12} className="text-secondary" />
                    <label className="text-[11px] font-semibold text-secondary">Tiempo de Entrega</label>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <div className="col-span-2">
                      <Input
                        type="number"
                        min={1}
                        step={1}
                        placeholder="Ej: 24 (Opcional)"
                        value={form.delivery_time_value || ''}
                        onChange={(e) => setForm(prev => ({ ...prev, delivery_time_value: e.target.value }))}
                        disabled={isAnalyzing}
                      />
                    </div>
                    <div>
                      <Select
                        value={form.delivery_time_unit || 'hours'}
                        onChange={(e) => setForm(prev => ({ ...prev, delivery_time_unit: e.target.value as 'hours' | 'days' }))}
                        disabled={isAnalyzing}
                      >
                        <option value="hours" className="bg-surface text-primary">Horas</option>
                        <option value="days" className="bg-surface text-primary">Días</option>
                      </Select>
                    </div>
                  </div>
                </div>
              </div>

              {/* Botones sugeridos rápidos */}
              <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                <span className="text-[10px] text-secondary">Sugerido:</span>
                {[
                  { label: '2 h', val: 2, unit: 'hours' as const },
                  { label: '24 h', val: 24, unit: 'hours' as const },
                  { label: '48 h', val: 48, unit: 'hours' as const },
                  { label: '1 día', val: 1, unit: 'days' as const },
                  { label: '2 días', val: 2, unit: 'days' as const },
                  { label: '3 días', val: 3, unit: 'days' as const },
                ].map(s => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => setForm(prev => ({ ...prev, delivery_time_value: s.val.toString(), delivery_time_unit: s.unit }))}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-medium transition-colors border ${
                      form.delivery_time_value === s.val.toString() && form.delivery_time_unit === s.unit
                        ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                        : 'bg-surface hover:bg-surface-hover text-secondary border-border'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              {/* Garantía del producto */}
              <div className="space-y-1.5 pt-2 border-t border-sky-500/15">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-semibold text-secondary flex items-center gap-1.5">
                    <ShieldCheck size={12} className="text-emerald-400" />
                    Garantía (Opcional)
                  </label>
                  {form.warranty && form.warranty.trim() !== '' && (
                    <button
                      type="button"
                      onClick={() => setForm(prev => ({ ...prev, warranty: '' }))}
                      className="text-[10px] text-secondary hover:text-primary underline cursor-pointer"
                    >
                      Limpiar
                    </button>
                  )}
                </div>
                <Input
                  type="text"
                  placeholder="Ej: 15 días, 3 meses, 1 año, Sin garantía"
                  value={form.warranty || ''}
                  onChange={(e) => setForm(prev => ({ ...prev, warranty: e.target.value }))}
                  icon={ShieldCheck}
                  disabled={isAnalyzing}
                />
                <div className="flex items-center gap-1.5 flex-wrap">
                  {['7 días', '15 días', '1 mes', '3 meses', '6 meses', '1 año', 'Sin garantía'].map(opt => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setForm(prev => ({ ...prev, warranty: prev.warranty === opt ? '' : opt }))}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-medium transition-colors border ${
                        (form.warranty || '').trim().toLowerCase() === opt.toLowerCase()
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                          : 'bg-surface hover:bg-surface-hover text-secondary border-border'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Selector de Categoría con Icono */}
            <div className="space-y-1.5 relative" ref={categoryDropdownRef}>
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-secondary uppercase tracking-wider ml-1">Categoría (Opcional)</label>
                {catalogId && (
                  <button
                    type="button"
                    onClick={() => setIsManageCategoriesOpen(true)}
                    className="flex items-center gap-1 text-xs font-semibold text-accent hover:underline active:scale-95 transition-all"
                  >
                    <Settings size={12} />
                    <span>Gestionar</span>
                  </button>
                )}
              </div>

              {/* Trigger del Selector */}
              <div
                onClick={() => {
                  if (!isAnalyzing) {
                    setIsCategoryDropdownOpen(prev => !prev);
                  }
                }}
                className={`w-full h-[54px] bg-surface-hover/60 border rounded-2xl px-4 flex items-center justify-between cursor-pointer transition-all duration-200 ${
                  isCategoryDropdownOpen ? 'border-accent bg-surface shadow-sm ring-1 ring-accent/30' : 'border-border hover:bg-surface'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  {selectedCategory ? (
                    <>
                      <div className="w-8 h-8 rounded-xl bg-surface border border-border flex items-center justify-center text-accent shrink-0 shadow-sm">
                        <CategoryIcon name={selectedCategory.icon} size={16} />
                      </div>
                      <span className="text-sm font-semibold text-primary truncate">
                        {selectedCategory.name}
                      </span>
                    </>
                  ) : (
                    <>
                      <div className="w-8 h-8 rounded-xl bg-surface/50 border border-border flex items-center justify-center text-secondary/60 shrink-0">
                        <Tag size={15} />
                      </div>
                      <span className="text-sm text-secondary truncate">
                        Sin categoría asignada
                      </span>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-2 text-secondary ml-2">
                  <ChevronDown
                    size={17}
                    className={`transition-transform duration-200 ${isCategoryDropdownOpen ? 'rotate-180 text-accent' : ''}`}
                  />
                </div>
              </div>

              {/* Menú Desplegable con Iconos y Buscador */}
              {isCategoryDropdownOpen && (() => {
                const filteredCategories = filterCategoriesByQuery(localCategories, categorySearchQuery);
                const normalizedSearch = normalizeCategorySearchText(categorySearchQuery);
                const showNoCategoryOption =
                  !normalizedSearch || 'sin categoria'.includes(normalizedSearch);

                return (
                  <div className="absolute left-0 right-0 top-full mt-1.5 z-40 bg-surface border border-border rounded-2xl shadow-2xl p-1.5 flex flex-col gap-1 animate-in fade-in zoom-in-95 duration-150">
                    {/* Buscador de Categorías */}
                    <div className="relative px-0.5 pt-0.5 pb-1 border-b border-border/70">
                      <Search
                        size={14}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary pointer-events-none"
                      />
                      <input
                        ref={categorySearchInputRef}
                        type="text"
                        value={categorySearchQuery}
                        onChange={(e) => setCategorySearchQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            e.stopPropagation();
                            setIsCategoryDropdownOpen(false);
                          }
                        }}
                        placeholder="Buscar categoría..."
                        aria-label="Buscar categoría"
                        className="w-full h-9 pl-8 pr-8 rounded-xl bg-surface-hover/60 border border-border text-xs text-primary placeholder:text-secondary/60 focus:outline-none focus:border-accent focus:bg-background transition-all"
                      />
                      {categorySearchQuery && (
                        <button
                          type="button"
                          onClick={() => {
                            setCategorySearchQuery('');
                            categorySearchInputRef.current?.focus();
                          }}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-secondary hover:text-primary p-0.5 rounded-full"
                          title="Limpiar búsqueda"
                        >
                          <X size={13} />
                        </button>
                      )}
                    </div>

                    <div className="space-y-1 max-h-52 overflow-y-auto pr-0.5">
                      {/* Opción Sin Categoría */}
                      {showNoCategoryOption && (
                        <button
                          type="button"
                          onClick={() => {
                            setForm(prev => ({ ...prev, category_id: null }));
                            setIsCategoryDropdownOpen(false);
                          }}
                          className={`w-full px-3 py-2 rounded-xl flex items-center justify-between transition-colors text-left ${
                            form.category_id === null
                              ? 'bg-accent/15 text-accent font-bold'
                              : 'hover:bg-surface-hover text-secondary hover:text-primary'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <div className="w-7 h-7 rounded-lg bg-surface border border-border flex items-center justify-center text-secondary/60">
                              <Tag size={13} />
                            </div>
                            <span className="text-sm">Sin categoría</span>
                          </div>
                          {form.category_id === null && <Check size={16} className="text-accent" />}
                        </button>
                      )}

                      {/* Lista de Categorías Filtradas */}
                      {filteredCategories.map(cat => {
                        const isSelected = form.category_id === cat.id;
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => {
                              setForm(prev => ({ ...prev, category_id: cat.id }));
                              setIsCategoryDropdownOpen(false);
                            }}
                            className={`w-full px-3 py-2 rounded-xl flex items-center justify-between transition-colors text-left ${
                              isSelected
                                ? 'bg-accent/15 text-accent font-bold'
                                : 'hover:bg-surface-hover text-secondary hover:text-primary'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0 flex-1 pr-2">
                              <div className="w-7 h-7 rounded-lg bg-surface border border-border flex items-center justify-center text-accent shrink-0">
                                <CategoryIcon name={cat.icon} size={14} />
                              </div>
                              <span className="text-sm truncate">{cat.name}</span>
                            </div>
                            {isSelected && <Check size={16} className="text-accent shrink-0" />}
                          </button>
                        );
                      })}

                      {filteredCategories.length === 0 && !showNoCategoryOption && (
                        <div className="py-5 px-3 text-center space-y-1.5">
                          <p className="text-xs font-semibold text-secondary">
                            No se encontraron categorías para "{categorySearchQuery.trim()}"
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setCategorySearchQuery('');
                              categorySearchInputRef.current?.focus();
                            }}
                            className="text-[11px] font-bold text-accent hover:underline"
                          >
                            Limpiar búsqueda
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Botón para Crear / Gestionar */}
                    {catalogId && (
                      <div className="pt-1 border-t border-border">
                        <button
                          type="button"
                          onClick={() => {
                            setIsCategoryDropdownOpen(false);
                            setIsManageCategoriesOpen(true);
                          }}
                          className="w-full px-3 py-2 rounded-xl flex items-center gap-2 text-accent bg-accent/5 hover:bg-accent/15 font-bold text-xs transition-colors"
                        >
                          <Plus size={14} />
                          <span>Crear o editar categorías...</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>

            {/* Ficha descriptiva y técnica del producto */}
            <div className="space-y-3 p-3.5 rounded-2xl bg-surface-hover/30 border border-border">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-primary uppercase tracking-wider flex items-center gap-1.5">
                  <FileText size={14} className="text-accent" />
                  <span>Ficha y Especificaciones</span>
                </span>
                {isPremium && (
                  <button
                    type="button"
                    onClick={handleAIClick}
                    disabled={isAnalyzing}
                    className="flex items-center gap-1 py-1 px-2.5 rounded-lg text-[11px] font-bold bg-purple-500/10 hover:bg-purple-500/20 text-purple-400 border border-purple-500/25 transition-all active:scale-95"
                    title="Completar con IA a partir del nombre o foto"
                  >
                    <Sparkles size={11} className="text-purple-300" />
                    <span>Completar con IA ✨</span>
                  </button>
                )}
              </div>

              {/* 1. Descripción */}
              <Input
                label="Descripción"
                placeholder="Ej: Elegante reloj inteligente con pantalla AMOLED resistente al agua..."
                multiline
                rows={3}
                value={form.description}
                onChange={(e) => {
                  const newDesc = e.target.value;
                  setForm(prev => {
                    const updated = { ...prev, description: newDesc };
                    if (newDesc) {
                      const parsed = parseProductText(newDesc);
                      if (!prev.price || prev.price === '') {
                        if (parsed.bestPrice) {
                          updated.price = parsed.bestPrice.price.toString();
                          updated.currency = parsed.bestPrice.currency;
                        }
                        if (parsed.suggestedTitle && (!prev.name || prev.name === '')) {
                          updated.name = parsed.suggestedTitle;
                        }
                        setDetectedPrices(parsed.allPrices);
                      } else if (parsed.allPrices.length > 0) {
                        setDetectedPrices(parsed.allPrices);
                      }
                      if (parsed.delivery && (!prev.delivery_cost || prev.delivery_cost === '')) {
                        updated.delivery_cost = parsed.delivery.cost !== null ? parsed.delivery.cost.toString() : '';
                        updated.delivery_currency = parsed.delivery.currency;
                      }
                      if (parsed.deliveryTime && (!prev.delivery_time_value || prev.delivery_time_value === '')) {
                        updated.delivery_time_value = parsed.deliveryTime.value.toString();
                        updated.delivery_time_unit = parsed.deliveryTime.unit;
                      }
                    }
                    return updated;
                  });
                }}
                disabled={isAnalyzing}
              />

              {/* 2. Detalles y dimensiones */}
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 ml-1">
                  <Ruler size={13} className="text-secondary" />
                  <label className="text-xs font-semibold text-secondary">Detalles y dimensiones (Opcional)</label>
                </div>
                <textarea
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-surface border border-border text-primary text-xs leading-relaxed focus:outline-none focus:ring-1 focus:ring-accent resize-y transition-colors placeholder:text-secondary/50 font-normal min-h-[75px]"
                  placeholder="• Medidas: 45 x 38 x 10.7 mm&#10;• Peso: 48g&#10;• Material: Aluminio de grado aeroespacial&#10;• Batería: Hasta 36 horas"
                  rows={3}
                  value={form.details_and_dimensions || ''}
                  onChange={(e) => setForm(prev => ({ ...prev, details_and_dimensions: e.target.value }))}
                  disabled={isAnalyzing}
                />
              </div>

              {/* 3. Cuidado y mantenimiento */}
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 ml-1">
                  <ShieldCheck size={13} className="text-secondary" />
                  <label className="text-xs font-semibold text-secondary">Cuidado y mantenimiento (Opcional)</label>
                </div>
                <textarea
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-surface border border-border text-primary text-xs leading-relaxed focus:outline-none focus:ring-1 focus:ring-accent resize-y transition-colors placeholder:text-secondary/50 font-normal min-h-[75px]"
                  placeholder="• Limpiar con un paño suave ligeramente humedecido&#10;• Evitar el contacto con disolventes o químicos abrasivos&#10;• Almacenar en un lugar seco y fresco"
                  rows={3}
                  value={form.care_and_maintenance || ''}
                  onChange={(e) => setForm(prev => ({ ...prev, care_and_maintenance: e.target.value }))}
                  disabled={isAnalyzing}
                />
              </div>
            </div>

            {/* Etiquetas del producto */}
            <section
              aria-labelledby="product-badges-section-title"
              className="p-3.5 rounded-2xl bg-surface-hover/40 border border-border space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4
                    id="product-badges-section-title"
                    className="text-xs font-bold text-primary uppercase tracking-wider flex items-center gap-1.5"
                  >
                    <Sparkles size={13} className="text-accent" />
                    <span>Etiquetas del producto</span>
                    {currentBadges.length > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-accent/15 text-accent text-[10px] font-extrabold tabular-nums">
                        {currentBadges.length}
                      </span>
                    )}
                  </h4>
                  <p className="text-[11px] text-secondary mt-0.5">
                    Elige una etiqueta comercial para destacar este producto desde la parte superior de la tarjeta.
                  </p>
                </div>

                {(currentBadges.length > 0 || previewPriceDropPercent !== null) && (
                  <button
                    type="button"
                    onClick={handleClearBadges}
                    disabled={isAnalyzing || isSavingBadges}
                    className="inline-flex items-center gap-1 text-[10px] font-bold text-secondary hover:text-red-400 px-2 py-1 rounded-lg hover:bg-red-500/10 transition-colors shrink-0"
                  >
                    <X size={11} />
                    <span>Limpiar</span>
                  </button>
                )}
              </div>

              {previewPriceDropPercent !== null && (
                <div className="px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <span className="font-extrabold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                      REBAJA DEL {previewPriceDropPercent}%
                    </span>
                    <p className="text-[10px] text-secondary mt-0.5">
                      Etiqueta automática por bajada de precio. Se eliminará automáticamente tras 48 horas.
                    </p>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {PRODUCT_BADGES.map((badge) => {
                  const isActive = currentBadges.includes(badge.id);
                  return (
                    <button
                      key={badge.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => handleToggleBadge(badge.id)}
                      disabled={isAnalyzing || isSavingBadges}
                      className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left transition-all active:scale-[0.98] ${
                        isActive
                          ? `${badge.chipActiveClass} shadow-sm`
                          : 'bg-surface hover:bg-surface-hover border-border text-secondary hover:text-primary'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          aria-hidden="true"
                          className={`w-2.5 h-2.5 rounded-full shrink-0 ${badge.dotClass}`}
                        />
                        <div className="min-w-0">
                          <span className="block text-[11px] font-extrabold uppercase tracking-wider truncate">
                            {badge.label}
                          </span>
                          <span className="block text-[10px] opacity-75 truncate">
                            {badge.description}
                          </span>
                        </div>
                      </div>
                      <span
                        className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                          isActive
                            ? 'bg-accent border-accent text-accent-text'
                            : 'border-border bg-background/50 text-transparent'
                        }`}
                      >
                        <Check size={11} strokeWidth={3} />
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Vista previa de tarjeta de producto */}
              <div className="pt-2 border-t border-border/70 flex flex-col sm:flex-row items-center gap-3">
                <div
                  data-testid="product-badges-preview-card"
                  className="w-36 shrink-0 rounded-card bg-surface border border-border/80 p-1.5 shadow-sm"
                >
                  <div className="relative aspect-square">
                    <div className="w-full h-full rounded-card bg-surface-hover border border-border overflow-hidden flex items-center justify-center">
                      {preview ? (
                        <img
                          src={preview}
                          alt={form.name || 'Vista previa del producto'}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <ShoppingBag size={22} className="text-secondary/50" />
                      )}
                    </div>
                    <ProductBadgesOverlay
                      badges={currentBadges}
                      badgeContext={previewBadgeContext}
                      size="xs"
                    />
                  </div>
                  <div className="pt-1.5 px-0.5 space-y-0.5">
                    <p className="text-[10px] font-semibold text-primary truncate">
                      {form.name.trim() || 'Nombre del producto'}
                    </p>
                    <p className="text-[11px] font-bold text-accent tabular-nums truncate">
                      {form.price !== '' && form.price !== null && form.price !== undefined && !Number.isNaN(Number(form.price))
                        ? `${Number(form.price).toLocaleString()} ${form.currency}`
                        : 'Consultar'}
                    </p>
                  </div>
                </div>

                <div className="flex-1 text-center sm:text-left space-y-2 min-w-0">
                  <div>
                    <p className="text-[11px] font-bold text-primary">
                      Vista previa en tarjeta del producto
                    </p>
                    <p className="text-[10px] text-secondary leading-relaxed mt-0.5">
                      {previewPriceDropPercent !== null
                        ? `Se mostrará automáticamente la etiqueta REBAJA DEL ${previewPriceDropPercent}% durante 48 horas.`
                        : currentBadges.length > 0
                        ? 'Así sobresaldrá la etiqueta desde arriba en la tarjeta del producto.'
                        : 'Sin etiqueta activa. Cuando elijas una, aparecerá aquí sobresaliendo desde arriba.'}
                    </p>
                  </div>

                  {product && onSaveBadges && (
                    <div className="flex items-center justify-center sm:justify-start gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant={hasBadgesChanged ? 'primary' : 'secondary'}
                        icon={Save}
                        loading={isSavingBadges}
                        disabled={!hasBadgesChanged || loading}
                        onClick={handleQuickSaveBadges}
                        className="text-xs font-bold"
                      >
                        {hasBadgesChanged ? 'Guardar etiquetas' : 'Etiquetas al día'}
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* Switch de Producto Destacado */}
            <div className="flex items-center justify-between p-3.5 rounded-2xl bg-surface-hover/50 border border-border">
              <div className="flex flex-col gap-0.5">
                <span className="text-xs font-bold text-primary uppercase tracking-wider flex items-center gap-1.5">
                  <Star size={13} className={form.is_featured ? 'fill-amber-400 text-amber-400' : 'text-secondary'} />
                  Producto Destacado
                </span>
                <span className="text-[11px] text-secondary">
                  {form.is_featured
                    ? 'Aparecerá de primero en la tienda y en el catálogo.'
                    : 'Aparece en su orden habitual en la tienda y en el catálogo.'}
                </span>
              </div>
              <button
                type="button"
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    is_featured: !prev.is_featured,
                  }))
                }
                className={`w-12 h-6 rounded-full transition-colors relative shrink-0 ${form.is_featured ? 'bg-amber-500' : 'bg-secondary/40'}`}
                aria-label={form.is_featured ? 'Quitar de destacados' : 'Marcar como destacado'}
              >
                <div className={`absolute top-1 w-4 h-4 rounded-full bg-white shadow-sm transition-all ${form.is_featured ? 'left-7' : 'left-1'}`} />
              </button>
            </div>

            {/* Estado del Producto (Activo/Inactivo) */}
            <div className="flex items-center justify-between p-3.5 rounded-2xl bg-surface-hover/50 border border-border">
              <div className="flex flex-col gap-0.5">
                <span className="text-xs font-bold text-primary uppercase tracking-wider">Disponibilidad en Catálogo</span>
                <span className="text-[11px] text-secondary">
                  {form.is_active ? 'Visible para tus clientes en el catálogo público.' : 'Oculto: no aparecerá en el catálogo público.'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setForm(prev => ({ ...prev, is_active: !prev.is_active }))}
                className={`w-12 h-6 rounded-full transition-colors relative shrink-0 ${form.is_active ? 'bg-accent' : 'bg-secondary/40'}`}
                aria-label={form.is_active ? 'Desactivar producto' : 'Activar producto'}
              >
                <div className={`absolute top-1 w-4 h-4 rounded-full bg-white shadow-sm transition-all ${form.is_active ? 'left-7' : 'left-1'}`} />
              </button>
            </div>
          </div>
        </form>
      </BottomSheet>

      <CalculatorModal
        isOpen={calculatorOpen}
        onClose={() => setCalculatorOpen(false)}
        onConfirm={(val) =>
          setForm((prev) =>
            calculatorTarget === 'base_price'
              ? { ...prev, base_price: val.toString() }
              : { ...prev, price: val.toString() }
          )
        }
        initialValue={
          parseFloat(
            (calculatorTarget === 'base_price' ? form.base_price : form.price)?.toString() || '0'
          ) || 0
        }
      />

      {catalogId && (
        <ManageCategoriesModal
          isOpen={isManageCategoriesOpen}
          onClose={() => setIsManageCategoriesOpen(false)}
          catalogId={catalogId}
          zIndex="z-[60]"
          onCategoriesChange={handleCategoriesChanged}
          onCategoryCreated={handleCategoryCreatedFromModal}
        />
      )}

      <AlertDialog
        isOpen={Boolean(aiErrorAlert)}
        onClose={() => setAiErrorAlert(null)}
        title={aiErrorAlert?.title || 'Error al completar con IA'}
        message={aiErrorAlert?.message || ''}
        details={aiErrorAlert?.details}
      />
    </>
  );
};
