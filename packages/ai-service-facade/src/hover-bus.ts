"use client";

import { useEffect, useRef, useState } from "react";
import { BUILD_UPDATED_EVENT, type HardwareSpecs } from "@repo/core-shared";

export const PRODUCT_HOVER_EVENT = "coreforge:product-hover";

const INSTANT_DELAY_MS = 200;
const AI_BATCH_DELAY_MS = 750;
const LEAVE_GRACE_MS = 220;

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
    };

export interface HoverInsightState {
  product: HoverProductPayload;
  instant: InstantHardwareAnalysis | null;
  aiInsight: AiExpertInsight | null;
  isLoadingInstant: boolean;
  isLoadingAi: boolean;
  sourceBadge: "instant-cache" | "batch-ai" | "rules-only";
  batchPrefetchedCount: number;
  rateLimited: boolean;
}

// L1 Client Cache in browser RAM — shared across component mounts during the session (< 5ms hits!)
const clientAiCache = new Map<string, AiExpertInsight>();
const clientInstantCache = new Map<string, InstantHardwareAnalysis>();

export function emitProductHoverEnter(
  product: HoverProductPayload,
  batchSiblings?: HoverProductPayload[]
): void {
  if (typeof window === "undefined") return;
  const detail: HoverBusEvent = {
    type: "ENTER",
    product,
    batchSiblings: batchSiblings?.slice(0, 8),
  };
  window.dispatchEvent(new CustomEvent<HoverBusEvent>(PRODUCT_HOVER_EVENT, { detail }));
}

export function emitProductHoverLeave(productId: string): void {
  if (typeof window === "undefined") return;
  const detail: HoverBusEvent = { type: "LEAVE", productId };
  window.dispatchEvent(new CustomEvent<HoverBusEvent>(PRODUCT_HOVER_EVENT, { detail }));
}

export function subscribeProductHover(handler: (event: HoverBusEvent) => void): () => void {
  if (typeof window === "undefined") return () => {};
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

  // Clear cached compatibility instant analyses whenever the active PC build changes
  useEffect(() => {
    const onBuildUpdated = () => {
      clientInstantCache.clear();
    };
    window.addEventListener(BUILD_UPDATED_EVENT, onBuildUpdated);
    return () => window.removeEventListener(BUILD_UPDATED_EVENT, onBuildUpdated);
  }, []);

  useEffect(() => {
    if (!enabled) {
      clearTimersAndAbort();
      if (leaveTimerRef.current) {
        clearTimeout(leaveTimerRef.current);
        leaveTimerRef.current = null;
      }
      activeProductIdRef.current = null;
      setState(null);
      return;
    }

    const unsubscribe = subscribeProductHover((event) => {
      if (event.type === "LEAVE") {
        // Only schedule hide if leaving the currently active hovered product
        if (activeProductIdRef.current !== event.productId) return;

        if (leaveTimerRef.current) clearTimeout(leaveTimerRef.current);
        leaveTimerRef.current = setTimeout(() => {
          clearTimersAndAbort();
          activeProductIdRef.current = null;
          setState(null);
        }, LEAVE_GRACE_MS);
        return;
      }

      // event.type === "ENTER"
      const { product, batchSiblings } = event;

      if (leaveTimerRef.current) {
        clearTimeout(leaveTimerRef.current);
        leaveTimerRef.current = null;
      }

      // Ignore redundant re-enter on the same already-active product
      if (activeProductIdRef.current === product.id) return;

      clearTimersAndAbort();
      activeProductIdRef.current = product.id;

      // Progressive Reveal Step 1 (200ms): Tầng 0 Deterministic Engine + L1 Client Cache (<5ms!)
      instantTimerRef.current = setTimeout(() => {
        if (activeProductIdRef.current !== product.id) return;

        const cachedAi = clientAiCache.get(product.id) ?? null;
        const cachedInstant = clientInstantCache.get(product.id) ?? null;

        setState({
          product,
          instant: cachedInstant,
          aiInsight: cachedAi,
          isLoadingInstant: !cachedInstant,
          isLoadingAi: false,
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
              headers: { "Content-Type": "application/json" },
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
              isLoadingAi: false,
              sourceBadge: resolvedAi ? "instant-cache" : "rules-only",
              batchPrefetchedCount: Object.keys(data.batchAiInsights ?? {}).length,
              rateLimited: Boolean(data.meta?.rateLimited),
            });

            // Progressive Reveal Step 2 (at ~750ms total): Only call Batch AI if still uncached!
            if (!resolvedAi) {
              aiBatchTimerRef.current = setTimeout(async () => {
                if (activeProductIdRef.current !== product.id) return;
                if (clientAiCache.has(product.id)) return;

                setState((prev) =>
                  prev && prev.product.id === product.id ? { ...prev, isLoadingAi: true } : prev
                );

                const batchController = new AbortController();
                abortControllerRef.current = batchController;

                try {
                  const batchRes = await fetch("/api/agent/hover-insight", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    signal: batchController.signal,
                    body: JSON.stringify({
                      targetProduct: product,
                      batchProducts: batchSiblings ?? [],
                      requestAiBatch: true,
                    }),
                  });
                  if (!batchRes.ok) return;
                  const batchData = (await batchRes.json()) as HoverApiResponse;

                  // Always cache the whole prefetched batch even if user moved mouse right before response arrived!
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
                    sourceBadge: finalAi
                      ? batchData.meta?.cacheHit
                        ? "instant-cache"
                        : "batch-ai"
                      : "rules-only",
                    batchPrefetchedCount: batchData.meta?.batchReturnedCount ?? 0,
                    rateLimited: Boolean(batchData.meta?.rateLimited),
                  });
                } catch {
                  // Aborted or offline — keep Tầng 0 clean without showing red errors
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
            // Aborted or offline
          }
        };

        void fetchInstantAndServerCache();
      }, INSTANT_DELAY_MS);
    });

    return () => {
      unsubscribe();
      clearTimersAndAbort();
      if (leaveTimerRef.current) {
        clearTimeout(leaveTimerRef.current);
        leaveTimerRef.current = null;
      }
    };
  }, [enabled]);

  return state;
}
