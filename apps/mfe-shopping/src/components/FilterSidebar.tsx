"use client";

import React from "react";
import { ToggleSwitch } from "@repo/ui";
import { FILTER_FACETS } from "../data/products";
import styles from "./FilterSidebar.module.css";

interface FilterSidebarProps {
  inStockOnly: boolean;
  onInStockChange: (val: boolean) => void;
  aiReadyOnly: boolean;
  onAiReadyChange: (val: boolean) => void;
  freeShippingOnly: boolean;
  onFreeShippingChange: (val: boolean) => void;
  selectedBrands: string[];
  onToggleBrand: (brand: string) => void;
  selectedSockets: string[];
  onToggleSocket: (socket: string) => void;
}

export function FilterSidebar({
  inStockOnly,
  onInStockChange,
  aiReadyOnly,
  onAiReadyChange,
  freeShippingOnly,
  onFreeShippingChange,
  selectedBrands,
  onToggleBrand,
  selectedSockets,
  onToggleSocket,
}: FilterSidebarProps) {
  return (
    <aside className={styles.sidebar} aria-label="Product filters">
      <button type="button" className={styles.powerSearchBtn}>
        Power Search ▸
      </button>

      <div className={styles.card}>
        <div className={styles.toggleRow}>
          <span>In Stock</span>
          <ToggleSwitch checked={inStockOnly} onChange={onInStockChange} label="In Stock" />
        </div>
        <div className={styles.toggleRow}>
          <span>AI Ready</span>
          <ToggleSwitch checked={aiReadyOnly} onChange={onAiReadyChange} label="AI Ready" />
        </div>
        <div className={styles.toggleRow}>
          <span>Free Shipping</span>
          <ToggleSwitch
            checked={freeShippingOnly}
            onChange={onFreeShippingChange}
            label="Free Shipping"
          />
        </div>
      </div>

      <div className={styles.card}>
        <div className={styles.groupHeader}>
          <span>Brands</span>
          <span>▴</span>
        </div>
        <div className={styles.checkboxList}>
          {FILTER_FACETS.brands.map((brand) => (
            <label key={brand} className={styles.checkboxLabel}>
              <input
                type="checkbox"
                className={styles.checkboxInput}
                checked={selectedBrands.includes(brand)}
                onChange={() => onToggleBrand(brand)}
              />
              <span>{brand}</span>
            </label>
          ))}
        </div>
      </div>

      <div className={styles.card}>
        <div className={styles.groupHeader}>
          <span>CPU Socket Type</span>
          <span>▴</span>
        </div>
        <div className={styles.checkboxList}>
          {FILTER_FACETS.sockets.map((socket) => (
            <label key={socket} className={styles.checkboxLabel}>
              <input
                type="checkbox"
                className={styles.checkboxInput}
                checked={selectedSockets.includes(socket)}
                onChange={() => onToggleSocket(socket)}
              />
              <span>{socket}</span>
            </label>
          ))}
        </div>
      </div>
    </aside>
  );
}
