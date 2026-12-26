import type { AuthSessionSnapshot } from "./types";

export const GUEST_ID_STORAGE_KEY = "coreforge_guest_id";
export const AUTH_UPDATED_EVENT = "coreforge:auth-updated";

function generateGuestId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `guest-${Date.now()}-${rand}`;
}

/**
 * Returns an ephemeral per-tab Guest ID stored in sessionStorage.
 * Closing the browser/tab clears sessionStorage automatically so guests leave no trace.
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

export function getIdentityHeaders(): Record<string, string> {
  if (typeof window === "undefined") return {};
  return {
    "X-CoreForge-Guest-Id": getOrCreateGuestId(),
  };
}

export function notifyAuthUpdated(snapshot: AuthSessionSnapshot): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent<AuthSessionSnapshot>(AUTH_UPDATED_EVENT, { detail: snapshot }));
  }
}
