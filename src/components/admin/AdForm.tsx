import React, { useEffect, useRef, useState } from 'react';
import {
  Calendar,
  Eye,
  ImagePlus,
  LayoutTemplate,
  Link2,
  Loader2,
  Megaphone,
  Search,
  ShoppingBag,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { supabase } from '../../lib/supabase';
import { uploadAdImage } from '../../lib/ads';
import { useAuthStore } from '../../store/authStore';
import { useAdminAdStore } from '../../store/adminAdStore';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Switch } from '../ui/Switch';
import { WhatsAppIcon } from '../store/SocialIcons';
import { AdBannerCarousel } from '../ads/AdBannerCarousel';
import { AdInFeedCard } from '../ads/AdInFeedCard';
import { AdModalPopup } from '../ads/AdModalPopup';
import { AdVerticalRail } from '../ads/AdVerticalRail';
import type { Ad, AdDestinationType, AdFormat, AdFormInput } from '../../types/ad';

interface AdFormProps {
  ad?: Ad;
  onSuccess: () => void;
  onCancel: () => void;
}

interface ProductSearchResult {
  id: string;
  name: string;
  price: number | null;
  currency: string | null;
  imagen_url: string | null;
  catalog_id: string;
  catalog_name: string;
  catalog_slug: string;
}

const toLocalInputValue = (iso?: string | null): string => {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const tzOffsetMs = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - tzOffsetMs).toISOString().slice(0, 16);
};

const toIsoOrNull = (localValue: string): string | null => {
  const trimmed = localValue.trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
};

const FORMAT_OPTIONS: { value: AdFormat; label: string; desc: string }[] = [
  { value: 'banner', label: 'Banner Horizontal', desc: 'Carrusel destacado' },
  { value: 'vertical', label: 'Anuncio Vertical', desc: 'Bajo categorías' },
  { value: 'in_feed', label: 'Tarjeta In-Feed', desc: 'Dentro de la grilla' },
  { value: 'modal', label: 'Modal / Popup', desc: '1 vez por sesión' },
];

