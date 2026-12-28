"use client";

import React, { useMemo, useState } from "react";
import type { PcBuildDraft, PcBuildSlotKey } from "@repo/core-shared";
import {
  Badge,
  Button,
  ChatbotPanel,
  SiteHeader,
  navigateWithProgress,
  useEmbeddedZoneSync,
} from "@repo/ui";
import { usePcBuilder } from "../hooks/usePcBuilder";
import { PartPickerModal } from "./PartPickerModal";
import styles from "./BuilderShell.module.css";

const BUILD_SLOTS: Array<{ key: PcBuildSlotKey; label: string; icon: string }> = [
  { key: "cpu", label: "CPU", icon: "🔲" },
  { key: "motherboard", label: "Mainboard", icon: "🧩" },
  { key: "gpu", label: "GPU", icon: "🎮" },
  { key: "ram", label: "RAM", icon: "⚡" },
  { key: "storage", label: "SSD / Storage", icon: "💾" },
  { key: "psu", label: "PSU (Power)", icon: "🔌" },
  { key: "cooler", label: "CPU Cooler", icon: "❄️" },
  { key: "case", label: "PC Case", icon: "🖥️" },
];

function estimateGameFps(build: PcBuildDraft | null) {
  const gpuPrice = build?.slots.gpu?.price ?? 0;
  const cpuPrice = build?.slots.cpu?.price ?? 0;
  if (gpuPrice === 0 && cpuPrice === 0) {
    return { cyberpunk1440p: 0, cs21080p: 0, valorant1080p: 0 };
  }
  const gpuTier = Math.min(1.6, Math.max(0.35, gpuPrice / 550));
  const cpuTier = Math.min(1.4, Math.max(0.45, cpuPrice / 320));
  return {
    cyberpunk1440p: Math.round(68 * gpuTier + 14 * cpuTier),
    cs21080p: Math.round(180 * cpuTier + 135 * gpuTier),
    valorant1080p: Math.round(230 * cpuTier + 150 * gpuTier),
  };
}

