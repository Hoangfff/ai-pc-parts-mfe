"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, ChatbotPanel, SiteHeader } from "@repo/ui";
import { DEFAULT_PROFILE, loadProfile, saveProfile, type UserProfile } from "../data/profile";
import styles from "./Profile.module.css";

export function EditProfileView() {
  const router = useRouter();
  const [form, setForm] = useState<UserProfile>(DEFAULT_PROFILE);
  const [searchQuery, setSearchQuery] = useState("");
  const [isChatOpen, setIsChatOpen] = useState(true);

  useEffect(() => {
    setForm(loadProfile());
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const initials = form.name
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("");

    saveProfile({
      ...form,
      avatarInitials: initials || DEFAULT_PROFILE.avatarInitials,
    });
    router.back();
  };

  return (
    <div className={styles.shell}>
      <SiteHeader
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchTag="Account"
        cartCount={1}
        isChatOpen={isChatOpen}
        onToggleChat={() => setIsChatOpen((o) => !o)}
      />

      <div className={styles.workspace}>
        <main className={styles.mainContent}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <h1 style={{ margin: 0, fontSize: "1.45rem", fontWeight: 800 }}>
              Edit Profile &amp; Payment Info
            </h1>
            <a href="/profile" style={{ fontSize: "0.85rem", color: "var(--color-accent)" }}>
              ← Back to Profile
            </a>
          </div>

          <form onSubmit={handleSubmit} className={styles.card}>
            <h2 className={styles.cardTitle}>Personal Information</h2>
            <div className={styles.formGrid}>
              <label className={`${styles.fieldLabel} ${styles.fieldFull}`}>
                Full Name
                <input
                  className={styles.input}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                />
              </label>

              <label className={styles.fieldLabel}>
                Email Address
                <input
                  type="email"
                  className={styles.input}
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  required
                />
              </label>

              <label className={styles.fieldLabel}>
                Phone Number
                <input
                  className={styles.input}
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  required
                />
              </label>
            </div>

            <h2 className={styles.cardTitle} style={{ marginTop: "0.75rem" }}>
              Payment Method
            </h2>
            <div className={styles.formGrid}>
              <label className={styles.fieldLabel}>
                Card Brand
                <input
                  className={styles.input}
                  value={form.payment.brand}
                  onChange={(e) =>
                    setForm({ ...form, payment: { ...form.payment, brand: e.target.value } })
                  }
                  required
                />
              </label>

              <label className={styles.fieldLabel}>
                Last 4 Digits
                <input
                  className={styles.input}
                  maxLength={4}
                  value={form.payment.last4}
                  onChange={(e) =>
                    setForm({ ...form, payment: { ...form.payment, last4: e.target.value } })
                  }
                  required
                />
              </label>

              <label className={styles.fieldLabel}>
                Expiration (MM/YY)
                <input
                  className={styles.input}
                  value={form.payment.expiry}
                  onChange={(e) =>
                    setForm({ ...form, payment: { ...form.payment, expiry: e.target.value } })
                  }
                  required
                />
              </label>

              <label className={styles.fieldLabel}>
                Billing ZIP
                <input
                  className={styles.input}
                  value={form.payment.billingZip}
                  onChange={(e) =>
                    setForm({ ...form, payment: { ...form.payment, billingZip: e.target.value } })
                  }
                  required
                />
              </label>
            </div>

            <div className={styles.formActions}>
              <Button type="submit" variant="accent" size="lg" pill>
                Save Changes ▸
              </Button>
              <a href="/profile">
                <Button type="button" variant="outline" size="lg" pill>
                  Cancel
                </Button>
              </a>
            </div>
          </form>
        </main>

        {isChatOpen && (
          <ChatbotPanel
            onClose={() => setIsChatOpen(false)}
            activeContext="Editing Profile & Payment"
          />
        )}
      </div>
    </div>
  );
}
