"use client";

import React, { useMemo, useState } from "react";
import { Badge, Button, ChatbotPanel, SiteHeader } from "@repo/ui";
import { useHomeCatalog } from "../hooks/useHomeCatalog";
import styles from "./HostHomeShell.module.css";

export function HostHomeShell() {
  const [searchQuery, setSearchQuery] = useState("");
  const [isChatOpen, setIsChatOpen] = useState(true);
  const { categories, isLoadingCategories, error } = useHomeCatalog();

  const filteredCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter(
      (cat) =>
        cat.title.toLowerCase().includes(q) ||
        cat.description.toLowerCase().includes(q) ||
        cat.subcategories.some(
          (sub) =>
            sub.label.toLowerCase().includes(q) ||
            sub.items.some((item) => item.title.toLowerCase().includes(q))
        )
    );
  }, [categories, searchQuery]);

  return (
    <div className={styles.shell}>
      <SiteHeader
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchTag="All Parts"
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
              <a href="/shopping?category=cpus&sub=intel-desktop">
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

            {error && (
              <div
                style={{
                  marginTop: "1rem",
                  padding: "1rem",
                  borderRadius: "var(--radius-md)",
                  border: "1px solid var(--color-danger)",
                  color: "var(--text-primary)",
                }}
              >
                Could not load categories: {error}
              </div>
            )}

            {isLoadingCategories ? (
              <div className={styles.categoryGrid} style={{ marginTop: "1rem" }}>
                {Array.from({ length: 8 }).map((_, idx) => (
                  <div key={idx} className={styles.skeletonCard} />
                ))}
              </div>
            ) : (
              <div className={styles.categoryGrid} style={{ marginTop: "1rem" }}>
                {filteredCategories.map((category) => {
                  const totalLoadedItems = category.subcategories.reduce(
                    (sum, s) => sum + s.items.length,
                    0
                  );
                  const allSubsLoaded =
                    !category.isLoadingSubs &&
                    category.subcategories.every((s) => !s.isLoadingItems);

                  return (
                    <article key={category.id} className={styles.categoryCard}>
                      <div className={styles.cardTop}>
                        <div className={styles.cardTitleGroup}>
                          <div className={styles.iconBox}>{category.icon}</div>
                          <div>
                            <a
                              href={`/shopping?category=${encodeURIComponent(category.id)}`}
                              className={styles.cardTitleLink}
                            >
                              <h3 className={styles.cardTitle}>{category.title}</h3>
                            </a>
                            <span className={styles.itemCount}>
                              {allSubsLoaded
                                ? `${totalLoadedItems} product lines`
                                : "Fetching inventory..."}
                            </span>
                          </div>
                        </div>
                      </div>

                      <p className={styles.cardDesc}>{category.description}</p>

                      <ul className={styles.subList}>
                        {category.isLoadingSubs
                          ? Array.from({ length: 3 }).map((_, idx) => (
                              <li key={idx} className={styles.skeletonRow} />
                            ))
                          : category.subcategories.map((sub) => (
                              <li key={sub.id}>
                                <a
                                  href={`/shopping?category=${encodeURIComponent(
                                    category.id
                                  )}&sub=${encodeURIComponent(sub.id)}`}
                                  className={styles.subLink}
                                >
                                  <div className={styles.subLabelCol}>
                                    <span>{sub.label}</span>
                                    <span className={styles.subMeta}>
                                      {sub.isLoadingItems ? (
                                        "Loading items..."
                                      ) : (
                                        <>
                                          {sub.items.length}{" "}
                                          {sub.items.length === 1 ? "item" : "items"}
                                          {sub.minPrice !== null && (
                                            <>
                                              {" "}
                                              •{" "}
                                              <span className={styles.subPrice}>
                                                from ${sub.minPrice.toFixed(2)}
                                              </span>
                                            </>
                                          )}
                                        </>
                                      )}
                                    </span>
                                  </div>
                                  <span
                                    style={{
                                      display: "inline-flex",
                                      alignItems: "center",
                                      gap: "0.4rem",
                                      flexShrink: 0,
                                    }}
                                  >
                                    {sub.badge && <Badge variant="accent">{sub.badge}</Badge>}
                                    <span className={styles.subArrow}>▸</span>
                                  </span>
                                </a>
                              </li>
                            ))}
                      </ul>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </main>

        {isChatOpen && (
          <ChatbotPanel
            onClose={() => setIsChatOpen(false)}
            mfeContext={{ currentZone: "home", pathname: "/" }}
            quickPrompts={[
              "Tư vấn PC gaming tầm $1,200",
              "So sánh Ryzen 7 9800X3D vs Core Ultra 9",
              "Xem PC build sẵn dưới $1,500",
              "Kiểm tra tương thích & PSU",
            ]}
          />
        )}
      </div>
    </div>
  );
}
