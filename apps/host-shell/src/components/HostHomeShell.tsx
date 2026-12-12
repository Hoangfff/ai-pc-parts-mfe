"use client";

import React, { useMemo, useState } from "react";
import { Badge, Button, ChatbotPanel, SiteHeader } from "@repo/ui";
import { PC_COMPONENT_CATEGORIES } from "../data/categories";
import styles from "./HostHomeShell.module.css";

export function HostHomeShell() {
  const [searchQuery, setSearchQuery] = useState("");
  const [isChatOpen, setIsChatOpen] = useState(true);

  const filteredCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return PC_COMPONENT_CATEGORIES;
    return PC_COMPONENT_CATEGORIES.filter(
      (cat) =>
        cat.title.toLowerCase().includes(q) ||
        cat.description.toLowerCase().includes(q) ||
        cat.subcategories.some((sub) => sub.label.toLowerCase().includes(q))
    );
  }, [searchQuery]);

  return (
    <div className={styles.shell}>
      <SiteHeader
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchTag="All Parts"
        cartCount={1}
        isChatOpen={isChatOpen}
        onToggleChat={() => setIsChatOpen((o) => !o)}
      />

      <div className={styles.workspace}>
        <main className={styles.mainContent}>
          <section className={styles.hero}>
            <div className={styles.heroText}>
              <span className={styles.heroEyebrow}>✦ CoreForge PC Components</span>
              <h1 className={styles.heroTitle}>
                Build Your Next Rig with AI-Verified Compatibility
              </h1>
              <p className={styles.heroSubtitle}>
                Browse desktop &amp; server CPUs, next-gen GPUs, DDR5 memory, and Gen5 NVMe
                storage—or ask Celeste to spec a complete build.
              </p>
            </div>
            <div className={styles.heroActions}>
              <a href="/shopping">
                <Button variant="accent" size="lg" pill>
                  Shop Desktop CPUs ▸
                </Button>
              </a>
              <Button
                variant="outline"
                size="lg"
                pill
                onClick={() => setIsChatOpen(true)}
                style={{ borderColor: "var(--color-accent)", color: "var(--text-primary)" }}
              >
                ✦ Ask Celeste
              </Button>
            </div>
          </section>

          <section>
            <div className={styles.sectionHeader}>
              <h2 className={styles.sectionTitle}>Shop by PC Component Category</h2>
              <a href="/shopping" className={styles.sectionLink}>
                View All Products ▸
              </a>
            </div>

            <div className={styles.categoryGrid} style={{ marginTop: "1rem" }}>
              {filteredCategories.map((category) => (
                <article key={category.id} className={styles.categoryCard}>
                  <div className={styles.cardTop}>
                    <div className={styles.cardTitleGroup}>
                      <div className={styles.iconBox}>{category.icon}</div>
                      <div>
                        <h3 className={styles.cardTitle}>{category.title}</h3>
                        <span className={styles.itemCount}>{category.itemCount}</span>
                      </div>
                    </div>
                  </div>

                  <p className={styles.cardDesc}>{category.description}</p>

                  <ul className={styles.subList}>
                    {category.subcategories.map((sub) => (
                      <li key={sub.label}>
                        <a href={sub.href} className={styles.subLink}>
                          <span>{sub.label}</span>
                          <span style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem" }}>
                            {sub.badge && <Badge variant="accent">{sub.badge}</Badge>}
                            <span className={styles.subArrow}>▸</span>
                          </span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </section>
        </main>

        {isChatOpen && (
          <ChatbotPanel
            onClose={() => setIsChatOpen(false)}
            quickPrompts={[
              "Best CPU for 1440p",
              "Intel vs AMD",
              "Build under $1,500",
              "Check compatibility",
            ]}
          />
        )}
      </div>
    </div>
  );
}
