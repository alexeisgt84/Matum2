import type { Category } from '../types/category';

export const CATEGORY_NONE_DROPPABLE_ID = 'category-none';

export function getCategoryDroppableId(categoryId: number | null): string {
  return categoryId !== null ? `category-${categoryId}` : CATEGORY_NONE_DROPPABLE_ID;
}

export function parseCategoryDroppableId(droppableId: string): number | null {
  if (droppableId === CATEGORY_NONE_DROPPABLE_ID) return null;
  const match = /^category-(\d+)$/.exec(droppableId);
  if (!match) return null;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isNaN(parsed) ? null : parsed;
}

export interface ProductCategoryGroup<T extends { id: string; category_id?: number | null }> {
  key: string;
  droppableId: string;
  categoryId: number | null;
  name: string;
  icon: string | null;
  displayOrder: number;
  items: T[];
}

export function sortCategoriesByOrder<C extends Pick<Category, 'id' | 'display_order'>>(
  categories: C[]
): C[] {
  return [...categories].sort((a, b) => {
    const orderDiff = (a.display_order ?? 0) - (b.display_order ?? 0);
    if (orderDiff !== 0) return orderDiff;
    return Number(a.id) - Number(b.id);
  });
}

export function sortProductsByCategory<T extends { category_id?: number | null }>(
  products: T[],
  categories: Pick<Category, 'id' | 'display_order'>[]
): T[] {
  const sortedCats = sortCategoriesByOrder(categories);
  const categoryIndexMap = new Map<number, number>();
  sortedCats.forEach((cat, idx) => {
    categoryIndexMap.set(Number(cat.id), idx);
  });

  return products
    .map((product, originalIndex) => {
      const catIdx =
        product.category_id != null
          ? categoryIndexMap.get(Number(product.category_id))
          : undefined;
      return {
        product,
        originalIndex,
        categoryOrder: catIdx !== undefined ? catIdx : Number.MAX_SAFE_INTEGER,
      };
    })
    .sort((a, b) => {
      if (a.categoryOrder !== b.categoryOrder) {
        return a.categoryOrder - b.categoryOrder;
      }
      return a.originalIndex - b.originalIndex;
    })
    .map((entry) => entry.product);
}

export function groupProductsByCategory<T extends { id: string; category_id?: number | null }>(
  products: T[],
  categories: Pick<Category, 'id' | 'name' | 'icon' | 'display_order'>[],
  options?: {
    includeEmptyCategories?: boolean;
    uncategorizedLabel?: string;
  }
): ProductCategoryGroup<T>[] {
  const sortedCats = sortCategoriesByOrder(categories);
  const catMap = new Map<number, Pick<Category, 'id' | 'name' | 'icon' | 'display_order'>>();
  const catOrderMap = new Map<number, number>();

  sortedCats.forEach((cat, idx) => {
    const id = Number(cat.id);
    catMap.set(id, cat);
    catOrderMap.set(id, idx);
  });

  const groupsMap = new Map<string, ProductCategoryGroup<T>>();

  if (options?.includeEmptyCategories) {
    sortedCats.forEach((cat, idx) => {
      const id = Number(cat.id);
      const key = `cat_${id}`;
      groupsMap.set(key, {
        key,
        droppableId: getCategoryDroppableId(id),
        categoryId: id,
        name: cat.name,
        icon: cat.icon ?? null,
        displayOrder: idx,
        items: [],
      });
    });
  }

  products.forEach((product) => {
    const cat =
      product.category_id != null ? catMap.get(Number(product.category_id)) : undefined;
    const key = cat ? `cat_${Number(cat.id)}` : 'uncategorized';

    if (!groupsMap.has(key)) {
      if (cat) {
        const id = Number(cat.id);
        groupsMap.set(key, {
          key,
          droppableId: getCategoryDroppableId(id),
          categoryId: id,
          name: cat.name,
          icon: cat.icon ?? null,
          displayOrder: catOrderMap.get(id) ?? Number.MAX_SAFE_INTEGER,
          items: [],
        });
      } else {
        groupsMap.set(key, {
          key: 'uncategorized',
          droppableId: CATEGORY_NONE_DROPPABLE_ID,
          categoryId: null,
          name: options?.uncategorizedLabel ?? 'Sin categoría',
          icon: null,
          displayOrder: Number.MAX_SAFE_INTEGER,
          items: [],
        });
      }
    }

    groupsMap.get(key)!.items.push(product);
  });

  return Array.from(groupsMap.values())
    .filter((group) => {
      if (group.categoryId === null) return group.items.length > 0;
      return options?.includeEmptyCategories ? true : group.items.length > 0;
    })
    .sort((a, b) => a.displayOrder - b.displayOrder);
}

export function reorderProductsInGroups<
  T extends { id: string; category_id?: number | null; position?: number | null }
>(
  groups: ProductCategoryGroup<T>[],
  sourceDroppableId: string,
  sourceIndex: number,
  destinationDroppableId: string,
  destinationIndex: number
): {
  reorderedProducts: T[];
  movedProduct: T;
  targetGroup: ProductCategoryGroup<T>;
  categoryChanged: boolean;
} | null {
  const sourceGroupIdx = groups.findIndex((g) => g.droppableId === sourceDroppableId);
  const destGroupIdx = groups.findIndex((g) => g.droppableId === destinationDroppableId);

  if (sourceGroupIdx === -1 || destGroupIdx === -1) return null;
  if (sourceDroppableId === destinationDroppableId && sourceIndex === destinationIndex) {
    return null;
  }

  const sourceItems = groups[sourceGroupIdx].items;
  if (sourceIndex < 0 || sourceIndex >= sourceItems.length) return null;

  const clonedGroups = groups.map((group) => ({
    ...group,
    items: [...group.items],
  }));

  const [original] = clonedGroups[sourceGroupIdx].items.splice(sourceIndex, 1);
  const destGroup = clonedGroups[destGroupIdx];
  const categoryChanged = (original.category_id ?? null) !== destGroup.categoryId;
  const movedProduct: T = {
    ...original,
    category_id: destGroup.categoryId,
  };

  const clampedDestIndex = Math.max(0, Math.min(destinationIndex, destGroup.items.length));
  destGroup.items.splice(clampedDestIndex, 0, movedProduct);

  const reorderedProducts: T[] = [];
  clonedGroups.forEach((group) => {
    group.items.forEach((item) => {
      reorderedProducts.push({
        ...item,
        position: reorderedProducts.length,
      });
    });
  });

  return {
    reorderedProducts,
    movedProduct,
    targetGroup: destGroup,
    categoryChanged,
  };
}

export function normalizeCategorySearchText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function filterCategoriesByQuery<C extends Pick<Category, 'name'>>(
  categories: C[],
  query: string
): C[] {
  const normalizedQuery = normalizeCategorySearchText(query);
  if (!normalizedQuery) return categories;
  return categories.filter((cat) =>
    normalizeCategorySearchText(cat.name).includes(normalizedQuery)
  );
}
