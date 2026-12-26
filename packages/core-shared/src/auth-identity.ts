import type { AuthSessionSnapshot } from "./types";

export const GUEST_ID_STORAGE_KEY = "coreforge_guest_id";
export const ACTIVE_CHAT_SESSION_STORAGE_KEY = "coreforge_active_session_id";
export const AUTH_UPDATED_EVENT = "coreforge:auth-updated";
export const DEFAULT_CHAT_SESSION_ID = "celeste-default-session";

const MFE_BRIDGE_CHANNEL = "coreforge-mfe-bridge";
const IDENTITY_SENDER_ID =
  typeof window !== "undefined"
    ? `ident-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    : "ssr";

function generateGuestId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `guest-${Date.now()}-${rand}`;
}

export function generateChatSessionId(): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `celeste-${Date.now()}-${rand}`;
}

/**
 * Ephemeral per-tab Guest ID stored in sessionStorage.
 * Shared automatically across same-origin MFE iframes inside the same tab,
 * isolated across incognito/separate tabs, and automatically wiped when the tab/browser closes.
 */
export function getOrCreateGuestId(): string {
  if (typeof window === "undefined") return "guest-ssr";
  try {
    const existing = window.sessionStorage.getItem(GUEST_ID_STORAGE_KEY);
    if (existing && existing.startsWith("guest-")) {
      return existing;
    }
    const created = generateGuestId();
    window.sessionStorage.setItem(GUEST_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return generateGuestId();
  }
}

export function resetGuestId(): string {
  const next = generateGuestId();
  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.setItem(GUEST_ID_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }
  return next;
}

export function getActiveChatSessionId(): string {
  if (typeof window === "undefined") return DEFAULT_CHAT_SESSION_ID;
  try {
    const inSession = window.sessionStorage.getItem(ACTIVE_CHAT_SESSION_STORAGE_KEY);
    if (inSession && inSession.trim()) return inSession.trim();
    const created = generateChatSessionId();
    window.sessionStorage.setItem(ACTIVE_CHAT_SESSION_STORAGE_KEY, created);
    return created;
  } catch {
    return DEFAULT_CHAT_SESSION_ID;
  }
}

export function setActiveChatSessionId(sessionId: string): void {
  if (typeof window === "undefined" || !sessionId.trim()) return;
  try {
    window.sessionStorage.setItem(ACTIVE_CHAT_SESSION_STORAGE_KEY, sessionId.trim());
  } catch {
    // ignore storage errors
  }
}

export function getIdentityHeaders(overrideSessionId?: string): Record<string, string> {
  if (typeof window === "undefined") return {};
  return {
    "X-CoreForge-Guest-Id": getOrCreateGuestId(),
    "X-CoreForge-Session-Id": overrideSessionId?.trim() || getActiveChatSessionId(),
  };
}

export function notifyAuthUpdated(snapshot: AuthSessionSnapshot): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<AuthSessionSnapshot>(AUTH_UPDATED_EVENT, { detail: snapshot }));
  if (typeof BroadcastChannel !== "undefined") {
    try {
      const ch = new BroadcastChannel(MFE_BRIDGE_CHANNEL);
      ch.postMessage({
        senderId: IDENTITY_SENDER_ID,
        type: "auth-updated",
        payload: snapshot,
        timestamp: Date.now(),
      });
      ch.close();
    } catch {
      // ignore BroadcastChannel restrictions
    }
  }
}
