"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AUTH_UPDATED_EVENT,
  CART_UPDATED_EVENT,
  clearCartApi,
  fetchCart,
  placeOrderApi,
  removeCartItemApi,
  updateCartItemApi,
  type CartLineItem,
  type PurchaseOrder,
} from "@repo/core-shared";

export function useCartCheckout() {
  const [items, setItems] = useState<CartLineItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [busyLineId, setBusyLineId] = useState<string | null>(null);
  const [isClearingCart, setIsClearingCart] = useState(false);
  const [isPlacingOrder, setIsPlacingOrder] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<PurchaseOrder | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reloadCart = useCallback(async (showSpinner = false) => {
    if (showSpinner) setIsLoading(true);
    try {
      const snapshot = await fetchCart();
      setItems(snapshot.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load cart");
    } finally {
      if (showSpinner) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void reloadCart(true);

    const onCartUpdated = () => {
      void reloadCart(false);
    };
    window.addEventListener(CART_UPDATED_EVENT, onCartUpdated);
    window.addEventListener(AUTH_UPDATED_EVENT, onCartUpdated);
    return () => {
      window.removeEventListener(CART_UPDATED_EVENT, onCartUpdated);
      window.removeEventListener(AUTH_UPDATED_EVENT, onCartUpdated);
    };
  }, [reloadCart]);

  const changeQuantity = useCallback(async (lineId: string, nextQty: number) => {
    try {
      setBusyLineId(lineId);
      setError(null);
      const snapshot = await updateCartItemApi(lineId, Math.max(1, nextQty));
      setItems(snapshot.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update quantity");
    } finally {
      setBusyLineId(null);
    }
  }, []);

  const removeLine = useCallback(async (lineId: string) => {
    try {
      setBusyLineId(lineId);
      setError(null);
      const snapshot = await removeCartItemApi(lineId);
      setItems(snapshot.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to remove item");
    } finally {
      setBusyLineId(null);
    }
  }, []);

  const clearAll = useCallback(async () => {
    try {
      setIsClearingCart(true);
      setError(null);
      const snapshot = await clearCartApi();
      setItems(snapshot.items);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to clear cart");
      return false;
    } finally {
      setIsClearingCart(false);
    }
  }, []);

  const submitOrder = useCallback(
    async (shippingMethod: "express" | "nextday", promoApplied: boolean) => {
      try {
        setIsPlacingOrder(true);
        setError(null);
        const result = await placeOrderApi({ shippingMethod, promoApplied });
        setItems(result.cart.items);
        setConfirmedOrder(result.order);
        return result.order;
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to place order");
        return null;
      } finally {
        setIsPlacingOrder(false);
      }
    },
    []
  );

  return {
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
  };
}
