"use client";

import React from "react";
import Link from "next/link";
import { ToggleSwitch, startNavigationProgress } from "@repo/ui";
import type { SubCategory } from "@repo/core-shared";
import styles from "./FilterSidebar.module.css";

interface FilterSidebarProps {
  activeCategoryId?: string;
  activeSubId?: string;
  siblingSubcategories: SubCategory[];
  availableBrands: string[];
  availableSockets: string[];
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
  activeCategoryId,
  activeSubId,
  siblingSubcategories,
  availableBrands,
  availableSockets,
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
      <a href="/" className={styles.powerSearchBtn} style={{ textAlign: "center" }}>
        ← All Component Categories
      </a>

      {activeCategoryId && siblingSubcategories.length > 0 && (
        <div className={styles.card}>
          <div className={styles.groupHeader}>
            <span>Subcategories</span>
            <span>▴</span>
          </div>
          <div className={styles.checkboxList}>
            <Link
              href={`/?category=${encodeURIComponent(activeCategoryId)}`}
              onClick={() => {
                if (activeSubId) startNavigationProgress();
              }}
              style={{
                fontSize: "0.8rem",
                fontWeight: !activeSubId ? 700 : 500,
                color: !activeSubId ? "var(--color-accent)" : "var(--text-secondary)",
              }}
            >
              All in Category
            </Link>
            {siblingSubcategories.map((sub) => {
              const isCurrent = sub.id === activeSubId;
              return (
                <Link
                  key={sub.id}
                  href={`/?category=${encodeURIComponent(activeCategoryId)}&sub=${encodeURIComponent(
                    sub.id
                  )}`}
                  onClick={() => {
                    if (!isCurrent) startNavigationProgress();
                  }}
                  style={{
                    fontSize: "0.8rem",
                    fontWeight: isCurrent ? 700 : 500,
                    color: isCurrent ? "var(--color-accent)" : "var(--text-secondary)",
                  }}
                >
                  {isCurrent ? "▸ " : ""}
                  {sub.label}
                </Link>
              );
            })}
          </div>
        </div>
      )}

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

      {availableBrands.length > 0 && (
        <div className={styles.card}>
          <div className={styles.groupHeader}>
            <span>Brands</span>
            <span>▴</span>
          </div>
          <div className={styles.checkboxList}>
            {availableBrands.map((brand) => (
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
      )}

      {availableSockets.length > 0 && (
        <div className={styles.card}>
          <div className={styles.groupHeader}>
            <span>Socket / Form</span>
            <span>▴</span>
          </div>
          <div className={styles.checkboxList}>
            {availableSockets.map((socket) => (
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
      )}
    </aside>
  );
}
