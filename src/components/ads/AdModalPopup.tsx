import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpRight, Megaphone, ShoppingBag, X } from 'lucide-react';
import {
  formatAdProductPrice,
  getDisplayAdSubtitle,
  hasSeenModalAdInSession,
  markModalAdSeenInSession,
  trackAdImpression,
} from '../../lib/ads';
import { WhatsAppIcon } from '../store/SocialIcons';
import { executeAdAction } from './adNavigation';
import type { Ad, AdPlacement } from '../../types/ad';

interface AdModalPopupProps {
  ad: Ad | null;
  placement: AdPlacement;
  delayMs?: number;
  preview?: boolean;
  onClosePreview?: () => void;
}

export const AdModalPopup: React.FC<AdModalPopupProps> = ({
  ad,
  placement,
  delayMs = 1800,
  preview = false,
  onClosePreview,
}) => {
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(preview);

  useEffect(() => {
    if (preview) {
      setIsOpen(Boolean(ad));
      return;
    }

    if (!ad?.id || hasSeenModalAdInSession(ad.id)) {
      setIsOpen(false);
      return;
    }

    const timer = setTimeout(() => {
      if (hasSeenModalAdInSession(ad.id)) return;
      markModalAdSeenInSession(ad.id);
      setIsOpen(true);
      void trackAdImpression(ad.id, placement);
    }, delayMs);

    return () => clearTimeout(timer);
  }, [ad?.id, delayMs, placement, preview, ad]);

  useEffect(() => {
    if (!isOpen || preview) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, preview]);

  if (!ad || !isOpen) return null;

  const isWhatsApp = ad.destination_type === 'whatsapp';
  const badgeLabel = (ad.badge_text || 'Patrocinado').trim();
  const ctaLabel = (ad.cta_label || (isWhatsApp ? 'Escribir por WhatsApp' : 'Ver producto')).trim();
  const livePriceText = formatAdProductPrice(ad);
  const displaySubtitle = getDisplayAdSubtitle(ad);

  const handleClose = () => {
    setIsOpen(false);
    if (preview && onClosePreview) {
      onClosePreview();
    }
  };

  const handleAction = () => {
    if (preview) return;
    setIsOpen(false);
    executeAdAction(ad, navigate);
  };

  const cardBody = (
    <div
      role="dialog"
      aria-modal={!preview}
      aria-label={ad.title}
      className="relative w-full max-w-sm rounded-2xl bg-surface border border-[var(--accent)]/35 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200"
    >
      <button
        type="button"
        onClick={handleClose}
        aria-label="Cerrar anuncio"
        className="absolute top-2.5 right-2.5 z-20 w-8 h-8 rounded-full bg-black/60 hover:bg-black/80 text-white backdrop-blur-md inline-flex items-center justify-center transition-colors"
      >
        <X size={16} />
      </button>

      {ad.image_url ? (
        <div className="relative aspect-[16/10] w-full bg-background overflow-hidden">
          <img
            src={ad.image_url}
            alt={ad.title}
            className="w-full h-full object-cover"
          />
          <span className="absolute top-2.5 left-2.5 inline-flex items-center px-2.5 py-0.5 rounded-full bg-black/65 backdrop-blur-md text-white text-[10px] font-bold uppercase tracking-wider border border-white/15">
            {badgeLabel}
          </span>
        </div>
      ) : (
        <div className="px-4 pt-4 flex items-center gap-2">
          <div className="w-9 h-9 rounded-xl bg-[var(--accent)]/15 text-[var(--accent)] flex items-center justify-center">
            <Megaphone size={18} />
          </div>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[var(--accent)]/15 text-[var(--accent)] text-[10px] font-bold uppercase tracking-wider border border-[var(--accent)]/25">
            {badgeLabel}
          </span>
        </div>
      )}

      <div className="p-4 space-y-3">
        <div className="space-y-1.5">
          <h3 className="font-display text-base font-bold text-primary leading-snug">
            {ad.title}
          </h3>
          {livePriceText && (
            <p className="text-sm font-bold text-primary tabular-nums leading-tight">
              {livePriceText}
            </p>
          )}
          {displaySubtitle && (
            <p className="text-xs text-secondary leading-relaxed">{displaySubtitle}</p>
          )}
        </div>

        <div className="flex flex-col gap-2 pt-1">
          <button
            type="button"
            onClick={handleAction}
            className={`w-full h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 transition-all active:scale-[0.99] shadow-sm ${
              isWhatsApp
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'bg-[var(--accent)] hover:opacity-95 text-[var(--accent-text)]'
            }`}
          >
            {isWhatsApp ? <WhatsAppIcon size={15} /> : <ShoppingBag size={15} />}
            <span>{ctaLabel}</span>
            <ArrowUpRight size={14} />
          </button>

          {!preview && (
            <button
              type="button"
              onClick={handleClose}
              className="w-full h-8 rounded-xl text-[11px] font-medium text-secondary hover:text-primary hover:bg-surface-hover transition-colors"
            >
              Ahora no
            </button>
          )}
        </div>
      </div>
    </div>
  );

  if (preview) {
    return <div className="flex justify-center">{cardBody}</div>;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200"
        onClick={handleClose}
      />
      {cardBody}
    </div>
  );
};
