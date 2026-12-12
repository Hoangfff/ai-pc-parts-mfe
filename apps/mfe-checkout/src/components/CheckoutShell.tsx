"use client";

import React, { useMemo, useState } from "react";
import { Badge, Button, ChatbotPanel, SiteHeader } from "@repo/ui";
import { INITIAL_CART_ITEMS, type CartItem } from "../data/cart";
import styles from "./CheckoutShell.module.css";

type CheckoutStep = "cart" | "checkout" | "confirmed";

export function CheckoutShell() {
  const [items, setItems] = useState<CartItem[]>(INITIAL_CART_ITEMS);
  const [step, setStep] = useState<CheckoutStep>("cart");
  const [searchQuery, setSearchQuery] = useState("");
  const [isChatOpen, setIsChatOpen] = useState(true);
  const [shippingMethod, setShippingMethod] = useState<"express" | "nextday">("express");
  const [paymentMethod, setPaymentMethod] = useState<"card" | "financing" | "pay4">("card");
  const [promoInput, setPromoInput] = useState("");
  const [promoApplied, setPromoApplied] = useState(false);

  const totalItems = useMemo(() => items.reduce((acc, i) => acc + i.qty, 0), [items]);
  const subtotal = useMemo(() => items.reduce((acc, i) => acc + i.price * i.qty, 0), [items]);
  const discount = promoApplied ? subtotal * 0.1 : 0;
  const shippingCost = shippingMethod === "nextday" ? 19.99 : 0;
  const estimatedTax = (subtotal - discount) * 0.0825;
  const grandTotal = subtotal - discount + shippingCost + estimatedTax;

  const updateQty = (id: string, delta: number) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, qty: Math.max(1, item.qty + delta) } : item))
    );
  };

  const removeItem = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  return (
    <div className={styles.shell}>
      <SiteHeader
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchTag="Cart"
        cartCount={totalItems}
        isChatOpen={isChatOpen}
        onToggleChat={() => setIsChatOpen((o) => !o)}
      />

      <div className={styles.workspace}>
        <main className={styles.mainContent}>
          <div className={styles.stepper}>
            <button
              type="button"
              className={`${styles.stepBtn} ${step === "cart" ? styles.stepActive : ""}`}
              onClick={() => step !== "confirmed" && setStep("cart")}
            >
              1. Shopping Cart ({totalItems})
            </button>
            <span>›</span>
            <button
              type="button"
              className={`${styles.stepBtn} ${step === "checkout" ? styles.stepActive : ""}`}
              onClick={() => step !== "confirmed" && items.length > 0 && setStep("checkout")}
            >
              2. Shipping &amp; Payment
            </button>
            <span>›</span>
            <span className={`${styles.stepBtn} ${step === "confirmed" ? styles.stepActive : ""}`}>
              3. Order Confirmed
            </span>
          </div>

          {step === "confirmed" ? (
            <div className={styles.confirmBox}>
              <Badge variant="success">Order Confirmed</Badge>
              <h1 style={{ margin: 0, fontSize: "1.65rem" }}>Thank you for your CoreForge order!</h1>
              <p style={{ margin: 0, color: "var(--text-secondary)", maxWidth: "480px" }}>
                Order <strong>#CF-904821</strong> is being prepared. Your AI-verified compatible
                components will ship via{" "}
                <strong>
                  {shippingMethod === "nextday" ? "Next-Day Air" : "Free Express Shipping"}
                </strong>
                .
              </p>
              <div style={{ display: "flex", gap: "0.75rem", marginTop: "0.5rem" }}>
                <a href="/shopping">
                  <Button variant="accent" size="lg" pill>
                    Continue Shopping ▸
                  </Button>
                </a>
                <a href="/">
                  <Button variant="outline" size="lg" pill>
                    Back to Home
                  </Button>
                </a>
              </div>
            </div>
          ) : (
            <div className={styles.layoutGrid}>
              <div className={styles.leftCol}>
                {step === "cart" ? (
                  <section className={styles.sectionCard}>
                    <h1 className={styles.sectionTitle}>
                      <span>Shopping Cart</span>
                      <Badge variant="accent">✓ AI Compatibility Verified</Badge>
                    </h1>

                    {items.length === 0 ? (
                      <div style={{ padding: "2rem 0", textAlign: "center", color: "var(--text-secondary)" }}>
                        Your cart is empty.{" "}
                        <a href="/shopping" style={{ color: "var(--color-accent)" }}>
                          Browse Desktop CPUs ▸
                        </a>
                      </div>
                    ) : (
                      items.map((item) => (
                        <div key={item.id} className={styles.cartItem}>
                          <div className={styles.itemThumb}>
                            <span>{item.brand}</span>
                            <span className={styles.itemThumbSub}>{item.accentLabel}</span>
                          </div>

                          <div className={styles.itemInfo}>
                            <h3 className={styles.itemTitle}>{item.title}</h3>
                            <span className={styles.itemMeta}>
                              Model #: {item.modelNumber} &nbsp;|&nbsp; Sold by{" "}
                              <strong>{item.seller}</strong>
                            </span>
                            <div className={styles.itemActions}>
                              <div className={styles.qtyStepper}>
                                <button
                                  type="button"
                                  className={styles.qtyBtn}
                                  onClick={() => updateQty(item.id, -1)}
                                >
                                  −
                                </button>
                                <span className={styles.qtyVal}>{item.qty}</span>
                                <button
                                  type="button"
                                  className={styles.qtyBtn}
                                  onClick={() => updateQty(item.id, 1)}
                                >
                                  +
                                </button>
                              </div>
                              <button
                                type="button"
                                className={styles.removeBtn}
                                onClick={() => removeItem(item.id)}
                              >
                                Remove
                              </button>
                            </div>
                          </div>

                          <div className={styles.itemPriceCol}>
                            <span className={styles.itemPrice}>
                              ${(item.price * item.qty).toFixed(2)}
                            </span>
                            {item.originalPrice && (
                              <span className={styles.itemStrike}>
                                ${(item.originalPrice * item.qty).toFixed(2)}
                              </span>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </section>
                ) : (
                  <>
                    <section className={styles.sectionCard}>
                      <h2 className={styles.sectionTitle}>Shipping Address</h2>
                      <div className={styles.formGrid}>
                        <label className={`${styles.fieldLabel} ${styles.fieldFull}`}>
                          Full Name
                          <input className={styles.input} defaultValue="Alex Mercer" />
                        </label>
                        <label className={`${styles.fieldLabel} ${styles.fieldFull}`}>
                          Street Address
                          <input className={styles.input} defaultValue="742 Evergreen Terrace" />
                        </label>
                        <label className={styles.fieldLabel}>
                          City
                          <input className={styles.input} defaultValue="Austin" />
                        </label>
                        <label className={styles.fieldLabel}>
                          ZIP Code
                          <input className={styles.input} defaultValue="78701" />
                        </label>
                      </div>
                    </section>

                    <section className={styles.sectionCard}>
                      <h2 className={styles.sectionTitle}>Delivery &amp; Payment</h2>
                      <label
                        className={`${styles.radioCard} ${
                          shippingMethod === "express" ? styles.radioCardActive : ""
                        }`}
                      >
                        <span>
                          <input
                            type="radio"
                            name="shipping"
                            checked={shippingMethod === "express"}
                            onChange={() => setShippingMethod("express")}
                            style={{ marginRight: "0.5rem", accentColor: "var(--color-accent)" }}
                          />
                          Free Express Shipping (2–3 business days)
                        </span>
                        <strong>FREE</strong>
                      </label>

                      <label
                        className={`${styles.radioCard} ${
                          shippingMethod === "nextday" ? styles.radioCardActive : ""
                        }`}
                      >
                        <span>
                          <input
                            type="radio"
                            name="shipping"
                            checked={shippingMethod === "nextday"}
                            onChange={() => setShippingMethod("nextday")}
                            style={{ marginRight: "0.5rem", accentColor: "var(--color-accent)" }}
                          />
                          Next-Day Air Priority
                        </span>
                        <strong>$19.99</strong>
                      </label>

                      <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.25rem", flexWrap: "wrap" }}>
                        {(
                          [
                            ["card", "Credit / Debit Card"],
                            ["financing", "CoreForge 0% APR"],
                            ["pay4", "Pay in 4"],
                          ] as const
                        ).map(([key, label]) => (
                          <Button
                            key={key}
                            variant={paymentMethod === key ? "primary" : "outline"}
                            size="sm"
                            pill
                            onClick={() => setPaymentMethod(key)}
                          >
                            {label}
                          </Button>
                        ))}
                      </div>
                    </section>
                  </>
                )}
              </div>

              <aside className={styles.summaryCard}>
                <h2 className={styles.sectionTitle}>Order Summary</h2>

                <div className={styles.promoRow}>
                  <input
                    className={styles.input}
                    style={{ flex: 1 }}
                    placeholder="Promo code (try FORGE10)"
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value)}
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      if (promoInput.trim().toUpperCase() === "FORGE10") {
                        setPromoApplied(true);
                      }
                    }}
                  >
                    Apply
                  </Button>
                </div>

                <div className={styles.summaryRow}>
                  <span>Subtotal ({totalItems} items)</span>
                  <span>${subtotal.toFixed(2)}</span>
                </div>
                {promoApplied && (
                  <div className={styles.summaryRow} style={{ color: "var(--color-success)" }}>
                    <span>Promo (FORGE10 - 10%)</span>
                    <span>−${discount.toFixed(2)}</span>
                  </div>
                )}
                <div className={styles.summaryRow}>
                  <span>Shipping</span>
                  <span>{shippingCost === 0 ? "FREE" : `$${shippingCost.toFixed(2)}`}</span>
                </div>
                <div className={styles.summaryRow}>
                  <span>Estimated Tax</span>
                  <span>${estimatedTax.toFixed(2)}</span>
                </div>

                <div className={styles.summaryTotal}>
                  <span>Total</span>
                  <span>${grandTotal.toFixed(2)}</span>
                </div>

                {step === "cart" ? (
                  <Button
                    variant="accent"
                    size="lg"
                    pill
                    fullWidth
                    disabled={items.length === 0}
                    onClick={() => setStep("checkout")}
                  >
                    Proceed to Checkout ▸
                  </Button>
                ) : (
                  <Button
                    variant="accent"
                    size="lg"
                    pill
                    fullWidth
                    onClick={() => setStep("confirmed")}
                  >
                    Place Order ▸
                  </Button>
                )}
              </aside>
            </div>
          )}
        </main>

        {isChatOpen && (
          <ChatbotPanel
            onClose={() => setIsChatOpen(false)}
            activeContext={`Cart (${totalItems} items, $${grandTotal.toFixed(2)})`}
            quickPrompts={[
              "Check part compatibility",
              "Apply best promo code",
              "Estimate PSU wattage",
              "Shipping options",
            ]}
          />
        )}
      </div>
    </div>
  );
}
