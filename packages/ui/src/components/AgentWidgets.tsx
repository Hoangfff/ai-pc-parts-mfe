"use client";

import React, { useState } from "react";
import {
  dispatchAgentAction,
  executeConfirmedAgentAction,
  type AgentAction,
} from "@repo/ai-service-facade";
import {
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

export function BuildProposalCard({
  build,
  performanceSummary,
  alternatives,
}: {
  build: PcBuildDraft;
  performanceSummary?: BuildPerformanceSummary;
  alternatives?: AlternativeBuildOption[];
}) {
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [applyingAltIdx, setApplyingAltIdx] = useState<number | null>(null);

  const slotEntries = Object.entries(build.slots).filter(([, v]) => Boolean(v));
  const compat = build.compatibility;

  const handleAddBuildToCart = async () => {
    setIsAdding(true);
    setStatusMsg(null);
    try {
      const res = await executeConfirmedAgentAction({
        type: "ADD_BUILD_TO_CART",
        payload: { buildId: build.id },
      });
      setStatusMsg(res.message);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Không thể thêm vào giỏ.");
    } finally {
      setIsAdding(false);
    }
  };

  const handleApplyAlternative = async (alt: AlternativeBuildOption, idx: number) => {
    setApplyingAltIdx(idx);
    setStatusMsg(null);
    try {
      const saved = await saveBuildDraftApi({
        name: alt.name,
        budget: build.budget,
        slots: alt.slots,
      });
      dispatchAgentAction({
        type: "LOAD_PC_BUILD",
        requiresConfirmation: false,
        payload: { buildId: saved.id },
      });
      setStatusMsg(`Đã nạp "${alt.name}" vào PC Builder!`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Không thể áp dụng bộ cấu hình này.");
    } finally {
      setApplyingAltIdx(null);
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
          disabled={isAdding || slotEntries.length === 0}
          onClick={handleAddBuildToCart}
        >
          {isAdding ? "Đang thêm..." : "+ Thêm cả bộ vào giỏ"}
        </Button>
      </div>

      {alternatives && alternatives.length > 0 && (
        <div className={styles.altSection}>
          <div className={styles.altHeader}>💡 Gợi ý phương án khác để so sánh</div>
          {alternatives.map((alt, idx) => {
            const tierMeta = TIER_LABELS_VI[alt.tier] ?? TIER_LABELS_VI.alternative;
            const cpuName = alt.slots.cpu?.title;
            const gpuName = alt.slots.gpu?.title;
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
                    disabled={applyingAltIdx === idx}
                    onClick={() => void handleApplyAlternative(alt, idx)}
                  >
                    {applyingAltIdx === idx ? "Đang nạp..." : "Áp dụng bộ này vào PC Builder ▸"}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {statusMsg && <div className={styles.feedbackOk}>{statusMsg}</div>}
    </div>
  );
}

/* ------------------------ 2. PrebuiltPcCard ------------------------- */

export function PrebuiltPcCard({ prebuilts }: { prebuilts: PrebuiltPc[] }) {
  if (!prebuilts || prebuilts.length === 0) return null;

  return (
    <div className={styles.widgetCard}>
      <div className={styles.widgetHeader}>
        <span className={styles.widgetTitle}>🖥 PC Build Sẵn ({prebuilts.length})</span>
        <Badge variant="accent">External</Badge>
      </div>
      {prebuilts.slice(0, 3).map((pc) => (
        <div key={pc.id} className={styles.itemCard}>
          <div className={styles.itemTop}>
            <span className={styles.itemLink}>{pc.title}</span>
            <span className={styles.priceTag}>${pc.price.toFixed(2)}</span>
          </div>
          <div className={styles.metaLine}>
            <Badge variant="neutral">{pc.useCase}</Badge>
            <span>{pc.seller}</span>
          </div>
          {pc.summarySpecs.slice(0, 2).map((line) => (
            <div key={line} style={{ fontSize: "0.7rem", color: "var(--text-secondary)" }}>
              • {line}
            </div>
          ))}
        </div>
      ))}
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
}

export function PartsSearchCard({
  products,
  categoryLabel,
}: {
  products: SearchPartPreview[];
  categoryLabel?: string;
}) {
  const [addedId, setAddedId] = useState<string | null>(null);

  if (!products || products.length === 0) return null;

  return (
    <div className={styles.widgetCard}>
      <div className={styles.widgetHeader}>
        <span className={styles.widgetTitle}>
          {categoryLabel ?? "🔍 Linh kiện PC"} ({products.length})
        </span>
        <Badge variant="neutral">{products[0]?.source ?? "external"}</Badge>
      </div>

      {products.slice(0, 4).map((p) => (
        <div key={p.id} className={styles.itemCard}>
          <div className={styles.itemTop}>
            <a
              href={`/shopping/products/${encodeURIComponent(p.id)}`}
              className={styles.itemLink}
            >
              {p.title}
            </a>
            <span className={styles.priceTag}>${p.price.toFixed(2)}</span>
          </div>
          {p.specs && p.specs.length > 0 && (
            <div className={styles.specSub}>{p.specs.slice(0, 2).join(" • ")}</div>
          )}
          <div className={styles.metaLine}>
            <span>{p.brand}</span>
            {p.socket && <Badge variant="accent">{p.socket}</Badge>}
            <Button
              variant="ghost"
              size="sm"
              style={{ marginLeft: "auto", padding: "0.15rem 0.45rem" }}
              onClick={async () => {
                await executeConfirmedAgentAction({
                  type: "ADD_TO_CART",
                  payload: {
                    productId: p.id,
                    varietyId: p.varietyId ?? "standard",
                    quantity: 1,
                  },
                });
                setAddedId(p.id);
              }}
            >
              {addedId === p.id ? "✓ Đã thêm" : "+ Giỏ"}
            </Button>
          </div>
        </div>
      ))}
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

export function ActionConfirmCard({ action }: { action: AgentAction }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  const handleConfirm = async () => {
    setBusy(true);
    try {
      const res = await executeConfirmedAgentAction(action);
      setResult(res);
    } catch (err) {
      setResult({
        ok: false,
        message: err instanceof Error ? err.message : "Thực thi thất bại.",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.widgetCard}>
      <div className={styles.widgetHeader}>
        <span className={styles.widgetTitle}>
          {action.requiresConfirmation ? "🛡 Xác nhận thao tác" : "⚡ Thao tác nhanh"}
        </span>
        <Badge variant="primary">{action.type}</Badge>
      </div>

      <div className={styles.actionRow}>
        <Button
          variant="accent"
          size="sm"
          pill
          disabled={busy || Boolean(result?.ok)}
          onClick={handleConfirm}
        >
          {busy ? "Đang thực thi..." : result?.ok ? "✓ Đã thực hiện" : action.label ?? "Xác nhận ▸"}
        </Button>
      </div>

      {result && (
        <div className={result.ok ? styles.feedbackOk : styles.feedbackErr}>
          {result.message}
        </div>
      )}
    </div>
  );
}
