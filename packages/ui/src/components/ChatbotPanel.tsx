"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  useCelesteAgent,
  useProductHoverInsight,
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
import { HoverInsightCard } from "./HoverInsightCard";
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

  if (type === "tool-prepareMfeAction") {
    if (output.blocked === true || !output.action) return null;
    const autoResult =
      output.executionResult && typeof output.executionResult === "object"
        ? (output.executionResult as { ok: boolean; message: string })
        : undefined;
    return (
      <ActionConfirmCard
        key={key}
        actionId={actionId}
        action={output.action as AgentAction}
        autoExecuted={output.autoExecuted === true}
        autoResult={autoResult}
      />
    );
  }

  return null;
}

const MAX_COLLAPSED_BOT_LINES = 8;

function ExpandableBotMessage({
  text,
  isStreamingMessage,
}: {
  text: string;
  isStreamingMessage: boolean;
}) {
  const contentRef = useRef<HTMLDivElement | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isOverflowing, setIsOverflowing] = useState(false);

  const isClamped = !isStreamingMessage && !isExpanded;

  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;

    const measure = () => {
      if (isClamped) {
        setIsOverflowing(el.scrollHeight > el.clientHeight + 2);
      } else {
        const computedLineHeight = parseFloat(window.getComputedStyle(el).lineHeight);
        const lineHeight =
          Number.isFinite(computedLineHeight) && computedLineHeight > 0
            ? computedLineHeight
            : 19;
        setIsOverflowing(el.scrollHeight > lineHeight * MAX_COLLAPSED_BOT_LINES + 4);
      }
    };

    measure();

    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [text, isClamped, isStreamingMessage]);

  return (
    <div className={styles.msgBot}>
      <div
        className={`${styles.msgBotContentWrap} ${
          isClamped && isOverflowing ? styles.msgBotContentFade : ""
        }`}
      >
        <div
          ref={contentRef}
          className={`${styles.msgBotContent} ${isClamped ? styles.msgBotContentClamped : ""}`}
        >
          {text}
        </div>
      </div>
      {!isStreamingMessage && isOverflowing && (
        <button
          type="button"
          className={styles.showMoreBtn}
          aria-expanded={isExpanded}
          onClick={() => setIsExpanded((prev) => !prev)}
        >
          {isExpanded ? "Thu gọn ▴" : "Xem thêm ▾"}
        </button>
      )}
    </div>
  );
}

