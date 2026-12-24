"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import {
  dispatchAgentAction,
  type AgentMfeContext,
  type AgentReasoningMode,
} from "./action-bus";

const DEFAULT_SESSION_ID = "celeste-default-session";

export interface UseCelesteAgentOptions {
  context?: AgentMfeContext;
  sessionId?: string;
}

export function useCelesteAgent(options: UseCelesteAgentOptions = {}) {
  const sessionId = options.sessionId ?? DEFAULT_SESSION_ID;
  const [mode, setMode] = useState<AgentReasoningMode>("fast");
  const [isHydratingSession, setIsHydratingSession] = useState(true);
  const [friendlyError, setFriendlyError] = useState<string | null>(null);

  const contextRef = useRef<AgentMfeContext | undefined>(options.context);
  const modeRef = useRef<AgentReasoningMode>(mode);
  const dispatchedToolCallsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    contextRef.current = options.context;
  }, [options.context]);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/agent/chat",
        body: () => ({
          context: contextRef.current,
          mode: modeRef.current,
          sessionId,
        }),
      }),
    [sessionId]
  );

  const chat = useChat({
    id: sessionId,
    transport,
    onError: (err) => {
      const raw = err?.message ?? "Không thể kết nối tới AI Agent.";
      if (raw.includes("AI_PROVIDER_UNCONFIGURED") || raw.includes("GOOGLE_GENERATIVE_AI_API_KEY")) {
        setFriendlyError(
          "Chưa cấu hình GOOGLE_GENERATIVE_AI_API_KEY trong apps/host-shell/.env.local. Hãy lấy key miễn phí tại Google AI Studio rồi khởi động lại host-shell."
        );
      } else {
        setFriendlyError(raw);
      }
    },
  });

  // 1. Hydrate cross-zone session messages from /api/agent/session on mount
  useEffect(() => {
    let cancelled = false;
    setIsHydratingSession(true);

    fetch(`/api/agent/session?sessionId=${encodeURIComponent(sessionId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { session?: { messages?: UIMessage[] } } | null) => {
        if (!cancelled && Array.isArray(data?.session?.messages) && data.session.messages.length > 0) {
          chat.setMessages(data.session.messages);
        }
      })
      .catch(() => {
        // Ignore offline initial session load
      })
      .finally(() => {
        if (!cancelled) setIsHydratingSession(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  // 2. Persist messages to /api/agent/session when stream completes (status === "ready")
  useEffect(() => {
    if (isHydratingSession || chat.status !== "ready" || chat.messages.length === 0) return;

    const timer = setTimeout(() => {
      fetch("/api/agent/session", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          messages: chat.messages,
          context: contextRef.current ?? {},
        }),
      }).catch(() => {
        // Non-blocking session persistence
      });
    }, 350);

    return () => clearTimeout(timer);
  }, [chat.messages, chat.status, isHydratingSession, sessionId]);

  // 3. Auto-dispatch read-safe workspace sync actions (LOAD_PC_BUILD / SWAP_BUILD_PART)
  useEffect(() => {
    for (const msg of chat.messages) {
      if (msg.role !== "assistant" || !Array.isArray(msg.parts)) continue;
      for (const part of msg.parts) {
        const p = part as {
          type?: string;
          toolCallId?: string;
          state?: string;
          output?: { action?: { type?: string; requiresConfirmation?: boolean; payload?: Record<string, unknown> } };
        };
        if (
          p.toolCallId &&
          p.state === "output-available" &&
          p.output?.action &&
          !p.output.action.requiresConfirmation &&
          !dispatchedToolCallsRef.current.has(p.toolCallId)
        ) {
          dispatchedToolCallsRef.current.add(p.toolCallId);
          if (
            p.output.action.type === "LOAD_PC_BUILD" ||
            p.output.action.type === "SWAP_BUILD_PART"
          ) {
            dispatchAgentAction({
              type: p.output.action.type,
              requiresConfirmation: false,
              payload: p.output.action.payload ?? {},
            });
          }
        }
      }
    }
  }, [chat.messages]);

  const sendPrompt = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      setFriendlyError(null);
      await chat.sendMessage({ text: trimmed });
    },
    [chat]
  );

  const resetSession = useCallback(async () => {
    setFriendlyError(null);
    chat.setMessages([]);
    dispatchedToolCallsRef.current.clear();
    await fetch(`/api/agent/session?sessionId=${encodeURIComponent(sessionId)}`, {
      method: "DELETE",
    }).catch(() => {});
  }, [chat, sessionId]);

  return {
    messages: chat.messages,
    status: chat.status,
    isStreaming: chat.status === "submitted" || chat.status === "streaming",
    isHydratingSession,
    error: friendlyError,
    mode,
    setMode,
    sendPrompt,
    stop: chat.stop,
    resetSession,
  };
}
