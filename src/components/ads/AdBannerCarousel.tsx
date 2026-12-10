import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpRight, ChevronLeft, ChevronRight, Megaphone, ShoppingBag } from 'lucide-react';
import { formatAdProductPrice, getDisplayAdSubtitle, trackAdImpression } from '../../lib/ads';
import { WhatsAppIcon } from '../store/SocialIcons';
import { executeAdAction } from './adNavigation';
import type { Ad, AdPlacement } from '../../types/ad';

interface AdBannerCarouselProps {
  ads: Ad[];
  placement: AdPlacement;
  className?: string;
  preview?: boolean;
}

export const AdBannerCarousel: React.FC<AdBannerCarouselProps> = ({
  ads,
  placement,
  className = '',
  preview = false,
}) => {
  const navigate = useNavigate();
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    setActiveIndex(0);
  }, [ads.length]);

  useEffect(() => {
    if (preview || ads.length <= 1 || paused) return;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % ads.length);
    }, 6000);
    return () => clearInterval(timer);
  }, [ads.length, paused, preview]);

  useEffect(() => {
    if (preview || ads.length === 0) return;
    const node = containerRef.current;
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
  }, [ads.length, preview]);

  const safeIndex = ads.length > 0 ? activeIndex % ads.length : 0;
  const activeAd = ads[safeIndex];

  useEffect(() => {
    if (preview || !isVisible || !activeAd?.id) return;
    void trackAdImpression(activeAd.id, placement);
  }, [preview, isVisible, activeAd?.id, placement]);

  if (!activeAd) return null;

  const isWhatsApp = activeAd.destination_type === 'whatsapp';
  const badgeLabel = (activeAd.badge_text || 'Patrocinado').trim();
  const ctaLabel = (activeAd.cta_label || (isWhatsApp ? 'Escribir' : 'Ver producto')).trim();
  const livePriceText = formatAdProductPrice(activeAd);
  const displaySubtitle = getDisplayAdSubtitle(activeAd);

  const handleClick = () => {
    if (preview) return;
    executeAdAction(activeAd, navigate);
  };

  return (
    <section
      ref={containerRef}
      aria-label="Anuncio patrocinado"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className={`relative overflow-hidden rounded-2xl border border-[var(--accent)]/30 bg-surface/90 shadow-sm ${className}`}
    >
      <div
        role="button"
        tabIndex={0}
        onClick={handleClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleClick();
          }
        }}
        className="group flex items-stretch gap-3 p-3 sm:p-3.5 cursor-pointer transition-colors hover:bg-surface-hover/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
      >
        {/* Miniatura / Imagen */}
        {activeAd.image_url ? (
          <div className="w-20 h-20 sm:w-28 sm:h-24 rounded-xl overflow-hidden bg-background border border-border flex-shrink-0">
            <img
              src={activeAd.image_url}
              alt={activeAd.title}
              loading="lazy"
              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
          </div>
        ) : (
          <div className="w-14 h-14 sm:w-20 sm:h-20 rounded-xl bg-[var(--accent)]/12 border border-[var(--accent)]/25 text-[var(--accent)] flex items-center justify-center flex-shrink-0 self-center">
            <Megaphone size={22} />
          </div>
        )}

        {/* Contenido */}
        <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider bg-[var(--accent)]/15 text-[var(--accent)] border border-[var(--accent)]/25">
                {badgeLabel}
              </span>
              {ads.length > 1 && (
                <span className="text-[10px] font-semibold text-secondary tabular-nums">
                  {safeIndex + 1}/{ads.length}
                </span>
              )}
            </div>

            <h3 className="font-display text-sm sm:text-base font-bold text-primary leading-snug line-clamp-2">
              {activeAd.title}
            </h3>

            {livePriceText && (
              <p className="text-xs sm:text-sm font-bold text-primary tabular-nums leading-tight">
                {livePriceText}
              </p>
            )}

            {displaySubtitle && (
              <p className="text-[11px] sm:text-xs text-secondary leading-snug line-clamp-2">
                {displaySubtitle}
              </p>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span
              className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-semibold transition-transform active:scale-95 shadow-sm ${
                isWhatsApp
                  ? 'bg-emerald-600 text-white group-hover:bg-emerald-700'
                  : 'bg-[var(--accent)] text-[var(--accent-text)] group-hover:opacity-95'
              }`}
            >
              {isWhatsApp ? <WhatsAppIcon size={13} /> : <ShoppingBag size={13} />}
              <span className="truncate">{ctaLabel}</span>
              <ArrowUpRight size={13} />
            </span>
          </div>
        </div>
      </div>

      {/* Controles del carrusel si hay múltiples anuncios */}
      {ads.length > 1 && (
        <div className="flex items-center justify-between px-3 pb-2.5 pt-0.5">
          <div className="flex items-center gap-1.5">
            {ads.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveIndex(idx);
                }}
                aria-label={`Ver anuncio ${idx + 1}`}
                className={`h-1.5 rounded-full transition-all ${
                  idx === safeIndex
                    ? 'w-5 bg-[var(--accent)]'
                    : 'w-1.5 bg-border hover:bg-secondary'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setActiveIndex((prev) => (prev - 1 + ads.length) % ads.length);
              }}
              aria-label="Anuncio anterior"
              className="w-6 h-6 rounded-full border border-border bg-background/80 hover:bg-surface-hover text-secondary hover:text-primary inline-flex items-center justify-center transition-colors"
            >
              <ChevronLeft size={13} />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setActiveIndex((prev) => (prev + 1) % ads.length);
              }}
              aria-label="Siguiente anuncio"
              className="w-6 h-6 rounded-full border border-border bg-background/80 hover:bg-surface-hover text-secondary hover:text-primary inline-flex items-center justify-center transition-colors"
            >
              <ChevronRight size={13} />
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
