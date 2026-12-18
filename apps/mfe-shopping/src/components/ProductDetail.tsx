"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Badge, Button, StarRating, startNavigationProgress } from "@repo/ui";
import { addToCartApi, type CatalogProduct } from "@repo/core-shared";
import styles from "./ProductDetail.module.css";

interface ProductDetailProps {
  product: CatalogProduct;
  backHref: string;
  backLabel: string;
}

export function ProductDetail({ product, backHref, backLabel }: ProductDetailProps) {
  const [selectedVarietyId, setSelectedVarietyId] = useState<string>(
    product.varieties[0]?.id ?? ""
  );
  const [quantity, setQuantity] = useState<number>(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [addedReceipt, setAddedReceipt] = useState<{
    qty: number;
    label: string;
  } | null>(null);

  useEffect(() => {
    setSelectedVarietyId(product.varieties[0]?.id ?? "");
    setQuantity(1);
    setAddedReceipt(null);
    setSubmitError(null);
  }, [product.id, product.varieties]);

  const activeVariety =
    product.varieties.find((v) => v.id === selectedVarietyId) ?? product.varieties[0];

  const handleQtyInput = (raw: string) => {
    const parsed = parseInt(raw, 10);
    if (Number.isNaN(parsed)) {
      setQuantity(1);
      return;
    }
    setQuantity(Math.max(1, Math.min(99, parsed)));
  };

  const handleAddToCart = async () => {
    if (!activeVariety) return;
    try {
      setIsSubmitting(true);
      setSubmitError(null);
      await addToCartApi({
        productId: product.id,
        varietyId: activeVariety.id,
        quantity,
      });
      setAddedReceipt({ qty: quantity, label: activeVariety.label });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Could not add item to cart");
    } finally {
      setIsSubmitting(false);
    }
  };

  const lineTotal = activeVariety ? activeVariety.price * quantity : product.price * quantity;

  return (
    <div className={styles.detailWrapper}>
      <Link
        href={backHref}
        className={styles.backLink}
        onClick={() => startNavigationProgress()}
      >
        ← Back to {backLabel}
      </Link>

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
            Shop All {product.brand} Products | Sold by {product.seller}
          </span>
          <h1 className={styles.title}>{product.title}</h1>

          <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
            <StarRating rating={product.rating} count={product.reviewCount} />
            {product.aiReady && <Badge variant="accent">AI Verified Compatible</Badge>}
          </div>

          <div className={styles.skuBar}>
            <span>Model #: {activeVariety?.modelNumber ?? product.modelNumber}</span>
            <span>Item #: {product.itemNumber}</span>
            {product.socket && <span>Socket: {product.socket}</span>}
          </div>

          <div className={styles.optionsSection}>
            <div className={styles.optionsHeader}>
              Selected Variety: <strong>{activeVariety?.label}</strong>
            </div>
            <div className={styles.optionsList} role="radiogroup" aria-label="Product varieties">
              {product.varieties.map((variety) => {
                const isSelected = variety.id === activeVariety?.id;
                return (
                  <button
                    key={variety.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    className={`${styles.optionBtn} ${isSelected ? styles.optionBtnActive : ""}`}
                    onClick={() => {
                      setSelectedVarietyId(variety.id);
                      setAddedReceipt(null);
                    }}
                  >
                    <div className={styles.optionLeft}>
                      <span className={styles.optionTitle}>
                        <span style={{ color: isSelected ? "var(--color-accent)" : "var(--text-muted)" }}>
                          {isSelected ? "●" : "○"}
                        </span>
                        <span>{variety.label}</span>
                      </span>
                      {variety.specHighlight && (
                        <span className={styles.optionSub}>{variety.specHighlight}</span>
                      )}
                    </div>
                    <div className={styles.optionRight}>
                      {variety.isDeal && <Badge variant="deal">DEAL</Badge>}
                      <span>${variety.price.toFixed(2)}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className={styles.specBox}>
            <strong style={{ fontSize: "0.84rem" }}>Key Specifications</strong>
            <ul className={styles.specList}>
              {activeVariety?.specHighlight && <li>{activeVariety.specHighlight}</li>}
              {product.specs.map((spec) => (
                <li key={spec}>{spec}</li>
              ))}
            </ul>
          </div>
        </div>

        <aside className={styles.buyBox}>
          <div className={styles.priceRow}>
            <span className={styles.priceMain}>
              ${(activeVariety?.price ?? product.price).toFixed(2)}
            </span>
            {activeVariety?.originalPrice && (
              <span className={styles.priceStrike}>${activeVariety.originalPrice.toFixed(2)}</span>
            )}
          </div>

          {quantity > 1 && (
            <div className={styles.totalHint}>
              Subtotal ({quantity} units): ${lineTotal.toFixed(2)}
            </div>
          )}

          <span className={styles.returns}>
            ✓ In Stock • {product.freeShipping ? "Free Express Shipping" : "Standard Shipping"} •
            30-Day Returns
          </span>
          <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
            Ships from &amp; sold by <strong>{product.seller}</strong>
          </div>

          <div className={styles.qtySection}>
            <label htmlFor="product-qty-input" className={styles.qtyLabel}>
              Quantity (1–99)
            </label>
            <div className={styles.qtyRow}>
              <div className={styles.qtyStepper}>
                <button
                  type="button"
                  className={styles.qtyBtn}
                  disabled={quantity <= 1}
                  aria-label="Decrease quantity"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                >
                  −
                </button>
                <input
                  id="product-qty-input"
                  type="number"
                  min={1}
                  max={99}
                  className={styles.qtyInput}
                  value={quantity}
                  onChange={(e) => handleQtyInput(e.target.value)}
                />
                <button
                  type="button"
                  className={styles.qtyBtn}
                  disabled={quantity >= 99}
                  aria-label="Increase quantity"
                  onClick={() => setQuantity((q) => Math.min(99, q + 1))}
                >
                  +
                </button>
              </div>

              <Button
                variant="accent"
                size="lg"
                pill
                fullWidth
                disabled={isSubmitting}
                onClick={handleAddToCart}
              >
                {isSubmitting ? "Adding..." : "Add to cart ▸"}
              </Button>
            </div>
          </div>

          {submitError && (
            <div style={{ fontSize: "0.78rem", color: "var(--color-danger)" }}>{submitError}</div>
          )}

          {addedReceipt && (
            <div className={styles.addedBanner}>
              <div style={{ color: "var(--color-success)", fontWeight: 700 }}>
                ✓ Added {addedReceipt.qty}× {addedReceipt.label} to cart
              </div>
              <a href="/checkout">
                <Button variant="primary" size="md" pill fullWidth>
                  View Cart &amp; Checkout ▸
                </Button>
              </a>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
