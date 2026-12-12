import React from "react";

export interface BadgeProps {
  children: React.ReactNode;
  variant?: "deal" | "accent" | "primary" | "neutral" | "success";
  style?: React.CSSProperties;
}

const BADGE_STYLES: Record<NonNullable<BadgeProps["variant"]>, React.CSSProperties> = {
  deal: {
    backgroundColor: "#b91c1c",
    color: "#ffffff",
  },
  accent: {
    backgroundColor: "var(--color-accent-muted)",
    color: "var(--color-accent)",
    border: "1px solid rgba(217, 160, 0, 0.35)",
  },
  primary: {
    backgroundColor: "var(--color-primary-muted)",
    color: "#ff9999",
    border: "1px solid rgba(102, 0, 0, 0.6)",
  },
  neutral: {
    backgroundColor: "var(--bg-elevated)",
    color: "var(--text-secondary)",
    border: "1px solid var(--border-subtle)",
  },
  success: {
    backgroundColor: "rgba(34, 197, 94, 0.15)",
    color: "var(--color-success)",
    border: "1px solid rgba(34, 197, 94, 0.3)",
  },
};

export function Badge({ children, variant = "neutral", style }: BadgeProps) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: "0.15rem 0.5rem",
        fontSize: "0.6875rem",
        fontWeight: 700,
        letterSpacing: "0.03em",
        borderRadius: "4px",
        textTransform: "uppercase",
        lineHeight: 1.3,
        ...BADGE_STYLES[variant],
        ...style,
      }}
    >
      {children}
    </span>
  );
}
