import React from 'react';
import { Minus, Plus, Share2, ShoppingBag, MessageCircle, Edit2, Ban, CheckCircle2, Check, Megaphone } from 'lucide-react';
import type { PublicProduct } from '../../types/store';
import type { PriceParts } from '../../lib/pricing';
import { PriceTag } from './PriceTag';
import { ProductBadgesOverlay } from '../products/ProductBadges';

interface ProductCardProps {
  product: PublicProduct;
  quantity: number;
  price: PriceParts | null;
  showCommission?: boolean;
  /** Carga la imagen con prioridad (primeras filas visibles) */
  priority?: boolean;
  isMarketplace?: boolean;
  isOwner?: boolean;
  adSelectionMode?: boolean;
  isSelectedForAd?: boolean;
  isPromotedInAds?: boolean;
  onToggleAdSelect?: () => void;
  onQuickAddToAds?: () => void;
  onOpen: () => void;
  onAdd: () => void;
  onRemove: () => void;
  onShare: (e: React.MouseEvent) => void;
  onToggleStock?: () => void;
  onEditMarketplace?: () => void;
  onContactWhatsApp?: () => void;
}

/** Tarjeta vertical de producto con la imagen como protagonista y radio de 10px (rounded-card). */
export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  quantity,
  price,
  showCommission = false,
  priority = false,
  isMarketplace = false,
  isOwner = false,
  adSelectionMode = false,
  isSelectedForAd = false,
  isPromotedInAds = false,
  onToggleAdSelect,
  onQuickAddToAds,
  onOpen,
  onAdd,
  onRemove,
  onShare,
  onToggleStock,
  onEditMarketplace,
  onContactWhatsApp,
}) => {
  const stop = (fn?: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation();
    if (fn) fn();
  };

  const isOutOfStock = Boolean(product.is_out_of_stock || product.stock_status === 'out_of_stock');

  const handleCardActivate = () => {
    if (adSelectionMode && onToggleAdSelect) {
      onToggleAdSelect();
      return;
    }
    onOpen();
  };

  return (
    <article
      role="link"
      tabIndex={0}
      onClick={handleCardActivate}
      onKeyDown={e => {
        if (e.key === 'Enter') handleCardActivate();
      }}
      aria-label={product.name}
      className={`group relative flex flex-col justify-between cursor-pointer animate-store-fade-up focus-visible:outline-none rounded-card bg-surface/40 border p-1.5 transition-colors ${
        adSelectionMode && isSelectedForAd
          ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/50 bg-[var(--accent)]/5'
          : 'border-border/70 hover:border-[var(--accent)]/40'
      }`}
    >
      <div>
        {/* Imagen */}
        <div className="relative aspect-square">
          <div className="relative w-full h-full overflow-hidden rounded-card bg-surface border border-border group-focus-visible:ring-1 group-focus-visible:ring-[var(--accent)]">
            {product.imagen_url ? (
              <img
                src={product.imagen_url}
                alt={product.name}
                loading={priority ? 'eager' : 'lazy'}
                decoding="async"
                className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-secondary/60">
                <ShoppingBag size={24} strokeWidth={1.5} />
              </div>
            )}

            {/* Checkbox de selección para anuncios (modo selección admin) */}
            {adSelectionMode && (
              <button
                type="button"
                onClick={stop(onToggleAdSelect)}
                aria-label={
                  isSelectedForAd
                    ? `Quitar ${product.name} de selección para anuncios`
                    : `Seleccionar ${product.name} para anuncios`
                }
                className={`absolute top-1.5 left-1.5 w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all shadow z-20 ${
                  isSelectedForAd
                    ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-text)] scale-105'
                    : 'bg-black/50 border-white/80 text-transparent hover:border-white'
                }`}
              >
                <Check size={13} strokeWidth={3} />
              </button>
            )}

            {/* Badge superior izquierdo: Tu publicación */}
            {!adSelectionMode && isMarketplace && isOwner && (
              <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-accent text-accent-text text-[9px] font-bold shadow-md z-10">
                Tu producto
              </span>
            )}

            {isOutOfStock && (
              <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px] flex items-center justify-center z-10 pointer-events-none">
                <span className="px-2.5 py-1 rounded-md bg-red-600/90 text-white text-[10px] font-bold uppercase tracking-wider shadow-md">
                  Agotado
                </span>
              </div>
            )}

            {/* Acción rápida: Agregar a anuncios (solo Admin General fuera de modo selección) */}
            {!adSelectionMode && onQuickAddToAds && (
              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  onQuickAddToAds();
                }}
                title={isPromotedInAds ? 'Ya en anuncios · Agregar otro anuncio' : 'Agregar a anuncios'}
                aria-label={`Agregar ${product.name} a anuncios`}
                className={`inline-flex absolute bottom-1.5 left-1.5 w-7 h-7 items-center justify-center rounded-full backdrop-blur-md transition-all active:scale-90 shadow-sm z-10 ${
                  isPromotedInAds
                    ? 'bg-amber-500/90 hover:bg-amber-500 text-slate-950'
                    : 'bg-black/55 hover:bg-[var(--accent)] text-white hover:text-[var(--accent-text)]'
                }`}
              >
                <Megaphone size={13} />
              </button>
            )}

            {/* Compartir (en esquina inferior derecha para no interferir con las etiquetas) */}
            <button
              type="button"
              onClick={e => {
                e.stopPropagation();
                onShare(e);
              }}
              className="inline-flex absolute bottom-1.5 right-1.5 w-7 h-7 items-center justify-center rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md text-white transition-all active:scale-90 shadow-sm z-10"
              aria-label={`Compartir ${product.name}`}
            >
              <Share2 size={13} />
            </button>
          </div>

          {/* Etiquetas comerciales en la esquina superior derecha (sobresalen del borde) */}
          <ProductBadgesOverlay
            badges={product.badges}
            badgeContext={product}
            isFeatured={product.is_featured}
            size="sm"
          />
        </div>

        {/* Información superior */}
        <div className="pt-1.5 px-0.5 flex flex-col gap-0.5">
          <h3 className="text-xs font-medium text-primary leading-snug line-clamp-2">
            {product.name}
          </h3>
        </div>
      </div>

      {/* Pie de tarjeta: Precio + botón, y debajo domicilio y comisión */}
      <div className="pt-2 px-0.5 mt-auto flex flex-col gap-1">
        <div className="flex items-end justify-between gap-1.5">
          <div className="min-w-0 flex-1">
            <PriceTag
              parts={price}
              stacked
              className="font-display text-2xl sm:text-3xl font-extrabold text-primary tracking-tight leading-tight"
              secondaryClassName="text-xs font-medium text-secondary"
            />
          </div>

          {/* Agregar / cantidad o acciones de Marketplace */}
          <div className="shrink-0" onClick={e => e.stopPropagation()}>
          {isMarketplace ? (
            isOwner ? (
              <div className="flex items-center gap-1 bg-surface/95 backdrop-blur-md p-0.5 rounded-full border border-border shadow-sm">
                <button
                  type="button"
                  onClick={stop(onToggleStock)}
                  title={isOutOfStock ? 'Marcar como disponible' : 'Marcar como agotado'}
                  className={`w-7 h-7 inline-flex items-center justify-center rounded-full transition-all active:scale-90 ${
                    isOutOfStock
                      ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                      : 'bg-amber-600/80 text-white hover:bg-amber-700'
                  }`}
                  aria-label={isOutOfStock ? 'Marcar disponible' : 'Marcar agotado'}
                >
                  {isOutOfStock ? <CheckCircle2 size={13} /> : <Ban size={13} />}
                </button>
                <button
                  type="button"
                  onClick={stop(onEditMarketplace)}
                  title="Editar producto"
                  className="w-7 h-7 inline-flex items-center justify-center rounded-full bg-accent text-accent-text hover:bg-accent-hover transition-all active:scale-90"
                  aria-label={`Editar ${product.name}`}
                >
                  <Edit2 size={12} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={stop(onContactWhatsApp || onOpen)}
                className="h-7 px-2.5 inline-flex items-center gap-1 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold shadow-sm active:scale-90 transition-all"
                aria-label={`Contactar por ${product.name}`}
              >
                <MessageCircle size={12} />
                <span>Contactar</span>
              </button>
            )
          ) : isOutOfStock ? null : quantity > 0 ? (
            <div className="flex items-center h-7 rounded-full bg-surface border border-border shadow-sm text-primary animate-store-fade-up">
              <button
                type="button"
                onClick={stop(onRemove)}
                className="w-7 h-7 inline-flex items-center justify-center rounded-full hover:bg-surface-hover active:scale-90 transition-transform"
                aria-label={`Quitar una unidad de ${product.name}`}
              >
                <Minus size={12} />
              </button>
              <span className="min-w-[1.1rem] text-center text-xs font-bold tabular-nums px-0.5" aria-live="polite">
                {quantity}
              </span>
              <button
                type="button"
                onClick={stop(onAdd)}
                className="w-7 h-7 inline-flex items-center justify-center rounded-full hover:bg-surface-hover active:scale-90 transition-transform"
                aria-label={`Añadir una unidad de ${product.name}`}
              >
                <Plus size={12} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={stop(onAdd)}
              className="w-7 h-7 inline-flex items-center justify-center rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-text)] shadow-sm active:scale-90 transition-all"
              aria-label={`Agregar ${product.name} al pedido`}
            >
              <Plus size={14} strokeWidth={2.5} />
            </button>
          )}
          </div>
        </div>

        {((product.delivery_cost !== null && product.delivery_cost !== undefined) ||
          (showCommission && (product.commission_amount ?? 0) > 0) ||
          Boolean(product.warranty && product.warranty.trim())) && (
          <div className="flex flex-col gap-0.5 text-[9px] leading-tight">
            {product.delivery_cost !== null && product.delivery_cost !== undefined && (
              <span className="text-secondary truncate">
                {Number(product.delivery_cost) === 0
                  ? 'Domicilio: Gratis'
                  : `Domicilio: ${product.delivery_cost} ${product.delivery_currency || 'CUP'}`}
              </span>
            )}
            {product.warranty && product.warranty.trim() && (
              <span className="text-emerald-600 dark:text-emerald-400 font-medium truncate">
                Garantía: {product.warranty.trim()}
              </span>
            )}
            {showCommission && (product.commission_amount ?? 0) > 0 && (
              <span className="text-emerald-600 dark:text-emerald-400 font-medium truncate">
                Comisión: +{product.commission_amount} {product.commission_currency || 'CUP'}
              </span>
            )}
          </div>
        )}
      </div>
    </article>
  );
};

/** Esqueleto de carga de la cuadrícula de productos. */
export const ProductGridSkeleton: React.FC<{ count?: number }> = ({ count = 8 }) => (
  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3.5" aria-hidden="true">
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className="flex flex-col justify-between gap-1.5 rounded-card bg-surface/40 border border-border/70 p-1.5">
        <div className="flex flex-col gap-1.5">
          <div className="aspect-square rounded-card bg-surface border border-border animate-pulse" />
          <div className="h-3 w-4/5 rounded-md bg-surface animate-pulse" />
        </div>
        <div className="flex items-end justify-between pt-1">
          <div className="h-5 w-2/5 rounded-md bg-surface animate-pulse" />
          <div className="w-7 h-7 rounded-full bg-surface animate-pulse" />
        </div>
      </div>
    ))}
  </div>
);
