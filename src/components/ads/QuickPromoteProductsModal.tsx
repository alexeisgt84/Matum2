import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Calendar,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
  LayoutTemplate,
  Megaphone,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react';
import { buildDefaultProductAdSubtitle, buildProductAdInput } from '../../lib/ads';
import { useAuthStore } from '../../store/authStore';
import { useAdminAdStore } from '../../store/adminAdStore';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Switch } from '../ui/Switch';
import { AdBannerCarousel } from './AdBannerCarousel';
import { AdInFeedCard } from './AdInFeedCard';
import { AdModalPopup } from './AdModalPopup';
import { AdVerticalRail } from './AdVerticalRail';
import type { Ad, AdFormat, PromoteProductCandidate } from '../../types/ad';

interface QuickPromoteProductsModalProps {
  isOpen: boolean;
  products: PromoteProductCandidate[];
  alreadyPromotedIds?: Set<string>;
  onClose: () => void;
  onCreated?: (created: Ad[]) => void;
}

const FORMAT_OPTIONS: { value: AdFormat; label: string; desc: string }[] = [
  { value: 'banner', label: 'Banner Horizontal', desc: 'Carrusel destacado' },
  { value: 'vertical', label: 'Anuncio Vertical', desc: 'Bajo categorías' },
  { value: 'in_feed', label: 'Tarjeta In-Feed', desc: 'Dentro de la grilla' },
  { value: 'modal', label: 'Modal / Popup', desc: '1 vez por sesión' },
];

const toIsoOrNull = (localValue: string): string | null => {
  const trimmed = localValue.trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
};

