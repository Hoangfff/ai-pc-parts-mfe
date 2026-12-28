"use client";

import React, { useState } from "react";
import { AuthModal, Badge, Button, ChatbotPanel, SiteHeader, useEmbeddedZoneSync } from "@repo/ui";
import { useProfileData } from "../hooks/useProfileData";
import styles from "./Profile.module.css";

export function ProfileView({ initialEmbedded = false }: { initialEmbedded?: boolean } = {}) {
  const { profile, orders, auth, isLoading, error } = useProfileData();
  const [searchQuery, setSearchQuery] = useState("");
  const [isChatOpen, setIsChatOpen] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const isEmbedded = useEmbeddedZoneSync(
    {
      currentZone: "profile",
      pathname: "/profile",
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

          <section className={styles.profileBanner}>
            <div className={styles.identityGroup}>
              <div className={styles.avatar}>{profile.avatarInitials}</div>
              <div>
                <h1 className={styles.name}>{isLoading ? "Loading profile..." : profile.name}</h1>
                <div className={styles.meta}>
                  {auth.authenticated
                    ? `CoreForge Member since ${profile.memberSince}`
                    : "Guest Session"}{" "}
                  &nbsp;•&nbsp; {profile.email}
                </div>
              </div>
            </div>

            {auth.authenticated ? (
              <a href="/profile/edit">
                <Button variant="accent" size="md" pill>
                  ✎ Edit Profile &amp; Payment
                </Button>
              </a>
            ) : (
              <Button variant="accent" size="md" pill onClick={() => setAuthModalOpen(true)}>
                👤 Sign In / Register ▸
              </Button>
            )}
          </section>

          <div className={styles.grid}>
            <section className={styles.card}>
              <h2 className={styles.cardTitle}>
                <span>Contact Information</span>
                <Badge variant="primary">Verified</Badge>
              </h2>
              <div className={styles.infoRow}>
                <span className={styles.infoLabel}>Full Name</span>
                <span className={styles.infoVal}>{profile.name}</span>
              </div>
              <div className={styles.infoRow}>
                <span className={styles.infoLabel}>Email</span>
                <span className={styles.infoVal}>{profile.email}</span>
              </div>
              <div className={styles.infoRow}>
                <span className={styles.infoLabel}>Phone</span>
                <span className={styles.infoVal}>{profile.phone || "Not set"}</span>
              </div>
            </section>

            <section className={styles.card}>
              <h2 className={styles.cardTitle}>
                <span>Saved Payment Method</span>
                <Badge variant="accent">Default</Badge>
              </h2>
              <div className={styles.infoRow}>
                <span className={styles.infoLabel}>Card</span>
                <span className={styles.infoVal}>
                  {profile.payment.brand && profile.payment.last4
                    ? `${profile.payment.brand} •••• ${profile.payment.last4}`
                    : "Not set"}
                </span>
              </div>
              <div className={styles.infoRow}>
                <span className={styles.infoLabel}>Expires</span>
                <span className={styles.infoVal}>{profile.payment.expiry || "Not set"}</span>
              </div>
              <div className={styles.infoRow}>
                <span className={styles.infoLabel}>Billing ZIP</span>
                <span className={styles.infoVal}>{profile.payment.billingZip || "Not set"}</span>
              </div>
            </section>
          </div>

          <section className={styles.card}>
            <h2 className={styles.cardTitle}>
              <span>Purchase History</span>
              <span style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                {isLoading ? "Fetching..." : `${orders.length} orders`}
              </span>
            </h2>

            {isLoading ? (
              <div style={{ color: "var(--text-secondary)", fontSize: "0.85rem" }}>
                Loading your recent orders...
              </div>
            ) : orders.length === 0 ? (
              <div style={{ color: "var(--text-secondary)", fontSize: "0.85rem" }}>
                No orders yet.
              </div>
            ) : (
              orders.map((order) => (
                <div key={order.id} className={styles.orderCard}>
                  <div className={styles.orderTop}>
                    <span className={styles.orderId}>Order #{order.id}</span>
                    <span style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                      {order.date} • {order.shippingMethod}
                    </span>
                    <Badge variant={order.status === "Delivered" ? "success" : "accent"}>
                      {order.status}
                    </Badge>
                    <strong style={{ marginLeft: "auto" }}>${order.total.toFixed(2)}</strong>
                  </div>
                  <ul className={styles.orderItems}>
                    {order.items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              ))
            )}
          </section>
        </main>

        {!isEmbedded && isChatOpen && (
          <ChatbotPanel
            onClose={() => setIsChatOpen(false)}
            activeContext={`Account: ${profile.name}`}
            mfeContext={{ currentZone: "profile", pathname: "/profile" }}
            quickPrompts={[
              "Track my latest order",
              "Check warranty status",
              "Upgrade my last build",
              "Update payment info",
            ]}
          />
        )}
      </div>

      <AuthModal
        isOpen={authModalOpen}
        reasonMessage="Sign in or create an account to save your order history, PC builds, and chat sessions with Celeste."
        onClose={() => setAuthModalOpen(false)}
      />
    </div>
  );
}
