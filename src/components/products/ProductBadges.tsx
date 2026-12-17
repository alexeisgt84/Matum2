import React from 'react';
import {
  getProductBadgeDefs,
  normalizeBadgeStyle,
  type ProductBadgeTimingContext,
} from '../../constants/productBadges';

interface ProductBadgesOverlayProps {
  badges?: string[] | null;
  badgeContext?: ProductBadgeTimingContext | null;
  badgeStyle?: string | null;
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
    box: 'w-16 h-16 sm:w-20 sm:h-20',
    pad: 'pt-2 pr-2 sm:pt-2.5 sm:pr-2.5',
    number: 'text-xl sm:text-2xl',
    symbol: 'text-xs sm:text-sm',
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
  badgeStyle,
  size = 'sm',
  compact = false,
  className = '',
}) => {
  const defs = getProductBadgeDefs(badges, badgeContext);
  if (defs.length === 0) return null;

  const badge = defs[0];
  const style = compact ? 'default' : normalizeBadgeStyle(badgeStyle);
  const isPriceDrop = badge.id === 'price_drop' && badge.percent !== undefined;
  const shortText = isPriceDrop ? `-${badge.percent}%` : badge.label;

  // Estilo 5: Integrada al Precio (imagen completamente limpia)
  if (style === 'inline_price') {
    return null;
  }

  // Estilo 1: Esquina Clásica (píldora flotante arriba a la izquierda)
  if (style === 'classic_corner') {
    const padSize =
      size === 'md'
        ? 'px-3.5 py-1 text-sm'
        : size === 'xs'
          ? 'px-2 py-0.5 text-[10px]'
          : 'px-3 py-1 text-xs sm:text-sm';

    return (
      <div
        data-testid="product-badges-overlay"
        className={`absolute top-2.5 left-2.5 z-20 pointer-events-none ${className}`.trim()}
      >
        <span
          title={badge.label}
          data-badge-id={badge.id}
          data-badge-style={style}
          className={`inline-flex items-center rounded-full font-extrabold tracking-wide shadow-md select-none border ${padSize} ${badge.badgeClass}`}
        >
          {shortText}
        </span>
      </div>
    );
  }

  // Estilo 2: Cinta Diagonal (banda 45° en esquina superior derecha)
  if (style === 'diagonal_ribbon') {
    const ribbonSize =
      size === 'md'
        ? 'top-5 -right-10 w-40 py-1.5 text-sm'
        : size === 'xs'
          ? 'top-3 -right-8 w-28 py-0.5 text-[9px]'
          : 'top-4 -right-10 w-36 py-1.5 text-xs sm:text-sm';

    return (
      <div
        data-testid="product-badges-overlay"
        className={`absolute inset-0 overflow-hidden rounded-t-2xl z-20 pointer-events-none ${className}`.trim()}
      >
        <span
          title={badge.label}
          data-badge-id={badge.id}
          data-badge-style={style}
          className={`absolute text-center font-extrabold tracking-wider uppercase rotate-45 shadow-md select-none ${ribbonSize} ${badge.badgeClass}`}
        >
          {isPriceDrop ? `-${badge.percent}%` : badge.label}
        </span>
      </div>
    );
  }

  // Estilo 3: Sello Circular (sticker flotante arriba a la derecha con borde)
  if (style === 'circular_seal') {
    const sealSize =
      size === 'md'
        ? 'w-20 h-20 -top-3 -right-3'
        : size === 'xs'
          ? 'w-11 h-11 -top-1.5 -right-1.5'
          : 'w-14 h-14 sm:w-16 sm:h-16 -top-2.5 -right-2.5';
    const sealBorder = size === 'md' ? 'border-4' : size === 'xs' ? 'border-2' : 'border-[3px]';

    return (
      <div
        data-testid="product-badges-overlay"
        className={`absolute z-20 pointer-events-none ${sealSize} ${className}`.trim()}
      >
        <span
          title={badge.label}
          data-badge-id={badge.id}
          data-badge-style={style}
          className={`w-full h-full rounded-full shadow-lg flex flex-col items-center justify-center leading-none transform rotate-12 group-hover:rotate-0 transition-transform duration-300 select-none ${badge.badgeClass} ${sealBorder} border-white dark:border-slate-900`}
        >
          {isPriceDrop ? (
            <>
              <span
                className={
                  size === 'md'
                    ? 'text-lg font-extrabold'
                    : size === 'xs'
                      ? 'text-[11px] font-extrabold'
                      : 'text-sm sm:text-base font-extrabold'
                }
              >
                {badge.percent}%
              </span>
              <span className="text-[9px] sm:text-[10px] font-bold tracking-wider uppercase">OFF</span>
            </>
          ) : (
            <span className="text-[8px] sm:text-[9px] font-extrabold uppercase text-center px-1 leading-tight">
              {badge.label}
            </span>
          )}
        </span>
      </div>
    );
  }

  // Estilo 4: Franja Superior (barra promocional pegada al borde superior)
  if (style === 'top_banner') {
    const bannerPad =
      size === 'md'
        ? 'py-2 px-4 text-xs'
        : size === 'xs'
          ? 'py-1 px-2 text-[9px]'
          : 'py-1.5 px-3 text-[11px] sm:text-xs';

    return (
      <div
        data-testid="product-badges-overlay"
        className={`absolute top-0 inset-x-0 z-20 pointer-events-none overflow-hidden rounded-t-2xl ${className}`.trim()}
      >
        <div
          title={badge.label}
          data-badge-id={badge.id}
          data-badge-style={style}
          className={`w-full text-center font-extrabold tracking-wider uppercase flex items-center justify-center gap-1 shadow-sm select-none ${bannerPad} ${badge.badgeClass}`}
        >
          <span>{isPriceDrop ? `OFERTA · -${badge.percent}%` : badge.label}</span>
        </div>
      </div>
    );
  }

  // Estilo 6: Etiqueta Colgante / Bookmark (pegada al borde superior izquierdo)
  if (style === 'bookmark_tag') {
    const tagBox =
      size === 'md'
        ? 'left-5 w-14'
        : size === 'xs'
          ? 'left-2 w-9'
          : 'left-3 w-12 sm:w-13';
    const tagPad = size === 'xs' ? 'pb-2 pt-1' : 'pb-3.5 pt-2';

    return (
      <div
        data-testid="product-badges-overlay"
        className={`absolute top-0 ${tagBox} z-20 pointer-events-none drop-shadow-md ${className}`.trim()}
      >
        <div
          title={badge.label}
          data-badge-id={badge.id}
          data-badge-style={style}
          style={{ clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 82%, 0 100%)' }}
          className={`w-full flex flex-col items-center justify-center text-center px-1 ${tagPad} select-none ${badge.badgeClass}`}
        >
          {isPriceDrop ? (
            <>
              <span className="text-[9px] sm:text-[10px] font-semibold uppercase opacity-90 leading-none">OFF</span>
              <span className={size === 'xs' ? 'text-[10px] font-extrabold leading-tight' : 'text-xs sm:text-sm font-extrabold leading-tight'}>
                -{badge.percent}%
              </span>
            </>
          ) : (
            <span className="text-[8px] sm:text-[9px] font-extrabold uppercase leading-tight tracking-tight">
              {badge.label}
            </span>
          )}
        </div>
      </div>
    );
  }

  // Estilo por defecto ('default'): Triángulo en rebajas + cinta con pliegue 3D
  if (isPriceDrop) {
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
  const defaultPosition = compact ? '-top-1 right-1' : 'top-0 right-2';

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
  short?: boolean;
  className?: string;
}

/**
 * Muestra la etiqueta comercial activa en formato lineal para filas de metadatos o cabeceras.
 */
export const ProductBadgesInline: React.FC<ProductBadgesInlineProps> = ({
  badges,
  badgeContext,
  short = false,
  className = '',
}) => {
  const defs = getProductBadgeDefs(badges, badgeContext);
  if (defs.length === 0) return null;

  const badge = defs[0];
  const displayLabel =
    short && badge.id === 'price_drop' && badge.percent !== undefined
      ? `-${badge.percent}%`
      : badge.label;

  return (
    <div
      data-testid="product-badges-inline"
      className={`inline-flex flex-wrap items-center gap-1 ${className}`.trim()}
    >
      <span
        key={badge.id}
        title={badge.description}
        data-badge-id={badge.id}
        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[9px] sm:text-[10px] font-bold uppercase tracking-wider select-none ${badge.inlineClass}`}
      >
        {!short && (
          <span
            aria-hidden="true"
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${badge.dotClass}`}
          />
        )}
        <span>{displayLabel}</span>
      </span>
    </div>
  );
};
