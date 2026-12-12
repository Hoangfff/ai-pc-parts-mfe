"use client";

import React, { useEffect, useState } from "react";
import { Badge, Button, ChatbotPanel, SiteHeader } from "@repo/ui";
import {
  DEFAULT_PROFILE,
  PURCHASE_HISTORY,
  loadProfile,
  type UserProfile,
} from "../data/profile";
import styles from "./Profile.module.css";

export function ProfileView() {
  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PROFILE);
  const [searchQuery, setSearchQuery] = useState("");
  const [isChatOpen, setIsChatOpen] = useState(true);

  useEffect(() => {
    setProfile(loadProfile());
  }, []);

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
          <section className={styles.profileBanner}>
            <div className={styles.identityGroup}>
              <div className={styles.avatar}>{profile.avatarInitials}</div>
              <div>
                <h1 className={styles.name}>{profile.name}</h1>
                <div className={styles.meta}>
                  CoreForge Member since {profile.memberSince} &nbsp;•&nbsp; {profile.email}
                </div>
              </div>
            </div>

            <a href="/profile/edit">
              <Button variant="accent" size="md" pill>
                ✎ Edit Profile &amp; Payment
              </Button>
            </a>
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
                <span className={styles.infoVal}>{profile.phone}</span>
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
                  {profile.payment.brand} •••• {profile.payment.last4}
                </span>
              </div>
              <div className={styles.infoRow}>
                <span className={styles.infoLabel}>Expires</span>
                <span className={styles.infoVal}>{profile.payment.expiry}</span>
              </div>
              <div className={styles.infoRow}>
                <span className={styles.infoLabel}>Billing ZIP</span>
                <span className={styles.infoVal}>{profile.payment.billingZip}</span>
              </div>
            </section>
          </div>

          <section className={styles.card}>
            <h2 className={styles.cardTitle}>
              <span>Purchase History</span>
              <span style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                {PURCHASE_HISTORY.length} orders
              </span>
            </h2>

            {PURCHASE_HISTORY.map((order) => (
              <div key={order.id} className={styles.orderCard}>
                <div className={styles.orderTop}>
                  <span className={styles.orderId}>Order #{order.id}</span>
                  <span style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                    {order.date}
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
            ))}
          </section>
        </main>

        {isChatOpen && (
          <ChatbotPanel
            onClose={() => setIsChatOpen(false)}
            activeContext={`Account: ${profile.name}`}
            quickPrompts={[
              "Track my latest order",
              "Check warranty status",
              "Upgrade my last build",
              "Update payment info",
            ]}
          />
        )}
      </div>
    </div>
  );
}
