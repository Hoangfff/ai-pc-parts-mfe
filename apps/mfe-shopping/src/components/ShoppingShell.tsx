"use client";

import React, { useMemo, useState } from "react";
import { SiteHeader, ChatbotPanel } from "@repo/ui";
import { PRODUCTS, type Product } from "../data/products";
import { FilterSidebar } from "./FilterSidebar";
import { ProductCard } from "./ProductCard";
import { ProductDetail } from "./ProductDetail";
import styles from "./ShoppingShell.module.css";

type SortOption = "featured" | "price-asc" | "price-desc" | "rating";

export function ShoppingShell() {
  const [searchQuery, setSearchQuery] = useState("");
  const [inStockOnly, setInStockOnly] = useState(true);
  const [aiReadyOnly, setAiReadyOnly] = useState(false);
  const [freeShippingOnly, setFreeShippingOnly] = useState(false);
  const [selectedBrands, setSelectedBrands] = useState<string[]>([]);
  const [selectedSockets, setSelectedSockets] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<SortOption>("featured");
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [cartCount, setCartCount] = useState(1);
  const [isChatOpen, setIsChatOpen] = useState(true);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  const toggleItem = (list: string[], setList: (v: string[]) => void, item: string) => {
    setList(list.includes(item) ? list.filter((i) => i !== item) : [...list, item]);
  };

  const resetFilters = () => {
    setSearchQuery("");
    setInStockOnly(false);
    setAiReadyOnly(false);
    setFreeShippingOnly(false);
    setSelectedBrands([]);
    setSelectedSockets([]);
  };

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = PRODUCTS.filter((p) => {
      if (inStockOnly && !p.inStock) return false;
      if (aiReadyOnly && !p.aiReady) return false;
      if (freeShippingOnly && !p.freeShipping) return false;
      if (selectedBrands.length > 0 && !selectedBrands.includes(p.brand)) return false;
      if (selectedSockets.length > 0 && !selectedSockets.includes(p.socket)) return false;
      if (
        q &&
        !p.title.toLowerCase().includes(q) &&
        !p.modelNumber.toLowerCase().includes(q) &&
        !p.socket.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    if (sortBy === "price-asc") return [...list].sort((a, b) => a.price - b.price);
    if (sortBy === "price-desc") return [...list].sort((a, b) => b.price - a.price);
    if (sortBy === "rating") return [...list].sort((a, b) => b.rating - a.rating);
    return list;
  }, [
    searchQuery,
    inStockOnly,
    aiReadyOnly,
    freeShippingOnly,
    selectedBrands,
    selectedSockets,
    sortBy,
  ]);

  const activeChips = [...selectedBrands, ...selectedSockets];

  return (
    <div className={styles.shell}>
      <SiteHeader
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchTag="CPU"
        cartCount={cartCount}
        isChatOpen={isChatOpen}
        onToggleChat={() => setIsChatOpen((o) => !o)}
        onLogoClick={() => setSelectedProduct(null)}
      />

      <div className={styles.workspace}>
        <main className={styles.mainContent}>
          <div className={styles.breadcrumbs}>
            <span>Home</span> › <span>Components &amp; Storage</span> ›{" "}
            <span>CPU / Processor</span> › <span>Desktop CPU Processor</span>
          </div>

          {selectedProduct ? (
            <ProductDetail
              product={selectedProduct}
              onBack={() => setSelectedProduct(null)}
              onAddToCart={(_, qty) => setCartCount((c) => c + qty)}
            />
          ) : (
            <>
              <div className={styles.titleRow}>
                <h1 className={styles.pageTitle}>Desktop CPU Processor</h1>
                <div className={styles.quickLinks}>
                  <span>Best Sellers</span>
                  <span>Lowest Price</span>
                  <span>More Deals</span>
                </div>
              </div>

              <div className={styles.catalogLayout}>
                <FilterSidebar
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
                      <span>{filteredProducts.length} results</span>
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
                        <button type="button" className={styles.resetBtn} onClick={resetFilters}>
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

                  {filteredProducts.length === 0 ? (
                    <div className={styles.emptyState}>
                      No processors match your current filters.{" "}
                      <button type="button" className={styles.resetBtn} onClick={resetFilters}>
                        Reset filters
                      </button>
                    </div>
                  ) : (
                    <div className={viewMode === "list" ? styles.listStack : styles.gridStack}>
                      {filteredProducts.map((product) => (
                        <ProductCard
                          key={product.id}
                          product={product}
                          viewMode={viewMode}
                          onSelect={setSelectedProduct}
                          onAddToCart={() => setCartCount((c) => c + 1)}
                        />
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </>
          )}
        </main>

        {isChatOpen && (
          <ChatbotPanel
            onClose={() => setIsChatOpen(false)}
            activeContext={selectedProduct?.title}
          />
        )}
      </div>
    </div>
  );
}
