"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ensureMfeBridgeReplay,
  type AgentMfeContext,
} from "@repo/ai-service-facade";
import { ChatbotPanel, SiteHeader } from "@repo/ui";
import { HostHomeContent } from "./HostHomeShell";
import styles from "./PersistentAppShell.module.css";

type MfeZoneKey = "home" | "shopping" | "builder" | "checkout" | "profile";
type RemoteZoneKey = Exclude<MfeZoneKey, "home">;

const REMOTE_ZONES: RemoteZoneKey[] = ["shopping", "builder", "checkout", "profile"];

function resolveZoneFromHref(href: string): MfeZoneKey {
  const path = href.split("?")[0] ?? "/";
  if (path.startsWith("/shopping")) return "shopping";
  if (path.startsWith("/builder")) return "builder";
  if (path.startsWith("/checkout")) return "checkout";
  if (path.startsWith("/profile")) return "profile";
  return "home";
}

function normalizeCleanHref(rawHref: string): string {
  try {
    const url = new URL(rawHref, "http://localhost:3000");
    const params = new URLSearchParams(url.search);
    params.delete("embed");
    const qs = params.toString();
    return qs ? `${url.pathname}?${qs}` : url.pathname;
  } catch {
    return "/";
  }
}

function toEmbedIframeSrc(cleanHref: string): string {
  try {
    const url = new URL(cleanHref, "http://localhost:3000");
    url.searchParams.set("embed", "1");
    return `${url.pathname}?${url.searchParams.toString()}`;
  } catch {
    return `${cleanHref}${cleanHref.includes("?") ? "&" : "?"}embed=1`;
  }
}

const ZONE_SEARCH_TAGS: Record<MfeZoneKey, string> = {
  home: "All Parts",
  shopping: "Parts",
  builder: "Builder",
  checkout: "Cart",
  profile: "Account",
};

export function PersistentAppShell() {
  const [activeHref, setActiveHref] = useState<string>("/");
  const [mountedZones, setMountedZones] = useState<Partial<Record<RemoteZoneKey, string>>>({});
  const [loadingZones, setLoadingZones] = useState<Partial<Record<RemoteZoneKey, boolean>>>({});
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [isChatOpen, setIsChatOpen] = useState<boolean>(true);
  const [liveZoneContext, setLiveZoneContext] = useState<AgentMfeContext>({
    currentZone: "home",
    pathname: "/",
  });

  const activeZone = useMemo(() => resolveZoneFromHref(activeHref), [activeHref]);

  const navigateToZone = useCallback((rawHref: string, pushHistory = true) => {
    const clean = normalizeCleanHref(rawHref);
    const targetZone = resolveZoneFromHref(clean);

    setActiveHref(clean);

    if (targetZone !== "home") {
      const embedSrc = toEmbedIframeSrc(clean);
      setMountedZones((prev) => {
        if (prev[targetZone] === embedSrc) {
          return prev;
        }
        setLoadingZones((lPrev) => ({ ...lPrev, [targetZone]: true }));
        return { ...prev, [targetZone]: embedSrc };
      });
    }

    setLiveZoneContext((prev) => ({
      ...prev,
      currentZone: targetZone,
      pathname: clean.split("?")[0] ?? clean,
    }));

    if (pushHistory && typeof window !== "undefined") {
      const current = window.location.pathname + window.location.search;
      if (current !== clean) {
        window.history.pushState({ coreforgeHref: clean }, "", clean);
      }
    }
  }, []);

  // Register global Persistent Shell router + Cross-MFE Bridge listeners (0 reload!)
  useEffect(() => {
    ensureMfeBridgeReplay();

    const win = window as unknown as {
      __coreforgeShellNavigate?: (targetHref: string) => void;
    };
    win.__coreforgeShellNavigate = (targetHref: string) => {
      navigateToZone(targetHref, true);
    };

    // Sync initial URL if user landed on a query route
    const initial = normalizeCleanHref(window.location.pathname + window.location.search);
    if (initial !== "/") {
      navigateToZone(initial, false);
    }

    const onPopState = () => {
      const next = normalizeCleanHref(window.location.pathname + window.location.search);
      navigateToZone(next, false);
    };

    const onMfeNavigate = (event: Event) => {
      const custom = event as CustomEvent<{ href?: string }>;
      if (typeof custom.detail?.href === "string") {
        navigateToZone(custom.detail.href, true);
      }
    };

    const onMfeContext = (event: Event) => {
      const custom = event as CustomEvent<AgentMfeContext>;
      if (custom.detail && typeof custom.detail === "object") {
        setLiveZoneContext((prev) => ({
          ...prev,
          ...custom.detail,
        }));
      }
    };

    window.addEventListener("popstate", onPopState);
    window.addEventListener("coreforge:mfe-navigate", onMfeNavigate);
    window.addEventListener("coreforge:mfe-context", onMfeContext);

    return () => {
      delete win.__coreforgeShellNavigate;
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("coreforge:mfe-navigate", onMfeNavigate);
      window.removeEventListener("coreforge:mfe-context", onMfeContext);
    };
  }, [navigateToZone]);

  const handleSearchSubmit = (value: string) => {
    const trimmed = value.trim();
    const target = trimmed ? `/shopping?q=${encodeURIComponent(trimmed)}` : "/shopping";
    navigateToZone(target, true);
  };

  return (
    <div className={styles.shell}>
      <SiteHeader
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onSearchSubmit={handleSearchSubmit}
        searchTag={ZONE_SEARCH_TAGS[activeZone]}
        isChatOpen={isChatOpen}
        onToggleChat={() => setIsChatOpen((o) => !o)}
        onLogoClick={() => navigateToZone("/", true)}
      />

      <div className={styles.workspace}>
        <div className={styles.viewport}>
          {activeZone !== "home" && loadingZones[activeZone] && (
            <div className={styles.zoneLoadingBar} aria-label="Loading micro-frontend zone" />
          )}

          {/* Zone 0: Host Home (kept mounted in DOM for instant 0ms back navigation) */}
          <div
            className={styles.homeWrap}
            style={{ display: activeZone === "home" ? "block" : "none" }}
          >
            <HostHomeContent
              searchQuery={searchQuery}
              onOpenChat={() => setIsChatOpen(true)}
            />
          </div>

          {/* Zones 1-4: Keep-Alive Same-Origin MFE Iframes — AI Agent stays 100% isolated & alive! */}
          {REMOTE_ZONES.map((zone) => {
            const src = mountedZones[zone];
            if (!src) return null;
            return (
              <iframe
                key={zone}
                src={src}
                title={`CoreForge ${zone} Micro-Frontend`}
                className={styles.mfeFrame}
                style={{ display: activeZone === zone ? "block" : "none" }}
                onLoad={() =>
                  setLoadingZones((prev) => ({
                    ...prev,
                    [zone]: false,
                  }))
                }
              />
            );
          })}
        </div>

        {/* Independent Persistent AI Agent MFE — NEVER unmounts when switching MFE zones! */}
        {isChatOpen && (
          <ChatbotPanel
            onClose={() => setIsChatOpen(false)}
            activeContext={liveZoneContext.viewedProductTitle ?? liveZoneContext.activeCategory}
            mfeContext={liveZoneContext}
            quickPrompts={[
              "Tư vấn PC gaming tầm 16 triệu chơi Valorant",
              "So sánh Ryzen 7 9800X3D vs Core Ultra 9",
              "Xem PC build sẵn dưới $1,500",
              "Kiểm tra tương thích & nguồn PSU",
            ]}
          />
        )}
      </div>
    </div>
  );
}
