import React from 'react';
import { ShoppingBag, Check } from 'lucide-react';
import {
  PRODUCT_BADGE_STYLES,
  normalizeBadgeStyle,
  type ProductBadgeStyle,
  type ProductBadgeTimingContext,
} from '../../constants/productBadges';
import { ProductBadgesOverlay, ProductBadgesInline } from '../products/ProductBadges';

interface BadgeStyleSelectorProps {
  value?: string | null;
  onChange: (style: ProductBadgeStyle) => void;
}

const PREVIEW_BADGE_CONTEXT: ProductBadgeTimingContext = {
  price_drop_percent: 45,
  price_drop_expires_at: '2099-12-31T23:59:59.000Z',
};

/**
 * Selector visual para que cada tienda elija el estilo de etiqueta de sus productos.
 */
export const BadgeStyleSelector: React.FC<BadgeStyleSelectorProps> = ({
  value,
  onChange,
}) => {
  const activeStyle = normalizeBadgeStyle(value);

  return (
    <div className="space-y-2 border-t border-border/40 pt-4">
      <div className="flex items-center justify-between">
        <label className="text-[9px] font-bold text-secondary uppercase tracking-wider block ml-0.5">
          Estilo de etiquetas en productos
        </label>
        <span className="text-[10px] text-secondary">
          Se aplica a ofertas, rebajas y estados
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
        {PRODUCT_BADGE_STYLES.map((option) => {
          const isActive = activeStyle === option.id;

          return (
            <button
              key={option.id}
              type="button"
              onClick={() => onChange(option.id)}
              aria-pressed={isActive}
              className={`group relative flex flex-col p-2.5 rounded-xl border text-left transition-all ${
                isActive
                  ? 'border-[var(--accent)] bg-[var(--accent)]/10 ring-1 ring-[var(--accent)]/40'
                  : 'border-border bg-surface-hover/30 hover:bg-surface-hover/60'
              }`}
            >
              {isActive && (
                <span className="absolute top-1.5 right-1.5 z-30 w-4 h-4 rounded-full bg-[var(--accent)] text-[var(--accent-text)] flex items-center justify-center shadow">
                  <Check size={10} strokeWidth={3} />
                </span>
              )}

              {/* Mini vista previa de tarjeta */}
              <div className="relative w-full aspect-[4/3] rounded-lg bg-surface border border-border/70 flex items-center justify-center mb-2">
                <div className="w-full h-full rounded-lg overflow-hidden flex items-center justify-center text-secondary/40">
                  <ShoppingBag size={20} strokeWidth={1.5} />
                </div>
                <ProductBadgesOverlay
                  badgeContext={PREVIEW_BADGE_CONTEXT}
                  badgeStyle={option.id}
                  size="xs"
                />
              </div>

              {option.id === 'inline_price' ? (
                <div className="flex items-center gap-1.5 mb-1">
                  <span className="text-xs font-extrabold text-primary tabular-nums">$110</span>
                  <ProductBadgesInline badgeContext={PREVIEW_BADGE_CONTEXT} short />
                </div>
              ) : (
                <div className="text-[11px] font-extrabold text-primary tabular-nums mb-1 opacity-75">
                  $110.00
                </div>
              )}

              <div className="text-xs font-bold text-primary truncate w-full">{option.name}</div>
              <div className="text-[10px] text-secondary truncate w-full">{option.subtitle}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
