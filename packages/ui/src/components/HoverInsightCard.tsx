"use client";

import React from "react";
import type { HoverInsightState } from "@repo/ai-service-facade";
import { Badge } from "./Badge";
import styles from "./HoverInsightCard.module.css";

export function HoverInsightCard({ state }: { state: HoverInsightState }) {
  const { product, instant, aiInsight, isLoadingInstant, isLoadingAi, sourceBadge, batchPrefetchedCount } =
    state;

  const compatClass =
    instant?.compatibilityStatus === "compatible"
      ? styles.compatOk
      : instant?.compatibilityStatus === "incompatible"
        ? styles.compatErr
        : instant?.compatibilityStatus === "warning"
          ? styles.compatWarn
          : styles.compatNeutral;

  return (
    <div className={styles.dock} role="status" aria-live="polite">
      <div className={styles.header}>
        <span className={styles.eyebrow}>
          <span className={styles.sparkle}>✦</span> AI Live Peek
        </span>
        <Badge
          variant={
            sourceBadge === "instant-cache"
              ? "success"
              : sourceBadge === "batch-ai"
                ? "accent"
                : "neutral"
          }
        >
          {sourceBadge === "instant-cache"
            ? "⚡ Cache 0ms"
            : sourceBadge === "batch-ai"
              ? `✦ Batch AI${batchPrefetchedCount > 1 ? ` (${batchPrefetchedCount})` : ""}`
              : "⚡ Rule Engine"}
        </Badge>
      </div>

      <div className={styles.productRow}>
        <span className={styles.productTitle} title={product.title}>
          {product.title}
        </span>
        <span className={styles.productPrice}>${product.price.toFixed(0)}</span>
      </div>

      {isLoadingInstant && !instant ? (
        <div className={styles.loadingLine}>Đang kiểm định tương thích &amp; phân khúc...</div>
      ) : (
        instant && (
          <div className={styles.sectionStack}>
            <div className={`${styles.compatBanner} ${compatClass}`}>
              {instant.compatibilitySummary}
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
          <span className={styles.sparkle}>✦</span> Đang kéo nhận xét chuyên gia theo mẻ (tiết kiệm quota)...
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
        Thông tin tạm thời ngoài màn hình • Tự ẩn khi rời chuột khỏi sản phẩm
      </div>
    </div>
  );
}
