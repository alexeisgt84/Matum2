import React from 'react';
import { Minus, Plus, Share2, ShoppingBag, ShoppingCart, MessageCircle, Edit2, Ban, CheckCircle2, Check, Megaphone } from 'lucide-react';
import type { PublicProduct } from '../../types/store';
import { getPriceDropSavings, type PriceParts } from '../../lib/pricing';
import { PriceTag } from './PriceTag';
import { ProductBadgesOverlay, ProductBadgesInline } from '../products/ProductBadges';
import { getActivePriceDropPercent, normalizeBadgeStyle } from '../../constants/productBadges';

interface ProductCardProps {
  product: PublicProduct;
  quantity: number;
  price: PriceParts | null;
  categoryName?: string | null;
  badgeStyle?: string | null;
  showCommission?: boolean;
  /** Carga la imagen con prioridad (primeras filas visibles) */
  priority?: boolean;
  isMarketplace?: boolean;
  isOwner?: boolean;
  adSelectionMode?: boolean;
  isSelectedForAd?: boolean;
  isPromotedInAds?: boolean;
  productHref?: string;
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
  categoryName,
  badgeStyle,
  showCommission = false,
  priority = false,
  isMarketplace = false,
  isOwner = false,
  adSelectionMode = false,
  isSelectedForAd = false,
  isPromotedInAds = false,
  productHref,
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
  const resolvedBadgeStyle = normalizeBadgeStyle(badgeStyle);
  const activeDropPercent = getActivePriceDropPercent(product);
  const savings = getPriceDropSavings(price, product, activeDropPercent);

  const handleCardActivate = () => {
    if (adSelectionMode && onToggleAdSelect) {
      onToggleAdSelect();
      return;
    }
    onOpen();
  };

