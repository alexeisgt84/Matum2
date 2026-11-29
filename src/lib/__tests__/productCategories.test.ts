import { describe, it, expect } from 'vitest';
import {
  CATEGORY_NONE_DROPPABLE_ID,
  getCategoryDroppableId,
  parseCategoryDroppableId,
  sortCategoriesByOrder,
  sortProductsByCategory,
  groupProductsByCategory,
  reorderProductsInGroups,
  filterCategoriesByQuery,
} from '../productCategories';

const categories = [
  { id: 2, name: 'Bebidas', icon: 'Coffee', display_order: 2 },
  { id: 1, name: 'Ropa', icon: 'Shirt', display_order: 0 },
  { id: 3, name: 'Hogar', icon: 'Home', display_order: 1 },
];

const products = [
  { id: 'p1', name: 'Jugo', category_id: 2, position: 0 },
  { id: 'p2', name: 'Bolsa', category_id: null, position: 1 },
  { id: 'p3', name: 'Camisa', category_id: 1, position: 2 },
  { id: 'p4', name: 'Pantalón', category_id: 1, position: 3 },
  { id: 'p5', name: 'Huérfano', category_id: 999, position: 4 },
];

describe('productCategories', () => {
  it('convierte y parsea droppableIds de categorías', () => {
    expect(getCategoryDroppableId(5)).toBe('category-5');
    expect(getCategoryDroppableId(null)).toBe(CATEGORY_NONE_DROPPABLE_ID);
    expect(parseCategoryDroppableId('category-12')).toBe(12);
    expect(parseCategoryDroppableId(CATEGORY_NONE_DROPPABLE_ID)).toBeNull();
    expect(parseCategoryDroppableId('products-list')).toBeNull();
  });

  it('ordena categorías por display_order ascendente', () => {
    expect(sortCategoriesByOrder(categories).map((c) => c.id)).toEqual([1, 3, 2]);
  });

  it('sortProductsByCategory ordena respetando display_order y deja sin categoría o eliminadas al final manteniendo orden relativo', () => {
    const sorted = sortProductsByCategory(products, categories);
    expect(sorted.map((p) => p.id)).toEqual(['p3', 'p4', 'p1', 'p2', 'p5']);
  });

  it('groupProductsByCategory agrupa con y sin categorías vacías y agrupa sin categoría al final', () => {
    const withoutEmpty = groupProductsByCategory(products, categories, {
      includeEmptyCategories: false,
      uncategorizedLabel: 'Sin categoría',
    });
    expect(withoutEmpty.map((g) => ({ id: g.categoryId, count: g.items.length }))).toEqual([
      { id: 1, count: 2 },
      { id: 2, count: 1 },
      { id: null, count: 2 },
    ]);

    const withEmpty = groupProductsByCategory(products, categories, {
      includeEmptyCategories: true,
    });
    expect(withEmpty.map((g) => ({ id: g.categoryId, name: g.name, count: g.items.length }))).toEqual([
      { id: 1, name: 'Ropa', count: 2 },
      { id: 3, name: 'Hogar', count: 0 },
      { id: 2, name: 'Bebidas', count: 1 },
      { id: null, name: 'Sin categoría', count: 2 },
    ]);
  });

  it('reorderProductsInGroups reordena dentro de la misma categoría y entre categorías', () => {
    const groups = groupProductsByCategory(products, categories, {
      includeEmptyCategories: true,
    });

    // Mismo grupo (Ropa: p3, p4 -> p4, p3)
    const sameGroup = reorderProductsInGroups(groups, 'category-1', 1, 'category-1', 0);
    expect(sameGroup).not.toBeNull();
    expect(sameGroup!.categoryChanged).toBe(false);
    expect(sameGroup!.reorderedProducts.slice(0, 2).map((p) => p.id)).toEqual(['p4', 'p3']);
    expect(sameGroup!.reorderedProducts.map((p) => p.position)).toEqual([0, 1, 2, 3, 4]);

    // Mover hacia categoría vacía (Hogar: category-3)
    const toEmpty = reorderProductsInGroups(groups, 'category-1', 0, 'category-3', 0);
    expect(toEmpty).not.toBeNull();
    expect(toEmpty!.categoryChanged).toBe(true);
    expect(toEmpty!.movedProduct.id).toBe('p3');
    expect(toEmpty!.movedProduct.category_id).toBe(3);
    expect(toEmpty!.targetGroup.name).toBe('Hogar');

    // Mover hacia Sin categoría
    const toNone = reorderProductsInGroups(
      groups,
      'category-2',
      0,
      CATEGORY_NONE_DROPPABLE_ID,
      0
    );
    expect(toNone).not.toBeNull();
    expect(toNone!.categoryChanged).toBe(true);
    expect(toNone!.movedProduct.id).toBe('p1');
    expect(toNone!.movedProduct.category_id).toBeNull();

    // No-op devuelve null
    expect(reorderProductsInGroups(groups, 'category-1', 0, 'category-1', 0)).toBeNull();
    expect(reorderProductsInGroups(groups, 'category-99', 0, 'category-1', 0)).toBeNull();
  });

  it('filterCategoriesByQuery filtra por nombre ignorando mayúsculas y acentos', () => {
    const list = [
      { id: 1, name: 'Electrónica', icon: 'Cpu', display_order: 0 },
      { id: 2, name: 'Bebidas Frías', icon: 'Coffee', display_order: 1 },
      { id: 3, name: 'Ropa y Calzado', icon: 'Shirt', display_order: 2 },
    ];

    expect(filterCategoriesByQuery(list, '')).toHaveLength(3);
    expect(filterCategoriesByQuery(list, '   ')).toHaveLength(3);
    expect(filterCategoriesByQuery(list, 'electronica').map((c) => c.id)).toEqual([1]);
    expect(filterCategoriesByQuery(list, 'FRIAS').map((c) => c.id)).toEqual([2]);
    expect(filterCategoriesByQuery(list, 'ropa').map((c) => c.id)).toEqual([3]);
    expect(filterCategoriesByQuery(list, 'inexistente')).toEqual([]);
  });
});