export function BuilderShell({ initialEmbedded = false }: { initialEmbedded?: boolean } = {}) {
  const {
    build,
    isLoading,
    busySlot,
    isAddingToCart,
    feedback,
    error,
    swapSlot,
    updateBudget,
    resetBuild,
    addBuildToCart,
  } = usePcBuilder();

  const [searchQuery, setSearchQuery] = useState("");
  const [isChatOpen, setIsChatOpen] = useState(true);
  const [pickerSlot, setPickerSlot] = useState<PcBuildSlotKey | null>(null);
  const [budgetDraft, setBudgetDraft] = useState<number>(1500);

  const effectiveBudget = build?.budget ?? budgetDraft;
  const totalPrice = build?.totalPrice ?? 0;
  const budgetPct = effectiveBudget > 0 ? Math.min(100, Math.round((totalPrice / effectiveBudget) * 100)) : 0;
  const overBudget = effectiveBudget > 0 && totalPrice > effectiveBudget;

  const compat = build?.compatibility;
  const fps = useMemo(() => estimateGameFps(build), [build]);

  const handleBudgetPreset = (amount: number) => {
    setBudgetDraft(amount);
    void updateBudget(amount);
  };

  const isEmbedded = useEmbeddedZoneSync(
    {
      currentZone: "builder",
      pathname: "/builder",
    },
    initialEmbedded
  );

  return (
    <div className={styles.shell}>
      {!isEmbedded && (
        <SiteHeader
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchTag="Builder"
          isChatOpen={isChatOpen}
          onToggleChat={() => setIsChatOpen((o) => !o)}
        />
      )}

      <div className={styles.workspace}>
        <main className={styles.mainContent}>
          <div className={styles.topHeader}>
            <div>
              <span className={styles.eyebrow}>✦ Interactive AI PC Builder</span>
              <h1 className={styles.pageTitle}>{build?.name ?? "Custom PC Build Workspace"}</h1>
            </div>
            <div className={styles.headerBtns}>
              <Button variant="outline" size="sm" pill onClick={() => void resetBuild()}>
                Reset Build
              </Button>
              <Button
                variant="accent"
                size="md"
                pill
                disabled={isAddingToCart || !build || (compat?.filledSlots ?? 0) === 0}
                onClick={async () => {
                  const ok = await addBuildToCart();
                  if (ok) navigateWithProgress("/checkout");
                }}
              >
                {isAddingToCart ? "Adding..." : "Add Full Build to Cart ▸"}
              </Button>
            </div>
          </div>

          {error && <div className={styles.errorBox}>{error}</div>}
          {feedback && <div className={styles.successBox}>✓ {feedback}</div>}

          <div className={styles.builderGrid}>
            {/* PANEL 1: INTERACTIVE PC VISUAL BLUEPRINT */}
            <section className={styles.chassisPanel}>
              <div className={styles.panelHead}>
                <h2 className={styles.panelTitle}>1. PC Configurator Blueprint</h2>
                <Badge variant={compat?.compatible ? "success" : "deal"}>
                  {compat ? `${compat.filledSlots}/${compat.totalSlots} slots` : "0/8 slots"}
                </Badge>
              </div>

              <div className={styles.chassisBox}>
                <div className={styles.chassisGlow} />
                <div className={styles.chassisInner}>
                  <div className={styles.chassisHeader}>
                    <span>COREFORGE ATX RIG</span>
                    <span>⚡ {compat?.totalWattage ?? 0}W TDP</span>
                  </div>

                  <div className={styles.nodeGrid}>
                    {BUILD_SLOTS.map(({ key, label, icon }) => {
                      const installed = build?.slots[key];
                      const isBusy = busySlot === key;
                      return (
                        <div key={key} className={styles.hwNodeWrap}>
                          <button
                            type="button"
                            className={`${styles.hwNode} ${installed ? styles.hwNodeActive : ""}`}
                            onClick={() => setPickerSlot(key)}
                            disabled={isBusy}
                          >
                            <span className={styles.hwNodeIcon}>{icon}</span>
                            <span className={styles.hwNodeLabel}>{label}</span>
                            <span className={styles.hwNodeValue}>
                              {installed ? installed.brand : "+ Empty"}
                            </span>
                          </button>
                          {installed && (
                            <button
                              type="button"
                              className={styles.hwNodeClearBtn}
                              title={`Remove ${label}`}
                              aria-label={`Remove ${label}`}
                              disabled={isBusy}
                              onClick={(e) => {
                                e.stopPropagation();
                                void swapSlot(key, null);
                              }}
                            >
                              ✕
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <p className={styles.hintText}>
                Tip: Ask <strong>Celeste</strong> on the right (e.g.{" "}
                <em>&ldquo;Build a gaming PC around $1,200&rdquo;</em>) to automatically pick
                compatible hardware and sync directly to this workspace!
              </p>
            </section>

            {/* RIGHT COLUMN: PANEL 2 (PARTS MATRIX) + PANEL 3 (PERFORMANCE & BUDGET) */}
            <div className={styles.rightStack}>
              {/* PANEL 2: PARTS MATRIX & COMPATIBILITY */}
              <section className={styles.card}>
                <div className={styles.panelHead}>
                  <h2 className={styles.panelTitle}>2. Parts Matrix &amp; Compatibility</h2>
                  <Badge variant={compat?.compatible ?? true ? "success" : "deal"}>
                    {compat?.compatible ?? true
                      ? `✓ ${compat?.scorePercent ?? 100}% Compatible`
                      : `⚠ Incompatible (${compat?.scorePercent ?? 0}%)`}
                  </Badge>
                </div>

                {isLoading ? (
                  <div className={styles.emptyMsg}>Loading build draft from Cloud Store...</div>
                ) : (
                  <div className={styles.slotTable}>
                    {BUILD_SLOTS.map(({ key, label, icon }) => {
                      const item = build?.slots[key];
                      const isBusy = busySlot === key;
                      return (
                        <div key={key} className={styles.slotRow} style={{ opacity: isBusy ? 0.55 : 1 }}>
                          <div className={styles.slotLeft}>
                            <span className={styles.slotTag}>
                              {icon} {label}
                            </span>
                            {item ? (
                              <div className={styles.slotPartInfo}>
                                <span className={styles.slotPartTitle}>{item.title}</span>
                                <span className={styles.slotPartMeta}>
                                  {item.brand}
                                  {item.specsDetail?.socket ? ` • ${item.specsDetail.socket}` : ""}
                                  {item.specsDetail?.ramType ? ` • ${item.specsDetail.ramType}` : ""}
                                  {item.specsDetail?.psuWattage ? ` • ${item.specsDetail.psuWattage}W` : ""}
                                  {item.source ? ` • ${item.source}` : ""}
                                </span>
                              </div>
                            ) : (
                              <span className={styles.slotEmpty}>No part selected</span>
                            )}
                          </div>

                          <div className={styles.slotRight}>
                            {item && <span className={styles.priceVal}>${item.price.toFixed(2)}</span>}
                            <Button
                              variant={item ? "outline" : "primary"}
                              size="sm"
                              onClick={() => setPickerSlot(key)}
                              disabled={isBusy}
                            >
                              {item ? "[Swap]" : "+ Pick"}
                            </Button>
                            {item && (
                              <button
                                type="button"
                                className={styles.clearBtn}
                                title={`Remove ${label} from build`}
                                disabled={isBusy}
                                onClick={() => void swapSlot(key, null)}
                              >
                                ✕ Remove
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {compat && compat.issues.length > 0 && (
                  <div className={styles.issuePanel}>
                    {compat.issues.map((issue) => (
                      <div
                        key={issue.id}
                        className={issue.severity === "error" ? styles.issueErr : styles.issueWarn}
                      >
                        {issue.severity === "error" ? "⛔" : "⚠️"} {issue.message}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* PANEL 3: PERFORMANCE & BUDGET PREDICTOR */}
              <section className={styles.card}>
                <div className={styles.panelHead}>
                  <h2 className={styles.panelTitle}>3. Performance &amp; Budget Predictor</h2>
                  <div className={styles.budgetChips}>
                    {[1000, 1500, 2200, 3000].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        className={`${styles.budgetChip} ${
                          effectiveBudget === amt ? styles.budgetChipActive : ""
                        }`}
                        onClick={() => handleBudgetPreset(amt)}
                      >
                        ${amt}
                      </button>
                    ))}
                  </div>
                </div>

                <div className={styles.fpsGrid}>
                  <div className={styles.metricBox}>
                    <div className={styles.metricTop}>
                      <span>Cyberpunk 2077 (1440p High)</span>
                      <strong>{fps.cyberpunk1440p > 0 ? `~${fps.cyberpunk1440p} FPS` : "—"}</strong>
                    </div>
                    <div className={styles.barTrack}>
                      <div
                        className={styles.barFillCyan}
                        style={{ width: `${Math.min(100, Math.round((fps.cyberpunk1440p / 140) * 100))}%` }}
                      />
                    </div>
                  </div>

                  <div className={styles.metricBox}>
                    <div className={styles.metricTop}>
                      <span>CS2 (1080p Competitive)</span>
                      <strong>{fps.cs21080p > 0 ? `~${fps.cs21080p} FPS` : "—"}</strong>
                    </div>
                    <div className={styles.barTrack}>
                      <div
                        className={styles.barFillGreen}
                        style={{ width: `${Math.min(100, Math.round((fps.cs21080p / 400) * 100))}%` }}
                      />
                    </div>
                  </div>

                  <div className={styles.metricBox}>
                    <div className={styles.metricTop}>
                      <span>Valorant (1080p High)</span>
                      <strong>{fps.valorant1080p > 0 ? `~${fps.valorant1080p} FPS` : "—"}</strong>
                    </div>
                    <div className={styles.barTrack}>
                      <div
                        className={styles.barFillGold}
                        style={{ width: `${Math.min(100, Math.round((fps.valorant1080p / 450) * 100))}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className={styles.budgetSummary}>
                  <div className={styles.metricTop}>
                    <span>
                      Budget: <strong>${totalPrice.toFixed(2)}</strong> / ${effectiveBudget.toFixed(0)}
                    </span>
                    <span style={{ color: overBudget ? "var(--color-danger)" : "var(--color-success)", fontWeight: 700 }}>
                      {overBudget
                        ? `Over by $${(totalPrice - effectiveBudget).toFixed(2)}`
                        : `Remaining $${(effectiveBudget - totalPrice).toFixed(2)}`}
                    </span>
                  </div>
                  <div className={styles.barTrack}>
                    <div
                      className={overBudget ? styles.barFillRed : styles.barFillGreen}
                      style={{ width: `${budgetPct}%` }}
                    />
                  </div>
                  <div className={styles.psuHint}>
                    ⚡ Estimated Power: <strong>{compat?.totalWattage ?? 0}W</strong> • Recommended PSU:{" "}
                    <strong>≥ {compat?.recommendedPsu ?? 550}W</strong>
                  </div>
                </div>
              </section>
            </div>
          </div>
        </main>

        {!isEmbedded && isChatOpen && (
          <ChatbotPanel
            onClose={() => setIsChatOpen(false)}
            mfeContext={{
              currentZone: "builder",
              pathname: "/builder",
            }}
            quickPrompts={[
              "Tư vấn PC gaming tầm $1,200",
              "Đổi GPU sang dòng RTX mạnh hơn",
              "So sánh CPU hiện tại với Ryzen 7 9800X3D",
              "Thêm toàn bộ cấu hình này vào giỏ",
            ]}
          />
        )}
      </div>

      {pickerSlot && (
        <PartPickerModal
          slot={pickerSlot}
          currentItem={build?.slots[pickerSlot]}
          onClose={() => setPickerSlot(null)}
          onSelect={(productId) => {
            const targetSlot = pickerSlot;
            setPickerSlot(null);
            void swapSlot(targetSlot, productId);
          }}
          onClear={() => {
            const targetSlot = pickerSlot;
            setPickerSlot(null);
            void swapSlot(targetSlot, null);
          }}
        />
      )}
    </div>
  );
}
