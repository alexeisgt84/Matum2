import React from 'react';
import { getProductBadgeDefs, type ProductBadgeTimingContext } from '../../constants/productBadges';

interface ProductBadgesOverlayProps {
  badges?: string[] | null;
  badgeContext?: ProductBadgeTimingContext | null;
  isFeatured?: boolean;
  size?: 'xs' | 'sm' | 'md';
  compact?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<'xs' | 'sm' | 'md', string> = {
  xs: 'px-2 pt-1.5 pb-1 text-[8px]',
  sm: 'px-2.5 pt-2 pb-1 text-[8px] sm:text-[9px]',
  md: 'px-3 pt-2.5 pb-1.5 text-[10px] sm:text-[11px]',
};

const TRIANGLE_SIZE_CLASSES: Record<'xs' | 'sm' | 'md', { box: string; pad: string; number: string; symbol: string }> = {
  xs: {
    box: 'w-12 h-12',
    pad: 'pt-1.5 pr-1.5',
    number: 'text-base',
    symbol: 'text-[9px]',
  },
  sm: {
    box: 'w-14 h-14 sm:w-16 sm:h-16',
    pad: 'pt-1.5 pr-1.5 sm:pt-2 sm:pr-2',
    number: 'text-lg sm:text-xl',
    symbol: 'text-[10px] sm:text-xs',
  },
  md: {
    box: 'w-20 h-20 sm:w-24 sm:h-24',
    pad: 'pt-2.5 pr-2.5 sm:pt-3 sm:pr-3',
    number: 'text-2xl sm:text-3xl',
    symbol: 'text-sm sm:text-base',
  },
};

const COMPACT_TRIANGLE_CLASSES = {
  box: 'w-10 h-10',
  pad: 'pt-1 pr-1',
  number: 'text-[13px]',
  symbol: 'text-[8px]',
};

/**
 * Muestra la etiqueta comercial activa del producto (máximo 1).
 * Las rebajas de precio se muestran en forma de triángulo en la esquina superior derecha
 * con el porcentaje en grande; el resto sobresale desde arriba con pliegue trasero 3D.
 */
export const ProductBadgesOverlay: React.FC<ProductBadgesOverlayProps> = ({
  badges,
  badgeContext,
  size = 'sm',
  compact = false,
  className = '',
}) => {
  const defs = getProductBadgeDefs(badges, badgeContext);
  if (defs.length === 0) return null;

  const badge = defs[0];

  if (badge.id === 'price_drop' && badge.percent !== undefined) {
    const triangleSize = compact ? COMPACT_TRIANGLE_CLASSES : TRIANGLE_SIZE_CLASSES[size];

    return (
      <div
        data-testid="product-badges-overlay"
        className="absolute top-0 right-0 z-20 pointer-events-none drop-shadow-[0_2px_6px_rgba(0,0,0,0.28)]"
      >
        <span
          title={badge.label}
          data-badge-id={badge.id}
          data-badge-shape="triangle"
          style={{ clipPath: 'polygon(0 0, 100% 0, 100% 100%)' }}
          className={`relative flex items-start justify-end rounded-tr-xl bg-gradient-to-bl from-rose-600 via-rose-600 to-rose-700 text-white select-none ${triangleSize.box} ${triangleSize.pad}`}
        >
          <span
            aria-hidden="true"
            className="inline-flex items-baseline font-black leading-none tracking-tighter tabular-nums"
          >
            <span className={`${triangleSize.symbol} font-extrabold opacity-90`}>-</span>
            <span className={triangleSize.number}>{badge.percent}</span>
            <span className={`${triangleSize.symbol} font-extrabold`}>%</span>
          </span>
          <span className="sr-only">{badge.label}</span>
        </span>
      </div>
    );
  }

  const hasCustomPosition = /\b(top-|-top-|right-|-right-|inset-)/.test(className);
  const defaultPosition = compact ? '-top-1 right-1' : '-top-1.5 right-2';

  return (
    <div
      data-testid="product-badges-overlay"
      className={`absolute ${hasCustomPosition ? '' : defaultPosition} z-20 pointer-events-none ${className}`.trim()}
    >
      <span
        title={badge.label}
        data-badge-id={badge.id}
        className={`relative inline-flex items-center justify-center font-bold uppercase tracking-wider border-x border-b rounded-t-sm rounded-b-md shadow-[0_2px_6px_rgba(0,0,0,0.18)] leading-tight whitespace-nowrap select-none ${
          compact
            ? 'w-3 h-3 rounded-t-[2px] rounded-b-sm'
            : SIZE_CLASSES[size]
        } ${badge.badgeClass}`}
      >
        <span
          aria-hidden="true"
          className={`absolute top-0 ${
            compact
              ? '-left-[3px] border-b-[4px] border-l-[3px]'
              : '-left-[5px] border-b-[6px] border-l-[5px]'
          } w-0 h-0 border-l-transparent ${badge.foldTopClass}`}
        />
        {compact ? (
          <span className="sr-only">{badge.label}</span>
        ) : (
          <span>{badge.label}</span>
        )}
      </span>
    </div>
  );
};

interface ProductBadgesInlineProps {
  badges?: string[] | null;
  badgeContext?: ProductBadgeTimingContext | null;
  isFeatured?: boolean;
  className?: string;
}

/**
 * Muestra la etiqueta comercial activa en formato lineal para filas de metadatos o cabeceras.
 */
export const ProductBadgesInline: React.FC<ProductBadgesInlineProps> = ({
  badges,
  badgeContext,
  className = '',
}) => {
  const defs = getProductBadgeDefs(badges, badgeContext);
  if (defs.length === 0) return null;

  const badge = defs[0];

  return (
    <div
      data-testid="product-badges-inline"
      className={`inline-flex flex-wrap items-center gap-1 ${className}`.trim()}
    >
      <span
        key={badge.id}
        title={badge.description}
        data-badge-id={badge.id}
        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[9px] font-bold uppercase tracking-wider select-none ${badge.inlineClass}`}
      >
        <span
          aria-hidden="true"
          className={`w-1.5 h-1.5 rounded-full shrink-0 ${badge.dotClass}`}
        />
        <span>{badge.label}</span>
      </span>
    </div>
  );
};
