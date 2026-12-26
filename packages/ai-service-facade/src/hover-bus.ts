"use client";

import { useEffect, useRef, useState } from "react";
import {
  AUTH_UPDATED_EVENT,
  BUILD_UPDATED_EVENT,
  getIdentityHeaders,
  type HardwareSpecs,
} from "@repo/core-shared";
import { broadcastMfeMessage, ensureMfeBridgeReplay } from "./mfe-bridge";

export const PRODUCT_HOVER_EVENT = "coreforge:product-hover";

const INSTANT_DELAY_MS = 200;
const AI_BATCH_DELAY_MS = 750;
const PRODUCT_LEAVE_GRACE_MS = 650; // Enough time to move pointer smoothly from product card -> chat popup
const CARD_LEAVE_GRACE_MS = 260;

export interface HoverProductPayload {
  id: string;
  title: string;
  brand: string;
  categoryId: string;
  price: number;
  socket?: string;
  specs?: string[];
  specsDetail?: HardwareSpecs;
  visibleOnScreen?: string[];
}

export interface InstantHardwareAnalysis {
  compatibilityStatus: "compatible" | "warning" | "incompatible" | "no_build";
  compatibilitySummary: string;
  tierLabel: string;
  pricePosition: string;
  hiddenTips: string[];
}

export interface AiExpertInsight {
  headline: string;
  performanceNote: string;
  pros: string[];
  watchOut: string;
  valueVerdict: string;
  generatedAt: string;
}

export type HoverBusEvent =
  | {
      type: "ENTER";
      product: HoverProductPayload;
      batchSiblings?: HoverProductPayload[];
    }
  | {
      type: "LEAVE";
      productId: string;
    }
  | { type: "CARD_ENTER" }
  | { type: "CARD_LEAVE" }
  | { type: "TOGGLE_PIN" }
  | { type: "DISMISS" };

export interface HoverInsightState {
  product: HoverProductPayload;
  instant: InstantHardwareAnalysis | null;
  aiInsight: AiExpertInsight | null;
  isLoadingInstant: boolean;
  isLoadingAi: boolean;
  pinned: boolean;
  sourceBadge: "instant-cache" | "batch-ai" | "rules-only";
  batchPrefetchedCount: number;
  rateLimited: boolean;
}

// L1 Client Cache in browser RAM — shared across component mounts during the session (< 5ms hits!)
const clientAiCache = new Map<string, AiExpertInsight>();
const clientInstantCache = new Map<string, InstantHardwareAnalysis>();

export function invalidateHoverInstantCache(): void {
  clientInstantCache.clear();
}

function emitHoverBus(detail: HoverBusEvent): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<HoverBusEvent>(PRODUCT_HOVER_EVENT, { detail }));
  broadcastMfeMessage("product-hover", detail);
}

export function emitProductHoverEnter(
  product: HoverProductPayload,
  batchSiblings?: HoverProductPayload[]
): void {
  emitHoverBus({
    type: "ENTER",
    product,
    batchSiblings: batchSiblings?.slice(0, 8),
  });
}

export function emitProductHoverLeave(productId: string): void {
  emitHoverBus({ type: "LEAVE", productId });
}

export function emitHoverCardEnter(): void {
  emitHoverBus({ type: "CARD_ENTER" });
}

export function emitHoverCardLeave(): void {
  emitHoverBus({ type: "CARD_LEAVE" });
}

export function emitHoverTogglePin(): void {
  emitHoverBus({ type: "TOGGLE_PIN" });
}

export function emitHoverDismiss(): void {
  emitHoverBus({ type: "DISMISS" });
}

export function subscribeProductHover(handler: (event: HoverBusEvent) => void): () => void {
  if (typeof window === "undefined") return () => {};
  ensureMfeBridgeReplay();
  const listener = (ev: Event) => {
    const custom = ev as CustomEvent<HoverBusEvent>;
    if (custom.detail) handler(custom.detail);
  };
  window.addEventListener(PRODUCT_HOVER_EVENT, listener);
  return () => window.removeEventListener(PRODUCT_HOVER_EVENT, listener);
}

interface HoverApiResponse {
  productId: string;
  instant: InstantHardwareAnalysis;
  aiInsight: AiExpertInsight | null;
  batchAiInsights?: Record<string, AiExpertInsight>;
  meta?: {
    cacheHit?: boolean;
    batchGeneratedCount?: number;
    batchReturnedCount?: number;
    rateLimited?: boolean;
  };
}