  return (
    <div
      role={productHref ? undefined : 'link'}
      tabIndex={productHref ? undefined : 0}
      onClick={handleCardActivate}
      onKeyDown={e => {
        if (!productHref && e.key === 'Enter') handleCardActivate();
      }}
      aria-label={productHref ? undefined : product.name}
      className={`group relative flex flex-col min-w-0 w-full cursor-pointer animate-store-fade-up focus-visible:outline-none rounded-2xl bg-surface border shadow-sm hover:shadow-xl transition-all duration-300 font-store ${
        resolvedBadgeStyle === 'circular_seal' ? 'overflow-visible' : 'overflow-hidden'
      } ${
        adSelectionMode && isSelectedForAd
          ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/50 bg-[var(--accent)]/5'
          : 'border-border/70 hover:border-[var(--accent)]/40'
      }`}
    >
      {/* Imagen protagonista 1:1 */}
      <div className="relative w-full aspect-square shrink-0 bg-surface-hover/40">
        <div
          className={`absolute inset-0 w-full h-full overflow-hidden bg-surface-hover/50 group-focus-visible:ring-1 group-focus-visible:ring-[var(--accent)] ${
            resolvedBadgeStyle === 'circular_seal' ? 'rounded-t-2xl' : ''
          }`}
        >
          {product.imagen_url ? (
            <img
              src={product.imagen_url}
              alt={product.name}
              loading={priority ? 'eager' : 'lazy'}
              decoding="async"
              className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-secondary/60">
              <ShoppingBag size={28} strokeWidth={1.5} />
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
              className={`absolute top-2 left-2 w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all shadow z-20 ${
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
            <span className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-accent text-accent-text text-[9px] font-bold shadow-md z-10">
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
          {!adSelectionMode && !isOutOfStock && onQuickAddToAds && (
            <button
              type="button"
              onClick={e => {
                e.stopPropagation();
                onQuickAddToAds();
              }}
              title={isPromotedInAds ? 'Ya en anuncios · Agregar otro anuncio' : 'Agregar a anuncios'}
              aria-label={`Agregar ${product.name} a anuncios`}
              className={`inline-flex absolute bottom-2 left-2 w-7 h-7 items-center justify-center rounded-full backdrop-blur-md transition-all active:scale-90 shadow-sm z-10 ${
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
            className="inline-flex absolute bottom-2 right-2 w-7 h-7 items-center justify-center rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md text-white transition-all active:scale-90 shadow-sm z-10"
            aria-label={`Compartir ${product.name}`}
          >
            <Share2 size={13} />
          </button>
        </div>

        {/* Etiquetas comerciales según estilo configurado por la tienda */}
        <ProductBadgesOverlay
          badges={product.badges}
          badgeContext={product}
          badgeStyle={badgeStyle}
          isFeatured={product.is_featured}
          size="sm"
        />
      </div>

      {/* Cuerpo de la tarjeta */}
      <div className="p-3 sm:p-4 flex flex-col flex-1 min-w-0">
        {categoryName && (
          <span className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-secondary/75 truncate mb-1">
            {categoryName}
          </span>
        )}

        <h3 className="font-display text-base sm:text-lg font-bold text-primary leading-snug truncate">
          {productHref ? (
            <a
              href={productHref}
              onClick={e => {
                e.preventDefault();
                e.stopPropagation();
                handleCardActivate();
              }}
              className="hover:underline focus-visible:outline-none focus-visible:underline"
            >
              {product.name}
            </a>
          ) : (
            product.name
          )}
        </h3>

        {product.description && product.description.trim() && (
          <p className="text-xs text-secondary/80 truncate mt-1">
            {product.description.trim()}
          </p>
        )}

        {/* Pie de tarjeta: Precio, ahorro, metadatos y botón ancho */}
        <div className="mt-auto pt-2.5 sm:pt-3 border-t border-border/50 flex flex-col gap-2">
          <div>
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <PriceTag
                parts={price}
                stacked
                className="font-display text-2xl sm:text-3xl font-extrabold text-primary tracking-tight leading-tight"
                secondaryClassName="text-xs font-medium text-secondary"
              />
              {savings && (
                <span className="text-xs sm:text-sm text-secondary/65 line-through tabular-nums">
                  {savings.originalMain}
                </span>
              )}
              {resolvedBadgeStyle === 'inline_price' && (
                <ProductBadgesInline
                  badges={product.badges}
                  badgeContext={product}
                  short
                />
              )}
            </div>

            {savings && (
              <p className="text-[11px] font-semibold text-[var(--accent)] mt-0.5 tabular-nums">
                Ahorras {savings.savedMain} ({savings.percent}%)
              </p>
            )}
          </div>

          <div className="flex flex-col gap-0.5 text-[10px] leading-tight">
            <span className="text-secondary truncate">
              {product.delivery_cost !== null && product.delivery_cost !== undefined
                ? Number(product.delivery_cost) === 0
                  ? 'Domicilio: Gratis'
                  : `Domicilio: ${product.delivery_cost} ${product.delivery_currency || 'CUP'}`
                : 'Domicilio: A coordinar'}
            </span>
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

          {/* Botón de acción ancho completo */}
          <div className="pt-0.5" onClick={e => e.stopPropagation()}>
            {isMarketplace ? (
              isOwner ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={stop(onToggleStock)}
                    title={isOutOfStock ? 'Marcar como disponible' : 'Marcar como agotado'}
                    className={`flex-1 h-8 sm:h-9 inline-flex items-center justify-center gap-1 rounded-xl text-xs font-semibold transition-all active:scale-95 ${
                      isOutOfStock
                        ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                        : 'bg-amber-600/85 text-white hover:bg-amber-700'
                    }`}
                    aria-label={isOutOfStock ? 'Marcar disponible' : 'Marcar agotado'}
                  >
                    {isOutOfStock ? <CheckCircle2 size={13} /> : <Ban size={13} />}
                    <span>{isOutOfStock ? 'Disponible' : 'Agotado'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={stop(onEditMarketplace)}
                    title="Editar producto"
                    className="h-8 sm:h-9 px-3 inline-flex items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-text)] hover:bg-[var(--accent-hover)] transition-all active:scale-95"
                    aria-label={`Editar ${product.name}`}
                  >
                    <Edit2 size={13} />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={stop(onContactWhatsApp || onOpen)}
                  className="w-full py-2 sm:py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.98] transition-all"
                  aria-label={`Contactar por ${product.name}`}
                >
                  <MessageCircle size={14} />
                  <span>Contactar</span>
                </button>
              )
            ) : isOutOfStock ? (
              <div className="w-full py-2 px-3 rounded-xl bg-surface-hover/60 border border-border/60 text-secondary/70 text-xs font-semibold text-center">
                No disponible
              </div>
            ) : quantity > 0 ? (
              <div className="w-full h-8 sm:h-9 flex items-center justify-between px-1.5 rounded-xl bg-surface-hover/70 border border-border text-primary animate-store-fade-up">
                <button
                  type="button"
                  onClick={stop(onRemove)}
                  className="w-7 h-7 inline-flex items-center justify-center rounded-lg hover:bg-surface active:scale-90 transition-transform"
                  aria-label={`Quitar una unidad de ${product.name}`}
                >
                  <Minus size={13} />
                </button>
                <span className="text-xs sm:text-sm font-bold tabular-nums px-1" aria-live="polite">
                  {quantity} en carrito
                </span>
                <button
                  type="button"
                  onClick={stop(onAdd)}
                  className="w-7 h-7 inline-flex items-center justify-center rounded-lg bg-[var(--accent)] text-[var(--accent-text)] hover:bg-[var(--accent-hover)] active:scale-90 transition-transform"
                  aria-label={`Añadir una unidad de ${product.name}`}
                >
                  <Plus size={13} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={stop(onAdd)}
                className="w-full py-2 sm:py-2.5 px-3 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-text)] font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] shadow-sm"
                aria-label={`Agregar ${product.name} al pedido`}
              >
                <ShoppingCart size={14} />
                <span>Agregar al carrito</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

/** Esqueleto de carga de la cuadrícula de productos. */
export const ProductGridSkeleton: React.FC<{ count?: number }> = ({ count = 8 }) => (
  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3.5" aria-hidden="true">
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className="flex flex-col rounded-2xl bg-surface border border-border/70 overflow-hidden">
        <div className="aspect-square bg-surface-hover/60 animate-pulse" />
        <div className="p-3 sm:p-4 flex flex-col gap-2">
          <div className="h-2.5 w-1/3 rounded bg-surface-hover animate-pulse" />
          <div className="h-4 w-4/5 rounded bg-surface-hover animate-pulse" />
          <div className="pt-2 border-t border-border/50 flex flex-col gap-2">
            <div className="h-5 w-1/2 rounded bg-surface-hover animate-pulse" />
            <div className="h-8 w-full rounded-xl bg-surface-hover animate-pulse" />
          </div>
        </div>
      </div>
    ))}
  </div>
);
