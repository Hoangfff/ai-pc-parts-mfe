"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ChatbotPanel,
  SiteHeader,
  startNavigationProgress,
  useEmbeddedZoneSync,
} from "@repo/ui";
import {
  CATEGORIES_SEED,
  SUBCATEGORIES_SEED,
  fetchProductById,
  type CatalogProduct,
} from "@repo/core-shared";
import { ProductDetail } from "./ProductDetail";
import styles from "./ShoppingShell.module.css";

interface ProductDetailPageShellProps {
  productId: string;
  initialEmbedded?: boolean;
}

export function ProductDetailPageShell({
  productId,
  initialEmbedded = false,
}: ProductDetailPageShellProps) {
  const [product, setProduct] = useState<CatalogProduct | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [isChatOpen, setIsChatOpen] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setError(null);

    fetchProductById(productId)
      .then((item) => {
        if (!cancelled) setProduct(item);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Product not found");
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [productId]);

  const categoryMeta = product
    ? CATEGORIES_SEED.find((c) => c.id === product.categoryId)
    : undefined;
  const subMeta = product
    ? SUBCATEGORIES_SEED.find((s) => s.id === product.subcategoryId)
    : undefined;

  const backHref = product
    ? `/?category=${encodeURIComponent(product.categoryId)}&sub=${encodeURIComponent(
        product.subcategoryId
      )}`
    : "/";
  const backLabel = subMeta?.label ?? categoryMeta?.title ?? "Catalog";

  const isEmbedded = useEmbeddedZoneSync(
    {
      currentZone: "shopping",
      pathname: `/shopping/products/${productId}`,
      activeCategory: categoryMeta?.title,
      activeSubcategory: subMeta?.label,
      viewedProductId: product?.id ?? productId,
      viewedProductTitle: product?.title,
    },
    initialEmbedded
  );

  return (
    <div className={styles.shell}>
      {!isEmbedded && (
        <SiteHeader
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchTag={categoryMeta?.title.split(" ")[0] ?? "Parts"}
          isChatOpen={isChatOpen}
          onToggleChat={() => setIsChatOpen((o) => !o)}
        />
      )}

      <div className={styles.workspace}>
        <main className={styles.mainContent}>
          <div className={styles.breadcrumbs}>
            <a href="/">Home</a> ›{" "}
            {categoryMeta && (
              <>
                <Link
                  href={`/?category=${encodeURIComponent(categoryMeta.id)}`}
                  onClick={() => startNavigationProgress()}
                >
                  {categoryMeta.title}
                </Link>{" "}
                ›{" "}
              </>
            )}
            {subMeta && categoryMeta && (
              <>
                <Link
                  href={`/?category=${encodeURIComponent(categoryMeta.id)}&sub=${encodeURIComponent(
                    subMeta.id
                  )}`}
                  onClick={() => startNavigationProgress()}
                >
                  {subMeta.label}
                </Link>{" "}
                ›{" "}
              </>
            )}
            <span>{product ? `Item#: ${product.itemNumber}` : "Loading..."}</span>
          </div>

          {isLoading ? (
            <div className={styles.emptyState}>Loading product options...</div>
          ) : error || !product ? (
            <div className={styles.emptyState}>
              {error ?? "Product not found."}{" "}
              <Link
                href="/"
                className={styles.resetBtn}
                onClick={() => startNavigationProgress()}
              >
                Back to Shopping
              </Link>
            </div>
          ) : (
            <ProductDetail product={product} backHref={backHref} backLabel={backLabel} />
          )}
        </main>

        {!isEmbedded && isChatOpen && (
          <ChatbotPanel
            onClose={() => setIsChatOpen(false)}
            activeContext={product?.title}
            mfeContext={{
              currentZone: "shopping",
              pathname: `/shopping/products/${productId}`,
              activeCategory: categoryMeta?.title,
              activeSubcategory: subMeta?.label,
              viewedProductId: product?.id ?? productId,
              viewedProductTitle: product?.title,
            }}
          />
        )}
      </div>
    </div>
  );
}
