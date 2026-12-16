"use client";

import { useCallback, useEffect, useState } from "react";
import {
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
  const [isPlacingOrder, setIsPlacingOrder] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<PurchaseOrder | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    fetchCart()
      .then((snapshot) => {
        if (!cancelled) setItems(snapshot.items);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load cart");
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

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
    isPlacingOrder,
    confirmedOrder,
    error,
    changeQuantity,
    removeLine,
    submitOrder,
  };
}
