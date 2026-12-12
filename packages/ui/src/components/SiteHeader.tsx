"use client";

import React from "react";
import styles from "./SiteHeader.module.css";

export interface SiteHeaderProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  searchTag?: string;
  cartCount?: number;
  isChatOpen: boolean;
  onToggleChat: () => void;
  onLogoClick?: () => void;
}

export function SiteHeader({
  searchQuery,
  onSearchChange,
  searchTag = "All Parts",
  cartCount = 0,
  isChatOpen,
  onToggleChat,
  onLogoClick,
}: SiteHeaderProps) {
  return (
    <>
      <header className={styles.headerWrapper}>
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

          <div className={styles.searchBar}>
            <span className={styles.sparkle}>✦</span>
            <input
              type="text"
              className={styles.searchInput}
              placeholder="Search. Enter keywords, model number, or socket..."
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
            />
            <span className={styles.searchTag}>{searchTag}</span>
            <button type="button" className={styles.searchBtn} aria-label="Search">
              🔍
            </button>
          </div>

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
            <a href="/profile" className={styles.iconBtn} aria-label="Account">
              👤
            </a>
            <a href="/checkout" className={styles.iconBtn} aria-label="Shopping Cart">
              🛒
              {cartCount > 0 && <span className={styles.cartBadge}>{cartCount}</span>}
            </a>
          </div>
        </div>

        <nav className={styles.subNav} aria-label="Primary categories">
          <a href="/" className={styles.subNavItem}>
            ☰ All Categories
          </a>
          <a href="/shopping" className={styles.subNavItem}>
            CPUs &amp; Processors
          </a>
          <span className={styles.subNavItem}>Build Tools &amp; Resources</span>
          <span className={styles.subNavItem}>New &amp; Trending</span>
          <span className={styles.subNavItem}>Shell Shocker</span>
          <span className={styles.subNavItem}>PC Builder</span>
          <span className={`${styles.subNavItem} ${styles.subNavBusiness}`}>
            FOR YOUR BUSINESS ▾
          </span>
        </nav>
      </header>

      <div className={styles.promoStrip}>
        🚚 <strong>Free Express Shipping</strong> on orders $99+ &nbsp;|&nbsp; Extended 30-Day
        Returns on all PC Components
      </div>
    </>
  );
}
