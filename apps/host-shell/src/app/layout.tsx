import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "AI PC Parts MFE - Host Shell",
  description: "Next.js Multi-Zones Host Shell for AI PC Parts Platform",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", margin: 0 }}>
        <header style={{ padding: "1rem 1.5rem", borderBottom: "1px solid #e5e7eb", display: "flex", gap: "1.5rem" }}>
          <strong>AI PC Parts MFE</strong>
          <nav style={{ display: "flex", gap: "1rem" }}>
            <a href="/">Home</a>
            <a href="/shopping">Shopping</a>
            <a href="/checkout">Checkout</a>
            <a href="/profile">Profile</a>
          </nav>
        </header>
        <main style={{ padding: "1.5rem" }}>{children}</main>
      </body>
    </html>
  );
}
