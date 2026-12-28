"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  dispatchAgentAction,
  ensureMfeBridgeReplay,
  executeConfirmedAgentAction,
  getExecutedAction,
  type AgentAction,
  type ExecutedActionRecord,
} from "@repo/ai-service-facade";
import {
  BUILD_UPDATED_EVENT,
  CART_UPDATED_EVENT,
  fetchBuildDraft,
  fetchCart,
  saveBuildDraftApi,
  type CompatibilityReport,
  type PcBuildDraft,
  type PcBuildSlotItem,
  type PcBuildSlotKey,
  type PrebuiltPc,
} from "@repo/core-shared";
import { Badge } from "./Badge";
import { Button } from "./Button";
import { navigateWithProgress } from "./NavigationProgress";
import styles from "./AgentWidgets.module.css";

const SLOT_LABELS_VI: Record<string, string> = {
  cpu: "CPU",
  motherboard: "Mainboard",
  gpu: "GPU",
  ram: "RAM",
  storage: "SSD",
  psu: "PSU",
  cooler: "Tản nhiệt",
  case: "Case",
};

const TIER_LABELS_VI: Record<string, { label: string; variant: "success" | "accent" | "primary" }> = {
  budget: { label: "Tiết kiệm hơn", variant: "success" },
  upgrade: { label: "Nâng cấp mạnh hơn", variant: "accent" },
  alternative: { label: "Phương án thay thế", variant: "primary" },
};

function formatApproxVnd(usd: number): string {
  const millions = (usd * 25000) / 1_000_000;
  return `~${millions.toFixed(1)} triệu`;
}

/* ----------------------- 1. BuildProposalCard ----------------------- */

export interface BuildPerformanceSummary {
  targetWorkload?: string;
  expectedFps?: string;
  verdict?: string;
  highlights?: string[];
}

export interface AlternativeBuildOption {
  tier: "budget" | "upgrade" | "alternative";
  name: string;
  tagline: string;
  expectedFps: string;
  totalPrice: number;
  compatibility: CompatibilityReport;
  slots: Partial<Record<PcBuildSlotKey, PcBuildSlotItem>>;
}

export interface BuildBudgetGuardSummary {
  budget: number;
  originalPrice: number;
  finalPrice: number;
  status: "within_budget" | "auto_fitted_to_budget" | "impossible_under_budget";
  adjustments?: string[];
  minPossiblePrice?: number;
}

function buildSlotsSignature(
  slots?: Partial<Record<PcBuildSlotKey, PcBuildSlotItem>>
): string {
  if (!slots) return "";
  return Object.entries(slots)
    .filter(([, item]) => Boolean(item?.productId))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([slot, item]) => `${slot}:${item!.productId}`)
    .join("|");
}

function slotsToCartItems(
  slots?: Partial<Record<PcBuildSlotKey, PcBuildSlotItem>>
): Array<{ productId: string; varietyId: string; quantity: number }> {
  if (!slots) return [];
  return Object.values(slots)
    .filter((item): item is PcBuildSlotItem => Boolean(item?.productId))
    .map((item) => ({
      productId: item.productId,
      varietyId: item.varietyId || "standard",
      quantity: 1,
    }));
}