export const AdForm: React.FC<AdFormProps> = ({ ad, onSuccess, onCancel }) => {
  const { user } = useAuthStore();
  const { createAd, updateAd, saving } = useAdminAdStore();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [title, setTitle] = useState(ad?.title ?? '');
  const [subtitle, setSubtitle] = useState(ad?.subtitle ?? '');
  const [imageUrl, setImageUrl] = useState(ad?.image_url ?? '');
  const [badgeText, setBadgeText] = useState(ad?.badge_text ?? 'Patrocinado');
  const [ctaLabel, setCtaLabel] = useState(ad?.cta_label ?? 'Contactar ahora');
  const [format, setFormat] = useState<AdFormat>(ad?.format ?? 'banner');
  const [destinationType, setDestinationType] = useState<AdDestinationType>(
    ad?.destination_type ?? 'whatsapp'
  );
  const [whatsappPhone, setWhatsappPhone] = useState(ad?.whatsapp_phone ?? '');
  const [whatsappMessage, setWhatsappMessage] = useState(
    ad?.whatsapp_message ?? 'Hola, vi tu anuncio en Nazaar y me interesa más información.'
  );
  const [productUrl, setProductUrl] = useState(ad?.product_url ?? '');
  const [targetCatalogId, setTargetCatalogId] = useState<string | null>(
    ad?.target_catalog_id ?? null
  );
  const [targetProductId, setTargetProductId] = useState<string | null>(
    ad?.target_product_id ?? null
  );
  const [productPrice, setProductPrice] = useState<number | null>(ad?.product_price ?? null);
  const [productCurrency, setProductCurrency] = useState<string | null>(
    ad?.product_currency ?? null
  );
  const [showInStore, setShowInStore] = useState(ad?.show_in_store ?? true);
  const [showInProduct, setShowInProduct] = useState(ad?.show_in_product ?? true);
  const [showInDirectory, setShowInDirectory] = useState(ad?.show_in_directory ?? false);
  const [priority, setPriority] = useState<number>(ad?.priority ?? 0);
  const [isActive, setIsActive] = useState<boolean>(ad?.is_active ?? true);
  const [startsAtLocal, setStartsAtLocal] = useState(() => toLocalInputValue(ad?.starts_at));
  const [endsAtLocal, setEndsAtLocal] = useState(() => toLocalInputValue(ad?.ends_at));

  const [uploadingImage, setUploadingImage] = useState(false);
  const [productQuery, setProductQuery] = useState('');
  const [searchingProducts, setSearchingProducts] = useState(false);
  const [productResults, setProductResults] = useState<ProductSearchResult[]>([]);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (destinationType !== 'product') return;
    const term = productQuery.trim();
    if (term.length < 2) {
      setProductResults([]);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearchingProducts(true);
      try {
        const { data, error } = await supabase
          .from('products')
          .select(
            'id, name, price, currency, imagen_url, catalog_id, catalogs!inner(id, name, slug, is_active, is_public, is_blocked)'
          )
          .ilike('name', `%${term}%`)
          .eq('is_active', true)
          .neq('is_out_of_stock', true)
          .neq('stock_status', 'out_of_stock')
          .eq('catalogs.is_active', true)
          .eq('catalogs.is_public', true)
          .eq('catalogs.is_blocked', false)
          .limit(8);

        if (!cancelled && !error && Array.isArray(data)) {
          const mapped: ProductSearchResult[] = data
            .map((row: any) => {
              const cat = Array.isArray(row.catalogs) ? row.catalogs[0] : row.catalogs;
              if (!cat?.slug && !cat?.id) return null;
              return {
                id: row.id,
                name: row.name,
                price: row.price,
                currency: row.currency,
                imagen_url: row.imagen_url,
                catalog_id: row.catalog_id,
                catalog_name: cat.name || 'Tienda',
                catalog_slug: cat.slug || cat.id,
              };
            })
            .filter(Boolean) as ProductSearchResult[];
          setProductResults(mapped);
        }
      } catch {
        if (!cancelled) setProductResults([]);
      } finally {
        if (!cancelled) setSearchingProducts(false);
      }
    }, 280);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [productQuery, destinationType]);

  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      const publicUrl = await uploadAdImage(file);
      setImageUrl(publicUrl);
      toast.success('Imagen subida y optimizada');
    } catch (err: any) {
      toast.error(err?.message || 'No se pudo subir la imagen');
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSelectProduct = (item: ProductSearchResult) => {
    const path = `/${item.catalog_slug}/p/${item.id}`;
    setProductUrl(path);
    setTargetCatalogId(item.catalog_id);
    setTargetProductId(item.id);
    setProductPrice(item.price ?? null);
    setProductCurrency(item.currency ?? null);
    if (!title.trim()) setTitle(item.name);
    if (!subtitle.trim() && item.catalog_name) setSubtitle(item.catalog_name);
    if (!imageUrl.trim() && item.imagen_url) setImageUrl(item.imagen_url);
    if (!ctaLabel.trim() || ctaLabel === 'Contactar ahora') setCtaLabel('Ver producto');
    setProductQuery('');
    setProductResults([]);
    toast.success(`Producto vinculado: ${item.name}`);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!title.trim()) {
      setFormError('El título del anuncio es obligatorio.');
      return;
    }

    if (destinationType === 'whatsapp') {
      const digits = whatsappPhone.replace(/\D/g, '');
      if (digits.length < 8) {
        setFormError('Ingresa un número de WhatsApp válido (mínimo 8 dígitos).');
        return;
      }
    } else if (!productUrl.trim()) {
      setFormError('Ingresa o selecciona el enlace del producto destino.');
      return;
    }

    if (!showInStore && !showInProduct && !showInDirectory) {
      setFormError('Selecciona al menos una vista donde mostrar el anuncio.');
      return;
    }

    const startsAtIso = toIsoOrNull(startsAtLocal);
    const endsAtIso = toIsoOrNull(endsAtLocal);

    if (startsAtIso && endsAtIso && new Date(endsAtIso).getTime() < new Date(startsAtIso).getTime()) {
      setFormError('La fecha de fin debe ser posterior a la fecha de inicio.');
      return;
    }

    const input: AdFormInput = {
      title: title.trim(),
      subtitle: subtitle.trim() || null,
      image_url: imageUrl.trim() || null,
      cta_label: ctaLabel.trim() || (destinationType === 'whatsapp' ? 'Escribir' : 'Ver producto'),
      badge_text: badgeText.trim() || 'Patrocinado',
      format,
      destination_type: destinationType,
      whatsapp_phone: destinationType === 'whatsapp' ? whatsappPhone.trim() : null,
      whatsapp_message:
        destinationType === 'whatsapp' ? whatsappMessage.trim() || null : null,
      product_url: destinationType === 'product' ? productUrl.trim() : null,
      target_catalog_id: destinationType === 'product' ? targetCatalogId : null,
      target_product_id: destinationType === 'product' ? targetProductId : null,
      show_in_store: showInStore,
      show_in_product: showInProduct,
      show_in_directory: showInDirectory,
      priority: Number.isFinite(Number(priority)) ? Number(priority) : 0,
      is_active: isActive,
      starts_at: startsAtIso,
      ends_at: endsAtIso,
    };

    const result = ad
      ? await updateAd(ad.id, input)
      : await createAd(input, user?.id);

    if (result) {
      onSuccess();
    }
  };

  const previewAd: Ad = {
    id: ad?.id ?? 'preview-ad',
    title: title.trim() || 'Título de tu anuncio destacado',
    subtitle: subtitle.trim() || 'Describe brevemente la promoción o producto que quieres impulsar.',
    image_url: imageUrl.trim() || null,
    cta_label: ctaLabel.trim() || (destinationType === 'whatsapp' ? 'Escribir' : 'Ver producto'),
    badge_text: badgeText.trim() || 'Patrocinado',
    format,
    destination_type: destinationType,
    whatsapp_phone: whatsappPhone.trim() || '5350000000',
    whatsapp_message: whatsappMessage.trim() || null,
    product_url: productUrl.trim() || '/tienda/p/demo',
    target_catalog_id: targetCatalogId,
    target_product_id: targetProductId,
    show_in_store: showInStore,
    show_in_product: showInProduct,
    show_in_directory: showInDirectory,
    priority,
    is_active: isActive,
    starts_at: null,
    ends_at: null,
    impressions_count: ad?.impressions_count ?? 0,
    clicks_count: ad?.clicks_count ?? 0,
    created_by: ad?.created_by ?? null,
    created_at: ad?.created_at ?? new Date().toISOString(),
    updated_at: ad?.updated_at ?? new Date().toISOString(),
    product_price: destinationType === 'product' ? productPrice : null,
    product_currency: destinationType === 'product' ? productCurrency : null,
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5 animate-in slide-in-from-bottom duration-300">
      {formError && (
        <div className="p-3 bg-red-500/10 border border-red-500/25 rounded-xl text-xs font-semibold text-red-500">
          {formError}
        </div>
      )}

      {/* Contenido del anuncio */}
      <section className="card p-4 space-y-3">
        <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-widest text-secondary">
          <Megaphone size={13} className="text-accent" />
          <span>Contenido del Anuncio</span>
        </div>

        <Input
          label="Título *"
          placeholder="Ej: ¡Envío gratis en combos de alimentos!"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
        />

        <Input
          label="Descripción / Subtítulo"
          placeholder="Texto corto para convencer al comprador..."
          multiline
          rows={2}
          value={subtitle}
          onChange={(e) => setSubtitle(e.target.value)}
        />

        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Etiqueta superior"
            placeholder="Patrocinado"
            value={badgeText}
            onChange={(e) => setBadgeText(e.target.value)}
          />
          <Input
            label="Texto del botón (CTA)"
            placeholder="Contactar ahora"
            value={ctaLabel}
            onChange={(e) => setCtaLabel(e.target.value)}
          />
        </div>
      </section>

      {/* Imagen */}
      <section className="card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-widest text-secondary">
            <ImagePlus size={13} className="text-accent" />
            <span>Imagen del Anuncio (Opcional)</span>
          </div>
          {imageUrl && (
            <button
              type="button"
              onClick={() => setImageUrl('')}
              className="text-[11px] font-semibold text-red-500 hover:underline inline-flex items-center gap-1"
            >
              <Trash2 size={12} /> Quitar
            </button>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleImageFileChange}
          className="hidden"
        />

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            icon={uploadingImage ? Loader2 : ImagePlus}
            onClick={() => fileInputRef.current?.click()}
            disabled={uploadingImage}
          >
            {uploadingImage ? 'Subiendo...' : 'Subir imagen'}
          </Button>
          <div className="flex-1">
            <Input
              placeholder="O pega la URL de una imagen..."
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
            />
          </div>
        </div>
      </section>

      {/* Formato */}
      <section className="card p-4 space-y-3">
        <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-widest text-secondary">
          <LayoutTemplate size={13} className="text-accent" />
          <span>Formato de Visualización</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {FORMAT_OPTIONS.map((opt) => {
            const active = format === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setFormat(opt.value)}
                className={`p-2.5 rounded-xl border text-left transition-all ${
                  active
                    ? 'border-accent bg-accent/10 text-primary'
                    : 'border-border bg-surface-hover/40 text-secondary hover:text-primary'
                }`}
              >
                <p className="text-xs font-bold leading-tight">{opt.label}</p>
                <p className="text-[10px] opacity-80 mt-0.5">{opt.desc}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Destino del clic */}
      <section className="card p-4 space-y-3">
        <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-widest text-secondary">
          <Link2 size={13} className="text-accent" />
          <span>Acción al hacer clic</span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setDestinationType('whatsapp');
              if (ctaLabel === 'Ver producto') setCtaLabel('Contactar ahora');
            }}
            className={`h-10 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all ${
              destinationType === 'whatsapp'
                ? 'border-emerald-500 bg-emerald-500/15 text-emerald-500'
                : 'border-border bg-surface-hover/40 text-secondary hover:text-primary'
            }`}
          >
            <WhatsAppIcon size={15} />
            <span>Ir a WhatsApp</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setDestinationType('product');
              if (ctaLabel === 'Contactar ahora') setCtaLabel('Ver producto');
            }}
            className={`h-10 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all ${
              destinationType === 'product'
                ? 'border-accent bg-accent/15 text-accent'
                : 'border-border bg-surface-hover/40 text-secondary hover:text-primary'
            }`}
          >
            <ShoppingBag size={15} />
            <span>Link de Producto</span>
          </button>
        </div>

        {destinationType === 'whatsapp' ? (
          <div className="space-y-3 pt-1">
            <Input
              label="Teléfono de WhatsApp *"
              placeholder="Ej: +53 51234567"
              type="tel"
              value={whatsappPhone}
              onChange={(e) => setWhatsappPhone(e.target.value)}
              required
            />
            <Input
              label="Mensaje prellenado (Opcional)"
              placeholder="Hola, vi tu anuncio en Nazaar..."
              multiline
              rows={2}
              value={whatsappMessage}
              onChange={(e) => setWhatsappMessage(e.target.value)}
            />
          </div>
        ) : (
          <div className="space-y-3 pt-1">
            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-secondary ml-0.5 block">
                Buscar producto existente en Nazaar (Opcional)
              </label>
              <div className="relative">
                <Search
                  size={13}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-secondary pointer-events-none"
                />
                <input
                  type="text"
                  value={productQuery}
                  onChange={(e) => setProductQuery(e.target.value)}
                  placeholder="Escribe al menos 2 letras para buscar producto..."
                  className="w-full h-8 pl-8 pr-3 rounded-lg bg-surface-hover border border-border text-xs text-primary placeholder:text-secondary/60 outline-none focus:border-accent"
                />
              </div>

              {searchingProducts && (
                <p className="text-[11px] text-secondary px-1">Buscando productos...</p>
              )}

              {productResults.length > 0 && (
                <div className="rounded-xl border border-border bg-background divide-y divide-border max-h-48 overflow-y-auto">
                  {productResults.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectProduct(item)}
                      className="w-full p-2 flex items-center gap-2.5 text-left hover:bg-surface-hover transition-colors"
                    >
                      {item.imagen_url ? (
                        <img
                          src={item.imagen_url}
                          alt=""
                          className="w-9 h-9 rounded-lg object-cover border border-border flex-shrink-0"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-lg bg-surface border border-border flex items-center justify-center flex-shrink-0 text-secondary">
                          <ShoppingBag size={14} />
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-primary truncate">{item.name}</p>
                        <p className="text-[10px] text-secondary truncate">
                          {item.catalog_name}
                          {item.price !== null ? ` · ${item.price} ${item.currency || 'CUP'}` : ''}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <Input
              label="Enlace del producto *"
              placeholder="Ej: /mi-tienda/p/uuid o https://..."
              value={productUrl}
              onChange={(e) => {
                setProductUrl(e.target.value);
                setTargetCatalogId(null);
                setTargetProductId(null);
                setProductPrice(null);
                setProductCurrency(null);
              }}
              required
            />
          </div>
        )}
      </section>

      {/* Ubicaciones, Prioridad y Programación */}
      <section className="card p-4 space-y-3.5">
        <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-widest text-secondary">
          <Calendar size={13} className="text-accent" />
          <span>Ubicaciones y Programación</span>
        </div>

        <div className="space-y-2.5">
          <Switch
            checked={showInStore}
            onChange={setShowInStore}
            label="Mostrar en Vista Tiendas"
            subtitle="Visible para clientes en cualquier tienda pública (oculto al dueño)"
          />
          <Switch
            checked={showInProduct}
            onChange={setShowInProduct}
            label="Mostrar en Vista Productos"
            subtitle="Visible para clientes en fichas de productos (oculto al dueño)"
          />
          <Switch
            checked={showInDirectory}
            onChange={setShowInDirectory}
            label="Mostrar en Directorio Principal"
            subtitle="Visible en la portada exploradora de tiendas (/)"
          />
        </div>

        <div className="pt-2 border-t border-border grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Input
            label="Prioridad"
            type="number"
            value={priority}
            onChange={(e) => setPriority(Number(e.target.value))}
            helperText="Mayor número sale primero"
          />
          <Input
            label="Inicio (Opcional)"
            type="datetime-local"
            value={startsAtLocal}
            onChange={(e) => setStartsAtLocal(e.target.value)}
          />
          <Input
            label="Fin (Opcional)"
            type="datetime-local"
            value={endsAtLocal}
            onChange={(e) => setEndsAtLocal(e.target.value)}
          />
        </div>

        <div className="pt-2 border-t border-border">
          <Switch
            checked={isActive}
            onChange={setIsActive}
            label="Anuncio activo"
            subtitle="Desactívalo para pausar su publicación inmediatamente"
          />
        </div>
      </section>

      {/* Vista previa en vivo */}
      <section className="card p-4 space-y-3">
        <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-widest text-secondary">
          <Eye size={13} className="text-accent" />
          <span>Vista Previa en Vivo</span>
        </div>

        {format === 'banner' && (
          <AdBannerCarousel ads={[previewAd]} placement="store" preview />
        )}

        {format === 'vertical' && (
          <AdVerticalRail ads={[previewAd]} placement="store" preview />
        )}

        {format === 'in_feed' && (
          <div className="max-w-[200px] mx-auto">
            <AdInFeedCard ad={previewAd} placement="store" variant="grid" preview />
          </div>
        )}

        {format === 'modal' && (
          <AdModalPopup ad={previewAd} placement="store" preview />
        )}
      </section>

      <div className="flex gap-2.5">
        <Button type="button" variant="secondary" className="flex-1" onClick={onCancel}>
          Cancelar
        </Button>
        <Button
          type="submit"
          variant="primary"
          icon={Sparkles}
          className="flex-1"
          disabled={saving || uploadingImage}
        >
          {saving ? 'Guardando...' : ad ? 'Guardar cambios' : 'Publicar anuncio'}
        </Button>
      </div>
    </form>
  );
};