export function useProductHoverInsight(options: { enabled: boolean }): HoverInsightState | null {
  const { enabled } = options;
  const [state, setState] = useState<HoverInsightState | null>(null);

  const activeProductIdRef = useRef<string | null>(null);
  const isPointerOnProductRef = useRef<boolean>(false);
  const isPointerInCardRef = useRef<boolean>(false);
  const pinnedRef = useRef<boolean>(false);

  const instantTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const aiBatchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const leaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const clearTimersAndAbort = () => {
    if (instantTimerRef.current) {
      clearTimeout(instantTimerRef.current);
      instantTimerRef.current = null;
    }
    if (aiBatchTimerRef.current) {
      clearTimeout(aiBatchTimerRef.current);
      aiBatchTimerRef.current = null;
    }
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  };

  const cancelLeaveTimer = () => {
    if (leaveTimerRef.current) {
      clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
  };

  const scheduleHideIfIdle = (delayMs: number) => {
    cancelLeaveTimer();
    if (pinnedRef.current || isPointerInCardRef.current || isPointerOnProductRef.current) {
      return;
    }
    leaveTimerRef.current = setTimeout(() => {
      if (pinnedRef.current || isPointerInCardRef.current || isPointerOnProductRef.current) {
        return;
      }
      clearTimersAndAbort();
      activeProductIdRef.current = null;
      setState(null);
    }, delayMs);
  };

  // Clear cached compatibility instant analyses whenever the active PC build changes or gets cleared
  useEffect(() => {
    const onBuildUpdated = () => {
      clientInstantCache.clear();
      setState((prev) => {
        if (!prev || !prev.instant) return prev;
        return {
          ...prev,
          instant: {
            ...prev.instant,
            compatibilityStatus: "no_build",
            compatibilitySummary:
              "Chưa có cấu hình trong PC Builder — mở ✦ AI PC Builder để kiểm định tương thích tự động.",
          },
        };
      });
    };
    window.addEventListener(BUILD_UPDATED_EVENT, onBuildUpdated);
    window.addEventListener(AUTH_UPDATED_EVENT, onBuildUpdated);
    return () => {
      window.removeEventListener(BUILD_UPDATED_EVENT, onBuildUpdated);
      window.removeEventListener(AUTH_UPDATED_EVENT, onBuildUpdated);
    };
  }, []);

  useEffect(() => {
    if (!enabled) {
      clearTimersAndAbort();
      cancelLeaveTimer();
      activeProductIdRef.current = null;
      isPointerOnProductRef.current = false;
      isPointerInCardRef.current = false;
      pinnedRef.current = false;
      setState(null);
      return;
    }

    const unsubscribe = subscribeProductHover((event) => {
      if (event.type === "DISMISS") {
        clearTimersAndAbort();
        cancelLeaveTimer();
        activeProductIdRef.current = null;
        isPointerOnProductRef.current = false;
        isPointerInCardRef.current = false;
        pinnedRef.current = false;
        setState(null);
        return;
      }

      if (event.type === "TOGGLE_PIN") {
        pinnedRef.current = !pinnedRef.current;
        if (pinnedRef.current) {
          cancelLeaveTimer();
        }
        setState((prev) => (prev ? { ...prev, pinned: pinnedRef.current } : prev));
        return;
      }

      if (event.type === "CARD_ENTER") {
        isPointerInCardRef.current = true;
        cancelLeaveTimer();
        return;
      }

      if (event.type === "CARD_LEAVE") {
        isPointerInCardRef.current = false;
        scheduleHideIfIdle(CARD_LEAVE_GRACE_MS);
        return;
      }

      if (event.type === "LEAVE") {
        if (activeProductIdRef.current !== event.productId) return;
        isPointerOnProductRef.current = false;
        scheduleHideIfIdle(PRODUCT_LEAVE_GRACE_MS);
        return;
      }

      // event.type === "ENTER"
      const { product, batchSiblings } = event;
      isPointerOnProductRef.current = true;
      cancelLeaveTimer();

      // Ignore redundant re-enter on the same already-active product (e.g. moving onto "Add to cart" button inside card)
      if (activeProductIdRef.current === product.id) return;

      // Hovering a brand-new product cleanly switches focus (and releases any old pin)
      clearTimersAndAbort();
      pinnedRef.current = false;
      activeProductIdRef.current = product.id;

      // Progressive Reveal Step 1 (200ms): instant cache hit or single smooth fetch lifecycle
      instantTimerRef.current = setTimeout(() => {
        if (activeProductIdRef.current !== product.id) return;

        const cachedAi = clientAiCache.get(product.id) ?? null;
        const cachedInstant = clientInstantCache.get(product.id) ?? null;

        // Fast path: BOTH instant & AI insight are already in L1 client cache -> 0 network, 0 loading flicker!
        if (cachedInstant && cachedAi) {
          setState({
            product,
            instant: cachedInstant,
            aiInsight: cachedAi,
            isLoadingInstant: false,
            isLoadingAi: false,
            pinned: pinnedRef.current,
            sourceBadge: "instant-cache",
            batchPrefetchedCount: clientAiCache.size,
            rateLimited: false,
          });
          return;
        }

        // Keep one unified loading state until AI is resolved (eliminates "double fetch" visual jump!)
        setState({
          product,
          instant: cachedInstant,
          aiInsight: cachedAi,
          isLoadingInstant: !cachedInstant,
          isLoadingAi: !cachedAi,
          pinned: pinnedRef.current,
          sourceBadge: cachedAi ? "instant-cache" : "rules-only",
          batchPrefetchedCount: cachedAi ? clientAiCache.size : 0,
          rateLimited: false,
        });

        const controller = new AbortController();
        abortControllerRef.current = controller;

        const fetchInstantAndServerCache = async () => {
          try {
            const res = await fetch("/api/agent/hover-insight", {
              method: "POST",
              credentials: "include",
              headers: {
                "Content-Type": "application/json",
                ...getIdentityHeaders(),
              },
              signal: controller.signal,
              body: JSON.stringify({
                targetProduct: product,
                batchProducts: batchSiblings ?? [],
                requestAiBatch: false,
              }),
            });
            if (!res.ok) return;
            const data = (await res.json()) as HoverApiResponse;
            if (activeProductIdRef.current !== product.id) return;

            clientInstantCache.set(product.id, data.instant);
            if (data.batchAiInsights) {
              for (const [pid, insight] of Object.entries(data.batchAiInsights)) {
                clientAiCache.set(pid, insight);
              }
            }

            const resolvedAi = data.aiInsight ?? clientAiCache.get(product.id) ?? null;

            setState({
              product,
              instant: data.instant,
              aiInsight: resolvedAi,
              isLoadingInstant: false,
              // Stay smoothly in loading state if AI batch is still pending, so UI doesn't toggle off->on!
              isLoadingAi: !resolvedAi,
              pinned: pinnedRef.current,
              sourceBadge: resolvedAi ? "instant-cache" : "rules-only",
              batchPrefetchedCount: Object.keys(data.batchAiInsights ?? {}).length,
              rateLimited: Boolean(data.meta?.rateLimited),
            });

            // Progressive Reveal Step 2 (at ~750ms total): Only call Batch AI if still uncached!
            if (!resolvedAi) {
              aiBatchTimerRef.current = setTimeout(async () => {
                if (activeProductIdRef.current !== product.id) return;
                if (clientAiCache.has(product.id)) return;

                const batchController = new AbortController();
                abortControllerRef.current = batchController;

                try {
                  const batchRes = await fetch("/api/agent/hover-insight", {
                    method: "POST",
                    credentials: "include",
                    headers: {
                      "Content-Type": "application/json",
                      ...getIdentityHeaders(),
                    },
                    signal: batchController.signal,
                    body: JSON.stringify({
                      targetProduct: product,
                      batchProducts: batchSiblings ?? [],
                      requestAiBatch: true,
                    }),
                  });
                  if (!batchRes.ok) return;
                  const batchData = (await batchRes.json()) as HoverApiResponse;

                  // Always cache the whole prefetched batch even if pointer moved right before response arrived
                  if (batchData.batchAiInsights) {
                    for (const [pid, insight] of Object.entries(batchData.batchAiInsights)) {
                      clientAiCache.set(pid, insight);
                    }
                  }

                  if (activeProductIdRef.current !== product.id) return;

                  const finalAi = batchData.aiInsight ?? clientAiCache.get(product.id) ?? null;
                  setState({
                    product,
                    instant: batchData.instant,
                    aiInsight: finalAi,
                    isLoadingInstant: false,
                    isLoadingAi: false,
                    pinned: pinnedRef.current,
                    sourceBadge: finalAi
                      ? batchData.meta?.cacheHit
                        ? "instant-cache"
                        : "batch-ai"
                      : "rules-only",
                    batchPrefetchedCount: batchData.meta?.batchReturnedCount ?? 0,
                    rateLimited: Boolean(batchData.meta?.rateLimited),
                  });
                } catch {
                  if (activeProductIdRef.current === product.id) {
                    setState((prev) =>
                      prev && prev.product.id === product.id
                        ? { ...prev, isLoadingAi: false }
                        : prev
                    );
                  }
                }
              }, Math.max(150, AI_BATCH_DELAY_MS - INSTANT_DELAY_MS));
            }
          } catch {
            if (activeProductIdRef.current === product.id) {
              setState((prev) =>
                prev && prev.product.id === product.id
                  ? { ...prev, isLoadingInstant: false, isLoadingAi: false }
                  : prev
              );
            }
          }
        };

        void fetchInstantAndServerCache();
      }, INSTANT_DELAY_MS);
    });

    return () => {
      unsubscribe();
      clearTimersAndAbort();
      cancelLeaveTimer();
    };
  }, [enabled]);

  return state;
}
