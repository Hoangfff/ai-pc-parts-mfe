"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { subscribeAgentAction, type HoverProductPayload } from "@repo/ai-service-facade";
import {
  ChatbotPanel,
  SiteHeader,
  startNavigationProgress,
  useEmbeddedZoneSync,
} from "@repo/ui";
import type { CatalogProduct } from "@repo/core-shared";
import { useShoppingCatalog } from "../hooks/useShoppingCatalog";
import { FilterSidebar } from "./FilterSidebar";
import { ProductCard } from "./ProductCard";
import styles from "./ShoppingShell.module.css";

type SortOption = "featured" | "price-asc" | "price-desc" | "rating";

export function ShoppingShell({ initialEmbedded = false }: { initialEmbedded?: boolean } = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const categoryParam = searchParams.get("category") ?? undefined;
  const subParam = searchParams.get("sub") ?? undefined;
  const queryParam = searchParams.get("q") ?? "";

  const [searchQuery, setSearchQuery] = useState(queryParam);
  const [inStockOnly, setInStockOnly] = useState(true);
  const [aiReadyOnly, setAiReadyOnly] = useState(false);
  const [freeShippingOnly, setFreeShippingOnly] = useState(false);
  const [selectedBrands, setSelectedBrands] = useState<string[]>([]);
  const [selectedSockets, setSelectedSockets] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<SortOption>("featured");
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [isChatOpen, setIsChatOpen] = useState(true);

  useEffect(() => {
    setSearchQuery(queryParam);
  }, [queryParam]);

  useEffect(() => {
    setSelectedBrands([]);
    setSelectedSockets([]);
  }, [categoryParam, subParam]);

  useEffect(() => {
    return subscribeAgentAction((action) => {
      if (action.type === "APPLY_SHOPPING_FILTER") {
        const payload = action.payload ?? {};
        if (typeof payload.q === "string") {
          setSearchQuery(payload.q);
        }
        if (typeof payload.category === "string") {
          const search = new URLSearchParams();
          search.set("category", payload.category);
          if (typeof payload.sub === "string") search.set("sub", payload.sub);
          if (typeof payload.q === "string") search.set("q", payload.q);
          startNavigationProgress();
          router.push(`/?${search.toString()}`);
        }
      }
    });
  }, [router]);

  const {
    products,
    siblingSubcategories,
    activeCategory,
    activeSubcategory,
    isLoading,
    error,
  } = useShoppingCatalog({ category: categoryParam, sub: subParam });

  const availableBrands = useMemo(
    () => Array.from(new Set(products.map((p) => p.brand))).sort(),
    [products]
  );

  const availableSockets = useMemo(
    () =>
      Array.from(
        new Set(products.map((p) => p.socket).filter((s): s is string => Boolean(s)))
      ).sort(),
    [products]
  );

  const toggleItem = (list: string[], setList: (v: string[]) => void, item: string) => {
    setList(list.includes(item) ? list.filter((i) => i !== item) : [...list, item]);
  };

  const resetLocalFilters = () => {
    setSearchQuery("");
    setInStockOnly(false);
    setAiReadyOnly(false);
    setFreeShippingOnly(false);
    setSelectedBrands([]);
    setSelectedSockets([]);
  };

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      if (inStockOnly && !p.inStock) return false;
      if (aiReadyOnly && !p.aiReady) return false;
      if (freeShippingOnly && !p.freeShipping) return false;
      if (selectedBrands.length > 0 && !selectedBrands.includes(p.brand)) return false;
      if (selectedSockets.length > 0 && (!p.socket || !selectedSockets.includes(p.socket))) {
        return false;
      }
      if (q) {
        const haystack = [
          p.title,
          p.brand,
          p.modelNumber,
          p.socket ?? "",
          ...p.specs,
          ...p.varieties.map((v) => `${v.label} ${v.modelNumber}`),
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === "price-asc") return [...list].sort((a, b) => a.price - b.price);
    if (sortBy === "price-desc") return [...list].sort((a, b) => b.price - a.price);
    if (sortBy === "rating") return [...list].sort((a, b) => b.rating - a.rating);
    return list;
  }, [
    products,
    searchQuery,
    inStockOnly,
    aiReadyOnly,
    freeShippingOnly,
    selectedBrands,
    selectedSockets,
    sortBy,
  ]);

  const activeChips = [...selectedBrands, ...selectedSockets];
  const headingTitle = activeSubcategory?.label ?? activeCategory?.title ?? "All PC Components";

  const isEmbedded = useEmbeddedZoneSync(
    {
      currentZone: "shopping",
      pathname: "/shopping",
      activeCategory: activeCategory?.title ?? categoryParam,
      activeSubcategory: activeSubcategory?.label ?? subParam,
    },
    initialEmbedded
  );

  const hoverPayloads = useMemo<HoverProductPayload[]>(
    () =>
      filteredProducts.map((p) => ({
        id: p.id,
        title: p.title,
        brand: p.brand,
        categoryId: p.categoryId,
        price: p.price,
        socket: p.socket,
        specs: p.specs.slice(0, 4),
        specsDetail: p.specsDetail,
        visibleOnScreen: [...p.specs.slice(0, 3), `Model #: ${p.modelNumber}`, `$${p.price.toFixed(2)}`],
      })),
    [filteredProducts]
  );

  const handleOpenProduct = (product: CatalogProduct) => {
    startNavigationProgress();
    router.push(`/products/${encodeURIComponent(product.id)}`);
  };

  return (
    <div className={styles.shell}>
      {!isEmbedded && (
        <SiteHeader
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onSearchSubmit={(val) => setSearchQuery(val)}
          searchTag={activeCategory?.title.split(" ")[0] ?? "Parts"}
          isChatOpen={isChatOpen}
          onToggleChat={() => setIsChatOpen((o) => !o)}
        />
      )}

      <div className={styles.workspace}>
        <main className={styles.mainContent}>
          <div className={styles.breadcrumbs}>
            <a href="/">Home</a> ›{" "}
            {activeCategory ? (
              <>
                <Link
                  href={`/?category=${encodeURIComponent(activeCategory.id)}`}
                  onClick={() => {
                    if (subParam) startNavigationProgress();
                  }}
                >
                  {activeCategory.title}
                </Link>
                {activeSubcategory && (
                  <>
                    {" "}
                    › <span>{activeSubcategory.label}</span>
                  </>
                )}
              </>
            ) : (
              <span>All PC Components</span>
            )}
          </div>

          <div className={styles.titleRow}>
            <h1 className={styles.pageTitle}>{headingTitle}</h1>
            <div className={styles.quickLinks}>
              <button
                type="button"
                onClick={() => setSortBy("rating")}
                style={{
                  background: "none",
                  border: "none",
                  color: "var(--color-accent)",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Top Rated
              </button>
              <button
                type="button"
                onClick={() => setSortBy("price-asc")}
                style={{
                  background: "none",
                  border: "none",
                  color: "var(--color-accent)",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Lowest Price
              </button>
              { (categoryParam || subParam) && (
                <Link
                  href="/"
                  onClick={() => startNavigationProgress()}
                  style={{ color: "var(--text-secondary)" }}
                >
                  Show All Categories
                </Link>
              )}
            </div>
          </div>

          <div className={styles.catalogLayout}>
            <FilterSidebar
              activeCategoryId={categoryParam}
              activeSubId={subParam}
              siblingSubcategories={siblingSubcategories}
              availableBrands={availableBrands}
              availableSockets={availableSockets}
              inStockOnly={inStockOnly}
              onInStockChange={setInStockOnly}
              aiReadyOnly={aiReadyOnly}
              onAiReadyChange={setAiReadyOnly}
              freeShippingOnly={freeShippingOnly}
              onFreeShippingChange={setFreeShippingOnly}
              selectedBrands={selectedBrands}
              onToggleBrand={(b) => toggleItem(selectedBrands, setSelectedBrands, b)}
              selectedSockets={selectedSockets}
              onToggleSocket={(s) => toggleItem(selectedSockets, setSelectedSockets, s)}
            />

            <section className={styles.resultsCol}>
              <div className={styles.toolbar}>
                <div className={styles.filterChips}>
                  <span>
                    {isLoading ? "Fetching items..." : `${filteredProducts.length} results`}
                  </span>
                  {activeSubcategory && categoryParam && (
                    <Link
                      href={`/?category=${encodeURIComponent(categoryParam)}`}
                      className={styles.chip}
                      onClick={() => startNavigationProgress()}
                    >
                      {activeSubcategory.label} ✕
                    </Link>
                  )}
                  {activeChips.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      className={styles.chip}
                      onClick={() => {
                        if (selectedBrands.includes(chip)) {
                          toggleItem(selectedBrands, setSelectedBrands, chip);
                        } else {
                          toggleItem(selectedSockets, setSelectedSockets, chip);
                        }
                      }}
                    >
                      {chip} ✕
                    </button>
                  ))}
                  {(activeChips.length > 0 || searchQuery) && (
                    <button type="button" className={styles.resetBtn} onClick={resetLocalFilters}>
                      RESET
                    </button>
                  )}
                </div>

                <div className={styles.toolbarRight}>
                  <select
                    className={styles.sortSelect}
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortOption)}
                    aria-label="Sort products"
                  >
                    <option value="featured">Sort by: Featured Items</option>
                    <option value="price-asc">Price: Low to High</option>
                    <option value="price-desc">Price: High to Low</option>
                    <option value="rating">Best Rating</option>
                  </select>

                  <div className={styles.viewToggle}>
                    <button
                      type="button"
                      className={`${styles.viewBtn} ${
                        viewMode === "grid" ? styles.viewBtnActive : ""
                      }`}
                      onClick={() => setViewMode("grid")}
                      aria-label="Grid view"
                    >
                      ⊞
                    </button>
                    <button
                      type="button"
                      className={`${styles.viewBtn} ${
                        viewMode === "list" ? styles.viewBtnActive : ""
                      }`}
                      onClick={() => setViewMode("list")}
                      aria-label="List view"
                    >
                      ☰
                    </button>
                  </div>
                </div>
              </div>

              {error ? (
                <div className={styles.emptyState}>Failed to fetch listings: {error}</div>
              ) : isLoading ? (
                <div className={styles.emptyState}>Loading {headingTitle}...</div>
              ) : filteredProducts.length === 0 ? (
                <div className={styles.emptyState}>
                  No components match your current filters.{" "}
                  <button type="button" className={styles.resetBtn} onClick={resetLocalFilters}>
                    Reset filters
                  </button>
                </div>
              ) : (
                <div className={viewMode === "list" ? styles.listStack : styles.gridStack}>
                  {filteredProducts.map((product, idx) => {
                    const windowStart = Math.max(0, idx - 2);
                    const batchSiblings = hoverPayloads.slice(windowStart, windowStart + 8);
                    return (
                      <ProductCard
                        key={product.id}
                        product={product}
                        viewMode={viewMode}
                        onOpenProduct={handleOpenProduct}
                        batchSiblings={batchSiblings}
                      />
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </main>

        {!isEmbedded && isChatOpen && (
          <ChatbotPanel
            onClose={() => setIsChatOpen(false)}
            activeContext={headingTitle}
            mfeContext={{
              currentZone: "shopping",
              pathname: "/shopping",
              activeCategory: activeCategory?.title ?? categoryParam,
              activeSubcategory: activeSubcategory?.label ?? subParam,
            }}
          />
        )}
      </div>
    </div>
  );
}
