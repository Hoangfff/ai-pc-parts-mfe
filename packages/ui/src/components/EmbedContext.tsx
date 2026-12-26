"use client";

import { useEffect, useState } from "react";
import {
  broadcastMfeMessage,
  ensureMfeBridgeReplay,
  isEmbeddedInShell,
  type AgentMfeContext,
} from "@repo/ai-service-facade";

function getZonePrefix(pathname: string): string {
  if (pathname.startsWith("/shopping")) return "/shopping";
  if (pathname.startsWith("/builder")) return "/builder";
  if (pathname.startsWith("/checkout")) return "/checkout";
  if (pathname.startsWith("/profile")) return "/profile";
  return "/";
}

/**
 * Returns true when this MFE page is running inside the Persistent App Shell iframe (`?embed=1` or `window.self !== window.top`),
 * allowing each MFE to hide its own duplicate SiteHeader & ChatbotPanel while staying 100% functional standalone.
 */
export function useIsEmbeddedInShell(initialEmbedded = false): boolean {
  const [embedded, setEmbedded] = useState<boolean>(initialEmbedded);

  useEffect(() => {
    setEmbedded(initialEmbedded || isEmbeddedInShell());
  }, [initialEmbedded]);

  return embedded;
}

/**
 * Wires an embedded MFE zone into the Persistent App Shell via BroadcastChannel:
 * 1. Replays incoming cross-MFE events (agent-action, cart-updated, build-updated, auth-updated) into local window events.
 * 2. Publishes the active MFE's context (`AgentMfeContext`) up to the Persistent AI Agent (`Ask Celeste`).
 * 3. Intercepts cross-zone `<a href="...">` clicks so the outer Persistent Shell switches zones without reloading AI.
 */
export function useEmbeddedZoneSync(
  context: AgentMfeContext,
  initialEmbedded = false
): boolean {
  const embedded = useIsEmbeddedInShell(initialEmbedded);

  useEffect(() => {
    ensureMfeBridgeReplay();
  }, []);

  // Publish live page/product context to Persistent App Shell whenever it changes
  useEffect(() => {
    if (!embedded) return;
    broadcastMfeMessage("mfe-context", context);
  }, [
    embedded,
    context.currentZone,
    context.pathname,
    context.activeCategory,
    context.activeSubcategory,
    context.viewedProductId,
    context.viewedProductTitle,
    context.cartCount,
  ]);

  // Intercept cross-zone anchor clicks inside embedded iframe so Persistent Shell handles them smoothly
  useEffect(() => {
    if (!embedded) return;

    const onClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      const targetEl = event.target as HTMLElement | null;
      const anchor = targetEl?.closest("a");
      if (!anchor) return;

      const rawHref = anchor.getAttribute("href");
      if (
        !rawHref ||
        rawHref.startsWith("#") ||
        rawHref.startsWith("mailto:") ||
        rawHref.startsWith("tel:") ||
        anchor.target === "_blank" ||
        anchor.hasAttribute("download")
      ) {
        return;
      }

      try {
        const dest = new URL(anchor.href, window.location.origin);
        if (dest.origin !== window.location.origin) return;

        const currentZone = getZonePrefix(window.location.pathname);
        const targetZone = getZonePrefix(dest.pathname);

        // If crossing to another MFE Zone (e.g. /shopping -> / or /checkout -> /profile), delegate to Persistent Shell!
        if (targetZone !== currentZone) {
          event.preventDefault();
          event.stopPropagation();
          const cleanSearch = new URLSearchParams(dest.search);
          cleanSearch.delete("embed");
          const qs = cleanSearch.toString();
          broadcastMfeMessage("mfe-navigate", {
            href: qs ? `${dest.pathname}?${qs}` : dest.pathname,
          });
        }
      } catch {
        // ignore malformed href
      }
    };

    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [embedded]);

  return embedded;
}
