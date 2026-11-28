import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { CategoryIcon } from '../ui/CategoryIcon';
import type { StoreCategory } from '../../types/store';

export type CategorySelection = number | 'none' | null;

interface CategoryRailProps {
  categories: StoreCategory[];
  selected: CategorySelection;
  onSelect: (value: CategorySelection) => void;
  showUncategorized?: boolean;
  loading?: boolean;
  allLabel?: string;
  uncategorizedLabel?: string;
  trailingAction?: React.ReactNode;
  alwaysShowRail?: boolean;
  className?: string;
}

const chipBase =
  'flex-shrink-0 inline-flex items-center gap-1 h-7 px-2.5 rounded-full text-xs font-semibold whitespace-nowrap border transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)]';
const chipActive = 'bg-[var(--accent)] text-[var(--accent-text)] border-transparent shadow-sm';
const chipIdle =
  'bg-surface text-secondary border-border hover:text-primary hover:border-[var(--text-secondary)]';

/** Carrusel horizontal navegable de categorías (con rueda, arrastre, tacto y flechas). */
export const CategoryRail: React.FC<CategoryRailProps> = ({
  categories,
  selected,
  onSelect,
  showUncategorized = false,
  loading = false,
  allLabel = 'Todo',
  uncategorizedLabel = 'Otros',
  trailingAction,
  alwaysShowRail = false,
  className = '',
}) => {
  const railRef = useRef<HTMLElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef({ active: false, moved: false, startX: 0, scrollLeft: 0 });
  const dragCleanupRef = useRef<(() => void) | null>(null);
  const dragResetTimerRef = useRef<number | null>(null);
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
    const el = railRef.current;
    if (!el) return;
    let cancelled = false;

    updateScrollButtons();
    const rafId = requestAnimationFrame(updateScrollButtons);
    const ro = new ResizeObserver(updateScrollButtons);
    ro.observe(el);
    if (contentRef.current) {
      ro.observe(contentRef.current);
    }
    window.addEventListener('resize', updateScrollButtons);

    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!cancelled) updateScrollButtons();
      });
    }

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('resize', updateScrollButtons);
    };
  }, [categories, showUncategorized, loading, alwaysShowRail, updateScrollButtons]);

  // Convertir rueda vertical del ratón en desplazamiento horizontal
  useEffect(() => {
    const el = railRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth + 1) return;
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && e.deltaY !== 0) {
        e.preventDefault();
        el.scrollLeft += e.deltaY;
        updateScrollButtons();
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [categories.length, showUncategorized, loading, alwaysShowRail, updateScrollButtons]);

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.();
      if (dragResetTimerRef.current !== null) {
        window.clearTimeout(dragResetTimerRef.current);
      }
    };
  }, []);

  const scrollByStep = (direction: -1 | 1) => {
    const el = railRef.current;
    if (!el) return;
    const step = Math.max(180, Math.round(el.clientWidth * 0.65));
    if (typeof el.scrollBy === 'function') {
      el.scrollBy({ left: direction * step, behavior: 'smooth' });
    } else {
      el.scrollLeft += direction * step;
      updateScrollButtons();
    }
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    const el = railRef.current;
    if (!el || el.scrollWidth <= el.clientWidth + 1) return;

    if (dragResetTimerRef.current !== null) {
      window.clearTimeout(dragResetTimerRef.current);
      dragResetTimerRef.current = null;
    }
    dragCleanupRef.current?.();

    dragStateRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      scrollLeft: el.scrollLeft,
    };

    const onWindowMouseMove = (ev: MouseEvent) => {
      const st = dragStateRef.current;
      if (!st.active) return;
      const delta = ev.clientX - st.startX;
      if (Math.abs(delta) > 4) {
        st.moved = true;
        el.scrollLeft = st.scrollLeft - delta;
        updateScrollButtons();
      }
    };

    const onWindowMouseUp = () => {
      const wasMoved = dragStateRef.current.moved;
      dragStateRef.current.active = false;
      window.removeEventListener('mousemove', onWindowMouseMove);
      window.removeEventListener('mouseup', onWindowMouseUp);
      dragCleanupRef.current = null;

      if (wasMoved) {
        dragResetTimerRef.current = window.setTimeout(() => {
          dragStateRef.current.moved = false;
          dragResetTimerRef.current = null;
        }, 0);
      }
    };

    window.addEventListener('mousemove', onWindowMouseMove);
    window.addEventListener('mouseup', onWindowMouseUp);
    dragCleanupRef.current = () => {
      window.removeEventListener('mousemove', onWindowMouseMove);
      window.removeEventListener('mouseup', onWindowMouseUp);
    };
  };

  const handleSelect = (value: CategorySelection, buttonEl: HTMLButtonElement | null) => {
    if (dragStateRef.current.moved) {
      dragStateRef.current.moved = false;
      return;
    }
    onSelect(value);
    buttonEl?.scrollIntoView?.({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  };

  if (loading) {
    return (
      <div className={`flex gap-1.5 overflow-hidden py-0.5 ${className}`} aria-hidden="true">
        {[56, 84, 72, 96, 64].map((w, i) => (
          <div
            key={i}
            style={{ width: w }}
            className="h-7 rounded-full bg-surface border border-border animate-pulse flex-shrink-0"
          />
        ))}
      </div>
    );
  }

  if (!alwaysShowRail && categories.length === 0) return null;

  const hasOverflow = canScrollLeft || canScrollRight;

  return (
    <div className={`relative flex items-center gap-1 w-full min-w-0 ${className}`}>
      {hasOverflow && (
        <button
          type="button"
          onClick={() => scrollByStep(-1)}
          disabled={!canScrollLeft}
          className={`flex-shrink-0 w-7 h-7 inline-flex items-center justify-center rounded-full bg-surface border border-border text-primary shadow-sm transition-colors ${
            canScrollLeft ? 'hover:bg-surface-hover active:scale-95' : 'opacity-35 cursor-default'
          }`}
          aria-label="Desplazar categorías a la izquierda"
        >
          <ChevronLeft size={14} />
        </button>
      )}

      <nav
        ref={railRef}
        aria-label="Categorías"
        onScroll={updateScrollButtons}
        onMouseDown={handleMouseDown}
        className="flex-1 min-w-0 overflow-x-auto overscroll-x-contain touch-manipulation py-1 select-none cursor-grab active:cursor-grabbing scrollbar-none"
      >
        <div ref={contentRef} className="inline-flex items-center gap-1.5 min-w-max">
          <button
            type="button"
            onClick={e => handleSelect(null, e.currentTarget)}
            aria-pressed={selected === null}
            className={`${chipBase} ${selected === null ? chipActive : chipIdle}`}
          >
            {allLabel}
          </button>
          {categories.map(cat => (
            <button
              key={cat.id}
              type="button"
              onClick={e => handleSelect(cat.id, e.currentTarget)}
              aria-pressed={selected === cat.id}
              className={`${chipBase} ${selected === cat.id ? chipActive : chipIdle}`}
            >
              <CategoryIcon name={cat.icon} size={12} />
              <span>{cat.name}</span>
            </button>
          ))}
          {showUncategorized && (
            <button
              type="button"
              onClick={e => handleSelect('none', e.currentTarget)}
              aria-pressed={selected === 'none'}
              className={`${chipBase} ${selected === 'none' ? chipActive : chipIdle}`}
            >
              {uncategorizedLabel}
            </button>
          )}
        </div>
      </nav>

      {hasOverflow && (
        <button
          type="button"
          onClick={() => scrollByStep(1)}
          disabled={!canScrollRight}
          className={`flex-shrink-0 w-7 h-7 inline-flex items-center justify-center rounded-full bg-surface border border-border text-primary shadow-sm transition-colors ${
            canScrollRight ? 'hover:bg-surface-hover active:scale-95' : 'opacity-35 cursor-default'
          }`}
          aria-label="Desplazar categorías a la derecha"
        >
          <ChevronRight size={14} />
        </button>
      )}

      {trailingAction && <div className="flex-shrink-0">{trailingAction}</div>}
    </div>
  );
};
