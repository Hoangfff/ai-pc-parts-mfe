"use client";

import { useCallback, useEffect, useState } from "react";
import {
  executeConfirmedAgentAction,
  subscribeAgentAction,
} from "@repo/ai-service-facade";
import {
  AUTH_UPDATED_EVENT,
  BUILD_UPDATED_EVENT,
  clearBuildDraftApi,
  fetchBuildDraft,
  saveBuildDraftApi,
  swapBuildPartApi,
  type PcBuildDraft,
  type PcBuildSlotKey,
} from "@repo/core-shared";

export function usePcBuilder() {
  const [build, setBuild] = useState<PcBuildDraft | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [busySlot, setBusySlot] = useState<PcBuildSlotKey | null>(null);
  const [isAddingToCart, setIsAddingToCart] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reloadBuild = useCallback(async () => {
    try {
      setError(null);
      const next = await fetchBuildDraft();
      setBuild(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể tải cấu hình PC.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void reloadBuild();
  }, [reloadBuild]);

  // Listen to AI Agent actions & cross-component build updates
  useEffect(() => {
    const unsubAgent = subscribeAgentAction((action) => {
      if (action.type === "LOAD_PC_BUILD" || action.type === "SWAP_BUILD_PART") {
        void reloadBuild();
      }
    });

    const onBuildUpdated = (event: Event) => {
      const custom = event as CustomEvent<{ build?: PcBuildDraft }>;
      if (custom.detail?.build) {
        setBuild(custom.detail.build);
      } else {
        void reloadBuild();
      }
    };

    const onAuthUpdated = () => {
      void reloadBuild();
    };

    window.addEventListener(BUILD_UPDATED_EVENT, onBuildUpdated);
    window.addEventListener(AUTH_UPDATED_EVENT, onAuthUpdated);
    return () => {
      unsubAgent();
      window.removeEventListener(BUILD_UPDATED_EVENT, onBuildUpdated);
      window.removeEventListener(AUTH_UPDATED_EVENT, onAuthUpdated);
    };
  }, [reloadBuild]);

  const swapSlot = useCallback(async (slot: PcBuildSlotKey, productId: string | null) => {
    try {
      setBusySlot(slot);
      setError(null);
      setFeedback(null);
      const next = await swapBuildPartApi({ slot, productId });
      setBuild(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể cập nhật linh kiện.");
    } finally {
      setBusySlot(null);
    }
  }, []);

  const updateBudget = useCallback(
    async (budget: number) => {
      if (!build) return;
      try {
        setError(null);
        const next = await saveBuildDraftApi({
          name: build.name,
          budget,
          slots: build.slots,
        });
        setBuild(next);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Không thể cập nhật ngân sách.");
      }
    },
    [build]
  );

  const resetBuild = useCallback(async () => {
    try {
      setError(null);
      setFeedback(null);
      const next = await clearBuildDraftApi();
      setBuild(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể xóa cấu hình.");
    }
  }, []);

  const addBuildToCart = useCallback(async () => {
    try {
      setIsAddingToCart(true);
      setError(null);
      const res = await executeConfirmedAgentAction({
        type: "ADD_BUILD_TO_CART",
        payload: { buildId: build?.id },
      });
      setFeedback(res.message);
      return res.ok;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể thêm cấu hình vào giỏ.");
      return false;
    } finally {
      setIsAddingToCart(false);
    }
  }, [build?.id]);

  return {
    build,
    isLoading,
    busySlot,
    isAddingToCart,
    feedback,
    error,
    reloadBuild,
    swapSlot,
    updateBudget,
    resetBuild,
    addBuildToCart,
  };
}
