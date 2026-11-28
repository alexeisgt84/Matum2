import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { CategoryRail } from '../CategoryRail';
import type { StoreCategory } from '../../../types/store';

const sampleCategories: StoreCategory[] = [
  { id: 1, name: 'Electrodomésticos', icon: 'Zap', display_order: 0 },
  { id: 2, name: 'Ropa y Calzado', icon: 'Tag', display_order: 1 },
  { id: 3, name: 'Accesorios', icon: 'Package', display_order: 2 },
  { id: 4, name: 'Hogar y Cocina', icon: 'Home', display_order: 3 },
];

const mockHorizontalOverflow = (
  nav: HTMLElement,
  { scrollWidth = 720, clientWidth = 280, initialScrollLeft = 0 } = {}
) => {
  let scrollLeftValue = initialScrollLeft;

  Object.defineProperty(nav, 'scrollWidth', {
    configurable: true,
    get: () => scrollWidth,
  });
  Object.defineProperty(nav, 'clientWidth', {
    configurable: true,
    get: () => clientWidth,
  });
  Object.defineProperty(nav, 'scrollLeft', {
    configurable: true,
    get: () => scrollLeftValue,
    set: (val: number) => {
      const max = Math.max(0, scrollWidth - clientWidth);
      scrollLeftValue = Math.max(0, Math.min(val, max));
    },
  });

  nav.scrollBy = vi.fn((options?: ScrollToOptions | number, y?: number) => {
    const leftDelta =
      typeof options === 'number' ? options : (options?.left ?? 0);
    if (typeof y === 'number' && leftDelta === 0) return;
    nav.scrollLeft = scrollLeftValue + leftDelta;
    fireEvent.scroll(nav);
  }) as any;
};

describe('CategoryRail', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renderiza "Todo", todas las categorías activas y "Otros" cuando showUncategorized está activo', () => {
    const onSelect = vi.fn();
    render(
      <CategoryRail
        categories={sampleCategories}
        selected={null}
        onSelect={onSelect}
        showUncategorized={true}
      />
    );

    expect(screen.getByRole('button', { name: 'Todo' })).toBeInTheDocument();
    sampleCategories.forEach(cat => {
      expect(screen.getByRole('button', { name: cat.name })).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'Otros' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Ropa y Calzado' }));
    expect(onSelect).toHaveBeenCalledWith(2);
  });

  it('retorna null cuando categories está vacío y alwaysShowRail es false', () => {
    const { container } = render(
      <CategoryRail
        categories={[]}
        selected={null}
        onSelect={vi.fn()}
      />
    );
    expect(container.firstChild).toBeNull();
  });

  it('muestra flechas cuando hay desbordamiento horizontal y desplaza al pulsar la flecha derecha', () => {
    render(
      <CategoryRail
        categories={sampleCategories}
        selected={null}
        onSelect={vi.fn()}
      />
    );

    const nav = screen.getByRole('navigation', { name: 'Categorías' });
    expect(nav).not.toHaveClass('scroll-smooth');

    mockHorizontalOverflow(nav, { scrollWidth: 720, clientWidth: 280, initialScrollLeft: 0 });
    fireEvent(window, new Event('resize'));

    const leftBtn = screen.getByRole('button', { name: 'Desplazar categorías a la izquierda' });
    const rightBtn = screen.getByRole('button', { name: 'Desplazar categorías a la derecha' });

    expect(leftBtn).toBeDisabled();
    expect(rightBtn).not.toBeDisabled();

    fireEvent.click(rightBtn);
    expect(nav.scrollLeft).toBeGreaterThan(0);
    expect(leftBtn).not.toBeDisabled();
  });

  it('adjunta el listener wheel al pasar de loading=true a loading=false con categorías ya presentes', () => {
    const { rerender } = render(
      <CategoryRail
        categories={sampleCategories}
        selected={null}
        onSelect={vi.fn()}
        loading={true}
      />
    );

    expect(screen.queryByRole('navigation', { name: 'Categorías' })).not.toBeInTheDocument();

    rerender(
      <CategoryRail
        categories={sampleCategories}
        selected={null}
        onSelect={vi.fn()}
        loading={false}
      />
    );

    const nav = screen.getByRole('navigation', { name: 'Categorías' });
    mockHorizontalOverflow(nav, { scrollWidth: 720, clientWidth: 280, initialScrollLeft: 0 });

    const wheelEvent = new WheelEvent('wheel', {
      deltaY: 120,
      deltaX: 0,
      bubbles: true,
      cancelable: true,
    });
    let prevented = false;
    act(() => {
      prevented = !nav.dispatchEvent(wheelEvent);
    });

    expect(prevented).toBe(true);
    expect(nav.scrollLeft).toBe(120);
  });

  it('permite arrastrar con el ratón (mousedown -> mousemove en window -> mouseup) sin disparar selección accidental', async () => {
    vi.useFakeTimers();
    const onSelect = vi.fn();
    render(
      <CategoryRail
        categories={sampleCategories}
        selected={null}
        onSelect={onSelect}
      />
    );

    const nav = screen.getByRole('navigation', { name: 'Categorías' });
    mockHorizontalOverflow(nav, { scrollWidth: 720, clientWidth: 280, initialScrollLeft: 0 });
    fireEvent(window, new Event('resize'));

    const chipBtn = screen.getByRole('button', { name: 'Electrodomésticos' });

    fireEvent.mouseDown(nav, { button: 0, clientX: 220 });
    fireEvent(window, new MouseEvent('mousemove', { clientX: 120, bubbles: true }));
    expect(nav.scrollLeft).toBe(100);

    fireEvent(window, new MouseEvent('mouseup', { clientX: 120, bubbles: true }));

    // El click inmediato posterior al drag se ignora
    fireEvent.click(chipBtn);
    expect(onSelect).not.toHaveBeenCalled();

    // Tras limpiar el flag del fin de drag, un click normal sí selecciona
    act(() => {
      vi.runAllTimers();
    });
    fireEvent.click(chipBtn);
    expect(onSelect).toHaveBeenCalledWith(1);

    vi.useRealTimers();
  });

  it('soporta allLabel, uncategorizedLabel, alwaysShowRail y trailingAction', () => {
    render(
      <CategoryRail
        categories={[]}
        selected={null}
        onSelect={vi.fn()}
        showUncategorized={true}
        allLabel="Todos"
        uncategorizedLabel="Sin categoría"
        alwaysShowRail={true}
        trailingAction={<button type="button">Gestionar</button>}
      />
    );

    expect(screen.getByRole('button', { name: 'Todos' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sin categoría' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gestionar' })).toBeInTheDocument();
  });
});
