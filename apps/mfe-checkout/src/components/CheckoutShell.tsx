"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AUTH_UPDATED_EVENT,
  PROMO_CODE_FORGE10,
  calculateOrderTotals,
  fetchAuthMe,
  fetchProfile,
  type AuthSessionSnapshot,
} from "@repo/core-shared";
import {
  AuthModal,
  Badge,
  Button,
  ChatbotPanel,
  SiteHeader,
  useEmbeddedZoneSync,
} from "@repo/ui";
import { useCartCheckout } from "../hooks/useCartCheckout";
import styles from "./CheckoutShell.module.css";

type CheckoutStep = "cart" | "checkout" | "confirmed";

export function CheckoutShell({ initialEmbedded = false }: { initialEmbedded?: boolean } = {}) {
  const {
    items,
    isLoading,
    busyLineId,
    isClearingCart,
    isPlacingOrder,
    confirmedOrder,
    error,
    changeQuantity,
    removeLine,
    clearAll,
    submitOrder,
  } = useCartCheckout();

  const [step, setStep] = useState<CheckoutStep>("cart");
  const [searchQuery, setSearchQuery] = useState("");
  const [isChatOpen, setIsChatOpen] = useState(true);
  const [shippingMethod, setShippingMethod] = useState<"express" | "nextday">("express");
  const [paymentMethod, setPaymentMethod] = useState<"card" | "financing" | "pay4">("card");
  const [promoInput, setPromoInput] = useState("");
  const [promoApplied, setPromoApplied] = useState(false);
  const [auth, setAuth] = useState<AuthSessionSnapshot>({
    authenticated: false,
    user: null,
  });
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [pendingActionAfterAuth, setPendingActionAfterAuth] = useState<
    "checkout" | "place-order" | null
  >(null);
  const [shippingName, setShippingName] = useState("");
  const [shippingStreet, setShippingStreet] = useState("");
  const [shippingCity, setShippingCity] = useState("");
  const [shippingZip, setShippingZip] = useState("");

  useEffect(() => {
    let active = true;
    const syncAuthAndShipping = (session: AuthSessionSnapshot) => {
      if (!active) return;
      setAuth(session);
      if (session.authenticated && session.user) {
        const userName = session.user.name;
        setShippingName((prev) => (prev.trim() ? prev : userName));
        fetchProfile()
          .then((snap) => {
            if (!active) return;
            if (snap.profile.name) {
              setShippingName((prev) => (prev.trim() ? prev : snap.profile.name));
            }
            if (snap.profile.payment?.billingZip) {
              setShippingZip((prev) => (prev.trim() ? prev : snap.profile.payment.billingZip));
            }
          })
          .catch(() => {});
      } else {
        setShippingName("");
        setShippingStreet("");
        setShippingCity("");
        setShippingZip("");
      }
    };

    fetchAuthMe()
      .then((session) => syncAuthAndShipping(session))
      .catch(() => {});

    const onAuthUpdated = (event: Event) => {
      const custom = event as CustomEvent<AuthSessionSnapshot>;
      if (custom.detail) syncAuthAndShipping(custom.detail);
    };
    window.addEventListener(AUTH_UPDATED_EVENT, onAuthUpdated);
    return () => {
      active = false;
      window.removeEventListener(AUTH_UPDATED_EVENT, onAuthUpdated);
    };
  }, []);

  const totalItems = useMemo(() => items.reduce((acc, i) => acc + i.quantity, 0), [items]);
  const rawSubtotal = useMemo(
    () => items.reduce((acc, i) => acc + i.unitPrice * i.quantity, 0),
    [items]
  );
  const { subtotal, discount, shippingCost, estimatedTax, grandTotal } = useMemo(
    () => calculateOrderTotals(rawSubtotal, { shippingMethod, promoApplied }),
    [rawSubtotal, shippingMethod, promoApplied]
  );

  const handleProceedToCheckout = () => {
    if (!auth.authenticated) {
      setPendingActionAfterAuth("checkout");
      setAuthModalOpen(true);
      return;
    }
    setStep("checkout");
  };

  const handlePlaceOrder = async () => {
    if (!auth.authenticated) {
      setPendingActionAfterAuth("place-order");
      setAuthModalOpen(true);
      return;
    }
    const order = await submitOrder(shippingMethod, promoApplied);
    if (order) {
      setStep("confirmed");
    }
  };

  const isEmbedded = useEmbeddedZoneSync(
    {
      currentZone: "checkout",
      pathname: "/checkout",
      cartCount: totalItems,
    },
    initialEmbedded
  );

  return (
    <div className={styles.shell}>
      {!isEmbedded && (
        <SiteHeader
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchTag="Cart"
          cartCount={totalItems}
          isChatOpen={isChatOpen}
          onToggleChat={() => setIsChatOpen((o) => !o)}
        />
      )}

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
              onClick={() => step !== "confirmed" && items.length > 0 && handleProceedToCheckout()}
            >
              2. Shipping &amp; Payment
            </button>
            <span>›</span>
            <span className={`${styles.stepBtn} ${step === "confirmed" ? styles.stepActive : ""}`}>
              3. Order Confirmed
            </span>
          </div>

          {error && (
            <div
              style={{
                padding: "0.75rem 1rem",
                borderRadius: "var(--radius-sm)",
                border: "1px solid var(--color-danger)",
                color: "var(--text-primary)",
                fontSize: "0.85rem",
              }}
            >
              {error}
            </div>
          )}

          {step === "confirmed" && confirmedOrder ? (
            <div className={styles.confirmBox}>
              <Badge variant="success">Order Confirmed</Badge>
              <h1 style={{ margin: 0, fontSize: "1.65rem" }}>
                Thank you for your CoreForge order!
              </h1>
              <p style={{ margin: 0, color: "var(--text-secondary)", maxWidth: "520px" }}>
                Order <strong>#{confirmedOrder.id}</strong> (${confirmedOrder.total.toFixed(2)}) is
                now processing and will ship via <strong>{confirmedOrder.shippingMethod}</strong>.
              </p>
              <div
                style={{
                  display: "flex",
                  gap: "0.75rem",
                  marginTop: "0.5rem",
                  flexWrap: "wrap",
                  justifyContent: "center",
                }}
              >
                <a href="/profile">
                  <Button variant="accent" size="lg" pill>
                    View Order in Profile ▸
                  </Button>
                </a>
                <a href="/shopping">
                  <Button variant="outline" size="lg" pill>
                    Continue Shopping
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
                      <div className={styles.sectionTitleRight}>
                        <Badge variant="accent">✓ AI Compatibility Verified</Badge>
                        {!isLoading && items.length > 0 && (
                          <button
                            type="button"
                            className={styles.clearAllBtn}
                            disabled={isClearingCart || busyLineId !== null}
                            onClick={async () => {
                              const cleared = await clearAll();
                              if (cleared) setPromoApplied(false);
                            }}
                          >
                            {isClearingCart ? "Clearing..." : "Clear All"}
                          </button>
                        )}
                      </div>
                    </h1>

                    {isLoading ? (
                      <div
                        style={{
                          padding: "2.25rem 0",
                          textAlign: "center",
                          color: "var(--text-secondary)",
                        }}
                      >
                        Fetching your cart items...
                      </div>
                    ) : items.length === 0 ? (
                      <div
                        style={{
                          padding: "2rem 0",
                          textAlign: "center",
                          color: "var(--text-secondary)",
                        }}
                      >
                        Your cart is empty.{" "}
                        <a href="/" style={{ color: "var(--color-accent)", fontWeight: 600 }}>
                          Browse Component Categories ▸
                        </a>
                      </div>
                    ) : (
                      items.map((item) => {
                        const isBusy = busyLineId === item.id;
                        return (
                          <div
                            key={item.id}
                            className={styles.cartItem}
                            style={{ opacity: isBusy ? 0.6 : 1 }}
                          >
                            <a
                              href={`/shopping/products/${encodeURIComponent(item.productId)}`}
                              className={styles.itemThumb}
                            >
                              <span>{item.brand}</span>
                              <span className={styles.itemThumbSub}>{item.accentLabel}</span>
                            </a>

                            <div className={styles.itemInfo}>
                              <a
                                href={`/shopping/products/${encodeURIComponent(item.productId)}`}
                                style={{ color: "inherit" }}
                              >
                                <h3 className={styles.itemTitle}>{item.title}</h3>
                              </a>
                              <div
                                style={{
                                  fontSize: "0.8rem",
                                  color: "var(--color-accent)",
                                  fontWeight: 600,
                                }}
                              >
                                Variety: {item.varietyLabel}
                              </div>
                              <span className={styles.itemMeta}>
                                Model #: {item.modelNumber} &nbsp;|&nbsp; Unit: $
                                {item.unitPrice.toFixed(2)} &nbsp;|&nbsp; Sold by{" "}
                                <strong>{item.seller}</strong>
                              </span>
                              <div className={styles.itemActions}>
                                <div className={styles.qtyStepper}>
                                  <button
                                    type="button"
                                    className={styles.qtyBtn}
                                    disabled={isBusy || item.quantity <= 1}
                                    onClick={() => changeQuantity(item.id, item.quantity - 1)}
                                  >
                                    −
                                  </button>
                                  <span className={styles.qtyVal}>{item.quantity}</span>
                                  <button
                                    type="button"
                                    className={styles.qtyBtn}
                                    disabled={isBusy}
                                    onClick={() => changeQuantity(item.id, item.quantity + 1)}
                                  >
                                    +
                                  </button>
                                </div>
                                <button
                                  type="button"
                                  className={styles.removeBtn}
                                  disabled={isBusy}
                                  onClick={() => removeLine(item.id)}
                                >
                                  Remove
                                </button>
                              </div>
                            </div>

                            <div className={styles.itemPriceCol}>
                              <span className={styles.itemPrice}>
                                ${(item.unitPrice * item.quantity).toFixed(2)}
                              </span>
                              {item.originalPrice && (
                                <span className={styles.itemStrike}>
                                  ${(item.originalPrice * item.quantity).toFixed(2)}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </section>
                ) : (
                  <>
                    <section className={styles.sectionCard}>
                      <h2 className={styles.sectionTitle}>Shipping Address</h2>
                      <div className={styles.formGrid}>
                        <label className={`${styles.fieldLabel} ${styles.fieldFull}`}>
                          Full Name
                          <input
                            className={styles.input}
                            placeholder="Enter your full name"
                            value={shippingName}
                            onChange={(e) => setShippingName(e.target.value)}
                          />
                        </label>
                        <label className={`${styles.fieldLabel} ${styles.fieldFull}`}>
                          Street Address
                          <input
                            className={styles.input}
                            placeholder="Enter street address"
                            value={shippingStreet}
                            onChange={(e) => setShippingStreet(e.target.value)}
                          />
                        </label>
                        <label className={styles.fieldLabel}>
                          City
                          <input
                            className={styles.input}
                            placeholder="Enter city"
                            value={shippingCity}
                            onChange={(e) => setShippingCity(e.target.value)}
                          />
                        </label>
                        <label className={styles.fieldLabel}>
                          ZIP Code
                          <input
                            className={styles.input}
                            placeholder="Enter ZIP / postal code"
                            value={shippingZip}
                            onChange={(e) => setShippingZip(e.target.value)}
                          />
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

                      <div
                        style={{
                          display: "flex",
                          gap: "0.5rem",
                          marginTop: "0.25rem",
                          flexWrap: "wrap",
                        }}
                      >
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
                      if (promoInput.trim().toUpperCase() === PROMO_CODE_FORGE10) {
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
                  <>
                    {!auth.authenticated && items.length > 0 && (
                      <div
                        style={{
                          padding: "0.55rem 0.7rem",
                          borderRadius: "8px",
                          background: "rgba(217, 160, 0, 0.1)",
                          border: "1px solid rgba(217, 160, 0, 0.35)",
                          fontSize: "0.75rem",
                          color: "#fde68a",
                          lineHeight: 1.4,
                        }}
                      >
                        You are browsing as a <strong>Guest</strong>. Signing in or creating an
                        account at checkout will preserve <strong>100% of your cart, PC Build &amp; chat</strong>.
                      </div>
                    )}
                    <Button
                      variant="accent"
                      size="lg"
                      pill
                      fullWidth
                      disabled={isLoading || items.length === 0}
                      onClick={handleProceedToCheckout}
                    >
                      {auth.authenticated
                        ? "Proceed to Checkout ▸"
                        : "Sign In to Checkout ▸"}
                    </Button>
                  </>
                ) : (
                  <Button
                    variant="accent"
                    size="lg"
                    pill
                    fullWidth
                    disabled={isPlacingOrder || items.length === 0}
                    onClick={handlePlaceOrder}
                  >
                    {isPlacingOrder ? "Placing Order..." : "Place Order ▸"}
                  </Button>
                )}
              </aside>
            </div>
          )}
        </main>

        {!isEmbedded && isChatOpen && (
          <ChatbotPanel
            onClose={() => setIsChatOpen(false)}
            activeContext={`Cart (${totalItems} items, $${grandTotal.toFixed(2)})`}
            mfeContext={{
              currentZone: "checkout",
              pathname: "/checkout",
              cartCount: totalItems,
            }}
            quickPrompts={[
              "Check part compatibility",
              "Apply best promo code",
              "Estimate PSU wattage",
              "Shipping options",
            ]}
          />
        )}
      </div>

      <AuthModal
        isOpen={authModalOpen}
        reasonMessage="Please sign in or create a CoreForge account to complete checkout and save your order history."
        onClose={() => {
          setAuthModalOpen(false);
          setPendingActionAfterAuth(null);
        }}
        onSuccess={(session) => {
          setAuth(session);
          if (session.user?.name) {
            setShippingName((prev) => (prev.trim() ? prev : session.user!.name));
          }
          if (pendingActionAfterAuth === "checkout" || pendingActionAfterAuth === "place-order") {
            setStep("checkout");
          }
          setPendingActionAfterAuth(null);
        }}
      />
    </div>
  );
}
