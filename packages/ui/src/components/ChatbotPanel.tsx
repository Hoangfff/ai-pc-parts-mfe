"use client";

import React, { useMemo, useState } from "react";
import {
  useCelesteAgent,
  type AgentAction,
  type AgentMfeContext,
} from "@repo/ai-service-facade";
import type { PcBuildDraft, PrebuiltPc } from "@repo/core-shared";
import {
  ActionConfirmCard,
  BuildProposalCard,
  PartsSearchCard,
  PerformanceCompareCard,
  PrebuiltPcCard,
  type AlternativeBuildOption,
  type BenchmarkCompareOutput,
  type BuildBudgetGuardSummary,
  type BuildPerformanceSummary,
  type SearchPartPreview,
} from "./AgentWidgets";
import styles from "./ChatbotPanel.module.css";

export interface ChatbotPanelProps {
  onClose: () => void;
  activeContext?: string;
  mfeContext?: AgentMfeContext;
  quickPrompts?: string[];
}

const DEFAULT_PROMPTS = [
  "Tư vấn PC gaming tầm 16 triệu chơi Valorant",
  "So sánh Ryzen 7 9800X3D vs Core Ultra 9",
  "Xem PC build sẵn dưới $1,500",
  "Kiểm tra tương thích & nguồn PSU",
];

const TOOL_STATUS_LABELS: Record<string, string> = {
  "tool-searchExternalParts": "Đang tra cứu linh kiện thực tế...",
  "tool-searchPrebuiltPcs": "Đang kéo danh sách PC build sẵn...",
  "tool-proposePcBuild": "Đang lắp ráp bộ PC & kiểm tra tương thích...",
  "tool-swapBuildPart": "Đang hoán đổi linh kiện & tính lại PSU...",
  "tool-compareProductsAndBenchmarks": "Đang so sánh thông số & kéo benchmark...",
  "tool-prepareMfeAction": "Đang chuẩn bị thao tác giao diện...",
};

function renderToolPart(part: Record<string, unknown>, key: string) {
  const type = String(part.type ?? "");
  const state = String(part.state ?? "");
  const output = part.output as Record<string, unknown> | undefined;

  if (state === "output-error") {
    const errMsg =
      typeof part.errorText === "string" && part.errorText.trim()
        ? part.errorText
        : `Công cụ ${type.replace("tool-", "")} gặp lỗi khi thực thi.`;
    return (
      <div key={key} className={styles.errorBanner}>
        ⚠ {errMsg}
      </div>
    );
  }

  if (state !== "output-available" || !output) {
    return (
      <div key={key} className={styles.toolStatus}>
        <span className={styles.sparkle}>✦</span>{" "}
        {TOOL_STATUS_LABELS[type] ?? "Đang xử lý công cụ AI..."}
      </div>
    );
  }

  const actionId =
    typeof part.toolCallId === "string" && part.toolCallId.trim()
      ? part.toolCallId.trim()
      : key;

  if ((type === "tool-proposePcBuild" || type === "tool-swapBuildPart") && output.build) {
    return (
      <BuildProposalCard
        key={key}
        actionId={actionId}
        build={output.build as PcBuildDraft}
        budgetGuard={output.budgetGuard as BuildBudgetGuardSummary | undefined}
        performanceSummary={output.performanceSummary as BuildPerformanceSummary | undefined}
        alternatives={output.alternatives as AlternativeBuildOption[] | undefined}
      />
    );
  }

  if (type === "tool-searchPrebuiltPcs" && Array.isArray(output.prebuilts)) {
    return <PrebuiltPcCard key={key} prebuilts={output.prebuilts as PrebuiltPc[]} />;
  }

  if (type === "tool-searchExternalParts" && Array.isArray(output.products)) {
    return (
      <PartsSearchCard
        key={key}
        products={output.products as SearchPartPreview[]}
        categoryLabel={typeof output.categoryLabel === "string" ? output.categoryLabel : undefined}
      />
    );
  }

  if (type === "tool-compareProductsAndBenchmarks") {
    return <PerformanceCompareCard key={key} data={output as BenchmarkCompareOutput} />;
  }

  if (type === "tool-prepareMfeAction" && output.action) {
    return <ActionConfirmCard key={key} actionId={actionId} action={output.action as AgentAction} />;
  }

  return null;
}

