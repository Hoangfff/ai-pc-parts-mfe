import { DEFAULT_CHAT_SESSION_ID } from "@repo/core-shared";
import type { AgentMfeContext } from "../ai/system-prompt";
import { getSupabaseClient } from "./supabase-client";

const DEFAULT_USER_ID = "default-user";

export type StoredSessionContext = AgentMfeContext & {
  sessionTitle?: string;
  streamStatus?: "streaming" | "ready";
};

export interface StoredAgentSession {
  id: string;
  userId: string;
  title?: string;
  messages: unknown[];
  context: StoredSessionContext;
  updatedAt: string;
}

export interface AgentSessionSummary {
  id: string;
  title: string;
  preview: string;
  messageCount: number;
  updatedAt: string;
}

const globalForSessions = globalThis as unknown as {
  __coreforgeAgentSessions?: Map<string, StoredAgentSession>;
};

function getSessionMap(): Map<string, StoredAgentSession> {
  if (!globalForSessions.__coreforgeAgentSessions) {
    globalForSessions.__coreforgeAgentSessions = new Map();
  }
  return globalForSessions.__coreforgeAgentSessions;
}

function extractMessageText(rawMsg: unknown): string {
  if (!rawMsg || typeof rawMsg !== "object") return "";
  const msg = rawMsg as { content?: unknown; parts?: unknown };
  if (typeof msg.content === "string" && msg.content.trim()) {
    return msg.content.trim();
  }
  if (Array.isArray(msg.parts)) {
    const joined = msg.parts
      .filter(
        (p): p is { type: "text"; text: string } =>
          Boolean(p) &&
          typeof p === "object" &&
          (p as { type?: string }).type === "text" &&
          typeof (p as { text?: unknown }).text === "string"
      )
      .map((p) => p.text.trim())
      .filter(Boolean)
      .join(" ");
    if (joined) return joined;
  }
  return "";
}

function truncateText(text: string, maxLen: number): string {
  const compact = text.replace(/\s+/g, " ").trim();
  if (compact.length <= maxLen) return compact;
  return `${compact.slice(0, maxLen - 1).trimEnd()}…`;
}

function deriveSessionTitle(messages: unknown[], context?: StoredSessionContext): string {
  if (context?.sessionTitle && context.sessionTitle.trim()) {
    return truncateText(context.sessionTitle, 52);
  }
  for (const raw of messages) {
    if (raw && typeof raw === "object" && (raw as { role?: string }).role === "user") {
      const text = extractMessageText(raw);
      if (text) return truncateText(text, 52);
    }
  }
  return "Cuộc trò chuyện mới";
}

function deriveSessionPreview(messages: unknown[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    const text = extractMessageText(messages[i]);
    if (text) return truncateText(text, 72);
  }
  return "Chưa có tin nhắn";
}

function toSummary(session: StoredAgentSession): AgentSessionSummary {
  return {
    id: session.id,
    title: session.title || deriveSessionTitle(session.messages, session.context),
    preview: deriveSessionPreview(session.messages),
    messageCount: session.messages.length,
    updatedAt: session.updatedAt,
  };
}

export function extractProposedBuildNames(messages: unknown[]): string[] {
  const names = new Set<string>();
  for (const raw of messages) {
    if (!raw || typeof raw !== "object") continue;
    const parts = (raw as { parts?: unknown }).parts;
    if (!Array.isArray(parts)) continue;
    for (const part of parts) {
      if (!part || typeof part !== "object") continue;
      const p = part as {
        type?: string;
        output?: { build?: { name?: unknown } };
      };
      if (
        (p.type === "tool-proposePcBuild" || p.type === "tool-swapBuildPart") &&
        typeof p.output?.build?.name === "string" &&
        p.output.build.name.trim()
      ) {
        names.add(p.output.build.name.trim());
      }
    }
  }
  return Array.from(names);
}

function emptySession(userId: string, sessionId: string): StoredAgentSession {
  return {
    id: sessionId,
    userId,
    title: "Cuộc trò chuyện mới",
    messages: [],
    context: {},
    updatedAt: new Date().toISOString(),
  };
}

