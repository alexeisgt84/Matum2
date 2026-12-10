import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpRight, Megaphone, ShoppingBag } from 'lucide-react';
import { formatAdProductPrice, getDisplayAdSubtitle, trackAdImpression } from '../../lib/ads';
import { WhatsAppIcon } from '../store/SocialIcons';
import { executeAdAction } from './adNavigation';
import type { Ad, AdPlacement } from '../../types/ad';

interface AdInFeedCardProps {
  ad: Ad;
  placement: AdPlacement;
  variant?: 'grid' | 'directory';
  className?: string;
  preview?: boolean;
}

export const AdInFeedCard: React.FC<AdInFeedCardProps> = ({
  ad,
  placement,
  variant = 'grid',
  className = '',
  preview = false,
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

  if (variant === 'directory') {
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
        className={`group rounded-2xl border border-[var(--accent)]/35 bg-surface/90 hover:border-[var(--accent)]/60 p-3 cursor-pointer transition-all flex items-center gap-3 shadow-sm ${className}`}
      >
        {ad.image_url ? (
          <div className="w-16 h-16 rounded-xl overflow-hidden bg-background border border-border flex-shrink-0">
            <img
              src={ad.image_url}
              alt={ad.title}
              loading="lazy"
              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
          </div>
        ) : (
          <div className="w-14 h-14 rounded-xl bg-[var(--accent)]/15 border border-[var(--accent)]/25 text-[var(--accent)] flex items-center justify-center flex-shrink-0">
            <Megaphone size={20} />
          </div>
        )}

        <div className="flex-1 min-w-0 space-y-1">
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider bg-[var(--accent)]/15 text-[var(--accent)] border border-[var(--accent)]/25">
            {badgeLabel}
          </span>
          <h3 className="text-sm font-bold text-primary leading-tight line-clamp-1">
            {ad.title}
          </h3>
          {livePriceText && (
            <p className="text-xs font-bold text-primary tabular-nums leading-tight">
              {livePriceText}
            </p>
          )}
          {displaySubtitle && (
            <p className="text-xs text-secondary leading-snug line-clamp-1">{displaySubtitle}</p>
          )}
        </div>

        <span
          className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-xl text-[11px] font-semibold flex-shrink-0 transition-transform active:scale-95 ${
            isWhatsApp
              ? 'bg-emerald-600 text-white'
              : 'bg-[var(--accent)] text-[var(--accent-text)]'
          }`}
        >
          {isWhatsApp ? <WhatsAppIcon size={12} /> : <ShoppingBag size={12} />}
          <span className="hidden sm:inline">{ctaLabel}</span>
          <ArrowUpRight size={12} />
        </span>
      </article>
    );
  }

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
      className={`group relative flex flex-col justify-between cursor-pointer animate-store-fade-up focus-visible:outline-none rounded-card bg-surface/65 border border-[var(--accent)]/40 hover:border-[var(--accent)]/75 p-1.5 transition-colors ${className}`}
    >
      <div>
        <div className="relative aspect-square">
          <div className="relative w-full h-full overflow-hidden rounded-card bg-surface border border-border group-focus-visible:ring-1 group-focus-visible:ring-[var(--accent)]">
            {ad.image_url ? (
              <img
                src={ad.image_url}
                alt={ad.title}
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 bg-[var(--accent)]/10 text-[var(--accent)]">
                <Megaphone size={26} strokeWidth={1.6} />
              </div>
            )}

            <span className="absolute top-1.5 left-1.5 inline-flex items-center px-2 py-0.5 rounded-full bg-black/70 backdrop-blur-md text-white text-[9px] font-bold uppercase tracking-wider border border-white/15 shadow-sm z-10">
              {badgeLabel}
            </span>
          </div>
        </div>

        <div className="pt-1.5 px-0.5 flex flex-col gap-0.5">
          <h3 className="text-xs font-semibold text-primary leading-snug line-clamp-2">
            {ad.title}
          </h3>
          {livePriceText && (
            <p className="text-xs font-bold text-primary tabular-nums leading-tight">
              {livePriceText}
            </p>
          )}
          {displaySubtitle && (
            <p className="text-[11px] text-secondary leading-snug line-clamp-2">
              {displaySubtitle}
            </p>
          )}
        </div>
      </div>

      <div className="pt-2 px-0.5">
        <span
          className={`w-full h-7 inline-flex items-center justify-center gap-1.5 rounded-lg text-[11px] font-semibold transition-all active:scale-95 ${
            isWhatsApp
              ? 'bg-emerald-600 text-white group-hover:bg-emerald-700'
              : 'bg-[var(--accent)] text-[var(--accent-text)] group-hover:opacity-95'
          }`}
        >
          {isWhatsApp ? <WhatsAppIcon size={12} /> : <ShoppingBag size={12} />}
          <span className="truncate">{ctaLabel}</span>
          <ArrowUpRight size={12} />
        </span>
      </div>
    </article>
  );
};
