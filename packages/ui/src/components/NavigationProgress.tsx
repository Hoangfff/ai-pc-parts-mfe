"use client";

import React, { useEffect, useRef, useState } from "react";
import { requestZoneNavigation } from "@repo/ai-service-facade";
import styles from "./NavigationProgress.module.css";

const NAV_START_EVENT = "coreforge:nav-start";
const NAV_DONE_EVENT = "coreforge:nav-done";
const NAV_SESSION_KEY = "coreforge_nav_pending";

export function startNavigationProgress(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(NAV_SESSION_KEY, String(Date.now()));
  } catch {
    // ignore sessionStorage restrictions
  }
  window.dispatchEvent(new CustomEvent(NAV_START_EVENT));
}

export function doneNavigationProgress(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(NAV_SESSION_KEY);
  } catch {
    // ignore
  }
  window.dispatchEvent(new CustomEvent(NAV_DONE_EVENT));
}

export function navigateWithProgress(href: string): void {
  if (typeof window === "undefined") return;
  if (requestZoneNavigation(href)) {
    return;
  }
  const target = new URL(href, window.location.origin);
  const isSameUrl =
    target.pathname === window.location.pathname && target.search === window.location.search;
  if (!isSameUrl) {
    startNavigationProgress();
  }
  window.location.assign(target.toString());
}

export function NavigationProgress() {
  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);
  const trickleRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const hideTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastUrlRef = useRef<string>("");

  useEffect(() => {
    lastUrlRef.current = window.location.pathname + window.location.search;

    const clearTimers = () => {
      if (trickleRef.current) {
        clearInterval(trickleRef.current);
        trickleRef.current = null;
      }
      if (hideTimeoutRef.current) {
        clearTimeout(hideTimeoutRef.current);
        hideTimeoutRef.current = null;
      }
    };

    const begin = (initialWidth = 22) => {
      clearTimers();
      setVisible(true);
      setProgress(initialWidth);
      trickleRef.current = setInterval(() => {
        setProgress((prev) => {
          if (prev >= 88) return prev;
          const step = prev < 50 ? 11 : prev < 75 ? 5 : 1.5;
          return Math.min(88, prev + step);
        });
      }, 180);
    };

    const complete = () => {
      clearTimers();
      try {
        window.sessionStorage.removeItem(NAV_SESSION_KEY);
      } catch {
        // ignore
      }
      setProgress(100);
      hideTimeoutRef.current = setTimeout(() => {
        setVisible(false);
        setProgress(0);
      }, 240);
    };

    // Complete cross-zone navigation that started on previous page
    try {
      const pendingTs = Number(window.sessionStorage.getItem(NAV_SESSION_KEY) ?? "0");
      if (pendingTs && Date.now() - pendingTs < 15000) {
        setVisible(true);
        setProgress(86);
        requestAnimationFrame(() => complete());
      }
    } catch {
      // ignore
    }

    const onStart = () => begin(22);
    const onDone = () => complete();

    const onDocumentClick = (event: MouseEvent) => {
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
        const nextPathAndQuery = dest.pathname + dest.search;

        // If Persistent App Shell is active in this window, intercept all internal zone links smoothly (0 reload!)
        const globalShell = window as unknown as {
          __coreforgeShellNavigate?: (targetHref: string) => void;
        };
        if (typeof globalShell.__coreforgeShellNavigate === "function") {
          event.preventDefault();
          globalShell.__coreforgeShellNavigate(nextPathAndQuery);
          return;
        }

        const currentPathAndQuery = window.location.pathname + window.location.search;
        if (nextPathAndQuery !== currentPathAndQuery) {
          startNavigationProgress();
        }
      } catch {
        // ignore malformed href
      }
    };

    const checkUrlChanged = () => {
      const nowUrl = window.location.pathname + window.location.search;
      if (nowUrl !== lastUrlRef.current) {
        lastUrlRef.current = nowUrl;
        complete();
      }
    };

    const origPushState = window.history.pushState;
    const origReplaceState = window.history.replaceState;

    window.history.pushState = function (...args) {
      const res = origPushState.apply(this, args);
      checkUrlChanged();
      return res;
    };

    window.history.replaceState = function (...args) {
      const res = origReplaceState.apply(this, args);
      checkUrlChanged();
      return res;
    };

    window.addEventListener(NAV_START_EVENT, onStart);
    window.addEventListener(NAV_DONE_EVENT, onDone);
    window.addEventListener("popstate", checkUrlChanged);
    document.addEventListener("click", onDocumentClick, true);

    return () => {
      clearTimers();
      window.history.pushState = origPushState;
      window.history.replaceState = origReplaceState;
      window.removeEventListener(NAV_START_EVENT, onStart);
      window.removeEventListener(NAV_DONE_EVENT, onDone);
      window.removeEventListener("popstate", checkUrlChanged);
      document.removeEventListener("click", onDocumentClick, true);
    };
  }, []);

  return (
    <div
      className={`${styles.container} ${visible ? styles.visible : ""}`}
      role="progressbar"
      aria-hidden={!visible}
      aria-valuenow={Math.round(progress)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className={styles.bar} style={{ width: `${progress}%` }}>
        <div className={styles.peg} />
      </div>
    </div>
  );
}
