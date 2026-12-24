import type { AgentMfeContext } from "../ai/system-prompt";
import { getSupabaseClient } from "./supabase-client";

const DEFAULT_USER_ID = "default-user";
const DEFAULT_SESSION_ID = "celeste-default-session";

export interface StoredAgentSession {
  id: string;
  messages: unknown[];
  context: AgentMfeContext;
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

function emptySession(sessionId: string): StoredAgentSession {
  return {
    id: sessionId,
    messages: [],
    context: {},
    updatedAt: new Date().toISOString(),
  };
}

export async function dbGetAgentSession(
  sessionId = DEFAULT_SESSION_ID
): Promise<StoredAgentSession> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return getSessionMap().get(sessionId) ?? emptySession(sessionId);
  }

  const { data, error } = await supabase
    .from("agent_sessions")
    .select("*")
    .eq("id", sessionId)
    .eq("user_id", DEFAULT_USER_ID)
    .maybeSingle();

  if (error || !data) {
    return getSessionMap().get(sessionId) ?? emptySession(sessionId);
  }

  return {
    id: String(data.id),
    messages: Array.isArray(data.messages) ? data.messages : [],
    context: (data.context ?? {}) as AgentMfeContext,
    updatedAt: String(data.updated_at ?? new Date().toISOString()),
  };
}

export async function dbSaveAgentSession(params: {
  sessionId?: string;
  messages: unknown[];
  context?: AgentMfeContext;
}): Promise<StoredAgentSession> {
  const id = params.sessionId ?? DEFAULT_SESSION_ID;
  const session: StoredAgentSession = {
    id,
    messages: params.messages.slice(-50), // cap stored history to latest 50 messages
    context: params.context ?? {},
    updatedAt: new Date().toISOString(),
  };

  getSessionMap().set(id, session);

  const supabase = getSupabaseClient();
  if (supabase) {
    const { error } = await supabase.from("agent_sessions").upsert(
      {
        id: session.id,
        user_id: DEFAULT_USER_ID,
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
  sessionId = DEFAULT_SESSION_ID
): Promise<StoredAgentSession> {
  const cleared = emptySession(sessionId);
  getSessionMap().set(sessionId, cleared);

  const supabase = getSupabaseClient();
  if (supabase) {
    await supabase
      .from("agent_sessions")
      .delete()
      .eq("id", sessionId)
      .eq("user_id", DEFAULT_USER_ID);
  }

  return cleared;
}