export function BuildProposalCard({
  build,
  budgetGuard,
  performanceSummary,
  alternatives,
  actionId,
}: {
  build: PcBuildDraft;
  budgetGuard?: BuildBudgetGuardSummary;
  performanceSummary?: BuildPerformanceSummary;
  alternatives?: AlternativeBuildOption[];
  actionId?: string;
}) {
  const baseCartActionId = actionId ? `${actionId}:add-build-cart` : undefined;
  const [appliedBanner, setAppliedBanner] = useState<{
    targetSig: string;
    message: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeBuildSig, setActiveBuildSig] = useState<string | null>(null);
  const [cartAddedRecord, setCartAddedRecord] = useState<ExecutedActionRecord | null>(null);
  const [altCartRecords, setAltCartRecords] = useState<Record<number, ExecutedActionRecord>>({});
  const [isAddingPrimary, setIsAddingPrimary] = useState(false);
  const [addingAltIdx, setAddingAltIdx] = useState<number | null>(null);
  const [isApplyingPrimary, setIsApplyingPrimary] = useState(false);
  const [applyingAltIdx, setApplyingAltIdx] = useState<number | null>(null);
  const cartGenRef = useRef<number>(0);

  const primarySig = useMemo(() => buildSlotsSignature(build.slots), [build.slots]);

  useEffect(() => {
    if (!baseCartActionId) return;
    const saved = getExecutedAction(baseCartActionId);
    if (!saved?.ok) return;
    let cancelled = false;
    fetchCart()
      .then((cart) => {
        if (cancelled) return;
        if (cart.totalCount > 0) {
          setCartAddedRecord(saved);
        } else {
          cartGenRef.current += 1;
        }
      })
      .catch(() => {
        if (!cancelled) setCartAddedRecord(saved);
      });
    return () => {
      cancelled = true;
    };
  }, [baseCartActionId]);

  // Keep BuildProposalCard synced in real time with PC Builder clears/edits and Cart clears
  useEffect(() => {
    ensureMfeBridgeReplay();
    let cancelled = false;

    const refreshActiveBuild = () => {
      fetchBuildDraft()
        .then((current) => {
          if (!cancelled) {
            setActiveBuildSig(buildSlotsSignature(current?.slots));
          }
        })
        .catch(() => {
          // ignore transient fetch errors
        });
    };

    refreshActiveBuild();

    const onBuildUpdated = (event: Event) => {
      const custom = event as CustomEvent<{ build?: PcBuildDraft }>;
      if (custom.detail?.build) {
        const nextSig = buildSlotsSignature(custom.detail.build.slots);
        setActiveBuildSig(nextSig);
      } else {
        refreshActiveBuild();
      }
    };

    const onCartUpdated = (event: Event) => {
      const custom = event as CustomEvent<{ totalCount?: number }>;
      if (custom.detail?.totalCount === 0) {
        cartGenRef.current += 1;
        setCartAddedRecord(null);
        setAltCartRecords({});
      }
    };

    window.addEventListener(BUILD_UPDATED_EVENT, onBuildUpdated);
    window.addEventListener(CART_UPDATED_EVENT, onCartUpdated);
    return () => {
      cancelled = true;
      window.removeEventListener(BUILD_UPDATED_EVENT, onBuildUpdated);
      window.removeEventListener(CART_UPDATED_EVENT, onCartUpdated);
    };
  }, []);

  // Automatically hide stale "Đã nạp ... vào PC Builder!" when PC Builder is cleared or changed
  useEffect(() => {
    if (!appliedBanner || activeBuildSig === null) return;
    if (!activeBuildSig || activeBuildSig !== appliedBanner.targetSig) {
      setAppliedBanner(null);
    }
  }, [activeBuildSig, appliedBanner]);

  const slotEntries = Object.entries(build.slots).filter(([, v]) => Boolean(v));
  const compat = build.compatibility;
  const isPrimaryLoaded = Boolean(primarySig && activeBuildSig === primarySig);

  const handleApplyPrimary = async () => {
    if (isApplyingPrimary || slotEntries.length === 0) return;
    setIsApplyingPrimary(true);
    setErrorMsg(null);
    try {
      const saved = await saveBuildDraftApi({
        name: build.name,
        budget: build.budget,
        slots: build.slots,
      });
      const savedSig = buildSlotsSignature(saved.slots) || primarySig;
      setActiveBuildSig(savedSig);
      dispatchAgentAction({
        type: "LOAD_PC_BUILD",
        requiresConfirmation: false,
        payload: { buildId: saved.id },
      });
      setAppliedBanner({
        targetSig: savedSig,
        message: `Đã nạp "${build.name}" vào PC Builder!`,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Không thể nạp bộ cấu hình này.");
    } finally {
      setIsApplyingPrimary(false);
    }
  };

  const handleAddPrimaryToCart = async () => {
    if (isAddingPrimary || cartAddedRecord?.ok) return;
    const items = slotsToCartItems(build.slots);
    if (items.length === 0) {
      setErrorMsg("Cấu hình này chưa có linh kiện hợp lệ để thêm vào giỏ.");
      return;
    }
    setIsAddingPrimary(true);
    setErrorMsg(null);
    const attemptActionId = baseCartActionId
      ? cartGenRef.current > 0
        ? `${baseCartActionId}:g${cartGenRef.current}`
        : baseCartActionId
      : undefined;
    try {
      const res = await executeConfirmedAgentAction(
        {
          type: "ADD_BUILD_TO_CART",
          payload: {
            buildId: build.id,
            buildName: build.name,
            items,
          },
        },
        { actionId: attemptActionId }
      );
      if (res.ok) {
        setCartAddedRecord({
          ok: true,
          message: res.message,
          executedAt: new Date().toISOString(),
          actionType: "ADD_BUILD_TO_CART",
        });
      } else {
        setErrorMsg(res.message);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Không thể thêm vào giỏ.");
    } finally {
      setIsAddingPrimary(false);
    }
  };

  const handleApplyAlternative = async (alt: AlternativeBuildOption, idx: number) => {
    setApplyingAltIdx(idx);
    setErrorMsg(null);
    try {
      const saved = await saveBuildDraftApi({
        name: alt.name,
        budget: build.budget,
        slots: alt.slots,
      });
      const savedSig = buildSlotsSignature(saved.slots) || buildSlotsSignature(alt.slots);
      setActiveBuildSig(savedSig);
      dispatchAgentAction({
        type: "LOAD_PC_BUILD",
        requiresConfirmation: false,
        payload: { buildId: saved.id },
      });
      setAppliedBanner({
        targetSig: savedSig,
        message: `Đã nạp "${alt.name}" vào PC Builder!`,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Không thể áp dụng bộ cấu hình này.");
    } finally {
      setApplyingAltIdx(null);
    }
  };

  const handleAddAlternativeToCart = async (alt: AlternativeBuildOption, idx: number) => {
    if (addingAltIdx === idx || altCartRecords[idx]?.ok) return;
    const items = slotsToCartItems(alt.slots);
    if (items.length === 0) {
      setErrorMsg("Phương án này chưa có linh kiện hợp lệ để thêm vào giỏ.");
      return;
    }
    setAddingAltIdx(idx);
    setErrorMsg(null);
    const altActionId = actionId
      ? `${actionId}:alt-${idx}-cart${cartGenRef.current > 0 ? `:g${cartGenRef.current}` : ""}`
      : undefined;
    try {
      const res = await executeConfirmedAgentAction(
        {
          type: "ADD_BUILD_TO_CART",
          payload: {
            buildName: alt.name,
            items,
          },
        },
        { actionId: altActionId }
      );
      if (res.ok) {
        setAltCartRecords((prev) => ({
          ...prev,
          [idx]: {
            ok: true,
            message: res.message,
            executedAt: new Date().toISOString(),
            actionType: "ADD_BUILD_TO_CART",
          },
        }));
      } else {
        setErrorMsg(res.message);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Không thể thêm phương án này vào giỏ.");
    } finally {
      setAddingAltIdx(null);
    }
  };

  return (
    <div className={styles.widgetCard}>
      <div className={styles.widgetHeader}>
        <span className={styles.widgetTitle}>✦ {build.name}</span>
        <div style={{ textAlign: "right" }}>
          <div className={styles.priceTag}>${build.totalPrice.toFixed(2)}</div>
          <div className={styles.vndHint}>{formatApproxVnd(build.totalPrice)}</div>
        </div>
      </div>

      <div className={styles.metaLine}>
        <Badge variant={compat.compatible ? "success" : "deal"}>
          {compat.compatible
            ? `✓ ${compat.scorePercent}% Tương thích`
            : `⚠ Lỗi tương thích (${compat.scorePercent}%)`}
        </Badge>
        <span>⚡ {compat.totalWattage}W (PSU ≥ {compat.recommendedPsu}W)</span>
        {budgetGuard && budgetGuard.status === "within_budget" && (
          <Badge variant="success">✓ Trong trần ${budgetGuard.budget.toFixed(0)}</Badge>
        )}
        {budgetGuard && budgetGuard.status === "auto_fitted_to_budget" && (
          <Badge variant="success">
            ✓ Tối ưu đúng trần ${budgetGuard.budget.toFixed(0)}
          </Badge>
        )}
        {budgetGuard && budgetGuard.status === "impossible_under_budget" && (
          <Badge variant="deal">
            ⚠ Tối thiểu ${budgetGuard.finalPrice.toFixed(0)} &gt; trần ${budgetGuard.budget.toFixed(0)}
          </Badge>
        )}
      </div>

      {performanceSummary && (performanceSummary.expectedFps || performanceSummary.verdict) && (
        <div className={styles.perfBox}>
          <div className={styles.perfTitle}>
            🎮 Hiệu năng dự kiến{performanceSummary.targetWorkload ? ` (${performanceSummary.targetWorkload})` : ""}
          </div>
          {performanceSummary.expectedFps && (
            <div className={styles.perfFps}>{performanceSummary.expectedFps}</div>
          )}
          {performanceSummary.verdict && (
            <div className={styles.perfVerdict}>{performanceSummary.verdict}</div>
          )}
        </div>
      )}

      <ul className={styles.slotList}>
        {slotEntries.map(([slot, item]) => (
          <li key={slot} className={styles.slotRow}>
            <span className={styles.slotKey}>{SLOT_LABELS_VI[slot] ?? slot}</span>
            <span className={styles.slotName} title={item!.title}>
              {item!.title}
            </span>
            <span className={styles.priceTag}>${item!.price.toFixed(0)}</span>
          </li>
        ))}
      </ul>

      {compat.issues.length > 0 && (
        <div className={styles.issueBox}>
          {compat.issues.map((issue) => (
            <div key={issue.id}>• {issue.message}</div>
          ))}
        </div>
      )}

      <div className={styles.actionRow}>
        <Button
          variant="accent"
          size="sm"
          pill
          onClick={() => navigateWithProgress("/builder")}
        >
          Mở PC Builder ▸
        </Button>
        <Button
          variant="outline"
          size="sm"
          pill
          disabled={isApplyingPrimary || isPrimaryLoaded || slotEntries.length === 0}
          onClick={() => void handleApplyPrimary()}
        >
          {isApplyingPrimary
            ? "Đang nạp..."
            : isPrimaryLoaded
              ? "✓ Đang ở PC Builder"
              : "Nạp bộ này vào PC Builder ▸"}
        </Button>
        {cartAddedRecord?.ok ? (
          <Button
            variant="outline"
            size="sm"
            pill
            onClick={() => navigateWithProgress("/checkout")}
          >
            Xem giỏ hàng ▸
          </Button>
        ) : (
          <Button
            variant="outline"
            size="sm"
            pill
            disabled={isAddingPrimary || slotEntries.length === 0}
            onClick={() => void handleAddPrimaryToCart()}
          >
            {isAddingPrimary ? "Đang thêm toàn bộ vào giỏ..." : "+ Thêm cả bộ vào giỏ"}
          </Button>
        )}
      </div>

      {cartAddedRecord?.ok && (
        <div className={styles.confirmedBox}>
          <span>✓ {cartAddedRecord.message}</span>
        </div>
      )}

      {alternatives && alternatives.length > 0 && (
        <div className={styles.altSection}>
          <div className={styles.altHeader}>💡 Gợi ý phương án khác để so sánh</div>
          {alternatives.map((alt, idx) => {
            const tierMeta = TIER_LABELS_VI[alt.tier] ?? TIER_LABELS_VI.alternative;
            const cpuName = alt.slots.cpu?.title;
            const gpuName = alt.slots.gpu?.title;
            const altSig = buildSlotsSignature(alt.slots);
            const isAltLoaded = Boolean(altSig && activeBuildSig === altSig);
            const altCartRecord = altCartRecords[idx];
            const altItemCount = slotsToCartItems(alt.slots).length;
            return (
              <div key={`${alt.name}-${idx}`} className={styles.altCard}>
                <div className={styles.itemTop}>
                  <span className={styles.itemLink}>{alt.name}</span>
                  <div style={{ textAlign: "right" }}>
                    <div className={styles.priceTag}>${alt.totalPrice.toFixed(0)}</div>
                    <div className={styles.vndHint}>{formatApproxVnd(alt.totalPrice)}</div>
                  </div>
                </div>
                <div className={styles.metaLine}>
                  <Badge variant={tierMeta.variant}>{tierMeta.label}</Badge>
                  <Badge variant={alt.compatibility.compatible ? "success" : "deal"}>
                    {alt.compatibility.scorePercent}% Tương thích
                  </Badge>
                </div>
                <div className={styles.perfVerdict}>{alt.tagline}</div>
                <div className={styles.perfFps}>🎮 {alt.expectedFps}</div>
                {(cpuName || gpuName) && (
                  <div className={styles.specSub}>
                    {cpuName ? `CPU: ${cpuName}` : ""}
                    {cpuName && gpuName ? " • " : ""}
                    {gpuName ? `GPU: ${gpuName}` : ""}
                  </div>
                )}
                <div className={styles.actionRow}>
                  <Button
                    variant="outline"
                    size="sm"
                    pill
                    disabled={applyingAltIdx === idx || isAltLoaded || altItemCount === 0}
                    onClick={() => void handleApplyAlternative(alt, idx)}
                  >
                    {applyingAltIdx === idx
                      ? "Đang nạp..."
                      : isAltLoaded
                        ? "✓ Đang ở PC Builder"
                        : "Áp dụng bộ này vào PC Builder ▸"}
                  </Button>
                  {altCartRecord?.ok ? (
                    <Button
                      variant="outline"
                      size="sm"
                      pill
                      onClick={() => navigateWithProgress("/checkout")}
                    >
                      Xem giỏ hàng ▸
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      pill
                      disabled={addingAltIdx === idx || altItemCount === 0}
                      onClick={() => void handleAddAlternativeToCart(alt, idx)}
                    >
                      {addingAltIdx === idx ? "Đang thêm..." : "+ Thêm bộ này vào giỏ"}
                    </Button>
                  )}
                </div>
                {altCartRecord?.ok && (
                  <div className={styles.confirmedBox}>
                    <span>✓ {altCartRecord.message}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {appliedBanner && <div className={styles.feedbackOk}>{appliedBanner.message}</div>}
      {errorMsg && <div className={styles.feedbackErr}>⚠ {errorMsg}</div>}
    </div>
  );
}

function isSafeExternalUrl(url?: string): url is string {
  return typeof url === "string" && /^https?:\/\//i.test(url.trim());
}

const INITIAL_PREBUILT_LIMIT = 3;
const INITIAL_PARTS_LIMIT = 4;

/* ------------------------ 2. PrebuiltPcCard ------------------------- */

export function PrebuiltPcCard({ prebuilts }: { prebuilts: PrebuiltPc[] }) {
  const [isExpanded, setIsExpanded] = useState(false);

  if (!prebuilts || prebuilts.length === 0) return null;

  const visiblePrebuilts = isExpanded ? prebuilts : prebuilts.slice(0, INITIAL_PREBUILT_LIMIT);
  const remainingCount = prebuilts.length - INITIAL_PREBUILT_LIMIT;

  return (
    <div className={styles.widgetCard}>
      <div className={styles.widgetHeader}>
        <span className={styles.widgetTitle}>🖥 PC Build Sẵn ({prebuilts.length})</span>
        <Badge variant="accent">External</Badge>
      </div>
      {visiblePrebuilts.map((pc) => {
        const hasExternalLink = isSafeExternalUrl(pc.externalUrl);
        return (
          <div key={pc.id} className={styles.itemCard}>
            <div className={styles.itemTop}>
              {hasExternalLink ? (
                <a
                  href={pc.externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.itemLink}
                >
                  {pc.title} ↗
                </a>
              ) : (
                <span className={styles.itemLink}>{pc.title}</span>
              )}
              <span className={styles.priceTag}>${pc.price.toFixed(2)}</span>
            </div>
            <div className={styles.metaLine}>
              <Badge variant="neutral">{pc.useCase}</Badge>
              <span>{pc.seller}</span>
              {hasExternalLink && (
                <a
                  href={pc.externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.externalMiniLink}
                >
                  Xem ngoài ↗
                </a>
              )}
            </div>
            {pc.summarySpecs.slice(0, 2).map((line) => (
              <div key={line} style={{ fontSize: "0.7rem", color: "var(--text-secondary)" }}>
                • {line}
              </div>
            ))}
          </div>
        );
      })}
      {remainingCount > 0 && (
        <button
          type="button"
          className={styles.expandToggleBtn}
          aria-expanded={isExpanded}
          onClick={() => setIsExpanded((prev) => !prev)}
        >
          {isExpanded ? "Thu gọn ▴" : `Xem thêm ${remainingCount} cấu hình ▾`}
        </button>
      )}
      <div className={styles.externalNotice}>
        Nguồn tham khảo bên ngoài — không thêm trực tiếp vào giỏ CoreForge. Nhắn Celeste để chọn linh kiện tương đương có sẵn trong cửa hàng.
      </div>
    </div>
  );
}

/* ------------------------ 3. PartsSearchCard ------------------------ */

export interface SearchPartPreview {
  id: string;
  title: string;
  brand: string;
  price: number;
  socket?: string;
  source?: string;
  varietyId?: string;
  specs?: string[];
  purchasableInStore?: boolean;
  externalUrl?: string;
}

export function PartsSearchCard({
  products,
  categoryLabel,
}: {
  products: SearchPartPreview[];
  categoryLabel?: string;
}) {
  const [addedId, setAddedId] = useState<string | null>(null);
  const [cartError, setCartError] = useState<string | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);

  if (!products || products.length === 0) return null;

  const visibleProducts = isExpanded ? products : products.slice(0, INITIAL_PARTS_LIMIT);
  const remainingCount = products.length - INITIAL_PARTS_LIMIT;

  return (
    <div className={styles.widgetCard}>
      <div className={styles.widgetHeader}>
        <span className={styles.widgetTitle}>
          {categoryLabel ?? "🔍 Linh kiện PC"} ({products.length})
        </span>
        <Badge variant="neutral">{products[0]?.source ?? "external"}</Badge>
      </div>

      {visibleProducts.map((p) => {
        const isStorePurchasable = p.purchasableInStore !== false && p.source !== "vantaspec";
        const hasExternalLink = isSafeExternalUrl(p.externalUrl);

        return (
          <div key={p.id} className={styles.itemCard}>
            <div className={styles.itemTop}>
              {isStorePurchasable ? (
                <a
                  href={`/shopping/products/${encodeURIComponent(p.id)}`}
                  className={styles.itemLink}
                >
                  {p.title}
                </a>
              ) : hasExternalLink ? (
                <a
                  href={p.externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.itemLink}
                >
                  {p.title} ↗
                </a>
              ) : (
                <span className={styles.itemLink}>{p.title}</span>
              )}
              <span className={styles.priceTag}>${p.price.toFixed(2)}</span>
            </div>
            {p.specs && p.specs.length > 0 && (
              <div className={styles.specSub}>{p.specs.slice(0, 2).join(" • ")}</div>
            )}
            <div className={styles.metaLine}>
              <span>{p.brand}</span>
              {p.socket && <Badge variant="accent">{p.socket}</Badge>}
              {isStorePurchasable ? (
                <Button
                  variant="ghost"
                  size="sm"
                  style={{ marginLeft: "auto", padding: "0.15rem 0.45rem" }}
                  onClick={async () => {
                    setCartError(null);
                    try {
                      const res = await executeConfirmedAgentAction({
                        type: "ADD_TO_CART",
                        payload: {
                          productId: p.id,
                          varietyId: p.varietyId ?? "standard",
                          quantity: 1,
                        },
                      });
                      if (res.ok) {
                        setAddedId(p.id);
                      } else {
                        setCartError(res.message);
                      }
                    } catch (err) {
                      setCartError(
                        err instanceof Error ? err.message : "Không thể thêm linh kiện vào giỏ."
                      );
                    }
                  }}
                >
                  {addedId === p.id ? "✓ Đã thêm" : "+ Giỏ"}
                </Button>
              ) : (
                <span className={styles.externalRightTag}>
                  {hasExternalLink ? (
                    <a
                      href={p.externalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles.externalMiniLink}
                    >
                      Nguồn ngoài ↗
                    </a>
                  ) : (
                    <Badge variant="neutral">Nguồn ngoài</Badge>
                  )}
                </span>
              )}
            </div>
          </div>
        );
      })}

      {remainingCount > 0 && (
        <button
          type="button"
          className={styles.expandToggleBtn}
          aria-expanded={isExpanded}
          onClick={() => setIsExpanded((prev) => !prev)}
        >
          {isExpanded ? "Thu gọn ▴" : `Xem thêm ${remainingCount} linh kiện ▾`}
        </button>
      )}

      {cartError && <div className={styles.feedbackErr}>{cartError}</div>}
    </div>
  );
}

/* -------------------- 4. PerformanceCompareCard --------------------- */

export interface BenchmarkCompareOutput {
  comparedParts?: string[];
  workload?: string;
  catalogSpecs?: Array<{
    id: string;
    title: string;
    brand: string;
    price: number;
    specs?: string[];
  }>;
  liveBenchmarks?: {
    configured?: boolean;
    answer?: string;
    citations?: Array<{ title: string; url: string; snippet: string }>;
  };
}

export function PerformanceCompareCard({ data }: { data: BenchmarkCompareOutput }) {
  const parts = data.comparedParts ?? [];
  const citations = data.liveBenchmarks?.citations ?? [];

  return (
    <div className={styles.widgetCard}>
      <div className={styles.widgetHeader}>
        <span className={styles.widgetTitle}>📊 So sánh hiệu năng</span>
        <Badge variant="accent">{data.workload ?? "Gaming"}</Badge>
      </div>

      {parts.length > 0 && (
        <div className={styles.metaLine}>
          <strong>{parts.join(" vs ")}</strong>
        </div>
      )}

      {data.catalogSpecs && data.catalogSpecs.length > 0 && (
        <ul className={styles.slotList}>
          {data.catalogSpecs.map((item) => (
            <li key={item.id} className={styles.slotRow}>
              <span className={styles.slotName}>{item.title}</span>
              <span className={styles.priceTag}>${item.price.toFixed(0)}</span>
            </li>
          ))}
        </ul>
      )}

      {data.liveBenchmarks?.answer && (
        <div style={{ fontSize: "0.73rem", color: "var(--text-secondary)", lineHeight: 1.4 }}>
          {data.liveBenchmarks.answer}
        </div>
      )}

      {citations.length > 0 && (
        <div className={styles.citationList}>
          <span style={{ fontSize: "0.68rem", color: "var(--text-muted)", fontWeight: 700 }}>
            Nguồn tham khảo (Tavily):
          </span>
          {citations.slice(0, 3).map((cite) => (
            <a
              key={cite.url}
              href={cite.url}
              target="_blank"
              rel="noreferrer"
              className={styles.citationLink}
              title={cite.snippet}
            >
              ↗ {cite.title}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

/* ------------------ 5. ActionConfirmCard (HITL) --------------------- */

export function ActionConfirmCard({
  action,
  actionId,
  autoExecuted = false,
  autoResult,
}: {
  action: AgentAction;
  actionId?: string;
  autoExecuted?: boolean;
  autoResult?: { ok: boolean; message: string };
}) {
  const [busy, setBusy] = useState(false);
  const [executedRecord, setExecutedRecord] = useState<ExecutedActionRecord | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!actionId) return;
    const saved = getExecutedAction(actionId);
    if (saved?.ok) {
      setExecutedRecord(saved);
    }
  }, [actionId]);

  const isCartAction =
    action.type === "ADD_BUILD_TO_CART" || action.type === "ADD_TO_CART";

  if (autoExecuted) {
    const autoMessage =
      autoResult?.message ?? executedRecord?.message ?? "Đã tự động thực thi thao tác.";
    const navHref =
      action.type === "NAVIGATE_ZONE" && typeof action.payload?.href === "string"
        ? action.payload.href
        : null;

    return (
      <div className={styles.widgetCard}>
        <div className={styles.widgetHeader}>
          <span className={styles.widgetTitle}>⚡ Đã tự động thực thi</span>
          <Badge variant="accent">TURBO • {action.type}</Badge>
        </div>

        <div className={styles.turboConfirmedBox}>
          <span>⚡ {autoMessage}</span>
        </div>

        <div className={styles.actionRow}>
          {isCartAction && (
            <Button
              variant="outline"
              size="sm"
              pill
              onClick={() => navigateWithProgress("/checkout")}
            >
              Xem giỏ hàng ▸
            </Button>
          )}
          {action.type === "CONFIRM_CHECKOUT" && (
            <Button
              variant="outline"
              size="sm"
              pill
              onClick={() => navigateWithProgress("/checkout")}
            >
              Mở trang thanh toán ▸
            </Button>
          )}
          {navHref && (
            <Button
              variant="outline"
              size="sm"
              pill
              onClick={() => navigateWithProgress(navHref)}
            >
              Mở lại ▸
            </Button>
          )}
          {action.type === "APPLY_SHOPPING_FILTER" && (
            <Button
              variant="outline"
              size="sm"
              pill
              onClick={() => void executeConfirmedAgentAction(action)}
            >
              Áp dụng lại bộ lọc ▸
            </Button>
          )}
        </div>
      </div>
    );
  }

  const handleConfirm = async () => {
    if (busy || executedRecord?.ok) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await executeConfirmedAgentAction(action, { actionId });
      if (res.ok) {
        setExecutedRecord({
          ok: true,
          message: res.message,
          executedAt: new Date().toISOString(),
          actionType: action.type,
        });
      } else {
        setErrorMsg(res.message);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Thực thi thất bại.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.widgetCard}>
      <div className={styles.widgetHeader}>
        <span className={styles.widgetTitle}>
          {executedRecord?.ok
            ? "✓ Đã xác nhận thao tác"
            : action.requiresConfirmation
              ? "🛡 Xác nhận thao tác"
              : "⚡ Thao tác nhanh"}
        </span>
        <Badge variant={executedRecord?.ok ? "success" : "primary"}>{action.type}</Badge>
      </div>

      {executedRecord?.ok ? (
        <>
          <div className={styles.confirmedBox}>
            <span>✓ Đã xác nhận: {executedRecord.message}</span>
          </div>
          {isCartAction && (
            <div className={styles.actionRow}>
              <Button
                variant="outline"
                size="sm"
                pill
                onClick={() => navigateWithProgress("/checkout")}
              >
                Xem giỏ hàng ▸
              </Button>
            </div>
          )}
        </>
      ) : (
        <div className={styles.actionRow}>
          <Button
            variant="accent"
            size="sm"
            pill
            disabled={busy}
            onClick={handleConfirm}
          >
            {busy
              ? isCartAction
                ? "Đang thêm toàn bộ vào giỏ..."
                : "Đang thực thi..."
              : action.label ?? "Xác nhận ▸"}
          </Button>
        </div>
      )}

      {errorMsg && <div className={styles.feedbackErr}>{errorMsg}</div>}
    </div>
  );
}
