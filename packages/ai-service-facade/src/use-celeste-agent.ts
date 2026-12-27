"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import {
  AUTH_UPDATED_EVENT,
  BUILD_UPDATED_EVENT,
  CART_UPDATED_EVENT,
  DEFAULT_CHAT_SESSION_ID,
  generateChatSessionId,
  getActiveChatSessionId,
  getIdentityHeaders,
  setActiveChatSessionId,
  type AuthSessionSnapshot,
} from "@repo/core-shared";
import {
  dispatchAgentAction,
  executeConfirmedAgentAction,
  type AgentAction,
  type AgentActionType,
  type AgentMfeContext,
  type AgentReasoningMode,
} from "./action-bus";
import { broadcastMfeMessage, ensureMfeBridgeReplay } from "./mfe-bridge";

const AUTO_EXECUTE_STORAGE_KEY = "coreforge_celeste_auto_execute";

function readStoredAutoExecute(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(AUTO_EXECUTE_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

function writeStoredAutoExecute(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(AUTO_EXECUTE_STORAGE_KEY, enabled ? "true" : "false");
  } catch {
    // ignore storage quota/private-mode errors
  }
}

function notifyCartTotalSynced(totalCount: number): void {
  if (typeof window === "undefined") return;
  const detail = { totalCount };
  window.dispatchEvent(new CustomEvent(CART_UPDATED_EVENT, { detail }));
  broadcastMfeMessage("cart-updated", detail);
}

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

function notifySessionBuildChanged(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(BUILD_UPDATED_EVENT, { detail: {} }));
  broadcastMfeMessage("build-updated", {});
}

