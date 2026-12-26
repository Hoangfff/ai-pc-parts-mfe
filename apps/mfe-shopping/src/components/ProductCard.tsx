"use client";

import React from "react";
import {
  emitProductHoverEnter,
  emitProductHoverLeave,
  type HoverProductPayload,
} from "@repo/ai-service-facade";
import { Badge, Button, StarRating } from "@repo/ui";
import type { CatalogProduct } from "@repo/core-shared";
import styles from "./ProductCard.module.css";

interface ProductCardProps {
  product: CatalogProduct;
  viewMode: "list" | "grid";
  onOpenProduct: (product: CatalogProduct) => void;
  batchSiblings?: HoverProductPayload[];
}

function toHoverPayload(p: CatalogProduct): HoverProductPayload {
  return {
    id: p.id,
    title: p.title,
    brand: p.brand,
    categoryId: p.categoryId,
    price: p.price,
    socket: p.socket,
    specs: p.specs.slice(0, 4),
    specsDetail: p.specsDetail,
    visibleOnScreen: [...p.specs.slice(0, 3), `Model #: ${p.modelNumber}`, `$${p.price.toFixed(2)}`],
  };
}

export function ProductCard({
  product,
  viewMode,
  onOpenProduct,
  batchSiblings,
}: ProductCardProps) {
  const lowestPrice = Math.min(product.price, ...product.varieties.map((v) => v.price));
  const whole = Math.floor(lowestPrice);
  const cents = (lowestPrice % 1).toFixed(2).substring(2);

  return (
    <article
      className={viewMode === "list" ? styles.cardList : styles.cardGrid}
      onMouseEnter={() => emitProductHoverEnter(toHoverPayload(product), batchSiblings)}
      onMouseLeave={() => emitProductHoverLeave(product.id)}
    >
      <div className={styles.imageBox} onClick={() => onOpenProduct(product)}>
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
          <Badge variant="neutral">{product.varieties.length} varieties</Badge>
        </div>

        <h3 className={styles.title} onClick={() => onOpenProduct(product)}>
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
        <div style={{ fontSize: "0.7rem", color: "var(--text-muted)", fontWeight: 600 }}>
          {product.varieties.length > 1 ? "Starting from" : "Price"}
        </div>
        <div className={styles.priceRow}>
          <span className={styles.priceMain}>
            ${whole}
            <span className={styles.priceCents}>.{cents}</span>
          </span>
          {product.originalPrice && product.originalPrice > lowestPrice && (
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
          onClick={() => onOpenProduct(product)}
          style={{ marginTop: "0.35rem" }}
        >
          Add to cart ▸
        </Button>

        <div className={styles.actionsRow}>
          <button type="button" className={styles.wishBtn} aria-label="Save to wishlist">
            ♡
          </button>
          <span style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>
            Pick variety &amp; qty
          </span>
        </div>
      </div>
    </article>
  );
}
