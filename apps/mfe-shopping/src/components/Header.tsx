"use client";

import React from "react";
import styles from "./Header.module.css";

interface HeaderProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  cartCount: number;
  isChatOpen: boolean;
  onToggleChat: () => void;
  onLogoClick: () => void;
}

export function Header({
  searchQuery,
  onSearchChange,
  cartCount,
  isChatOpen,
  onToggleChat,
  onLogoClick,
}: HeaderProps) {
  return (
    <>
      <header className={styles.headerWrapper}>
        <div className={styles.topBar}>
          <div className={styles.logo} onClick={onLogoClick} role="button" tabIndex={0}>
            <div className={styles.logoBadge}>CF</div>
            <div className={styles.logoText}>
              CORE<span>FORGE</span>
            </div>
          </div>

          <div className={styles.searchBar}>
            <span className={styles.sparkle}>✦</span>
            <input
              type="text"
              className={styles.searchInput}
              placeholder="Search. Enter keywords, model number, or socket..."
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
            />
            <span className={styles.searchTag}>CPU</span>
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
            <button type="button" className={styles.iconBtn} aria-label="Help">
              ?
            </button>
            <button type="button" className={styles.iconBtn} aria-label="Account">
              👤
            </button>
            <button type="button" className={styles.iconBtn} aria-label="Shopping Cart">
              🛒
              {cartCount > 0 && <span className={styles.cartBadge}>{cartCount}</span>}
            </button>
          </div>
        </div>

        <nav className={styles.subNav} aria-label="Primary categories">
          <span className={styles.subNavItem}>☰ All Categories</span>
          <span className={styles.subNavItem}>Build Tools & Resources</span>
          <span className={styles.subNavItem}>New & Trending</span>
          <span className={styles.subNavItem}>Offers for You</span>
          <span className={styles.subNavItem}>Shell Shocker</span>
          <span className={styles.subNavItem}>PC Builder</span>
          <span className={`${styles.subNavItem} ${styles.subNavBusiness}`}>
            FOR YOUR BUSINESS ▾
          </span>
        </nav>
      </header>

      <div className={styles.promoStrip}>
        🚚 <strong>Free Express Shipping</strong> on orders $99+ &nbsp;|&nbsp; Extended 30-Day
        Returns on all Desktop CPUs
      </div>
    </>
  );
}
