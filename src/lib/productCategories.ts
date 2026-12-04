import type { Category } from '../types/category';

export const CATEGORY_NONE_DROPPABLE_ID = 'category-none';
export const FEATURED_DROPPABLE_ID = 'featured-products';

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
  isFeaturedGroup?: boolean;
  name: string;
  icon: string | null;
  displayOrder: number;
  items: T[];
}

export interface SortProductsOptions {
  outOfStockLast?: boolean;
}

function buildCategoryOrderMap(
  categories: Pick<Category, 'id' | 'display_order'>[]
): Map<number, number> {
  const sortedCats = sortCategoriesByOrder(categories);
  const categoryIndexMap = new Map<number, number>();
  sortedCats.forEach((cat, idx) => {
    categoryIndexMap.set(Number(cat.id), idx);
  });
  return categoryIndexMap;
}

/**
 * Ordena productos poniendo siempre primero los destacados (`is_featured`),
 * luego por categoría según su `display_order` (sin categoría al final) y `position` como desempate.
 */
export function sortProductsFeaturedThenCategory<
  T extends {
    is_featured?: boolean | null;
    is_out_of_stock?: boolean | null;
    stock_status?: string | null;
    category_id?: number | null;
    position?: number | null;
  }
>(
  products: T[],
  categories: Pick<Category, 'id' | 'display_order'>[],
  options?: SortProductsOptions
): T[] {
  const categoryIndexMap = buildCategoryOrderMap(categories);
  const outOfStockLast = Boolean(options?.outOfStockLast);
  const isOut = (p: T) => Boolean(p.is_out_of_stock) || p.stock_status === 'out_of_stock';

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
      if (outOfStockLast) {
        const stockDiff = Number(isOut(a.product)) - Number(isOut(b.product));
        if (stockDiff !== 0) return stockDiff;
      }

      const featuredDiff =
        Number(Boolean(b.product.is_featured)) - Number(Boolean(a.product.is_featured));
      if (featuredDiff !== 0) return featuredDiff;

      if (a.categoryOrder !== b.categoryOrder) {
        return a.categoryOrder - b.categoryOrder;
      }

      const posDiff = (a.product.position ?? 0) - (b.product.position ?? 0);
      if (posDiff !== 0) return posDiff;

      return a.originalIndex - b.originalIndex;
    })
    .map((entry) => entry.product);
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

export function sortProductsByCategory<
  T extends { category_id?: number | null; is_featured?: boolean | null }
>(
  products: T[],
  categories: Pick<Category, 'id' | 'display_order'>[]
): T[] {
  const categoryIndexMap = buildCategoryOrderMap(categories);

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
      const featuredDiff =
        Number(Boolean(b.product.is_featured)) - Number(Boolean(a.product.is_featured));
      if (featuredDiff !== 0) return featuredDiff;

      if (a.categoryOrder !== b.categoryOrder) {
        return a.categoryOrder - b.categoryOrder;
      }
      return a.originalIndex - b.originalIndex;
    })
    .map((entry) => entry.product);
}

export function groupProductsByCategory<
  T extends { id: string; category_id?: number | null; is_featured?: boolean | null }
>(
  products: T[],
  categories: Pick<Category, 'id' | 'name' | 'icon' | 'display_order'>[],
  options?: {
    includeEmptyCategories?: boolean;
    uncategorizedLabel?: string;
    separateFeaturedGroup?: boolean;
    featuredLabel?: string;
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

  const featuredItems: T[] = [];
  const remainingProducts = options?.separateFeaturedGroup
    ? products.filter((product) => {
        if (Boolean(product.is_featured)) {
          featuredItems.push(product);
          return false;
        }
        return true;
      })
    : products;

  remainingProducts.forEach((product) => {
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

  const result = Array.from(groupsMap.values())
    .filter((group) => {
      if (group.categoryId === null) return group.items.length > 0;
      return options?.includeEmptyCategories ? true : group.items.length > 0;
    })
    .sort((a, b) => a.displayOrder - b.displayOrder);

  if (options?.separateFeaturedGroup && featuredItems.length > 0) {
    result.unshift({
      key: 'featured',
      droppableId: FEATURED_DROPPABLE_ID,
      categoryId: null,
      isFeaturedGroup: true,
      name: options.featuredLabel ?? 'Destacados',
      icon: null,
      displayOrder: -1,
      items: featuredItems,
    });
  }

  return result;
}

export function reorderProductsInGroups<
  T extends {
    id: string;
    category_id?: number | null;
    position?: number | null;
    is_featured?: boolean | null;
  }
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
  featuredChanged?: boolean;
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
  const sourceGroup = clonedGroups[sourceGroupIdx];
  const destGroup = clonedGroups[destGroupIdx];

  let nextCategoryId = original.category_id ?? null;
  let nextFeatured = Boolean(original.is_featured);
  let categoryChanged = false;
  let featuredChanged = false;

  if (destGroup.isFeaturedGroup) {
    nextCategoryId = original.category_id ?? null;
    nextFeatured = true;
    categoryChanged = false;
    featuredChanged = !Boolean(original.is_featured);
  } else if (sourceGroup.isFeaturedGroup && !destGroup.isFeaturedGroup) {
    nextCategoryId = destGroup.categoryId;
    nextFeatured = false;
    categoryChanged = true;
    featuredChanged = true;
  } else {
    nextCategoryId = destGroup.categoryId;
    categoryChanged = (original.category_id ?? null) !== destGroup.categoryId;
    featuredChanged = false;
  }

  const movedProduct: T = {
    ...original,
    category_id: nextCategoryId,
    is_featured: nextFeatured,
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
    featuredChanged,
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