export function ChatbotPanel({
  onClose,
  activeContext,
  mfeContext,
  quickPrompts = DEFAULT_PROMPTS,
}: ChatbotPanelProps) {
  const [input, setInput] = useState("");

  const mergedContext = useMemo<AgentMfeContext>(
    () => ({
      ...(mfeContext ?? {}),
      viewedProductTitle: mfeContext?.viewedProductTitle ?? activeContext,
    }),
    [mfeContext, activeContext]
  );

  const {
    messages,
    isStreaming,
    error,
    mode,
    setMode,
    sendPrompt,
    stop,
    resetSession,
  } = useCelesteAgent({ context: mergedContext });

  const handleSend = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isStreaming) return;
    setInput("");
    void sendPrompt(trimmed);
  };

  return (
    <aside className={styles.panel} aria-label="Ask Celeste AI Assistant">
      <div className={styles.panelHeader}>
        <div className={styles.headerTitle}>
          <span className={styles.sparkle}>✦</span>
          <span>Ask Celeste</span>
        </div>
        <div className={styles.headerActions}>
          <div className={styles.modeSwitch} role="group" aria-label="AI reasoning mode">
            <button
              type="button"
              className={`${styles.modeBtn} ${mode === "fast" ? styles.modeBtnActive : ""}`}
              onClick={() => setMode("fast")}
              title="Fast mode (Gemini 3.5 Flash Lite — quota cao)"
            >
              Fast
            </button>
            <button
              type="button"
              className={`${styles.modeBtn} ${mode === "deep" ? styles.modeBtnActive : ""}`}
              onClick={() => setMode("deep")}
              title="Deep mode (Gemini 4 Hydrogen — phân tích sâu)"
            >
              Deep
            </button>
          </div>
          <button
            type="button"
            className={styles.headerBtn}
            onClick={() => void resetSession()}
            title="New chat"
          >
            ✎
          </button>
          <button type="button" className={styles.headerBtn} onClick={onClose} title="Close">
            ✕
          </button>
        </div>
      </div>

      <div className={styles.body}>
        <div className={styles.promoCard}>
          <div className={styles.promoTitle}>
            Tư vấn trọn bộ PC tương thích 100% kèm hiệu năng FPS và phương án thay thế theo ngân sách.
          </div>
          <div className={styles.chipRow}>
            {quickPrompts.map((label) => (
              <button
                key={label}
                type="button"
                className={styles.chip}
                disabled={isStreaming}
                onClick={() => handleSend(label)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {messages.length === 0 && (
          <div className={styles.msgBot}>
            Chào bạn! Mình là <strong>Celeste</strong> — trợ lý phần cứng AI của CoreForge. Hãy nhập ngân sách hoặc tựa game bạn muốn chơi để mình đề xuất trọn bộ cấu hình tương thích + phương án so sánh ngay nhé!
          </div>
        )}

        {messages.map((msg) => {
          if (msg.role === "user") {
            const userText = Array.isArray(msg.parts)
              ? msg.parts
                  .filter((p): p is { type: "text"; text: string } => p.type === "text")
                  .map((p) => p.text)
                  .join("")
              : "";
            return (
              <div key={msg.id} className={styles.msgUser}>
                {userText}
              </div>
            );
          }

          const rawParts = Array.isArray(msg.parts)
            ? (msg.parts as Array<Record<string, unknown>>)
            : [];

          // If this turn proposed a full PC build, collapse intermediate searchExternalParts into 1 clean accordion
          const hasBuildProposal = rawParts.some(
            (p) => p.type === "tool-proposePcBuild" || p.type === "tool-swapBuildPart"
          );
          const searchParts = hasBuildProposal
            ? rawParts.filter(
                (p) => p.type === "tool-searchExternalParts" && p.state === "output-available"
              )
            : [];
          const primaryParts = hasBuildProposal
            ? rawParts.filter((p) => p.type !== "tool-searchExternalParts")
            : rawParts;

          return (
            <div key={msg.id} className={styles.assistantTurn}>
              {searchParts.length > 0 && (
                <details className={styles.searchTraceDetails}>
                  <summary className={styles.searchTraceSummary}>
                    🔍 Đã tra cứu {searchParts.length} nhóm linh kiện thực tế (bấm xem chi tiết)
                  </summary>
                  <div className={styles.searchTraceBody}>
                    {searchParts.map((sp, sIdx) => renderToolPart(sp, `${msg.id}-sp-${sIdx}`))}
                  </div>
                </details>
              )}

              {primaryParts.map((part, idx) => {
                if (part.type === "text" && typeof part.text === "string" && part.text.trim()) {
                  return (
                    <div key={`${msg.id}-t-${idx}`} className={styles.msgBot}>
                      {part.text}
                    </div>
                  );
                }
                if (typeof part.type === "string" && part.type.startsWith("tool-")) {
                  return renderToolPart(part, `${msg.id}-tool-${idx}`);
                }
                return null;
              })}
            </div>
          );
        })}

        {isStreaming && (
          <div className={styles.toolStatus}>
            <span className={styles.sparkle}>✦</span> Celeste đang phân tích &amp; lắp cấu hình...
          </div>
        )}

        {error && <div className={styles.errorBanner}>{error}</div>}
      </div>

      <div className={styles.footer}>
        <div className={styles.inputBox}>
          <textarea
            className={styles.textarea}
            placeholder="Nhập ngân sách, nhu cầu hoặc linh kiện cần so sánh..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSend(input);
              }
            }}
          />
          {isStreaming ? (
            <button
              type="button"
              className={styles.sendBtn}
              onClick={() => stop()}
              aria-label="Stop response"
              title="Stop"
            >
              ■
            </button>
          ) : (
            <button
              type="button"
              className={styles.sendBtn}
              onClick={() => handleSend(input)}
              aria-label="Send message"
            >
              →
            </button>
          )}
        </div>
        <div className={styles.disclaimer}>
          CoreForge AI Agent ({mode === "deep" ? "Deep" : "Fast"} Mode) • Giá &amp; tương thích kiểm định tự động.
        </div>
      </div>
    </aside>
  );
}
