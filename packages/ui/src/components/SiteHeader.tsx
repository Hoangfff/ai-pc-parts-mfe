"use client";

import React, { useEffect, useState } from "react";
import { ensureMfeBridgeReplay } from "@repo/ai-service-facade";
import {
  AUTH_UPDATED_EVENT,
  fetchAuthMe,
  fetchCart,
  logoutApi,
  type AuthSessionSnapshot,
} from "@repo/core-shared";
import { AuthModal } from "./AuthModal";
import { NavigationProgress, navigateWithProgress } from "./NavigationProgress";
import styles from "./SiteHeader.module.css";

export interface SiteHeaderProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onSearchSubmit?: (value: string) => void;
  searchTag?: string;
  cartCount?: number;
  isChatOpen: boolean;
  onToggleChat: () => void;
  onLogoClick?: () => void;
}

export function SiteHeader({
  searchQuery,
  onSearchChange,
  onSearchSubmit,
  searchTag = "All Parts",
  cartCount,
  isChatOpen,
  onToggleChat,
  onLogoClick,
}: SiteHeaderProps) {
  const [liveCartCount, setLiveCartCount] = useState<number>(cartCount ?? 0);
  const [auth, setAuth] = useState<AuthSessionSnapshot>({
    authenticated: false,
    user: null,
  });
  const [authModalOpen, setAuthModalOpen] = useState(false);

  useEffect(() => {
    if (typeof cartCount === "number") {
      setLiveCartCount(cartCount);
    }
  }, [cartCount]);

  useEffect(() => {
    let active = true;
    ensureMfeBridgeReplay();
    fetchCart()
      .then((data) => {
        if (active && typeof data.totalCount === "number") {
          setLiveCartCount(data.totalCount);
        }
      })
      .catch(() => {
        // ignore offline initial fetch
      });

    fetchAuthMe()
      .then((session) => {
        if (active) setAuth(session);
      })
      .catch(() => {
        // ignore offline auth fetch
      });

    const onCartUpdated = (event: Event) => {
      const custom = event as CustomEvent<{ totalCount?: number }>;
      if (typeof custom.detail?.totalCount === "number") {
        setLiveCartCount(custom.detail.totalCount);
      }
    };

    const onAuthUpdated = (event: Event) => {
      const custom = event as CustomEvent<AuthSessionSnapshot>;
      if (custom.detail) {
        setAuth(custom.detail);
      }
    };

    window.addEventListener("coreforge:cart-updated", onCartUpdated);
    window.addEventListener(AUTH_UPDATED_EVENT, onAuthUpdated);
    return () => {
      active = false;
      window.removeEventListener("coreforge:cart-updated", onCartUpdated);
      window.removeEventListener(AUTH_UPDATED_EVENT, onAuthUpdated);
    };
  }, []);

  const handleSubmitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (onSearchSubmit) {
      onSearchSubmit(searchQuery);
      return;
    }
    const trimmed = searchQuery.trim();
    const target = trimmed ? `/shopping?q=${encodeURIComponent(trimmed)}` : "/shopping";
    navigateWithProgress(target);
  };

  return (
    <>
      <NavigationProgress />
      <header className={`${styles.headerWrapper} ${isChatOpen ? styles.headerShifted : ""}`}>
        <div className={styles.topBar}>
          <a
            href="/"
            className={styles.logo}
            onClick={(e) => {
              if (onLogoClick) {
                e.preventDefault();
                onLogoClick();
              }
            }}
          >
            <div className={styles.logoBadge}>CF</div>
            <div className={styles.logoText}>
              CORE<span>FORGE</span>
            </div>
          </a>

          <form className={styles.searchBar} onSubmit={handleSubmitSearch}>
            <span className={styles.sparkle}>✦</span>
            <input
              type="text"
              className={styles.searchInput}
              placeholder="Search. Enter keywords, model number, or socket..."
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
            />
            <span className={styles.searchTag}>{searchTag}</span>
            <button type="submit" className={styles.searchBtn} aria-label="Search">
              🔍
            </button>
          </form>

          <button
            type="button"
            className={styles.aiTrigger}
            onClick={onToggleChat}
            aria-pressed={isChatOpen}
          >
            <span className={styles.sparkle}>✦</span>
            <span>
              Shop with <span className={styles.aiTriggerHighlight}>CELESTE</span>
            </span>
          </button>

          <div className={styles.utilities}>
            {auth.authenticated && auth.user ? (
              <div className={styles.authGroup}>
                <a
                  href="/profile"
                  className={styles.memberPill}
                  title={`Tài khoản: ${auth.user.name} (${auth.user.email})`}
                >
                  <span className={styles.memberAvatar}>{auth.user.avatarInitials}</span>
                  <span className={styles.memberName}>{auth.user.name}</span>
                </a>
                <button
                  type="button"
                  className={styles.logoutBtn}
                  onClick={() => void logoutApi()}
                  title="Đăng xuất về chế độ Khách"
                >
                  Thoát
                </button>
              </div>
            ) : (
              <button
                type="button"
                className={styles.guestAuthBtn}
                onClick={() => setAuthModalOpen(true)}
                title="Đang dùng chế độ Khách — bấm để Đăng nhập hoặc Đăng ký"
              >
                <span>👤</span>
                <span>Khách • Đăng nhập</span>
              </button>
            )}
            <a
              href="/checkout"
              className={styles.cartPillBtn}
              aria-label="Shopping Cart and Checkout"
              title="Cart & Checkout"
            >
              <span>🛒</span>
              <span className={styles.cartPillLabel}>Cart</span>
              {liveCartCount > 0 && <span className={styles.cartBadgeInline}>{liveCartCount}</span>}
            </a>
          </div>
        </div>

        <nav className={styles.subNav} aria-label="Primary categories">
          <a href="/" className={styles.subNavItem}>
            ☰ All Categories
          </a>
          <a href="/shopping?category=cpus" className={styles.subNavItem}>
            CPUs &amp; Processors
          </a>
          <a href="/shopping?category=gpus" className={styles.subNavItem}>
            Graphics Cards
          </a>
          <a href="/shopping?category=motherboards" className={styles.subNavItem}>
            Motherboards
          </a>
          <a href="/shopping?category=memory" className={styles.subNavItem}>
            Memory (RAM)
          </a>
          <a href="/shopping?category=storage" className={styles.subNavItem}>
            Storage &amp; SSDs
          </a>
          <a href="/builder" className={`${styles.subNavItem} ${styles.subNavBusiness}`}>
            ✦ AI PC Builder ▸
          </a>
        </nav>
      </header>

      <div className={`${styles.promoStrip} ${isChatOpen ? styles.headerShifted : ""}`}>
        🚚 <strong>Free Express Shipping</strong> on orders $99+ &nbsp;|&nbsp; Extended 30-Day
        Returns on all PC Components
      </div>

      <AuthModal isOpen={authModalOpen} onClose={() => setAuthModalOpen(false)} />
    </>
  );
}
