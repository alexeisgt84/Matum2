import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Megaphone,
  ShoppingBag,
} from 'lucide-react';
import { formatAdProductPrice, getDisplayAdSubtitle, trackAdImpression } from '../../lib/ads';
import { WhatsAppIcon } from '../store/SocialIcons';
import { executeAdAction } from './adNavigation';
import type { Ad, AdPlacement } from '../../types/ad';

interface AdVerticalRailProps {
  ads: Ad[];
  placement: AdPlacement;
  className?: string;
  preview?: boolean;
}

interface AdVerticalCardProps {
  ad: Ad;
  placement: AdPlacement;
  preview: boolean;
  className?: string;
}

const AdVerticalCard: React.FC<AdVerticalCardProps> = ({
  ad,
  placement,
  preview,
  className = '',
}) => {
  const navigate = useNavigate();
  const cardRef = useRef<HTMLElement | null>(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    if (preview) return;
    const node = cardRef.current;
    if (!node) return;

    if (typeof IntersectionObserver !== 'function') {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsVisible(true);
        }
      },
      { threshold: 0.25 }
    );

    if (typeof observer?.observe !== 'function') {
      setIsVisible(true);
      return;
    }

    observer.observe(node);
    return () => observer.disconnect?.();
  }, [preview, ad.id]);

  useEffect(() => {
    if (preview || !isVisible || !ad.id) return;
    void trackAdImpression(ad.id, placement);
  }, [preview, isVisible, ad.id, placement]);

  const isWhatsApp = ad.destination_type === 'whatsapp';
  const badgeLabel = (ad.badge_text || 'Patrocinado').trim();
  const ctaLabel = (ad.cta_label || (isWhatsApp ? 'Escribir' : 'Ver producto')).trim();
  const livePriceText = formatAdProductPrice(ad);
  const displaySubtitle = getDisplayAdSubtitle(ad);

  const handleClick = () => {
    if (preview) return;
    executeAdAction(ad, navigate);
  };

  return (
    <article
      ref={cardRef}
      role="link"
      tabIndex={0}
      onClick={handleClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleClick();
        }
      }}
      aria-label={`Anuncio: ${ad.title}`}
      className={`group relative aspect-[3/4] rounded-2xl overflow-hidden border border-[var(--accent)]/35 hover:border-[var(--accent)]/75 bg-surface shadow-sm cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${className}`}
    >
      {ad.image_url ? (
        <img
          src={ad.image_url}
          alt={ad.title}
          loading="lazy"
          decoding="async"
          className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
        />
      ) : (
        <div className="absolute inset-0 bg-gradient-to-br from-[var(--accent)]/35 via-surface to-background flex items-center justify-center text-[var(--accent)] pb-14">
          <Megaphone size={32} strokeWidth={1.6} />
        </div>
      )}

      {/* Degradado inferior para contraste legible en cualquier tema */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent pointer-events-none" />

      {/* Etiqueta superior */}
      <span className="absolute top-2 left-2 z-10 inline-flex items-center px-2 py-0.5 rounded-full bg-black/70 backdrop-blur-md text-white text-[9px] font-bold uppercase tracking-wider border border-white/15 shadow-sm max-w-[calc(100%-1rem)] truncate">
        {badgeLabel}
      </span>

      {/* Contenido inferior */}
      <div className="absolute inset-x-0 bottom-0 z-10 p-2.5 flex flex-col gap-1.5">
        <div className="space-y-0.5">
          <h3 className="text-xs font-bold text-white leading-snug line-clamp-2 drop-shadow-sm">
            {ad.title}
          </h3>
          {livePriceText && (
            <p className="text-[11px] font-extrabold text-white tabular-nums leading-tight drop-shadow-sm">
              {livePriceText}
            </p>
          )}
          {displaySubtitle && (
            <p className="text-[10px] text-white/80 leading-tight line-clamp-1">
              {displaySubtitle}
            </p>
          )}
        </div>

        <span
          className={`w-full h-7 px-2 rounded-lg text-[10px] font-semibold inline-flex items-center justify-center gap-1 transition-all active:scale-95 shadow-sm ${
            isWhatsApp
              ? 'bg-emerald-600 text-white group-hover:bg-emerald-700'
              : 'bg-[var(--accent)] text-[var(--accent-text)] group-hover:opacity-95'
          }`}
        >
          {isWhatsApp ? <WhatsAppIcon size={11} /> : <ShoppingBag size={11} />}
          <span className="truncate">{ctaLabel}</span>
          <ArrowUpRight size={11} className="flex-shrink-0" />
        </span>
      </div>
    </article>
  );
};