function formatRelativeTimeVi(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "Vừa xong";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} giờ trước`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay === 1) return "Hôm qua";
  if (diffDay < 7) return `${diffDay} ngày trước`;
  return new Date(ts).toLocaleDateString("vi-VN");
}

export function ChatbotPanel({
  onClose,
  activeContext,
  mfeContext,
  quickPrompts = DEFAULT_PROMPTS,
}: ChatbotPanelProps) {
  const [input, setInput] = useState("");
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [hoverAiEnabled, setHoverAiEnabled] = useState(true);

  const hoverInsight = useProductHoverInsight({ enabled: hoverAiEnabled });

  const mergedContext = useMemo<AgentMfeContext>(
    () => ({
      ...(mfeContext ?? {}),
      viewedProductTitle: mfeContext?.viewedProductTitle ?? activeContext,
    }),
    [mfeContext, activeContext]
  );

  const {
    activeSessionId,
    sessions,
    isLoadingSessions,
    refreshSessions,
    createNewSession,
    switchSession,
    deleteSession,
    messages,
    isStreaming,
    isResumingServerStream,
    isHydratingSession,
    error,
    mode,
    setMode,
    autoExecute,
    setAutoExecute,
    sendPrompt,
    stop,
  } = useCelesteAgent({ context: mergedContext });

  const handleToggleHistory = () => {
    setIsHistoryOpen((open) => {
      const next = !open;
      if (next) void refreshSessions();
      return next;
    });
  };

  const handleSend = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isStreaming) return;
    setInput("");
    void sendPrompt(trimmed);
  };

  return (
    <>
      <div className={styles.panelSpacer} aria-hidden="true" />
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
            className={`${styles.headerBtn} ${autoExecute ? styles.turboBtnActive : ""}`}
            onClick={() => setAutoExecute((v) => !v)}
            title={
              autoExecute
                ? "Turbo Auto-Run đang BẬT — Celeste tự động thêm giỏ hàng, lọc & chuyển trang không cần xác nhận (không tự thanh toán)"
                : "Turbo Auto-Run đang TẮT — Celeste sẽ hỏi xác nhận trước khi thực thi (bấm để bật)"
            }
            aria-label="Toggle Turbo Auto-Run mode"
            aria-pressed={autoExecute}
          >
            ⚡
          </button>
          <button
            type="button"
            className={`${styles.headerBtn} ${hoverAiEnabled ? styles.headerBtnActive : ""}`}
            onClick={() => setHoverAiEnabled((v) => !v)}
            title={
              hoverAiEnabled
                ? "AI Hover Peek đang BẬT — rê chuột lên sản phẩm để xem phân tích nhanh (bấm để tắt)"
                : "AI Hover Peek đang TẮT (bấm để bật)"
            }
            aria-pressed={hoverAiEnabled}
          >
            👁
          </button>
          <button
            type="button"
            className={`${styles.headerBtn} ${isHistoryOpen ? styles.headerBtnActive : ""}`}
            onClick={handleToggleHistory}
            title="Lịch sử các cuộc trò chuyện"
            aria-expanded={isHistoryOpen}
          >
            🕒
          </button>
          <button
            type="button"
            className={styles.headerBtn}
            onClick={() => {
              createNewSession();
              setIsHistoryOpen(false);
            }}
            title="Cuộc trò chuyện mới (giữ lại lịch sử cũ)"
          >
            ✎
          </button>
          <button type="button" className={styles.headerBtn} onClick={onClose} title="Close">
            ✕
          </button>
        </div>
      </div>

      {isHistoryOpen && (
        <div className={styles.historyDrawer} role="region" aria-label="Chat history">
          <div className={styles.historyHeader}>
            <span className={styles.historyTitle}>Lịch sử trò chuyện ({sessions.length})</span>
            <button
              type="button"
              className={styles.newChatPill}
              onClick={() => {
                createNewSession();
                setIsHistoryOpen(false);
              }}
            >
              + Chat mới
            </button>
          </div>

          {isLoadingSessions && sessions.length === 0 ? (
            <div className={styles.historyEmpty}>Đang tải danh sách cuộc trò chuyện...</div>
          ) : sessions.length === 0 ? (
            <div className={styles.historyEmpty}>
              Chưa có lịch sử nào. Gửi tin nhắn đầu tiên để tự động lưu cuộc trò chuyện!
            </div>
          ) : (
            <ul className={styles.historyList}>
              {sessions.map((item) => {
                const isActive = item.id === activeSessionId;
                return (
                  <li
                    key={item.id}
                    className={`${styles.historyItem} ${isActive ? styles.historyItemActive : ""}`}
                  >
                    <button
                      type="button"
                      className={styles.historySelectBtn}
                      onClick={() => {
                        switchSession(item.id);
                        setIsHistoryOpen(false);
                      }}
                    >
                      <div className={styles.historyItemTitle}>{item.title}</div>
                      <div className={styles.historyItemMeta}>
                        <span>{item.messageCount} tin nhắn</span>
                        <span>•</span>
                        <span>{formatRelativeTimeVi(item.updatedAt)}</span>
                        {isActive && <span className={styles.activeTag}>Đang mở</span>}
                      </div>
                    </button>
                    <button
                      type="button"
                      className={styles.historyDeleteBtn}
                      title="Xóa cuộc trò chuyện này"
                      aria-label={`Xóa ${item.title}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        void deleteSession(item.id);
                      }}
                    >
                      🗑
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      <div className={styles.body}>
        {isHydratingSession && messages.length === 0 && (
          <div className={styles.toolStatus}>
            <span className={styles.sparkle}>✦</span> Đang tải cuộc trò chuyện...
          </div>
        )}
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

        {messages.map((msg, msgIndex) => {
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
          const isStreamingThisMessage = isStreaming && msgIndex === messages.length - 1;

          // Group intermediate / Turbo-executed tool cards into collapsed <details> accordions
          const isAutoExecutedActionPart = (p: Record<string, unknown>) =>
            p.type === "tool-prepareMfeAction" &&
            p.state === "output-available" &&
            Boolean((p.output as { autoExecuted?: boolean } | undefined)?.autoExecuted);

          const isCompletedBuildPart = (p: Record<string, unknown>) =>
            (p.type === "tool-proposePcBuild" || p.type === "tool-swapBuildPart") &&
            p.state === "output-available" &&
            Boolean((p.output as { build?: unknown } | undefined)?.build);

          const completedBuildParts = rawParts.filter(isCompletedBuildPart);
          const autoActionParts = rawParts.filter(isAutoExecutedActionPart);
          const hasBuildProposal = rawParts.some(
            (p) => p.type === "tool-proposePcBuild" || p.type === "tool-swapBuildPart"
          );
          const collapseAllBuildCards = autoExecute || autoActionParts.length > 0;

          // In Turbo mode (or turns with auto-executed actions), collapse all build cards;
          // in normal mode, collapse only intermediate build/swap steps and keep the final build visible.
          const collapsedBuildParts = collapseAllBuildCards
            ? completedBuildParts
            : completedBuildParts.length > 1
              ? completedBuildParts.slice(0, -1)
              : [];
          const collapsedBuildSet = new Set(collapsedBuildParts);
          const autoActionSet = new Set(autoActionParts);

          const shouldCollapseSearch = hasBuildProposal || autoActionParts.length > 0;
          const searchParts = shouldCollapseSearch
            ? rawParts.filter(
                (p) => p.type === "tool-searchExternalParts" && p.state === "output-available"
              )
            : [];
          const searchSet = new Set(searchParts);

          const primaryParts = rawParts.filter((p) => {
            if (shouldCollapseSearch && p.type === "tool-searchExternalParts") {
              return !searchSet.has(p) && p.state !== "output-available" ? true : false;
            }
            if (collapsedBuildSet.has(p)) return false;
            if (autoActionSet.has(p)) return false;
            return true;
          });

          const latestCollapsedBuild =
            collapsedBuildParts.length > 0
              ? ((collapsedBuildParts[collapsedBuildParts.length - 1].output as {
                  build?: PcBuildDraft;
                })?.build ?? null)
              : null;

          const autoActionSummary =
            autoActionParts.length === 1
              ? ((
                  autoActionParts[0].output as {
                    executionResult?: { message?: string };
                    action?: { type?: string };
                  }
                )?.executionResult?.message ??
                `Đã tự động thực thi ${
                  (autoActionParts[0].output as { action?: { type?: string } })?.action?.type ??
                  "thao tác"
                }`)
              : `Đã tự động thực thi ${autoActionParts.length} thao tác Turbo`;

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

              {collapsedBuildParts.length > 0 && (
                <details className={styles.searchTraceDetails}>
                  <summary className={styles.searchTraceSummary}>
                    ✦{" "}
                    {collapsedBuildParts.length === 1 && latestCollapsedBuild
                      ? `${latestCollapsedBuild.name} — $${latestCollapsedBuild.totalPrice.toFixed(0)}`
                      : `Đã cập nhật cấu hình (${collapsedBuildParts.length} bước)${
                          latestCollapsedBuild
                            ? ` — ${latestCollapsedBuild.name} ($${latestCollapsedBuild.totalPrice.toFixed(0)})`
                            : ""
                        }`}{" "}
                    (bấm xem chi tiết)
                  </summary>
                  <div className={styles.searchTraceBody}>
                    {collapsedBuildParts.map((bp, bIdx) =>
                      renderToolPart(bp, `${msg.id}-bp-${bIdx}`)
                    )}
                  </div>
                </details>
              )}

              {autoActionParts.length > 0 && (
                <details className={styles.searchTraceDetails}>
                  <summary className={styles.searchTraceSummary}>
                    ⚡ {autoActionSummary} (bấm xem chi tiết)
                  </summary>
                  <div className={styles.searchTraceBody}>
                    {autoActionParts.map((ap, aIdx) => renderToolPart(ap, `${msg.id}-ap-${aIdx}`))}
                  </div>
                </details>
              )}

              {primaryParts.map((part, idx) => {
                if (part.type === "text" && typeof part.text === "string" && part.text.trim()) {
                  return (
                    <ExpandableBotMessage
                      key={`${msg.id}-t-${idx}`}
                      text={part.text}
                      isStreamingMessage={isStreamingThisMessage}
                    />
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
            <span className={styles.sparkle}>✦</span>{" "}
            {isResumingServerStream
              ? "Celeste đang hoàn tất câu trả lời trên máy chủ (tự đồng bộ)..."
              : "Celeste đang phân tích & lắp cấu hình..."}
          </div>
        )}

        {error && <div className={styles.errorBanner}>{error}</div>}
      </div>

      {hoverInsight && <HoverInsightCard state={hoverInsight} />}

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
          CoreForge AI Agent ({mode === "deep" ? "Deep" : "Fast"} Mode)
          {autoExecute && <span className={styles.turboDisclaimerTag}> • ⚡ Turbo Auto-Run</span>}
          {" "}• Giá &amp; tương thích kiểm định tự động.
        </div>
      </div>
      </aside>
    </>
  );
}
