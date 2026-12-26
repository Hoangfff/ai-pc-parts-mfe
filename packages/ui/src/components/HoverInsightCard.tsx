"use client";

import React, { useState } from "react";
import {
  emitHoverCardEnter,
  emitHoverCardLeave,
  emitHoverDismiss,
  emitHoverTogglePin,
  invalidateHoverInstantCache,
  type HoverInsightState,
} from "@repo/ai-service-facade";
import { clearBuildDraftApi } from "@repo/core-shared";
import { Badge } from "./Badge";
import styles from "./HoverInsightCard.module.css";

export function HoverInsightCard({ state }: { state: HoverInsightState }) {
  const { product, instant, aiInsight, isLoadingInstant, isLoadingAi, pinned } = state;
  const [isClearingBuild, setIsClearingBuild] = useState(false);

  const compatClass =
    instant?.compatibilityStatus === "compatible"
      ? styles.compatOk
      : instant?.compatibilityStatus === "incompatible"
        ? styles.compatErr
        : instant?.compatibilityStatus === "warning"
          ? styles.compatWarn
          : styles.compatNeutral;

  const hasActiveBuildContext =
    Boolean(instant) && instant?.compatibilityStatus !== "no_build";

  const handleClearBuildContext = async () => {
    if (isClearingBuild) return;
    setIsClearingBuild(true);
    try {
      invalidateHoverInstantCache();
      await clearBuildDraftApi();
    } catch {
      // ignore offline clear error
    } finally {
      setIsClearingBuild(false);
    }
  };

  return (
    <div
      className={`${styles.dock} ${pinned ? styles.dockPinned : ""}`}
      role="status"
      aria-live="polite"
      onMouseEnter={emitHoverCardEnter}
      onMouseLeave={emitHoverCardLeave}
    >
      <div className={styles.header}>
        <span className={styles.eyebrow}>
          <span className={styles.sparkle}>✦</span> Góc nhìn nhanh từ Celeste
        </span>
        <div className={styles.headerControls}>
          <Badge variant={aiInsight ? "accent" : "neutral"}>
            {aiInsight ? "✦ Celeste AI" : "✦ Phân tích nhanh"}
          </Badge>
          <button
            type="button"
            className={`${styles.miniBtn} ${pinned ? styles.miniBtnActive : ""}`}
            onClick={emitHoverTogglePin}
            title={pinned ? "Bỏ ghim khung thông tin" : "Ghim khung thông tin này lại"}
            aria-pressed={pinned}
          >
            📌
          </button>
          <button
            type="button"
            className={styles.miniBtn}
            onClick={emitHoverDismiss}
            title="Đóng nhanh"
            aria-label="Đóng khung xem nhanh"
          >
            ✕
          </button>
        </div>
      </div>

      <div className={styles.productRow}>
        <span className={styles.productTitle} title={product.title}>
          {product.title}
        </span>
        <span className={styles.productPrice}>${product.price.toFixed(0)}</span>
      </div>

      {isLoadingInstant && !instant ? (
        <div className={styles.loadingLine}>✦ Celeste đang xem thông tin sản phẩm...</div>
      ) : (
        instant && (
          <div className={styles.sectionStack}>
            <div className={`${styles.compatBanner} ${compatClass}`}>
              <span className={styles.compatText}>{instant.compatibilitySummary}</span>
              {hasActiveBuildContext && (
                <button
                  type="button"
                  className={styles.clearBuildBtn}
                  disabled={isClearingBuild}
                  onClick={() => void handleClearBuildContext()}
                  title="Xóa cấu hình PC Builder cũ đang dùng để đối chiếu"
                >
                  {isClearingBuild ? "..." : "✕ Bỏ"}
                </button>
              )}
            </div>
            <div className={styles.metaRow}>
              <span className={styles.tierChip}>🎯 {instant.tierLabel}</span>
            </div>
            <div className={styles.priceHint}>💰 {instant.pricePosition}</div>
          </div>
        )
      )}

      {aiInsight ? (
        <div className={styles.aiBox}>
          <div className={styles.aiHeadline}>{aiInsight.headline}</div>
          <div className={styles.aiPerf}>🎮 {aiInsight.performanceNote}</div>
          {aiInsight.pros.length > 0 && (
            <ul className={styles.prosList}>
              {aiInsight.pros.map((pro) => (
                <li key={pro}>+ {pro}</li>
              ))}
            </ul>
          )}
          <div className={styles.watchOut}>⚠ Lưu ý: {aiInsight.watchOut}</div>
          <div className={styles.verdict}>✦ {aiInsight.valueVerdict}</div>
        </div>
      ) : isLoadingAi ? (
        <div className={styles.loadingLine}>
          <span className={styles.sparkle}>✦</span> Celeste đang phân tích sâu hơn...
        </div>
      ) : (
        instant &&
        instant.hiddenTips.length > 0 && (
          <ul className={styles.tipsList}>
            {instant.hiddenTips.map((tip) => (
              <li key={tip}>• {tip}</li>
            ))}
          </ul>
        )
      )}

      <div className={styles.hintFooter}>
        {pinned
          ? "Đã ghim khung thông tin • Bấm 📌 hoặc ✕ để đóng"
          : "Di chuột vào khung này để cuộn đọc • Tự ẩn khi rời ra ngoài"}
      </div>
    </div>
  );
}