export const QuickPromoteProductsModal: React.FC<QuickPromoteProductsModalProps> = ({
  isOpen,
  products,
  alreadyPromotedIds,
  onClose,
  onCreated,
}) => {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const { createAdsBulk, saving } = useAdminAdStore();

  const [selectedItems, setSelectedItems] = useState<PromoteProductCandidate[]>([]);
  const [singleTitle, setSingleTitle] = useState('');
  const [singleSubtitle, setSingleSubtitle] = useState('');
  const [sharedSubtitle, setSharedSubtitle] = useState('');
  const [format, setFormat] = useState<AdFormat>('banner');
  const [badgeText, setBadgeText] = useState('Patrocinado');
  const [ctaLabel, setCtaLabel] = useState('Ver producto');
  const [showInStore, setShowInStore] = useState(true);
  const [showInProduct, setShowInProduct] = useState(true);
  const [showInDirectory, setShowInDirectory] = useState(false);
  const [priority, setPriority] = useState<number>(0);
  const [isActive, setIsActive] = useState<boolean>(true);
  const [showSchedule, setShowSchedule] = useState(false);
  const [startsAtLocal, setStartsAtLocal] = useState('');
  const [endsAtLocal, setEndsAtLocal] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const deduped = Array.from(new Map(products.map((p) => [p.id, p])).values());
    setSelectedItems(deduped);
    if (deduped.length === 1) {
      setSingleTitle(deduped[0].name);
      setSingleSubtitle(buildDefaultProductAdSubtitle(deduped[0]) ?? '');
    } else {
      setSingleTitle('');
      setSingleSubtitle('');
    }
    setSharedSubtitle('');
    setFormat('banner');
    setBadgeText('Patrocinado');
    setCtaLabel('Ver producto');
    setShowInStore(true);
    setShowInProduct(true);
    setShowInDirectory(false);
    setPriority(0);
    setIsActive(true);
    setShowSchedule(false);
    setStartsAtLocal('');
    setEndsAtLocal('');
    setFormError(null);
  }, [isOpen, products]);

  const singleItem = selectedItems.length === 1 ? selectedItems[0] : null;
  const isMultiple = selectedItems.length > 1;

  const alreadyPromotedCount = useMemo(() => {
    if (!alreadyPromotedIds || alreadyPromotedIds.size === 0) return 0;
    return selectedItems.filter((item) => alreadyPromotedIds.has(item.id)).length;
  }, [selectedItems, alreadyPromotedIds]);

  const hasPrivateCatalog = useMemo(
    () => selectedItems.some((item) => item.is_public === false),
    [selectedItems]
  );

  const handleRemoveItem = (productId: string) => {
    const remaining = selectedItems.filter((item) => item.id !== productId);
    if (remaining.length === 0) {
      onClose();
      return;
    }
    setSelectedItems(remaining);
    if (remaining.length === 1) {
      setSingleTitle(remaining[0].name);
      setSingleSubtitle(buildDefaultProductAdSubtitle(remaining[0]) ?? '');
    }
  };

  const handlePublish = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setFormError(null);

    if (selectedItems.length === 0) {
      setFormError('Selecciona al menos un producto para anunciar.');
      return;
    }

    if (singleItem && !singleTitle.trim()) {
      setFormError('El título del anuncio es obligatorio.');
      return;
    }

    if (!showInStore && !showInProduct && !showInDirectory) {
      setFormError('Selecciona al menos una vista donde mostrar el anuncio.');
      return;
    }

    const startsAtIso = toIsoOrNull(startsAtLocal);
    const endsAtIso = toIsoOrNull(endsAtLocal);
    if (
      startsAtIso &&
      endsAtIso &&
      new Date(endsAtIso).getTime() < new Date(startsAtIso).getTime()
    ) {
      setFormError('La fecha de fin debe ser posterior a la fecha de inicio.');
      return;
    }

    const sharedTrimmed = sharedSubtitle.trim();
    const inputs = selectedItems.map((item) =>
      buildProductAdInput(item, {
        format,
        badge_text: badgeText,
        cta_label: ctaLabel,
        titleOverride: singleItem ? singleTitle : undefined,
        subtitleOverride: singleItem
          ? singleSubtitle
          : sharedTrimmed
            ? sharedTrimmed
            : undefined,
        show_in_store: showInStore,
        show_in_product: showInProduct,
        show_in_directory: showInDirectory,
        priority,
        is_active: isActive,
        starts_at: startsAtIso,
        ends_at: endsAtIso,
      })
    );

    const created = await createAdsBulk(inputs, user?.id);
    if (created.length > 0) {
      onCreated?.(created);
      onClose();
    }
  };

  const previewAd: Ad | null = singleItem
    ? {
        id: `preview-${singleItem.id}`,
        title: singleTitle.trim() || singleItem.name,
        subtitle: singleSubtitle.trim() || null,
        image_url: singleItem.imagen_url?.trim() || null,
        cta_label: ctaLabel.trim() || 'Ver producto',
        badge_text: badgeText.trim() || 'Patrocinado',
        format,
        destination_type: 'product',
        whatsapp_phone: null,
        whatsapp_message: null,
        product_url: `/${singleItem.catalog_slug || singleItem.catalog_id}/p/${singleItem.id}`,
        target_catalog_id: singleItem.catalog_id,
        target_product_id: singleItem.id,
        show_in_store: showInStore,
        show_in_product: showInProduct,
        show_in_directory: showInDirectory,
        priority,
        is_active: isActive,
        starts_at: null,
        ends_at: null,
        impressions_count: 0,
        clicks_count: 0,
        created_by: user?.id ?? null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        product_price: singleItem.price ?? null,
        product_currency: singleItem.currency ?? null,
      }
    : null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => !saving && onClose()}
      title={
        <span className="inline-flex items-center gap-2">
          <Megaphone size={16} className="text-accent" />
          <span>
            {selectedItems.length > 1
              ? `Agregar ${selectedItems.length} productos a anuncios`
              : 'Agregar producto a anuncios'}
          </span>
        </span>
      }
      footer={
        <div className="w-full flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              onClose();
              navigate('/admin/ads');
            }}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-secondary hover:text-accent transition-colors"
          >
            <span>Panel de anuncios</span>
            <ExternalLink size={12} />
          </button>

          <div className="flex items-center gap-2 ml-auto">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onClose}
              disabled={saving}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              icon={Sparkles}
              onClick={() => void handlePublish()}
              disabled={saving || selectedItems.length === 0}
            >
              {saving
                ? 'Publicando...'
                : selectedItems.length > 1
                  ? `Publicar ${selectedItems.length} anuncios`
                  : 'Publicar anuncio'}
            </Button>
          </div>
        </div>
      }
    >
      <form onSubmit={(e) => void handlePublish(e)} className="space-y-4">
        {formError && (
          <div className="p-2.5 bg-red-500/10 border border-red-500/25 rounded-xl text-xs font-semibold text-red-500">
            {formError}
          </div>
        )}

        {alreadyPromotedCount > 0 && (
          <div className="p-2.5 bg-amber-500/10 border border-amber-500/25 rounded-xl flex items-start gap-2 text-[11px] text-amber-600 dark:text-amber-400">
            <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" />
            <span>
              {alreadyPromotedCount === 1
                ? '1 producto seleccionado ya tiene un anuncio creado; al confirmar se creará un anuncio adicional.'
                : `${alreadyPromotedCount} productos seleccionados ya tienen anuncios creados; al confirmar se crearán anuncios adicionales.`}
            </span>
          </div>
        )}

        {hasPrivateCatalog && (
          <div className="p-2.5 bg-amber-500/10 border border-amber-500/25 rounded-xl flex items-start gap-2 text-[11px] text-amber-600 dark:text-amber-400">
            <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" />
            <span>
              Esta tienda no es pública actualmente. Para que los compradores puedan abrir el enlace del anuncio, debe estar configurada como pública.
            </span>
          </div>
        )}

        {/* Resumen y textos según cantidad */}
        {singleItem ? (
          <div className="space-y-3">
            <div className="flex items-center gap-3 p-2.5 rounded-xl bg-background border border-border">
              {singleItem.imagen_url ? (
                <img
                  src={singleItem.imagen_url}
                  alt={singleItem.name}
                  className="w-12 h-12 rounded-lg object-cover border border-border flex-shrink-0"
                />
              ) : (
                <div className="w-12 h-12 rounded-lg bg-surface border border-border flex items-center justify-center text-secondary flex-shrink-0">
                  <ShoppingBag size={18} />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-primary truncate">{singleItem.name}</p>
                <p className="text-[11px] text-secondary truncate">
                  {singleItem.catalog_name}
                  {singleItem.price !== null && singleItem.price !== undefined
                    ? ` · ${Number(singleItem.price).toLocaleString()} ${singleItem.currency || 'CUP'}`
                    : ''}
                </p>
                <p className="text-[10px] font-mono text-secondary/80 truncate">
                  /{singleItem.catalog_slug || singleItem.catalog_id}/p/{singleItem.id}
                </p>
              </div>
            </div>

            <Input
              label="Título del anuncio *"
              placeholder="Ej: ¡Oferta especial!"
              value={singleTitle}
              onChange={(e) => setSingleTitle(e.target.value)}
              required
            />

            <Input
              label="Descripción / Subtítulo"
              placeholder="Ej: Nombre de la tienda o promoción breve..."
              multiline
              rows={2}
              value={singleSubtitle}
              onChange={(e) => setSingleSubtitle(e.target.value)}
            />
          </div>
        ) : (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-secondary block">
                Productos seleccionados ({selectedItems.length})
              </span>
              <div className="rounded-xl border border-border bg-background divide-y divide-border max-h-44 overflow-y-auto">
                {selectedItems.map((item) => (
                  <div key={item.id} className="p-2 flex items-center gap-2.5">
                    {item.imagen_url ? (
                      <img
                        src={item.imagen_url}
                        alt={item.name}
                        className="w-9 h-9 rounded-lg object-cover border border-border flex-shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-lg bg-surface border border-border flex items-center justify-center text-secondary flex-shrink-0">
                        <ShoppingBag size={14} />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-primary truncate">{item.name}</p>
                      <p className="text-[10px] text-secondary truncate">
                        {item.catalog_name}
                        {item.price !== null && item.price !== undefined
                          ? ` · ${Number(item.price).toLocaleString()} ${item.currency || 'CUP'}`
                          : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(item.id)}
                      className="p-1 rounded-full text-secondary hover:text-red-500 hover:bg-red-500/10 transition-colors"
                      aria-label={`Quitar ${item.name}`}
                      title="Quitar de la selección"
                    >
                      <X size={14} />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <Input
              label="Subtítulo común (Opcional)"
              placeholder="Si lo dejas vacío, cada anuncio mostrará el nombre de su tienda (el precio se sincroniza automáticamente)"
              value={sharedSubtitle}
              onChange={(e) => setSharedSubtitle(e.target.value)}
            />
          </div>
        )}

        {/* Formato */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-secondary">
            <LayoutTemplate size={12} className="text-accent" />
            <span>Formato</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {FORMAT_OPTIONS.map((opt) => {
              const active = format === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setFormat(opt.value)}
                  className={`p-2 rounded-xl border text-left transition-all ${
                    active
                      ? 'border-accent bg-accent/10 text-primary'
                      : 'border-border bg-background text-secondary hover:text-primary'
                  }`}
                >
                  <p className="text-xs font-bold leading-tight">{opt.label}</p>
                  <p className="text-[10px] opacity-80 mt-0.5">{opt.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Badge y CTA */}
        <div className="grid grid-cols-2 gap-2.5">
          <Input
            label="Etiqueta superior"
            placeholder="Patrocinado"
            value={badgeText}
            onChange={(e) => setBadgeText(e.target.value)}
          />
          <Input
            label="Texto del botón (CTA)"
            placeholder="Ver producto"
            value={ctaLabel}
            onChange={(e) => setCtaLabel(e.target.value)}
          />
        </div>

        {/* Ubicaciones */}
        <div className="p-3 rounded-xl border border-border bg-background space-y-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-secondary block">
            Dónde mostrar {isMultiple ? 'los anuncios' : 'el anuncio'}
          </span>
          <Switch
            checked={showInStore}
            onChange={setShowInStore}
            label="Vista Tiendas"
            subtitle="Visible para visitantes en cualquier tienda pública"
          />
          <Switch
            checked={showInProduct}
            onChange={setShowInProduct}
            label="Vista Productos"
            subtitle="Visible en fichas individuales de productos"
          />
          <Switch
            checked={showInDirectory}
            onChange={setShowInDirectory}
            label="Directorio Principal"
            subtitle="Visible en la portada exploradora (/)"
          />
        </div>

        {/* Prioridad y estado */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
          <Input
            label="Prioridad"
            type="number"
            value={priority}
            onChange={(e) => setPriority(Number(e.target.value))}
            helperText="Mayor número sale primero"
          />
          <div className="p-2.5 rounded-xl border border-border bg-background">
            <Switch
              checked={isActive}
              onChange={setIsActive}
              label="Publicar activo"
              subtitle="Visible inmediatamente"
            />
          </div>
        </div>

        {/* Programación opcional */}
        <div className="rounded-xl border border-border bg-background overflow-hidden">
          <button
            type="button"
            onClick={() => setShowSchedule((prev) => !prev)}
            className="w-full px-3 py-2 flex items-center justify-between text-xs font-semibold text-secondary hover:text-primary transition-colors"
          >
            <span className="inline-flex items-center gap-1.5">
              <Calendar size={13} className="text-accent" />
              Programación de vigencia (Opcional)
            </span>
            {showSchedule ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>

          {showSchedule && (
            <div className="px-3 pb-3 pt-1 grid grid-cols-1 sm:grid-cols-2 gap-2.5 border-t border-border">
              <Input
                label="Inicio"
                type="datetime-local"
                value={startsAtLocal}
                onChange={(e) => setStartsAtLocal(e.target.value)}
              />
              <Input
                label="Fin"
                type="datetime-local"
                value={endsAtLocal}
                onChange={(e) => setEndsAtLocal(e.target.value)}
              />
            </div>
          )}
        </div>

        {/* Vista previa en vivo para 1 producto */}
        {previewAd && (
          <div className="p-3 rounded-xl border border-border bg-background space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-secondary">
              <Eye size={12} className="text-accent" />
              <span>Vista Previa</span>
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
          </div>
        )}
      </form>
    </Modal>
  );
};
