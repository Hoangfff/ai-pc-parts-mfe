"use client";

import React, { useState } from "react";
import {
  executeConfirmedAgentAction,
  type AgentAction,
} from "@repo/ai-service-facade";
import type { PcBuildDraft, PrebuiltPc } from "@repo/core-shared";
import { Badge } from "./Badge";
import { Button } from "./Button";
import { navigateWithProgress } from "./NavigationProgress";
import styles from "./AgentWidgets.module.css";

/* ----------------------- 1. BuildProposalCard ----------------------- */

export function BuildProposalCard({ build }: { build: PcBuildDraft }) {
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);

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

  return (
    <div className={styles.widgetCard}>
      <div className={styles.widgetHeader}>
        <span className={styles.widgetTitle}>✦ {build.name}</span>
        <span className={styles.priceTag}>${build.totalPrice.toFixed(2)}</span>
      </div>

      <div className={styles.metaLine}>
        <Badge variant={compat.compatible ? "success" : "deal"}>
          {compat.compatible ? `✓ ${compat.scorePercent}% Tương thích` : `⚠ Lỗi tương thích (${compat.scorePercent}%)`}
        </Badge>
        <span>⚡ {compat.totalWattage}W (PSU ≥ {compat.recommendedPsu}W)</span>
      </div>

      <ul className={styles.slotList}>
        {slotEntries.map(([slot, item]) => (
          <li key={slot} className={styles.slotRow}>
            <span className={styles.slotKey}>{slot}</span>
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

export function PartsSearchCard({ products }: { products: SearchPartPreview[] }) {
  const [addedId, setAddedId] = useState<string | null>(null);

  if (!products || products.length === 0) return null;

  return (
    <div className={styles.widgetCard}>
      <div className={styles.widgetHeader}>
        <span className={styles.widgetTitle}>🔍 Linh kiện thực tế ({products.length})</span>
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
