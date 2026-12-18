"use client";

import { useEffect, useState } from "react";
import {
  fetchCategories,
  fetchProducts,
  fetchSubcategories,
  type CatalogProduct,
  type CategorySummary,
  type SubCategory,
} from "@repo/core-shared";

export interface HydratedSubCategory extends SubCategory {
  items: CatalogProduct[];
  minPrice: number | null;
  isLoadingItems: boolean;
}

export interface HydratedCategory extends CategorySummary {
  subcategories: HydratedSubCategory[];
  isLoadingSubs: boolean;
}

function computeLowestPrice(products: CatalogProduct[]): number | null {
  if (products.length === 0) return null;
  let min = Infinity;
  for (const product of products) {
    if (product.price < min) min = product.price;
    for (const variety of product.varieties) {
      if (variety.price < min) min = variety.price;
    }
  }
  return Number.isFinite(min) ? min : null;
}

export function useHomeCatalog() {
  const [categories, setCategories] = useState<HydratedCategory[]>([]);
  const [isLoadingCategories, setIsLoadingCategories] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadCascadingCatalog() {
      try {
        setIsLoadingCategories(true);
        const rawCategories = await fetchCategories();
        if (cancelled) return;

        setCategories(
          rawCategories.map((cat) => ({
            ...cat,
            subcategories: [],
            isLoadingSubs: true,
          }))
        );
        setIsLoadingCategories(false);

        await Promise.all(
          rawCategories.map(async (cat) => {
            const subs = await fetchSubcategories(cat.id);
            if (cancelled) return;

            setCategories((prev) =>
              prev.map((c) =>
                c.id === cat.id
                  ? {
                      ...c,
                      isLoadingSubs: false,
                      subcategories: subs.map((s) => ({
                        ...s,
                        items: [],
                        minPrice: null,
                        isLoadingItems: true,
                      })),
                    }
                  : c
              )
            );

            await Promise.all(
              subs.map(async (sub) => {
                const items = await fetchProducts({ category: cat.id, sub: sub.id });
                if (cancelled) return;
                const minPrice = computeLowestPrice(items);

                setCategories((prev) =>
                  prev.map((c) =>
                    c.id === cat.id
                      ? {
                          ...c,
                          subcategories: c.subcategories.map((s) =>
                            s.id === sub.id
                              ? { ...s, items, minPrice, isLoadingItems: false }
                              : s
                          ),
                        }
                      : c
                  )
                );
              })
            );
          })
        );
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load catalog");
          setIsLoadingCategories(false);
        }
      }
    }

    loadCascadingCatalog();
    return () => {
      cancelled = true;
    };
  }, []);

  return { categories, isLoadingCategories, error };
}
