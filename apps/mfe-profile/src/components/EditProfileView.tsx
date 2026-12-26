"use client";

import React, { useEffect, useState } from "react";
import {
  Button,
  ChatbotPanel,
  SiteHeader,
  navigateWithProgress,
  useEmbeddedZoneSync,
} from "@repo/ui";
import {
  INITIAL_PROFILE_SEED,
  fetchProfile,
  updateProfileApi,
  type UserProfileData,
} from "@repo/core-shared";
import styles from "./Profile.module.css";

export function EditProfileView({ initialEmbedded = false }: { initialEmbedded?: boolean } = {}) {
  const [form, setForm] = useState<UserProfileData>(INITIAL_PROFILE_SEED);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [isChatOpen, setIsChatOpen] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    fetchProfile()
      .then((snapshot) => {
        if (!cancelled) setForm(snapshot.profile);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load profile");
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsSaving(true);
      setError(null);
      await updateProfileApi(form);
      navigateWithProgress("/profile");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save profile");
      setIsSaving(false);
    }
  };

  const isEmbedded = useEmbeddedZoneSync(
    {
      currentZone: "profile",
      pathname: "/profile/edit",
    },
    initialEmbedded
  );

  return (
    <div className={styles.shell}>
      {!isEmbedded && (
        <SiteHeader
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchTag="Account"
          isChatOpen={isChatOpen}
          onToggleChat={() => setIsChatOpen((o) => !o)}
        />
      )}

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

          {error && (
            <div
              style={{
                padding: "0.75rem 1rem",
                borderRadius: "var(--radius-sm)",
                border: "1px solid var(--color-danger)",
                fontSize: "0.85rem",
              }}
            >
              {error}
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className={styles.card}
            style={{ opacity: isLoading ? 0.65 : 1 }}
          >
            <h2 className={styles.cardTitle}>Personal Information</h2>
            <div className={styles.formGrid}>
              <label className={`${styles.fieldLabel} ${styles.fieldFull}`}>
                Full Name
                <input
                  className={styles.input}
                  value={form.name}
                  disabled={isLoading || isSaving}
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
                  disabled={isLoading || isSaving}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  required
                />
              </label>

              <label className={styles.fieldLabel}>
                Phone Number
                <input
                  className={styles.input}
                  value={form.phone}
                  disabled={isLoading || isSaving}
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
                  disabled={isLoading || isSaving}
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
                  disabled={isLoading || isSaving}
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
                  disabled={isLoading || isSaving}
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
                  disabled={isLoading || isSaving}
                  onChange={(e) =>
                    setForm({ ...form, payment: { ...form.payment, billingZip: e.target.value } })
                  }
                  required
                />
              </label>
            </div>

            <div className={styles.formActions}>
              <Button
                type="submit"
                variant="accent"
                size="lg"
                pill
                disabled={isLoading || isSaving}
              >
                {isSaving ? "Saving..." : "Save Changes ▸"}
              </Button>
              <a href="/profile">
                <Button type="button" variant="outline" size="lg" pill disabled={isSaving}>
                  Cancel
                </Button>
              </a>
            </div>
          </form>
        </main>

        {!isEmbedded && isChatOpen && (
          <ChatbotPanel
            onClose={() => setIsChatOpen(false)}
            activeContext="Editing Profile & Payment"
            mfeContext={{ currentZone: "profile", pathname: "/profile/edit" }}
          />
        )}
      </div>
    </div>
  );
}
