"use client";

import React, { useState } from "react";
import { Badge, Button, StarRating } from "@repo/ui";
import type { Product } from "../data/products";
import styles from "./ProductDetail.module.css";

interface ProductDetailProps {
  product: Product;
  onBack: () => void;
  onAddToCart: (product: Product, qty: number) => void;
}

export function ProductDetail({ product, onBack, onAddToCart }: ProductDetailProps) {
  const [selectedOptionIdx, setSelectedOptionIdx] = useState(0);
  const [qty, setQty] = useState(1);

  const activePrice = product.options?.[selectedOptionIdx]?.price ?? product.price;

  return (
    <div className={styles.detailWrapper}>
      <button type="button" className={styles.backLink} onClick={onBack}>
        ← Back to Desktop CPU Processors
      </button>

      <div className={styles.grid}>
        <div className={styles.galleryBox}>
          <div className={styles.chipLarge}>
            <span>{product.brand.toUpperCase()}</span>
            <span className={styles.chipLargeSub}>{product.accentLabel}</span>
          </div>
          {product.badgeText && <Badge variant="deal">{product.badgeText}</Badge>}
        </div>

        <div className={styles.centerCol}>
          <span className={styles.storeLink}>
            Shop All {product.brand} Products | Visit {product.seller} Store
          </span>
          <h1 className={styles.title}>{product.title}</h1>
          <StarRating rating={product.rating} count={product.reviewCount} />

          {product.options && product.options.length > 0 && (
            <div className={styles.optionsSection}>
              <div className={styles.optionsHeader}>
                Option: <strong>{product.options[selectedOptionIdx].label}</strong>
              </div>
              <div className={styles.optionsList}>
                {product.options.map((opt, idx) => (
                  <button
                    key={opt.label}
                    type="button"
                    className={`${styles.optionBtn} ${
                      idx === selectedOptionIdx ? styles.optionBtnActive : ""
                    }`}
                    onClick={() => setSelectedOptionIdx(idx)}
                  >
                    <span>
                      {opt.label} | <strong>${opt.price.toFixed(2)}</strong>
                    </span>
                    {opt.isDeal && <Badge variant="deal">DEAL</Badge>}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className={styles.buyBox}>
          <div className={styles.priceMain}>${activePrice.toFixed(2)}</div>
          <span className={styles.returns}>✓ Free 30-day Returns</span>
          <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
            Sold & shipped by <strong>{product.seller}</strong>
          </div>

          <div className={styles.qtyRow}>
            <div className={styles.qtyStepper}>
              <button
                type="button"
                className={styles.qtyBtn}
                onClick={() => setQty((q) => Math.max(1, q - 1))}
              >
                −
              </button>
              <span className={styles.qtyVal}>{qty}</span>
              <button
                type="button"
                className={styles.qtyBtn}
                onClick={() => setQty((q) => q + 1)}
              >
                +
              </button>
            </div>

            <Button
              variant="accent"
              size="lg"
              pill
              fullWidth
              onClick={() => onAddToCart(product, qty)}
            >
              Add to cart ▸
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
