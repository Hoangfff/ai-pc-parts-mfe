"use client";

import { useEffect, useState } from "react";
import {
  CATEGORIES_SEED,
  SUBCATEGORIES_SEED,
  fetchProducts,
  fetchSubcategories,
  type CatalogProduct,
  type CategorySummary,
  type SubCategory,
} from "@repo/core-shared";

export function useShoppingCatalog(params: {
  category?: string;
  sub?: string;
}) {
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [siblingSubcategories, setSiblingSubcategories] = useState<SubCategory[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const activeCategory: CategorySummary | undefined = params.category
    ? CATEGORIES_SEED.find((c) => c.id === params.category)
    : undefined;

  const activeSubcategory: SubCategory | undefined = params.sub
    ? SUBCATEGORIES_SEED.find((s) => s.id === params.sub)
    : undefined;

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        setIsLoading(true);
        setError(null);

        const [fetchedProducts, fetchedSubs] = await Promise.all([
          fetchProducts({ category: params.category, sub: params.sub }),
          params.category ? fetchSubcategories(params.category) : Promise.resolve([]),
        ]);

        if (cancelled) return;
        setProducts(fetchedProducts);
        setSiblingSubcategories(fetchedSubs);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load products");
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [params.category, params.sub]);

  return {
    products,
    siblingSubcategories,
    activeCategory,
    activeSubcategory,
    isLoading,
    error,
  };
}