export async function dbListAgentSessions(
  userId = DEFAULT_USER_ID,
  limit = 25
): Promise<AgentSessionSummary[]> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return Array.from(getSessionMap().values())
      .filter((s) => s.userId === userId && s.messages.length > 0)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, limit)
      .map(toSummary);
  }

  const { data, error } = await supabase
    .from("agent_sessions")
    .select("id, user_id, messages, context, updated_at")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
    .limit(limit);

  if (error || !data) {
    return Array.from(getSessionMap().values())
      .filter((s) => s.userId === userId && s.messages.length > 0)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, limit)
      .map(toSummary);
  }

  return data
    .map((row) => {
      const messages = Array.isArray(row.messages) ? row.messages : [];
      const context = (row.context ?? {}) as StoredSessionContext;
      const updatedAt = String(row.updated_at ?? new Date().toISOString());
      return toSummary({
        id: String(row.id),
        userId,
        title: deriveSessionTitle(messages, context),
        messages,
        context,
        updatedAt,
      });
    })
    .filter((summary) => summary.messageCount > 0);
}

export async function dbGetAgentSession(
  userId = DEFAULT_USER_ID,
  sessionId = DEFAULT_CHAT_SESSION_ID
): Promise<StoredAgentSession> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    const hit = getSessionMap().get(sessionId);
    if (hit && hit.userId === userId) return hit;
    return emptySession(userId, sessionId);
  }

  const { data, error } = await supabase
    .from("agent_sessions")
    .select("*")
    .eq("id", sessionId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error || !data) {
    const hit = getSessionMap().get(sessionId);
    if (hit && hit.userId === userId) return hit;
    return emptySession(userId, sessionId);
  }

  const messages = Array.isArray(data.messages) ? data.messages : [];
  const context = (data.context ?? {}) as StoredSessionContext;
  return {
    id: String(data.id),
    userId,
    title: deriveSessionTitle(messages, context),
    messages,
    context,
    updatedAt: String(data.updated_at ?? new Date().toISOString()),
  };
}

export async function dbSaveAgentSession(params: {
  userId?: string;
  sessionId?: string;
  messages: unknown[];
  context?: StoredSessionContext;
}): Promise<StoredAgentSession> {
  const userId = params.userId ?? DEFAULT_USER_ID;
  const id = params.sessionId ?? DEFAULT_CHAT_SESSION_ID;
  const cappedMessages = params.messages.slice(-50);
  const title = deriveSessionTitle(cappedMessages, params.context);
  const mergedContext: StoredSessionContext = {
    ...(params.context ?? {}),
    sessionTitle: title,
  };

  const session: StoredAgentSession = {
    id,
    userId,
    title,
    messages: cappedMessages,
    context: mergedContext,
    updatedAt: new Date().toISOString(),
  };

  getSessionMap().set(id, session);

  const supabase = getSupabaseClient();
  if (supabase) {
    const { error } = await supabase.from("agent_sessions").upsert(
      {
        id: session.id,
        user_id: userId,
        messages: session.messages,
        context: session.context,
        updated_at: session.updatedAt,
      },
      { onConflict: "id" }
    );
    if (error) {
      throw new Error(`Supabase agent_sessions upsert failed: ${error.message}`);
    }
  }

  return session;
}

export async function dbClearAgentSession(
  userId = DEFAULT_USER_ID,
  sessionId = DEFAULT_CHAT_SESSION_ID
): Promise<StoredAgentSession> {
  const hit = getSessionMap().get(sessionId);
  if (hit && hit.userId === userId) {
    getSessionMap().delete(sessionId);
  }
  const cleared = emptySession(userId, sessionId);

  const supabase = getSupabaseClient();
  if (supabase) {
    await supabase
      .from("agent_sessions")
      .delete()
      .eq("id", sessionId)
      .eq("user_id", userId);
  }

  return cleared;
}

/**
 * Transfers 100% of a guest's chat sessions to the authenticated member on login/register
 * so the user's open conversation and history are completely preserved.
 */
export async function dbTransferGuestSessions(guestId: string, userId: string): Promise<void> {
  if (!guestId || !guestId.startsWith("guest-") || guestId === userId) return;

  for (const session of getSessionMap().values()) {
    if (session.userId === guestId) {
      session.userId = userId;
    }
  }

  const supabase = getSupabaseClient();
  if (supabase) {
    await supabase
      .from("agent_sessions")
      .update({ user_id: userId })
      .eq("user_id", guestId);
  }
}