export function useCelesteAgent(options: UseCelesteAgentOptions = {}) {
  const [activeSessionId, setActiveSessionId] = useState<string>(
    options.sessionId ?? DEFAULT_CHAT_SESSION_ID
  );
  const [hasResolvedInitialSession, setHasResolvedInitialSession] = useState<boolean>(
    Boolean(options.sessionId)
  );
  const [sessions, setSessions] = useState<AgentSessionSummary[]>([]);
  const [isLoadingSessions, setIsLoadingSessions] = useState<boolean>(false);

  const [mode, setMode] = useState<AgentReasoningMode>("fast");
  const [autoExecute, setAutoExecuteState] = useState<boolean>(false);
  const [isHydratingSession, setIsHydratingSession] = useState(true);
  const [isResumingServerStream, setIsResumingServerStream] = useState(false);
  const [friendlyError, setFriendlyError] = useState<string | null>(null);

  const contextRef = useRef<AgentMfeContext | undefined>(options.context);
  const modeRef = useRef<AgentReasoningMode>(mode);
  const autoExecuteRef = useRef<boolean>(autoExecute);
  const dispatchedToolCallsRef = useRef<Set<string>>(new Set());

  const setAutoExecute = useCallback((next: boolean | ((prev: boolean) => boolean)) => {
    setAutoExecuteState((prev) => {
      const resolved = typeof next === "function" ? next(prev) : next;
      autoExecuteRef.current = resolved;
      writeStoredAutoExecute(resolved);
      return resolved;
    });
  }, []);

  // Hydrate persisted Turbo auto-execute preference and stay synced across tabs/zones
  useEffect(() => {
    const stored = readStoredAutoExecute();
    autoExecuteRef.current = stored;
    setAutoExecuteState(stored);

    const onStorage = (event: StorageEvent) => {
      if (event.key === AUTO_EXECUTE_STORAGE_KEY) {
        const next = event.newValue === "true";
        autoExecuteRef.current = next;
        setAutoExecuteState(next);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // Resolve ephemeral per-tab session ID on client mount
  useEffect(() => {
    ensureMfeBridgeReplay();
    if (options.sessionId) {
      setActiveChatSessionId(options.sessionId);
      setActiveSessionId(options.sessionId);
      setHasResolvedInitialSession(true);
      return;
    }
    const resolved = getActiveChatSessionId();
    setActiveSessionId(resolved);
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
      const res = await fetch("/api/agent/session?list=true", {
        credentials: "include",
        headers: getIdentityHeaders(),
      });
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
        credentials: "include",
        headers: () => getIdentityHeaders(activeSessionId),
        body: () => ({
          context: contextRef.current,
          mode: modeRef.current,
          autoExecute: autoExecuteRef.current,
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
          `/api/agent/session?sessionId=${encodeURIComponent(activeSessionId)}`,
          {
            credentials: "include",
            headers: getIdentityHeaders(activeSessionId),
          }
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
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...getIdentityHeaders(activeSessionId),
        },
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

  // 3. Auto-dispatch workspace sync actions and Turbo auto-executed MFE actions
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
            autoExecuted?: boolean;
            cartTotalCount?: number;
            action?: {
              type?: AgentActionType;
              label?: string;
              requiresConfirmation?: boolean;
              payload?: Record<string, unknown>;
            };
          };
        };
        if (
          !p.toolCallId ||
          p.state !== "output-available" ||
          !p.output?.action ||
          dispatchedToolCallsRef.current.has(p.toolCallId)
        ) {
          continue;
        }

        const action = p.output.action;
        if (!action.type) continue;

        if (
          !action.requiresConfirmation &&
          (action.type === "LOAD_PC_BUILD" || action.type === "SWAP_BUILD_PART")
        ) {
          dispatchedToolCallsRef.current.add(p.toolCallId);
          dispatchAgentAction({
            type: action.type,
            requiresConfirmation: false,
            payload: action.payload ?? {},
          });
          continue;
        }

        if (p.output.autoExecuted) {
          dispatchedToolCallsRef.current.add(p.toolCallId);

          if (typeof p.output.cartTotalCount === "number") {
            notifyCartTotalSynced(p.output.cartTotalCount);
          }

          if (
            action.type === "APPLY_SHOPPING_FILTER" ||
            action.type === "NAVIGATE_ZONE" ||
            action.type === "CONFIRM_CHECKOUT"
          ) {
            const executable: AgentAction = {
              type: action.type,
              label: action.label,
              requiresConfirmation: false,
              payload: action.payload ?? {},
            };
            void executeConfirmedAgentAction(executable, { actionId: p.toolCallId });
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
    const nextId = generateChatSessionId();
    setActiveChatSessionId(nextId);
    dispatchedToolCallsRef.current.clear();
    chat.setMessages([]);
    setActiveSessionId(nextId);
    notifySessionBuildChanged();
  }, [chat]);

  const switchSession = useCallback(
    (targetSessionId: string) => {
      if (!targetSessionId || targetSessionId === activeSessionId) return;
      chat.stop();
      setFriendlyError(null);
      setActiveChatSessionId(targetSessionId);
      setActiveSessionId(targetSessionId);
      notifySessionBuildChanged();
    },
    [activeSessionId, chat]
  );

  // Preserve open chat messages seamlessly on login/register; start fresh on logout
  useEffect(() => {
    const onAuthUpdated = (event: Event) => {
      const custom = event as CustomEvent<AuthSessionSnapshot>;
      if (!custom.detail) return;
      if (custom.detail.authenticated) {
        // Keep current activeSessionId & messages 100% untouched; just pull merged history list
        void refreshSessions();
      } else {
        // Logged out -> fresh clean guest session
        const nextId = getActiveChatSessionId();
        chat.stop();
        dispatchedToolCallsRef.current.clear();
        chat.setMessages([]);
        setSessions([]);
        setActiveSessionId(nextId);
      }
    };
    window.addEventListener(AUTH_UPDATED_EVENT, onAuthUpdated);
    return () => window.removeEventListener(AUTH_UPDATED_EVENT, onAuthUpdated);
  }, [chat, refreshSessions]);

  const deleteSession = useCallback(
    async (targetSessionId: string) => {
      if (!targetSessionId) return;
      try {
        const res = await fetch(
          `/api/agent/session?sessionId=${encodeURIComponent(targetSessionId)}`,
          {
            method: "DELETE",
            credentials: "include",
            headers: getIdentityHeaders(targetSessionId),
          }
        );
        if (res.ok) {
          const data = (await res.json()) as { clearedActiveBuild?: boolean };
          if (data?.clearedActiveBuild) {
            notifySessionBuildChanged();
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
          setActiveChatSessionId(fallbackId);
          setActiveSessionId(fallbackId);
          notifySessionBuildChanged();
        } else {
          const freshId = generateChatSessionId();
          setActiveChatSessionId(freshId);
          chat.setMessages([]);
          setActiveSessionId(freshId);
          notifySessionBuildChanged();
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
    autoExecute,
    setAutoExecute,
    sendPrompt,
    stop: chat.stop,
    resetSession,
  };
}
