"use client";

import React from "react";
import { Badge, Button, StarRating } from "@repo/ui";
import type { Product } from "../data/products";
import styles from "./ProductCard.module.css";

interface ProductCardProps {
  product: Product;
  viewMode: "list" | "grid";
  onSelect: (product: Product) => void;
  onAddToCart: (product: Product) => void;
}

export function ProductCard({ product, viewMode, onSelect, onAddToCart }: ProductCardProps) {
  const whole = Math.floor(product.price);
  const cents = (product.price % 1).toFixed(2).substring(2);

  return (
    <article className={viewMode === "list" ? styles.cardList : styles.cardGrid}>
      <div className={styles.imageBox} onClick={() => onSelect(product)}>
        <div className={styles.cpuChip}>
          <span>{product.brand.toUpperCase()}</span>
          <span className={styles.cpuSub}>{product.accentLabel}</span>
        </div>
        {product.badgeText && <Badge variant="deal">{product.badgeText}</Badge>}
      </div>

      <div className={styles.infoCol}>
        <div className={styles.metaRow}>
          <StarRating rating={product.rating} count={product.reviewCount} />
          <span className={styles.brandTag}>{product.brand.toUpperCase()}</span>
          {product.aiReady && <Badge variant="accent">AI Ready</Badge>}
        </div>

        <h3 className={styles.title} onClick={() => onSelect(product)}>
          {product.title}
        </h3>

        <ul className={styles.specList}>
          {product.specs.slice(0, 3).map((spec) => (
            <li key={spec}>{spec}</li>
          ))}
          <li>Model #: {product.modelNumber}</li>
        </ul>
      </div>

      <div className={styles.priceCol}>
        <div className={styles.priceRow}>
          <span className={styles.priceMain}>
            ${whole}
            <span className={styles.priceCents}>.{cents}</span>
          </span>
          {product.originalPrice && (
            <span className={styles.priceStrike}>${product.originalPrice.toFixed(2)}</span>
          )}
        </div>

        {product.freeShipping && <span className={styles.shipping}>FREE SHIPPING</span>}
        <span className={styles.seller}>
          Sold by <strong>{product.seller}</strong>
        </span>

        <Button
          variant="accent"
          size="md"
          pill
          fullWidth
          onClick={() => onAddToCart(product)}
          style={{ marginTop: "0.35rem" }}
        >
          Add to cart ▸
        </Button>

        <div className={styles.actionsRow}>
          <button type="button" className={styles.wishBtn} aria-label="Save to wishlist">
            ♡
          </button>
          <label className={styles.compareLabel}>
            <input type="checkbox" style={{ accentColor: "var(--color-accent)" }} />
            <span>Compare</span>
          </label>
        </div>
      </div>
    </article>
  );
}
