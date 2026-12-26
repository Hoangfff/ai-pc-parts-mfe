"use client";

export const MFE_BRIDGE_CHANNEL = "coreforge-mfe-bridge";

export type MfeBridgeMessageType =
  | "product-hover"
  | "agent-action"
  | "cart-updated"
  | "build-updated"
  | "auth-updated"
  | "mfe-navigate"
  | "mfe-context"
  | "mfe-ping-ready";

export interface MfeBridgeEnvelope<T = unknown> {
  senderId: string;
  type: MfeBridgeMessageType;
  payload: T;
  timestamp: number;
}

const FRAME_SENDER_ID =
  typeof window !== "undefined"
    ? `frame-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    : "ssr";

let sharedChannel: BroadcastChannel | null = null;
let bridgeInitialized = false;

function getBridgeChannel(): BroadcastChannel | null {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") {
    return null;
  }
  if (!sharedChannel) {
    sharedChannel = new BroadcastChannel(MFE_BRIDGE_CHANNEL);
  }
  return sharedChannel;
}

export function isEmbeddedInShell(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (window.self !== window.top) return true;
    const params = new URLSearchParams(window.location.search);
    return params.get("embed") === "1";
  } catch {
    return true;
  }
}

export function broadcastMfeMessage<T = unknown>(
  type: MfeBridgeMessageType,
  payload: T
): void {
  const channel = getBridgeChannel();
  if (!channel) return;
  const envelope: MfeBridgeEnvelope<T> = {
    senderId: FRAME_SENDER_ID,
    type,
    payload,
    timestamp: Date.now(),
  };
  try {
    channel.postMessage(envelope);
  } catch {
    // ignore closed channel
  }
}

export function subscribeMfeBridge(
  handler: (envelope: MfeBridgeEnvelope) => void
): () => void {
  const channel = getBridgeChannel();
  if (!channel) return () => {};
  const listener = (event: MessageEvent) => {
    const data = event.data as MfeBridgeEnvelope | null;
    if (!data || typeof data !== "object" || data.senderId === FRAME_SENDER_ID) {
      return;
    }
    handler(data);
  };
  channel.addEventListener("message", listener);
  return () => channel.removeEventListener("message", listener);
}

/**
 * Ensures incoming BroadcastChannel messages from peer MFE frames / Persistent Shell
 * are automatically replayed onto local `window` CustomEvents so existing listeners
 * (`useProductHoverInsight`, `subscribeAgentAction`, `SiteHeader`, `usePcBuilder`) work transparently.
 */
export function ensureMfeBridgeReplay(): void {
  if (bridgeInitialized || typeof window === "undefined") return;
  bridgeInitialized = true;

  subscribeMfeBridge((envelope) => {
    switch (envelope.type) {
      case "product-hover":
        window.dispatchEvent(
          new CustomEvent("coreforge:product-hover", {
            detail: envelope.payload,
          })
        );
        break;
      case "agent-action":
        window.dispatchEvent(
          new CustomEvent("coreforge:agent-action", {
            detail: envelope.payload,
          })
        );
        break;
      case "cart-updated":
        window.dispatchEvent(
          new CustomEvent("coreforge:cart-updated", {
            detail: envelope.payload,
          })
        );
        break;
      case "build-updated":
        window.dispatchEvent(
          new CustomEvent("coreforge:build-updated", {
            detail: envelope.payload,
          })
        );
        break;
      case "auth-updated":
        window.dispatchEvent(
          new CustomEvent("coreforge:auth-updated", {
            detail: envelope.payload,
          })
        );
        break;
      case "mfe-navigate":
        window.dispatchEvent(
          new CustomEvent("coreforge:mfe-navigate", {
            detail: envelope.payload,
          })
        );
        break;
      case "mfe-context":
        window.dispatchEvent(
          new CustomEvent("coreforge:mfe-context", {
            detail: envelope.payload,
          })
        );
        break;
      default:
        break;
    }
  });
}

export function requestZoneNavigation(href: string): boolean {
  if (typeof window === "undefined") return false;
  const globalShell = window as unknown as {
    __coreforgeShellNavigate?: (targetHref: string) => void;
  };
  if (typeof globalShell.__coreforgeShellNavigate === "function") {
    globalShell.__coreforgeShellNavigate(href);
    return true;
  }
  if (isEmbeddedInShell()) {
    broadcastMfeMessage("mfe-navigate", { href });
    return true;
  }
  return false;
}