/** Carrusel horizontal de tarjetas verticales de anuncios (debajo de categorías). */
export const AdVerticalRail: React.FC<AdVerticalRailProps> = ({
  ads,
  placement,
  className = '',
  preview = false,
}) => {
  const railRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollButtons = useCallback(() => {
    const el = railRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    setCanScrollLeft(el.scrollLeft > 2);
    setCanScrollRight(maxScroll > 2 && el.scrollLeft < maxScroll - 2);
  }, []);

  useEffect(() => {
    if (preview) return;
    const el = railRef.current;
    if (!el) return;

    updateScrollButtons();
    const rafId = requestAnimationFrame(updateScrollButtons);
    const ro =
      typeof ResizeObserver === 'function' ? new ResizeObserver(updateScrollButtons) : null;
    ro?.observe(el);
    window.addEventListener('resize', updateScrollButtons);

    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('resize', updateScrollButtons);
    };
  }, [ads.length, preview, updateScrollButtons]);

  if (ads.length === 0) return null;

  if (preview) {
    return (
      <div className={`flex justify-center ${className}`}>
        <AdVerticalCard
          ad={ads[0]}
          placement={placement}
          preview
          className="w-[164px]"
        />
      </div>
    );
  }

  const scrollByStep = (direction: -1 | 1) => {
    const el = railRef.current;
    if (!el) return;
    const step = Math.max(180, Math.round(el.clientWidth * 0.7));
    if (typeof el.scrollBy === 'function') {
      el.scrollBy({ left: direction * step, behavior: 'smooth' });
    } else {
      el.scrollLeft += direction * step;
      updateScrollButtons();
    }
  };

  const hasOverflow = canScrollLeft || canScrollRight;

  return (
    <section aria-label="Anuncios verticales" className={`space-y-2 ${className}`}>
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-secondary">
          <Megaphone size={12} className="text-[var(--accent)]" />
          <span>Destacados</span>
        </div>

        {hasOverflow && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => scrollByStep(-1)}
              disabled={!canScrollLeft}
              aria-label="Anuncios anteriores"
              className={`w-6 h-6 rounded-full border border-border bg-surface text-primary inline-flex items-center justify-center transition-colors ${
                canScrollLeft ? 'hover:bg-surface-hover active:scale-95' : 'opacity-35 cursor-default'
              }`}
            >
              <ChevronLeft size={13} />
            </button>
            <button
              type="button"
              onClick={() => scrollByStep(1)}
              disabled={!canScrollRight}
              aria-label="Siguientes anuncios"
              className={`w-6 h-6 rounded-full border border-border bg-surface text-primary inline-flex items-center justify-center transition-colors ${
                canScrollRight ? 'hover:bg-surface-hover active:scale-95' : 'opacity-35 cursor-default'
              }`}
            >
              <ChevronRight size={13} />
            </button>
          </div>
        )}
      </div>

      <div
        ref={railRef}
        onScroll={updateScrollButtons}
        className="flex gap-2.5 overflow-x-auto snap-x snap-mandatory touch-manipulation scrollbar-none pb-1"
      >
        {ads.map((ad) => (
          <AdVerticalCard
            key={ad.id}
            ad={ad}
            placement={placement}
            preview={false}
            className="w-[144px] sm:w-[164px] flex-shrink-0 snap-start"
          />
        ))}
      </div>
    </section>
  );
};
