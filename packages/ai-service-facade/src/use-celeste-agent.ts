"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { BUILD_UPDATED_EVENT } from "@repo/core-shared";
import {
  dispatchAgentAction,
  type AgentMfeContext,
  type AgentReasoningMode,
} from "./action-bus";

const DEFAULT_SESSION_ID = "celeste-default-session";
const ACTIVE_SESSION_STORAGE_KEY = "coreforge_active_session_id";

export interface AgentSessionSummary {
  id: string;
  title: string;
  preview: string;
  messageCount: number;
  updatedAt: string;
}

export interface UseCelesteAgentOptions {
  context?: AgentMfeContext;
  sessionId?: string;
}

function generateNewSessionId(): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `celeste-${Date.now()}-${rand}`;
}

function readStoredActiveSessionId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const val = window.localStorage.getItem(ACTIVE_SESSION_STORAGE_KEY);
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

function persistActiveSessionId(sessionId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ACTIVE_SESSION_STORAGE_KEY, sessionId);
  } catch {
    // ignore storage errors
  }
}

export function useCelesteAgent(options: UseCelesteAgentOptions = {}) {
  const [activeSessionId, setActiveSessionId] = useState<string>(
    options.sessionId ?? DEFAULT_SESSION_ID
  );
  const [hasResolvedInitialSession, setHasResolvedInitialSession] = useState<boolean>(
    Boolean(options.sessionId)
  );
  const [sessions, setSessions] = useState<AgentSessionSummary[]>([]);
  const [isLoadingSessions, setIsLoadingSessions] = useState<boolean>(false);

  const [mode, setMode] = useState<AgentReasoningMode>("fast");
  const [isHydratingSession, setIsHydratingSession] = useState(true);
  const [isResumingServerStream, setIsResumingServerStream] = useState(false);
  const [friendlyError, setFriendlyError] = useState<string | null>(null);

  const contextRef = useRef<AgentMfeContext | undefined>(options.context);
  const modeRef = useRef<AgentReasoningMode>(mode);
  const dispatchedToolCallsRef = useRef<Set<string>>(new Set());

  // Restore last active session ID across MFE zones on client mount
  useEffect(() => {
    if (options.sessionId) {
      setActiveSessionId(options.sessionId);
      setHasResolvedInitialSession(true);
      return;
    }
    const stored = readStoredActiveSessionId();
    if (stored) {
      setActiveSessionId(stored);
    }
    setHasResolvedInitialSession(true);
  }, [options.sessionId]);

  useEffect(() => {
    contextRef.current = options.context;
  }, [options.context]);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  const refreshSessions = useCallback(async () => {
    setIsLoadingSessions(true);
    try {
      const res = await fetch("/api/agent/session?list=true");
      if (!res.ok) return;
      const data = (await res.json()) as { sessions?: AgentSessionSummary[] };
      if (Array.isArray(data.sessions)) {
        setSessions(data.sessions);
      }
    } catch {
      // ignore offline list error
    } finally {
      setIsLoadingSessions(false);
    }
  }, []);

  useEffect(() => {
    void refreshSessions();
  }, [refreshSessions]);

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/agent/chat",
        body: () => ({
          context: contextRef.current,
          mode: modeRef.current,
          sessionId: activeSessionId,
        }),
      }),
    [activeSessionId]
  );

  const chat = useChat({
    id: activeSessionId,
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

  // 1. Hydrate cross-zone session messages from /api/agent/session when activeSessionId changes
  useEffect(() => {
    if (!hasResolvedInitialSession) return;
    let cancelled = false;
    let pollTimer: ReturnType<typeof setTimeout> | null = null;
    let pollAttempts = 0;

    setIsHydratingSession(true);
    setIsResumingServerStream(false);
    setFriendlyError(null);
    dispatchedToolCallsRef.current.clear();

    const loadSession = async (isPoll = false) => {
      try {
        const res = await fetch(
          `/api/agent/session?sessionId=${encodeURIComponent(activeSessionId)}`
        );
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as {
          session?: {
            messages?: UIMessage[];
            context?: { streamStatus?: "streaming" | "ready" };
          };
        };
        if (cancelled) return;

        const loaded = Array.isArray(data?.session?.messages) ? data.session.messages : [];
        // Mark historical tool calls as already dispatched so switching sessions doesn't re-trigger actions
        for (const msg of loaded) {
          if (msg.role !== "assistant" || !Array.isArray(msg.parts)) continue;
          for (const part of msg.parts) {
            const p = part as { toolCallId?: string };
            if (p.toolCallId) dispatchedToolCallsRef.current.add(p.toolCallId);
          }
        }
        chat.setMessages(loaded);

        const stillStreamingOnServer = data?.session?.context?.streamStatus === "streaming";
        if (stillStreamingOnServer && pollAttempts < 40) {
          pollAttempts += 1;
          setIsResumingServerStream(true);
          pollTimer = setTimeout(() => {
            void loadSession(true);
          }, 1500);
        } else {
          setIsResumingServerStream(false);
          if (isPoll) void refreshSessions();
        }
      } catch {
        if (!cancelled && !isPoll) chat.setMessages([]);
        if (!cancelled) setIsResumingServerStream(false);
      } finally {
        if (!cancelled && !isPoll) setIsHydratingSession(false);
      }
    };

    void loadSession(false);

    return () => {
      cancelled = true;
      if (pollTimer) clearTimeout(pollTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSessionId, hasResolvedInitialSession]);

  // 2. Persist messages to /api/agent/session when stream completes (status === "ready")
  useEffect(() => {
    if (
      !hasResolvedInitialSession ||
      isHydratingSession ||
      chat.status !== "ready" ||
      chat.messages.length === 0
    ) {
      return;
    }

    const timer = setTimeout(() => {
      fetch("/api/agent/session", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: activeSessionId,
          messages: chat.messages,
          context: contextRef.current ?? {},
        }),
      })
        .then((res) => {
          if (res.ok) void refreshSessions();
        })
        .catch(() => {
          // Non-blocking session persistence
        });
    }, 350);

    return () => clearTimeout(timer);
  }, [
    activeSessionId,
    chat.messages,
    chat.status,
    hasResolvedInitialSession,
    isHydratingSession,
    refreshSessions,
  ]);

  // 3. Auto-dispatch read-safe workspace sync actions (LOAD_PC_BUILD / SWAP_BUILD_PART)
  useEffect(() => {
    if (isHydratingSession) return;
    for (const msg of chat.messages) {
      if (msg.role !== "assistant" || !Array.isArray(msg.parts)) continue;
      for (const part of msg.parts) {
        const p = part as {
          type?: string;
          toolCallId?: string;
          state?: string;
          output?: {
            action?: {
              type?: string;
              requiresConfirmation?: boolean;
              payload?: Record<string, unknown>;
            };
          };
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
  }, [chat.messages, isHydratingSession]);

  const sendPrompt = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      setFriendlyError(null);
      await chat.sendMessage({ text: trimmed });
    },
    [chat]
  );

  const createNewSession = useCallback(() => {
    chat.stop();
    setFriendlyError(null);
    const nextId = generateNewSessionId();
    persistActiveSessionId(nextId);
    dispatchedToolCallsRef.current.clear();
    chat.setMessages([]);
    setActiveSessionId(nextId);
  }, [chat]);

  const switchSession = useCallback(
    (targetSessionId: string) => {
      if (!targetSessionId || targetSessionId === activeSessionId) return;
      chat.stop();
      setFriendlyError(null);
      persistActiveSessionId(targetSessionId);
      setActiveSessionId(targetSessionId);
    },
    [activeSessionId, chat]
  );

  const deleteSession = useCallback(
    async (targetSessionId: string) => {
      if (!targetSessionId) return;
      try {
        const res = await fetch(
          `/api/agent/session?sessionId=${encodeURIComponent(targetSessionId)}`,
          { method: "DELETE" }
        );
        if (res.ok) {
          const data = (await res.json()) as { clearedActiveBuild?: boolean };
          if (data?.clearedActiveBuild && typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent(BUILD_UPDATED_EVENT, { detail: {} }));
          }
        }
      } catch {
        // ignore network errors
      }

      const remaining = sessions.filter((s) => s.id !== targetSessionId);
      setSessions(remaining);

      if (targetSessionId === activeSessionId) {
        chat.stop();
        if (remaining.length > 0) {
          const fallbackId = remaining[0].id;
          persistActiveSessionId(fallbackId);
          setActiveSessionId(fallbackId);
        } else {
          const freshId = generateNewSessionId();
          persistActiveSessionId(freshId);
          chat.setMessages([]);
          setActiveSessionId(freshId);
        }
      }
    },
    [activeSessionId, chat, sessions]
  );

  const resetSession = useCallback(async () => {
    createNewSession();
  }, [createNewSession]);

  return {
    activeSessionId,
    sessions,
    isLoadingSessions,
    refreshSessions,
    createNewSession,
    switchSession,
    deleteSession,
    messages: chat.messages,
    status: chat.status,
    isStreaming:
      chat.status === "submitted" || chat.status === "streaming" || isResumingServerStream,
    isResumingServerStream,
    isHydratingSession,
    error: friendlyError,
    mode,
    setMode,
    sendPrompt,
    stop: chat.stop,
    resetSession,
  };
}
